/**
 * Rewrites seal-gxp.json from the live server. Run `bun contracts/refresh.mjs`, then
 * review the diff. The file is written only once every list has arrived in full, so a
 * failed run leaves the last good contract in place.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ENDPOINT = "https://seal.run/api/mcp";
/** Each published list and the key that identifies its items. */
export const LISTS = { prompts: "name", resources: "uri", tools: "name" };

/** Reads every page of `<field>/list`. */
export async function listAll(request, field) {
	const items = [];
	const cursors = new Set();
	let cursor;
	do {
		if (cursors.has(cursor)) {
			throw new Error(`${field}/list repeated cursor ${cursor}`);
		}
		cursors.add(cursor);
		const page = await request(`${field}/list`, cursor ? { cursor } : {});
		items.push(...page[field]);
		cursor = page.nextCursor || undefined;
	} while (cursor);
	return items;
}

const sortKeys = (value) => {
	if (Array.isArray(value)) return value.map(sortKeys);
	if (value === null || typeof value !== "object") return value;
	return Object.fromEntries(
		Object.keys(value)
			.sort()
			.map((key) => [key, sortKeys(value[key])]),
	);
};

/** Sorts lists and keys, so the diff shows changes to the contract and not to its order. */
export function serialise(contract) {
	const sorted = { ...contract };
	for (const [field, key] of Object.entries(LISTS)) {
		sorted[field] = [...contract[field]].sort((a, b) =>
			a[key] < b[key] ? -1 : 1,
		);
	}
	return `${JSON.stringify(sortKeys(sorted), null, "\t")}\n`;
}

function connect(endpoint) {
	const headers = {
		"Content-Type": "application/json",
		Accept: "application/json, text/event-stream",
	};
	const post = async (message) => {
		const response = await fetch(endpoint, {
			method: "POST",
			headers,
			body: JSON.stringify({ jsonrpc: "2.0", ...message }),
			signal: AbortSignal.timeout(30_000),
		});
		if (!response.ok) {
			throw new Error(`${message.method}: HTTP ${response.status}`);
		}
		return response;
	};
	let id = 0;
	return {
		headers,
		notify: (method) => post({ method }),
		request: async (method, params) => {
			const response = await post({ id: ++id, method, params });
			const { error, result } = await response.json();
			if (error) throw new Error(`${method}: ${error.code} ${error.message}`);
			return result;
		},
	};
}

async function readContract(endpoint) {
	const { headers, notify, request } = connect(endpoint);
	const { capabilities, instructions, protocolVersion, serverInfo } =
		await request("initialize", {
			protocolVersion: "2025-06-18",
			capabilities: {},
			clientInfo: { name: "contract-refresh", version: "1.0.0" },
		});
	headers["MCP-Protocol-Version"] = protocolVersion;
	await notify("notifications/initialized");

	const contract = { capabilities, instructions, serverInfo };
	for (const field of Object.keys(LISTS)) {
		contract[field] = await listAll(request, field);
	}
	return contract;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const contract = await readContract(ENDPOINT);
	writeFileSync(new URL("seal-gxp.json", import.meta.url), serialise(contract));
	console.log(
		Object.keys(LISTS)
			.map((field) => `${contract[field].length} ${field}`)
			.join(", "),
	);
}
