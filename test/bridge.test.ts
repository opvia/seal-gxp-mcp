/**
 * Runs the published program as a client does, over stdin and stdout, against a
 * mock MCP server on loopback. Nothing here touches the network.
 */
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Only a hang takes this long, even if a test has to wait for its turn below.
setDefaultTimeout(60_000);

const BRIDGE = new URL("../bin/seal-gxp-mcp.mjs", import.meta.url);
// The bridge ships for Node. BRIDGE_RUNTIME=node runs these tests against it.
const RUNTIME = process.env.BRIDGE_RUNTIME ?? process.execPath;
const COMMAND = [RUNTIME, fileURLToPath(BRIDGE)];
/**
 * The same program, but its timers of one length are due when the test sends
 * SIGUSR2. So a timeout takes no time, and no machine is too slow for it.
 */
const dueOnSignal = (length: number) => [
	RUNTIME,
	"-e",
	`const set = setTimeout;
	const clear = clearTimeout;
	const held = new Set();
	let due = false;
	globalThis.setTimeout = (run, ms, ...rest) => {
		if (ms !== ${length}) return set(run, ms, ...rest);
		if (due) return set(run, 0);
		held.add(run);
		return run;
	};
	globalThis.clearTimeout = (timer) => held.delete(timer) || clear(timer);
	process.on("SIGUSR2", () => {
		due = true;
		for (const run of held) run();
	});
	import(${JSON.stringify(BRIDGE.href)});`,
];

type Json = any;
type Reply = (message: Json, request: Request) => Response | Promise<Response>;

/** Something that happens again and again, and can be waited for. */
function recurring() {
	let next = Promise.withResolvers<void>();
	return {
		happened() {
			next.resolve();
			next = Promise.withResolvers();
		},
		next: () => next.promise,
	};
}

/** An MCP server on loopback that records every HTTP request it receives. */
function upstream(reply: Reply) {
	const seen: { http: string; headers: Headers; message: Json }[] = [];
	const arrival = recurring();
	const server = Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		// Only the bridge may give up on a request.
		idleTimeout: 0,
		async fetch(request) {
			const body = await request.text();
			const message = body ? JSON.parse(body) : {};
			seen.push({ http: request.method, headers: request.headers, message });
			arrival.happened();
			return reply(message, request);
		},
	});
	return {
		url: `http://127.0.0.1:${server.port}/mcp`,
		seen,
		/** Waits until this many requests have arrived. */
		async received(count: number) {
			while (seen.length < count) await arrival.next();
		},
		[Symbol.dispose]: () => void server.stop(true),
	};
}

const never = () => new Promise<never>(() => {});
const accepted = () => new Response(null, { status: 202 });
const result = (message: Json, value: unknown = {}) =>
	Response.json({ jsonrpc: "2.0", id: message.id, result: value });
const refusal = (code: number, message: string, id: unknown, status = 400) =>
	Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status });

/** A server that echoes requests and accepts everything else. */
const echo: Reply = (message) =>
	message?.id === undefined ? accepted() : result(message, message.params);

const event = (message: unknown) => `data: ${JSON.stringify(message)}\n\n`;

/** An event stream that the test writes when it chooses. */
function sse(write: (send: (chunk: string | Uint8Array) => void) => unknown) {
	const encoder = new TextEncoder();
	const body = new ReadableStream({
		async start(controller) {
			await write((chunk) =>
				controller.enqueue(
					typeof chunk === "string" ? encoder.encode(chunk) : chunk,
				),
			);
			controller.close();
		},
	});
	const headers = { "content-type": "text/event-stream" };
	return new Response(body, { headers });
}

const request = (id: unknown, method = "ping", params: unknown = {}) => ({
	jsonrpc: "2.0",
	id,
	method,
	params,
});
const notification = (name: string, params: unknown = {}) => ({
	jsonrpc: "2.0",
	method: `notifications/${name}`,
	params,
});
const initialize = request("init", "initialize", {
	protocolVersion: "2025-11-25",
	capabilities: {},
	clientInfo: { name: "test", version: "0" },
});
const initialized = notification("initialized");

async function* linesOf(stream: ReadableStream<Uint8Array>) {
	const decoder = new TextDecoder();
	let rest = "";
	for await (const chunk of stream) {
		const parts = (rest + decoder.decode(chunk, { stream: true })).split("\n");
		rest = parts.pop() ?? "";
		yield* parts;
	}
	if (rest) yield `${rest} (and no newline)`;
}

// The tests run at the same time, but a few processes at once finish about as
// soon as many, and do not swamp a small machine.
const LIMIT = 4;
let running = 0;
const exit = recurring();

/** Starts the bridge as soon as there is room for it. */
async function start(url: string, command = COMMAND) {
	while (running === LIMIT) await exit.next();
	const child = Bun.spawn(command, {
		env: { PATH: process.env.PATH, SEAL_MCP_URL: url },
		stdin: "pipe",
		stdout: "pipe",
		stderr: "pipe",
		// Leaves stdout unread until a test asks for it.
		lazy: true,
		// A bridge that hangs fails its own test, and makes room for the others.
		timeout: 20_000,
		killSignal: "SIGKILL",
	});
	running++;
	child.exited.then(() => {
		running--;
		exit.happened();
	});
	const stderr = new Response(child.stderr).text();
	let lines: AsyncGenerator<string>;
	const output = () => (lines ??= linesOf(child.stdout));
	return {
		child,
		send(...messages: unknown[]) {
			for (const message of messages) {
				const raw = typeof message === "string";
				child.stdin.write(`${raw ? message : JSON.stringify(message)}\n`);
			}
			child.stdin.flush();
		},
		/** The next message on stdout. */
		async next(): Promise<Json> {
			const { value, done } = await output().next();
			if (done) throw new Error("the bridge closed stdout");
			return JSON.parse(value);
		},
		/** What the bridge still writes until it exits, and how it exits. */
		async exit() {
			const lines: string[] = [];
			for await (const line of output()) lines.push(line);
			const replies: Json[] = lines.map((line) => JSON.parse(line));
			return { lines, replies, code: await child.exited, stderr: await stderr };
		},
		end() {
			child.stdin.end();
			return this.exit();
		},
		async [Symbol.asyncDispose]() {
			child.kill("SIGKILL");
			await child.exited;
		},
	};
}

/** Sends the messages, closes stdin and returns all that the bridge did. */
async function run(url: string, messages: unknown[], command = COMMAND) {
	await using bridge = await start(url, command);
	bridge.send(...messages);
	return await bridge.end();
}

const find = (replies: Json[], id: unknown) =>
	replies.find((reply) => reply.id === id);

describe.concurrent("input", () => {
	test("answers each request once, under an id of the same type", async () => {
		using server = upstream(echo);
		const ids = [1, "1", 0, "", -7, 1.5, "ü"];
		const { replies, code } = await run(server.url, [
			...ids.map((id) => request(id, "ping", { type: typeof id })),
			notification("progress"),
			request("odd", "notifications/cancelled"),
		]);
		expect(replies).toHaveLength(ids.length + 1);
		for (const id of ids) {
			expect(find(replies, id)?.result).toEqual({ type: typeof id });
		}
		expect(find(replies, "odd")?.result).toEqual({});
		expect(code).toBe(0);
	});

	test("answers every request of a batch", async () => {
		using server = upstream(echo);
		const { replies } = await run(server.url, [
			[request(1), notification("progress"), request("2")],
		]);
		expect(replies).toHaveLength(2);
		expect(find(replies, 1)?.result).toEqual({});
		expect(find(replies, "2")?.result).toEqual({});
		expect(server.seen).toHaveLength(3);
	});

	test("reports what is not a JSON-RPC message, and carries on", async () => {
		using server = upstream(echo);
		const invalid = [
			"null",
			"42",
			'"text"',
			"[]",
			request(null),
			request({ nested: true }),
			// JSON.parse rounds this id, so the answer would carry another one.
			'{"jsonrpc":"2.0","id":9007199254740993,"method":"ping"}',
		];
		const { replies } = await run(server.url, [
			'{"jsonrpc":',
			...invalid,
			{ jsonrpc: "2.0", id: 5 },
			request("after"),
		]);
		expect(replies.map(({ id, error }) => [id, error?.code])).toEqual([
			[null, -32700],
			...invalid.map(() => [null, -32600]),
			[5, -32600],
			["after", undefined],
		]);
		expect(server.seen).toHaveLength(1);
	});

	test("keeps a long line of multi-byte text whole across chunks", async () => {
		using server = upstream(echo);
		// A pipe delivers 64 KiB at a time, which is not a multiple of 3 bytes.
		const text = "世".repeat(200_000);
		const { replies } = await run(server.url, [request(1, "ping", { text })]);
		expect(replies[0].result.text === text).toBe(true);
	});

	test("ends a message at LF, not at U+2028 or U+2029", async () => {
		using server = upstream(echo);
		const text = "one\u2028two\u2029three";
		await using bridge = await start(server.url);
		// With a byte order mark, CRLF, blank lines and no newline at the end.
		bridge.child.stdin.write(
			`\uFEFF${JSON.stringify(request(1, "ping", { text }))}\r\n\r\n\n${JSON.stringify(request(2))}`,
		);
		const { replies } = await bridge.end();
		expect(replies).toHaveLength(2);
		expect(find(replies, 1)?.result).toEqual({ text });
		expect(find(replies, 2)?.result).toEqual({});
	});

	test("sends requests at once and matches answers in any order", async () => {
		// More could overflow the queue of a server that is busy for a moment.
		const count = 50;
		const waiting: (() => void)[] = [];
		using server = upstream(async (message) => {
			await new Promise<void>((answer) => {
				waiting.push(answer);
				if (waiting.length === count) for (const go of waiting.reverse()) go();
			});
			return result(message, { for: message.id });
		});
		const { replies } = await run(
			server.url,
			Array.from({ length: count }, (_, id) => request(id)),
		);
		expect(replies).toHaveLength(count);
		expect(new Set(replies.map(({ id }) => id)).size).toBe(count);
		expect(replies.every(({ id, result }) => result.for === id)).toBe(true);
	});
});

describe.concurrent("replies", () => {
	test("puts JSON on one line without changing its values", async () => {
		using server = upstream(
			() =>
				new Response(
					'{\r\n  "jsonrpc": "2.0",\n  "id": 1,\n  "result": {\n    "count": 12345678901234567890,\n    "text": "a\\nb"\n  }\n}\n',
				),
		);
		const { lines, replies } = await run(server.url, [request(1)]);
		expect(lines).toHaveLength(1);
		expect(lines[0]).toContain("12345678901234567890");
		expect(replies[0].result.text).toBe("a\nb");
	});

	const progress = notification("progress", { message: "世界" });
	const response = { jsonrpc: "2.0", id: 1, result: { text: "é" } };
	const stream = [
		"\uFEFFretry: 1000",
		"id: 1",
		"data:",
		"",
		": keep-alive",
		"",
		// Only a message event carries JSON-RPC, whatever another one looks like.
		"event: ping",
		`data: ${JSON.stringify({ ...response, result: { wrong: true } })}`,
		"",
		"data: not JSON",
		"",
		"event: message",
		`data:${JSON.stringify(progress)}`,
		"",
		...JSON.stringify(response, null, 1)
			.split("\n")
			.map((line) => `data: ${line}`),
		"",
		event(progress).trim(),
		"",
		"",
	];
	test.each([
		["LF", "\n"],
		["CRLF", "\r\n"],
		["CR", "\r"],
	])("reads an event stream with %s endings, byte by byte", async (_, end) => {
		const bytes = new TextEncoder().encode(stream.join(end));
		using server = upstream(() =>
			sse((send) => {
				for (const byte of bytes) send(new Uint8Array([byte]));
			}),
		);
		const { replies } = await run(server.url, [request(1)]);
		expect(replies).toEqual([progress, response]);
	});

	test("accepts a complete last event without its blank line", async () => {
		using server = upstream(() => sse((send) => send(event(response).trim())));
		const { replies } = await run(server.url, [request(1)]);
		expect(replies).toEqual([response]);
	});

	test("passes messages on as they arrive, and the client's answers back", async () => {
		const client = Promise.withResolvers<Json>();
		using server = upstream((message) => {
			if (message.method === undefined) {
				client.resolve(message.result);
				return accepted();
			}
			return sse(async (send) => {
				send(event(progress) + event(request("ask", "elicitation/create")));
				const value = await client.promise;
				send(event({ jsonrpc: "2.0", id: message.id, result: value }));
			});
		});
		await using bridge = await start(server.url);
		bridge.send(request(1, "tools/call"));
		expect(await bridge.next()).toEqual(progress);
		expect(await bridge.next()).toEqual(request("ask", "elicitation/create"));
		const value = { action: "accept" };
		bridge.send({ jsonrpc: "2.0", id: "ask", result: value });
		expect(await bridge.next()).toEqual({
			jsonrpc: "2.0",
			id: 1,
			result: value,
		});
	});

	test("stops at the first response, even if the stream stays open", async () => {
		const closed = Promise.withResolvers<void>();
		using server = upstream((_, http) => {
			http.signal.addEventListener("abort", () => closed.resolve());
			return sse(async (send) => {
				send(event({ jsonrpc: "2.0", id: 1, result: { first: true } }));
				send(event({ jsonrpc: "2.0", id: 1, result: { first: false } }));
				await never();
			});
		});
		const { replies, code } = await run(server.url, [request(1)]);
		expect(replies).toEqual([
			{ jsonrpc: "2.0", id: 1, result: { first: true } },
		]);
		expect(code).toBe(0);
		await closed.promise;
	});
});

describe.concurrent("failures", () => {
	const page = (status: number, headers = {}) =>
		new Response("<!doctype html>\n<h1>SECRET</h1>\n", {
			status,
			headers: { "content-type": "text/html", ...headers },
		});
	const cases: Record<string, (message: Json) => Response> = {
		"400 with an error without an id": () =>
			refusal(-32000, "No session", null),
		"400 with an error under a placeholder id": () =>
			refusal(-32000, "No session", "server-error"),
		"400 without a body": () => new Response(null, { status: 400 }),
		"404 page": () => page(404),
		"429 page": () => page(429, { "retry-after": "30" }),
		"500 page": () => page(500),
		"503 with JSON that is not JSON-RPC": () =>
			Response.json(
				{ error: { code: "BUSY", message: "SECRET" } },
				{ status: 503 },
			),
		"200 page": () => page(200),
		"200 without a body": () => new Response(""),
		"202 to a request": () => accepted(),
		"204 to a request": () => new Response(null, { status: 204 }),
		"JSON cut short": () => new Response('{"jsonrpc":"2.0","result":{"SECRET'),
		"a result under another id": () => result({ id: "other" }, { SECRET: 1 }),
		"a result under the id in an array": ({ id }) => result({ id: [id] }),
		"a result that is null": (message) => result(message, null),
		"a response without a result": ({ id }) =>
			Response.json({ jsonrpc: "2.0", id }),
		"an event stream without events": () => sse(() => {}),
		"an event stream cut short": () =>
			sse((send) => send('data: {"jsonrpc":"2.0","result":{"SECRET')),
		"an event stream for another id": () =>
			sse((send) => send(event({ jsonrpc: "2.0", id: "other", result: {} }))),
	};

	test("become one error under the id of the request", async () => {
		using server = upstream((message) => cases[message.id](message));
		const names = Object.keys(cases);
		const { replies, stderr, code } = await run(
			server.url,
			names.map((name) => request(name, "tools/call", { text: "SECRET" })),
		);
		expect(replies.map(({ id }) => id).sort()).toEqual(names.sort());
		for (const reply of replies) {
			expect(reply).toEqual({
				jsonrpc: "2.0",
				id: reply.id,
				error: expect.objectContaining({
					code: expect.any(Number),
					message: expect.not.stringContaining("SECRET"),
				}),
			});
		}
		// The server's own error says more than the bridge could.
		for (const id of names.filter((name) => name.startsWith("400 with an"))) {
			expect(find(replies, id).error).toEqual({
				code: -32000,
				message: "No session",
			});
		}
		expect(find(replies, "429 page").error).toEqual({
			code: -32603,
			message: expect.stringContaining(
				"HTTP 429 (text/html) without a response; Retry-After: 30",
			),
			data: { status: 429, retryAfter: "30" },
		});
		// Nothing was sent twice, and the log does not quote anything.
		expect(server.seen).toHaveLength(names.length);
		expect(stderr).toContain("dropped a reply");
		expect(stderr).not.toContain("SECRET");
		// Nobody asked for more, so the exit code tells that these went unanswered.
		expect(code).toBe(1);
	});

	test("include a connection that is refused or cut", async () => {
		const cut = Bun.listen({
			hostname: "127.0.0.1",
			port: 0,
			socket: {
				data(socket) {
					socket.write("HTTP/1.1 200 OK\r\ncontent-length: 500\r\n\r\n{");
					socket.end();
				},
			},
		});
		const url = `http://127.0.0.1:${cut.port}/`;
		await using bridge = await start(url);
		bridge.send(request("cut"));
		const replies = [await bridge.next()];
		cut.stop(true);
		bridge.send(request("refused"));
		replies.push(await bridge.next());
		for (const id of ["cut", "refused"]) {
			expect(find(replies, id)?.error.code).toBe(-32603);
		}
		// Both failed while the client was there to read it, so nothing is lost.
		expect(await bridge.end()).toMatchObject({ lines: [], code: 0 });
	});

	test("include a server that is silent, stalls or only keeps alive", async () => {
		const begun = notification("progress");
		using server = upstream(({ id }) =>
			id === "silent"
				? never()
				: sse(async (send) => {
						send(event(begun));
						while (id === "alive") {
							send(": keep-alive\n\n");
							await Bun.sleep(5);
						}
						await never();
					}),
		);
		await using bridge = await start(server.url, dueOnSignal(120_000));
		const ids = ["silent", "stalled", "alive"];
		bridge.send(...ids.map((id) => request(id)));
		await server.received(3);
		expect([await bridge.next(), await bridge.next()]).toEqual([begun, begun]);
		bridge.child.kill("SIGUSR2");
		const replies = [
			await bridge.next(),
			await bridge.next(),
			await bridge.next(),
		];
		for (const id of ids) {
			expect(find(replies, id)?.error).toMatchObject({
				code: -32603,
				message: expect.stringContaining("no response within 120 s"),
			});
		}
	});

	test("include a redirect, which is not followed", async () => {
		using target = upstream(echo);
		const headers = { location: target.url };
		using server = upstream(
			({ id }) => new Response(null, { status: id, headers }),
		);
		const statuses = [301, 302, 303, 307, 308];
		const { replies } = await run(
			server.url,
			statuses.map((status) => request(status)),
		);
		expect(replies).toHaveLength(statuses.length);
		for (const status of statuses) {
			const { error } = find(replies, status);
			expect(error.message).toContain(`HTTP ${status}`);
		}
		expect(target.seen).toHaveLength(0);
	});

	test("of a notification or a response are logged, never answered", async () => {
		using server = upstream(({ params }) =>
			params ? page(500) : refusal(-32000, "SECRET", null),
		);
		const { lines, stderr } = await run(server.url, [
			notification("progress", { text: "SECRET" }),
			{ jsonrpc: "2.0", id: 1, result: { text: "SECRET" } },
			{ jsonrpc: "2.0", id: "2", error: { code: 1, message: "SECRET" } },
		]);
		expect(lines).toEqual([]);
		expect(stderr.match(/was not delivered: HTTP (400|500)/g)).toHaveLength(3);
		expect(stderr).not.toContain("SECRET");
	});

	test("of the handshake do not hold up what follows", async () => {
		using server = upstream((message) =>
			message.method === "initialize" ? page(500) : echo(message, null as Json),
		);
		const { replies } = await run(server.url, [
			initialize,
			initialized,
			request(1),
		]);
		expect(replies).toHaveLength(2);
		expect(find(replies, "init")?.error.code).toBe(-32603);
		expect(find(replies, 1)?.result).toEqual({});
	});
});

describe.concurrent("protocol headers", () => {
	/** A server with one live session, which the test can end. */
	function sessions(onRenewal: () => Response | Promise<never> | undefined) {
		let count = 0;
		let live = "";
		let confirmed = false;
		const renewed = Promise.withResolvers<void>();
		const server = upstream(async (message, http) => {
			if (message.method === "initialize") {
				const refused = count > 0 && onRenewal();
				if (refused) return refused;
				live = `session-${++count}`;
				confirmed = false;
				const reply = result(message, { protocolVersion: "2025-06-18" });
				reply.headers.set("mcp-session-id", live);
				// Whoever does not wait for the handshake gets here first.
				await Bun.sleep(30);
				return reply;
			}
			if (http.headers.get("mcp-session-id") !== live) {
				return refusal(-32001, "Session not found", null, 404);
			}
			if (message.method === initialized.method) {
				if (count > 1) renewed.resolve();
				await Bun.sleep(60);
				confirmed = true;
			}
			if (!confirmed) return refusal(-32000, "Not initialized", message.id);
			return http.method === "DELETE" ? new Response() : echo(message, http);
		});
		const expire = () => {
			live = "none";
			server.seen.length = 0;
		};
		return { ...server, expire, renewed: renewed.promise };
	}
	const versionAndSession = ({ headers }: { headers: Headers }) => [
		headers.get("mcp-protocol-version"),
		headers.get("mcp-session-id"),
	];

	test("carry what initialize negotiated, on everything after it", async () => {
		using server = sessions(() => undefined);
		const { replies } = await run(server.url, [
			initialize,
			initialized,
			request(1),
		]);
		expect(replies.map(({ id }) => id)).toEqual(["init", 1]);
		const negotiated = ["2025-06-18", "session-1"];
		expect(
			server.seen.map((seen) => [
				seen.http,
				seen.message.method,
				...versionAndSession(seen),
			]),
		).toEqual([
			["POST", "initialize", null, null],
			["POST", "notifications/initialized", ...negotiated],
			["POST", "ping", ...negotiated],
			// The client has gone, so its session ends too.
			["DELETE", undefined, ...negotiated],
		]);
		const manifest = new URL("../package.json", import.meta.url);
		const { version } = JSON.parse(readFileSync(manifest, "utf8"));
		expect(server.seen[0].headers.get("user-agent")).toStartWith(
			`seal-gxp-mcp-stdio/${version} `,
		);
	});

	test("move to one new session when the old one has expired", async () => {
		using server = sessions(() => undefined);
		await using bridge = await start(server.url);
		bridge.send(initialize, initialized, request(0));
		await bridge.next();
		await bridge.next();
		server.expire();
		bridge.send(request(1), request(2));
		await server.renewed;
		bridge.send(request(3));
		const { replies, code } = await bridge.end();
		// The client sees its three answers and nothing of the new handshake.
		expect(replies.map(({ id, result }) => [id, result]).sort()).toEqual([
			[1, {}],
			[2, {}],
			[3, {}],
		]);
		expect(code).toBe(0);
		const sent = (method: string) =>
			server.seen.filter(({ message }) => message.method === method);
		expect(sent("initialize").map(({ message }) => message)).toEqual([
			initialize,
		]);
		expect(sent("initialize").map(versionAndSession)).toEqual([[null, null]]);
		expect(sent(initialized.method).map(versionAndSession)).toEqual([
			["2025-06-18", "session-2"],
		]);
	});

	test("lead to one error if there is no new session either", async () => {
		using server = sessions(() => refusal(-32000, "Full", null, 503));
		await using bridge = await start(server.url);
		bridge.send(initialize, initialized, request(0));
		await bridge.next();
		await bridge.next();
		server.expire();
		bridge.send(request(1));
		const { replies } = await bridge.end();
		const error = { code: -32001, message: "Session not found" };
		expect(replies).toEqual([{ jsonrpc: "2.0", id: 1, error }]);
		const attempts = server.seen.filter(({ message }) => message.id === 1);
		expect(attempts).toHaveLength(2);
	});

	test("do not leave a request waiting for a new session that hangs", async () => {
		using server = sessions(never);
		await using bridge = await start(server.url, dueOnSignal(120_000));
		bridge.send(initialize);
		await bridge.next();
		server.expire();
		bridge.send(request(1));
		// The request, which is refused, and then the new handshake.
		await server.received(2);
		bridge.child.kill("SIGUSR2");
		const { id, error } = await bridge.next();
		expect(id).toBe(1);
		expect(error.message).toContain("no response within 120 s");
	});

	test("repeat what a 2026-07-28 request declares about itself", async () => {
		using server = upstream(echo);
		const calls: [method: string, params: Json, name: string | null][] = [
			// The encoded values are the examples in the specification.
			["tools/call", { name: "us-west1" }, "us-west1"],
			[
				"prompts/get",
				{ name: "Hello, 世界" },
				"=?base64?SGVsbG8sIOS4lueVjA==?=",
			],
			["resources/read", { uri: " padded " }, "=?base64?IHBhZGRlZCA=?="],
			["tools/call", { name: "line1\nline2" }, "=?base64?bGluZTEKbGluZTI=?="],
			[
				"tools/call",
				{ name: "=?base64?literal?=" },
				"=?base64?PT9iYXNlNjQ/bGl0ZXJhbD89?=",
			],
			["tools/list", { name: "not a name" }, null],
			["tools/call", { name: 5 }, null],
		];
		const _meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28" };
		await run(
			server.url,
			calls.map(([method, params], id) =>
				request(id, method, { ...params, _meta }),
			),
		);
		expect(server.seen).toHaveLength(calls.length);
		for (const { message, headers } of server.seen) {
			const [method, , name] = calls[message.id];
			expect([
				headers.get("mcp-protocol-version"),
				headers.get("mcp-method"),
				headers.get("mcp-name"),
			]).toEqual(["2026-07-28", method, name]);
		}
	});
});

describe.concurrent("cancellation", () => {
	test.each(["2025-11-25", "2026-07-28"])(
		"ends a %s request without an answer",
		async (version) => {
			const closed = Promise.withResolvers<void>();
			using server = upstream((message, http) => {
				if (message.id !== "slow") return echo(message, http);
				http.signal.addEventListener("abort", () => closed.resolve());
				return never();
			});
			const modern = version === "2026-07-28";
			const _meta = { "io.modelcontextprotocol/protocolVersion": version };
			await using bridge = await start(server.url);
			bridge.send(request("slow", "tools/call", modern ? { _meta } : {}));
			await server.received(1);
			bridge.send(
				notification("cancelled", { requestId: "slow" }),
				notification("cancelled", { requestId: "unknown" }),
				notification("cancelled"),
				request("next"),
			);
			expect((await bridge.next()).id).toBe("next");
			await closed.promise;
			expect(await bridge.end()).toMatchObject({ lines: [], code: 0 });
			// Closing the stream says it all in 2026-07-28. Earlier servers are told.
			const told = server.seen.filter(
				({ message }) => message.id === undefined,
			);
			expect(told.map(({ message }) => message.params.requestId)).toEqual(
				modern ? [] : ["slow"],
			);
		},
	);
});

describe.concurrent("shutdown", () => {
	/** Closes stdin. The end of a subscription shows that the bridge noticed. */
	async function close(bridge: Awaited<ReturnType<typeof start>>) {
		bridge.child.stdin.end();
		expect(await bridge.next()).toMatchObject({
			id: "subscription",
			error: {
				code: -32603,
				message: expect.stringContaining("stdin was closed"),
			},
		});
	}
	const subscription = request("subscription", "subscriptions/listen");

	test("lets open requests finish when stdin closes, and exits 0", async () => {
		const closed = Promise.withResolvers<void>();
		using server = upstream(async (message) => {
			if (message.id === subscription.id) return never();
			await closed.promise;
			// Far more than a pipe holds, so an early exit would cut it off.
			return result(message, { text: "x".repeat(3_000_000) });
		});
		// The limit on the exit is not due here, however slowly this test reads.
		await using bridge = await start(server.url, dueOnSignal(2_000));
		bridge.send(request(1), subscription);
		await server.received(2);
		await close(bridge);
		closed.resolve();
		const { replies, code } = await bridge.exit();
		expect(replies).toHaveLength(1);
		expect(replies[0].result.text).toHaveLength(3_000_000);
		expect(code).toBe(0);
	});

	test("gives open requests up at their timeout, and exits 1", async () => {
		using server = upstream(never);
		await using bridge = await start(server.url, dueOnSignal(120_000));
		bridge.send(request(1), subscription);
		await server.received(2);
		await close(bridge);
		bridge.child.kill("SIGUSR2");
		const { replies, code } = await bridge.exit();
		expect(replies).toHaveLength(1);
		expect(replies[0]).toMatchObject({ id: 1, error: { code: -32603 } });
		expect(code).toBe(1);
	});

	test("ends a subscription, which has no timeout, when stdin closes", async () => {
		const changed = notification("tools/list_changed");
		const timeout = Promise.withResolvers<void>();
		using server = upstream(() =>
			sse(async (send) => {
				await timeout.promise;
				send(event(changed));
				await never();
			}),
		);
		await using bridge = await start(server.url, dueOnSignal(120_000));
		bridge.send(subscription);
		await server.received(1);
		// Any other request would fail now.
		bridge.child.kill("SIGUSR2");
		timeout.resolve();
		expect(await bridge.next()).toEqual(changed);
		await close(bridge);
		expect(await bridge.exit()).toMatchObject({ lines: [], code: 0 });
	});

	test.each([
		["SIGTERM", 143],
		["SIGINT", 130],
		["SIGHUP", 129],
	] as const)(
		"fails open requests on %s, and exits %d",
		async (signal, status) => {
			using server = upstream(never);
			await using bridge = await start(server.url);
			bridge.send(request(1));
			await server.received(1);
			bridge.child.kill(signal);
			const { replies, code } = await bridge.exit();
			expect(replies).toHaveLength(1);
			expect(replies[0].error.message).toContain(`stopped by ${signal}`);
			expect(code).toBe(status);
		},
	);

	test("exits 1 without a stack trace when its output is closed", async () => {
		using server = upstream(echo);
		await using bridge = await start(server.url);
		await bridge.child.stdout.cancel();
		bridge.send(request(1));
		const { code, stderr } = await bridge.exit();
		expect(code).toBe(1);
		expect(stderr).not.toContain("EPIPE");
	});

	test("exits 1 when its output is never read", async () => {
		using server = upstream((message) =>
			result(message, { text: "x".repeat(3_000_000) }),
		);
		await using bridge = await start(server.url, dueOnSignal(2_000));
		bridge.send(request(1));
		await server.received(1);
		bridge.child.kill("SIGUSR2");
		bridge.child.stdin.end();
		expect(await bridge.child.exited).toBe(1);
	});
});

describe.concurrent("SEAL_MCP_URL", () => {
	test.each([
		"http://example.com/mcp",
		"http://localhost.example.com/mcp",
		"https://user:SECRET@example.com/mcp",
		"not a URL",
	])("may not be %s", async (url) => {
		const { lines, stderr, code } = await run(url, [request(1)]);
		expect({ lines, code }).toEqual({ lines: [], code: 1 });
		expect(stderr).toContain("SEAL_MCP_URL must be an https:// URL");
		expect(stderr).not.toContain("SECRET");
	});

	test.each(["localhost", "[::1]"])("may be plain HTTP on %s", async (host) => {
		// Nothing listens there, so an error shows that the bridge tried it.
		const { replies } = await run(`http://${host}:9/mcp`, [request(1)]);
		expect(replies).toHaveLength(1);
		expect(replies[0]).toMatchObject({ id: 1, error: { code: -32603 } });
	});
});

test("server.json is a valid registry manifest for the hosted endpoint", () => {
	const manifest = JSON.parse(
		readFileSync(new URL("../server.json", import.meta.url), "utf8"),
	);
	expect(manifest.name).toBe("io.github.opvia/seal-gxp");
	for (const text of [manifest.title, manifest.description]) {
		expect(text.length).toBeGreaterThan(0);
		expect(text.length).toBeLessThanOrEqual(100);
	}
	expect(manifest.remotes[0]).toEqual({
		type: "streamable-http",
		url: "https://seal.run/api/mcp",
	});
});
