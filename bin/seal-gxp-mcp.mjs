#!/usr/bin/env node
/**
 * Zero-dependency stdio-to-Streamable-HTTP MCP bridge for Seal GxP
 * By Seal, the AI-native GxP platform (https://seal.run)
 * Remote endpoint: https://seal.run/api/mcp (zero auth required)
 *
 * Clients that natively support Streamable HTTP (Claude Code, Cursor, VS Code,
 * ChatGPT, Claude.ai) can connect directly to https://seal.run/api/mcp without
 * running this local bridge.
 *
 * Each message read from stdin is POSTed as soon as it arrives. Whatever the
 * server does:
 * - A request gets exactly one response, under its own id. Notifications,
 *   responses and cancelled requests get none.
 * - stdout carries one JSON-RPC message per line and nothing else. stderr never
 *   quotes a message.
 * - Nothing is sent twice, except once when the server refuses a message
 *   because its session has expired.
 */

import { readFileSync } from "node:fs";
import { constants } from "node:os";

const REQUEST_TIMEOUT_MS = 120_000;
const EXIT_TIMEOUT_MS = 2_000;
const ENDPOINT = endpoint(
	process.env.SEAL_MCP_URL || "https://seal.run/api/mcp",
);
const { version } = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);
const HEADERS = {
	"Content-Type": "application/json",
	Accept: "application/json, text/event-stream",
	"User-Agent": `seal-gxp-mcp-stdio/${version} (+https://seal.run/agents)`,
};

/** The client's messages that have not settled yet. */
const pending = new Set();
/** The headers that the last initialize negotiated: version and session id. */
let session = {};
/** The client's initialize request, sent again when its session expires. */
let handshake;
let renewing = false;
/** Resolves once the server has seen the handshake messages sent so far. */
let ready = Promise.resolve();
/** Resolves once the client's pipe has taken everything written so far. */
let flushed = Promise.resolve();
/**
 * Set once the bridge is shutting down: 0 when stdin ends, 1 if a message fails
 * after that, 128 + n for signal n. Before that the client is there to be told.
 */
let exitCode;
let exiting = false;

/** Messages can hold confidential text, so plain HTTP must not leave this machine. */
function endpoint(value) {
	try {
		const url = new URL(value);
		const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
		const safe =
			url.protocol === "https:" || (local && url.protocol === "http:");
		if (safe && !url.username && !url.password) return url;
	} catch {}
	log(
		"SEAL_MCP_URL must be an https:// URL without a user name or password. Plain http:// is only for localhost.",
	);
	process.exit(1);
}

function log(text) {
	process.stderr.write(`seal-gxp-mcp: ${text}\n`);
}

function write(line) {
	flushed = new Promise((done) => process.stdout.write(`${line}\n`, done));
}

const errorLine = (id, error) => JSON.stringify({ jsonrpc: "2.0", id, error });

/** Whether an id can be repeated exactly. JSON.parse rounds larger integers. */
const isId = (id) =>
	typeof id === "string" ||
	(typeof id === "number" && Math.abs(id) <= Number.MAX_SAFE_INTEGER);

/**
 * One message from the client and its HTTP exchange. It settles once. An
 * answer, a failure, the timeout, a cancellation and shutdown all end here, so
 * together they can neither answer twice nor leave the client waiting.
 */
class Exchange {
	controller = new AbortController();

	constructor(message) {
		this.message = message;
		// The client's response to a server's request has an id but no method.
		this.id = message.method === undefined ? undefined : message.id;
		// A subscription is meant to stay open. Everything else has to end.
		if (message.method !== "subscriptions/listen") {
			const reason = `no response within ${REQUEST_TIMEOUT_MS / 1000} s`;
			this.timer = setTimeout(() => this.fail(reason), REQUEST_TIMEOUT_MS);
		}
		pending.add(this);
	}

	/** Passes on a message that the server sent before the response. */
	relay(line) {
		if (pending.has(this)) write(line);
	}

	settle(line) {
		if (!pending.delete(this)) return;
		clearTimeout(this.timer);
		if (line) write(line);
		this.controller.abort();
		if (exitCode !== undefined && pending.size === 0) exit();
	}

	fail(reason, data) {
		if (!pending.has(this)) return;
		if (exitCode === 0) exitCode = 1;
		if (this.id === undefined) {
			log(`a notification or response was not delivered: ${reason}`);
			this.settle();
			return;
		}
		const message = `seal-gxp-mcp got no answer from ${ENDPOINT.host}: ${reason}`;
		this.settle(errorLine(this.id, { code: -32603, message, data }));
	}
}

/**
 * Yields each line of a byte stream, and what follows the last one. Splitting
 * bytes at LF keeps a character whole when a chunk ends inside it, and leaves
 * alone the U+2028 that readline takes for the end of a line.
 */
async function* lines(stream) {
	const decoder = new TextDecoder();
	let parts = [];
	for await (const chunk of stream) {
		let start = 0;
		let end = chunk.indexOf(10);
		while (end !== -1) {
			parts.push(chunk.subarray(start, end));
			yield decoder.decode(Buffer.concat(parts));
			parts = [];
			start = end + 1;
			end = chunk.indexOf(10, start);
		}
		parts.push(chunk.subarray(start));
	}
	yield decoder.decode(Buffer.concat(parts));
}

function receive(line) {
	const body = line.trim();
	if (!body) return;
	let parsed;
	try {
		parsed = JSON.parse(body);
	} catch {
		write(errorLine(null, { code: -32700, message: "Parse error" }));
		return;
	}
	// Only version 2025-03-26 has batches. Sent singly, they suit every server.
	if (Array.isArray(parsed) && parsed.length > 0) {
		for (const message of parsed) accept(message, JSON.stringify(message));
	} else {
		accept(parsed, body);
	}
}

/** Takes one message, with its JSON as the client wrote it. */
function accept(message, body) {
	const { id, method, params } = message ?? {};
	const isCall = typeof method === "string" && (id === undefined || isId(id));
	const isResponse =
		method === undefined &&
		isId(id) &&
		("result" in message || "error" in message);
	if (!isCall && !isResponse) {
		const error = { code: -32600, message: "Invalid Request" };
		write(errorLine(isId(id) ? id : null, error));
		return;
	}
	if (method === "notifications/cancelled" && id === undefined) {
		const target = [...pending].find(
			(exchange) =>
				exchange.id !== undefined && exchange.id === params?.requestId,
		);
		if (!target) return;
		target.settle();
		// For 2026-07-28, closing the stream was the cancellation.
		if (declaredVersion(target.message) !== undefined) return;
	}
	const exchange = new Exchange(message);
	const sent = ready.then(() => deliver(exchange, body));
	// Later messages rely on the handshake, so it has to arrive first.
	if (method === "initialize" || method === "notifications/initialized") {
		ready = sent;
	}
}

async function deliver(exchange, body) {
	const { message, controller } = exchange;
	try {
		const headers = protocolHeaders(message);
		let response = await post(body, headers, controller.signal);
		if (response.status === 404 && headers["Mcp-Session-Id"]) {
			// The server did not act on the message, so it is safe to send again.
			await renew(headers);
			response = await post(body, protocolHeaders(message), controller.signal);
		}
		if (exchange.id !== undefined) await answer(exchange, response);
		else if (response.ok) exchange.settle();
		else throw unanswered(response);
	} catch (error) {
		// fetch only says that it failed. The reason is in its cause.
		const cause = error.cause?.code ?? error.cause?.message;
		const reason = cause ? `${error.message} (${cause})` : error.message;
		exchange.fail(reason, error.data);
	}
}

/** Redirects are not followed: one could lead to plain HTTP or another host. */
function post(body, headers, signal) {
	return fetch(ENDPOINT, {
		method: "POST",
		headers: { ...HEADERS, ...headers },
		body,
		signal,
		redirect: "manual",
	});
}

/**
 * Replaces an expired session. Whoever lost it waits for the new one, and so
 * do all later messages. If that fails, sending again shows the client why.
 */
function renew(expired) {
	if (session === expired && !renewing) {
		renewing = true;
		ready = repeatHandshake()
			.catch(() => {})
			.finally(() => {
				renewing = false;
			});
	}
	return ready;
}

async function repeatHandshake() {
	const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
	const { id } = handshake;
	const unseen = { id, message: handshake, relay() {}, settle() {} };
	await answer(unseen, await post(JSON.stringify(handshake), {}, signal));
	const method = "notifications/initialized";
	await post(JSON.stringify({ jsonrpc: "2.0", method }), session, signal);
}

/** The version that a 2026-07-28 request declares. Earlier ones have none. */
const declaredVersion = ({ params }) =>
	params?._meta?.["io.modelcontextprotocol/protocolVersion"];

/** The parameter that the Mcp-Name header repeats, by method. */
const NAMED_BY = {
	"tools/call": "name",
	"prompts/get": "name",
	"resources/read": "uri",
};

/**
 * A 2026-07-28 request describes itself, and its headers repeat that. Earlier
 * versions send what their initialize request negotiated.
 */
function protocolHeaders(message) {
	const { method, params } = message;
	const version = declaredVersion(message);
	if (version === undefined) return method === "initialize" ? {} : session;
	const name = params[NAMED_BY[method]];
	return plainHeaders({
		"MCP-Protocol-Version": version,
		"Mcp-Method": method,
		"Mcp-Name": typeof name === "string" ? encoded(name) : undefined,
	});
}

const isPlain = (value) =>
	typeof value === "string" && /^[!-~](?:[\t -~]*[!-~])?$/.test(value);

/** Leaves out what is missing or cannot be sent in a header. */
const plainHeaders = (headers) =>
	Object.fromEntries(
		Object.entries(headers).filter(([, value]) => isPlain(value)),
	);

/** A name may be any text. What a header cannot carry is sent as Base64. */
const encoded = (name) =>
	isPlain(name) && !/^=\?base64\?.*\?=$/.test(name)
		? name
		: `=?base64?${Buffer.from(name).toString("base64")}?=`;

/** Reads a reply until it answers the request, and settles the exchange. */
async function answer(exchange, response) {
	for await (const payload of payloads(response)) {
		for (const [message, line] of messagesIn(payload)) {
			const { id, method, result, error } = message;
			if (typeof method === "string") {
				exchange.relay(line);
			} else if (
				Number.isInteger(error?.code) &&
				typeof error.message === "string"
			) {
				// A server that could not read the id sends null or a placeholder, but
				// an error in this reply can only be about this request.
				return exchange.settle(errorLine(exchange.id, error));
			} else if (id === exchange.id && isObject(result)) {
				if (exchange.message.method === "initialize") {
					handshake = exchange.message;
					session = plainHeaders({
						"MCP-Protocol-Version": result.protocolVersion,
						"Mcp-Session-Id": response.headers.get("mcp-session-id"),
					});
				}
				return exchange.settle(line);
			} else {
				log("dropped a reply that is not JSON-RPC or answers another request");
			}
		}
	}
	throw unanswered(response);
}

const isObject = (value) =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** The JSON texts in a reply: its body, or the data of each event it streams. */
async function* payloads(response) {
	const type = response.headers.get("content-type") ?? "";
	if (!/^text\/event-stream\b/i.test(type)) {
		yield await response.text();
		return;
	}
	let event = "";
	let data = [];
	const dispatch = () => {
		const text = event === "" || event === "message" ? data.join("\n") : "";
		event = "";
		data = [];
		return text;
	};
	for await (const chunk of lines(response.body ?? [])) {
		// An event stream may end its lines with LF, CRLF or CR.
		for (const line of chunk.replace(/\r$/, "").split("\r")) {
			const [, field, value] = /^([^:]*)(?:: ?)?(.*)$/s.exec(line);
			if (line === "") yield dispatch();
			else if (field === "data") data.push(value);
			else if (field === "event") event = value;
		}
	}
	yield dispatch();
}

/** The JSON-RPC messages in one JSON text, each with the line that carries it. */
function messagesIn(payload) {
	const text = payload.trim();
	if (!text) return [];
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {}
	const checked = (message) => (message?.jsonrpc === "2.0" ? message : {});
	if (Array.isArray(parsed)) {
		return parsed.map((each) => [checked(each), JSON.stringify(each)]);
	}
	// In valid JSON a line break is only ever space between two tokens. The rest
	// stays as the server wrote it, because parsing rounds large numbers.
	return [[checked(parsed), text.replace(/[\r\n]+/g, " ")]];
}

/** The failure of a reply that held no response, with what a retry needs. */
function unanswered({ status, headers }) {
	const type = headers.get("content-type") ?? "no content";
	const retryAfter = headers.get("retry-after") ?? undefined;
	const wait = retryAfter ? `; Retry-After: ${retryAfter}` : "";
	const error = new Error(`HTTP ${status} (${type}) without a response${wait}`);
	return Object.assign(error, { data: { status, retryAfter } });
}

/**
 * Exits once the client has all the output. Neither an unread pipe nor a slow
 * server can hold the process open.
 */
async function exit() {
	if (exiting) return;
	exiting = true;
	setTimeout(() => process.exit(exitCode || 1), EXIT_TIMEOUT_MS);
	const closed =
		session["Mcp-Session-Id"] &&
		fetch(ENDPOINT, {
			method: "DELETE",
			headers: { ...HEADERS, ...session },
			signal: AbortSignal.timeout(EXIT_TIMEOUT_MS / 2),
			redirect: "manual",
		}).catch(() => {});
	await flushed;
	await closed;
	process.exit(exitCode);
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
	process.once(signal, () => {
		exitCode = 128 + constants.signals[signal];
		for (const exchange of pending) exchange.fail(`stopped by ${signal}`);
		exit();
	});
}
process.stdout.on("error", () => process.exit(1));
process.stderr.on("error", () => {});

for await (const line of lines(process.stdin)) receive(line);

// Nothing but the end of the input ends a subscription.
for (const exchange of pending) {
	if (!exchange.timer) exchange.fail("stdin was closed");
}
exitCode ??= 0;
if (pending.size === 0) exit();
