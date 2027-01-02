#!/usr/bin/env node
/**
 * Zero-dependency stdio-to-Streamable-HTTP MCP bridge for Seal GxP
 * By Seal, the AI-native GxP platform (https://seal.run)
 * Remote endpoint: https://seal.run/api/mcp (zero auth required)
 *
 * Clients that natively support Streamable HTTP (Claude Code, Cursor, VS Code,
 * ChatGPT, Claude.ai) can connect directly to https://seal.run/api/mcp without
 * running this local bridge.
 */

import { createInterface } from "node:readline";

const ENDPOINT = process.env.SEAL_MCP_URL || "https://seal.run/api/mcp";
const USER_AGENT = "seal-gxp-mcp-stdio/1.17.1 (+https://seal.run/developers/mcp)";

const rl = createInterface({
	input: process.stdin,
	crlfDelay: Number.POSITIVE_INFINITY,
});

async function handleLine(raw) {
	const line = raw.trim();
	if (!line) return;

	let msg;
	try {
		msg = JSON.parse(line);
	} catch {
		process.stdout.write(
			`${JSON.stringify({
				jsonrpc: "2.0",
				id: null,
				error: { code: -32700, message: "Parse error" },
			})}\n`,
		);
		return;
	}

	const isNotification = msg && typeof msg === "object" && !("id" in msg);

	try {
		const res = await fetch(ENDPOINT, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				"User-Agent": USER_AGENT,
			},
			body: JSON.stringify(msg),
		});

		if (isNotification || res.status === 202 || res.status === 204) {
			return;
		}

		const text = await res.text();
		if (!text.trim()) return;

		// Handle either direct JSON or SSE data frames cleanly
		const contentType = res.headers.get("content-type") || "";
		if (contentType.includes("text/event-stream")) {
			for (const chunk of text.split("\n")) {
				if (chunk.startsWith("data:")) {
					const payload = chunk.slice(5).trim();
					if (payload) process.stdout.write(`${payload}\n`);
				}
			}
			return;
		}

		process.stdout.write(`${text.trim()}\n`);
	} catch (err) {
		if (isNotification) return;
		process.stdout.write(
			`${JSON.stringify({
				jsonrpc: "2.0",
				id: msg.id ?? null,
				error: {
					code: -32603,
					message: err instanceof Error ? err.message : "Upstream MCP error",
				},
			})}\n`,
		);
	}
}

let queue = Promise.resolve();
rl.on("line", (line) => {
	queue = queue.then(() => handleLine(line));
});
