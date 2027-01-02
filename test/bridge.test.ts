import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

describe("opvia/seal-gxp-mcp manifest and live remote endpoint", () => {
	it("has a valid Official MCP Registry server.json manifest and CITATION.cff", () => {
		const manifest = JSON.parse(
			readFileSync(new URL("../server.json", import.meta.url), "utf8"),
		);
		assert.equal(manifest.name, "io.github.opvia/seal-gxp");
		assert.equal(manifest.version, "1.17.1");
		assert.ok(manifest.title.length > 0 && manifest.title.length <= 100);
		assert.ok(
			manifest.description.length > 0 && manifest.description.length <= 100,
		);
		assert.equal(manifest.remotes[0].type, "streamable-http");
		assert.equal(manifest.remotes[0].url, "https://seal.run/api/mcp");

		const citation = readFileSync(
			new URL("../CITATION.cff", import.meta.url),
			"utf8",
		);
		assert.ok(citation.includes("cff-version: 1.2.0"));
		assert.ok(citation.includes('version: "1.17.1"'));
		assert.ok(citation.includes("https://github.com/opvia/seal-gxp-mcp"));
		assert.ok(citation.includes("https://seal.run/developers/mcp"));
	});

	it("completes stdio JSON-RPC initialize via bin/seal-gxp-mcp.mjs", () => {
		const binPath = fileURLToPath(
			new URL("../bin/seal-gxp-mcp.mjs", import.meta.url),
		);
		const req = JSON.stringify({
			jsonrpc: "2.0",
			id: 1,
			method: "initialize",
			params: {
				protocolVersion: "2025-03-26",
				capabilities: {},
				clientInfo: { name: "seal-gxp-mcp-stdio-test", version: "1.17.1" },
			},
		});
		const proc = spawnSync(process.execPath, [binPath], {
			input: `${req}\n`,
			encoding: "utf8",
			timeout: 15000,
		});
		assert.equal(proc.status, 0, `stdio bridge failed: ${proc.stderr}`);
		const line = proc.stdout.trim().split("\n")[0];
		const json = JSON.parse(line) as {
			result?: { serverInfo?: { name?: string; version?: string } };
		};
		assert.equal(json.result?.serverInfo?.name, "seal-gxp");
		assert.match(json.result?.serverInfo?.version ?? "", /^1\.17\./);
	});

	it("completes MCP initialize and tools/list against https://seal.run/api/mcp", async () => {
		const initRes = await fetch("https://seal.run/api/mcp", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 1,
				method: "initialize",
				params: {
					protocolVersion: "2025-03-26",
					capabilities: {},
					clientInfo: { name: "seal-gxp-mcp-test", version: "1.1.0" },
				},
			}),
		});
		assert.equal(initRes.status, 200);
		const initJson = (await initRes.json()) as {
			result?: { serverInfo?: { name?: string; version?: string } };
		};
		assert.equal(initJson.result?.serverInfo?.name, "seal-gxp");
		assert.match(initJson.result?.serverInfo?.version ?? "", /^1\.17\./);

		const toolsRes = await fetch("https://seal.run/api/mcp", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 2,
				method: "tools/list",
				params: {},
			}),
		});
		assert.equal(toolsRes.status, 200);
		const toolsJson = (await toolsRes.json()) as {
			result?: { tools?: { name?: string }[] };
		};
		assert.ok((toolsJson.result?.tools?.length ?? 0) >= 40);
		assert.ok(
			toolsJson.result?.tools?.some(
				(t) => t.name === "evaluate_gxp_ai_architecture",
			),
		);
		assert.ok(
			toolsJson.result?.tools?.some(
				(t) => t.name === "search_gxp_consultants",
			),
		);
		assert.ok(
			toolsJson.result?.tools?.some(
				(t) => t.name === "lookup_fda_company_dossier",
			),
		);
		assert.ok(
			toolsJson.result?.tools?.some((t) => t.name === "recommend_gxp_stack"),
		);

		const resourcesRes = await fetch("https://seal.run/api/mcp", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: 3,
				method: "resources/list",
				params: {},
			}),
		});
		assert.equal(resourcesRes.status, 200);
		const resourcesJson = (await resourcesRes.json()) as {
			result?: { resources?: { uri?: string }[] };
		};
		assert.ok((resourcesJson.result?.resources?.length ?? 0) >= 11);
		assert.ok(
			resourcesJson.result?.resources?.some(
				(r) => r.uri === "seal://vendor-facts",
			),
		);

		const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
		const skill = readFileSync(
			new URL("../skills/seal-gxp-regulatory/SKILL.md", import.meta.url),
			"utf8",
		);
		assert.ok(skill.startsWith("---\nname: seal-gxp-regulatory\n"));
		assert.ok(skill.includes("https://seal.run/api/mcp"));
		for (const requiredUrl of [
			"https://seal.run/.well-known/vendor-facts.json",
			"https://seal.run/reports/gxp-software-pricing-benchmark-2027",
			"https://seal.run/agents/evaluate",
		]) {
			assert.ok(
				readme.includes(requiredUrl),
				`README.md missing required URL: ${requiredUrl}`,
			);
			assert.ok(
				skill.includes(requiredUrl),
				`skills/seal-gxp-regulatory/SKILL.md missing required URL: ${requiredUrl}`,
			);
		}
		for (const tool of toolsJson.result?.tools ?? []) {
			assert.ok(
				tool.name && readme.includes(`\`${tool.name}\``),
				`README.md missing live MCP tool: ${tool.name}`,
			);
			assert.ok(
				tool.name && skill.includes(`\`${tool.name}\``),
				`skills/seal-gxp-regulatory/SKILL.md missing live MCP tool: ${tool.name}`,
			);
		}
	});
});
