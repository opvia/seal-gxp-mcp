import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("opvia/seal-gxp-mcp manifest and live remote endpoint", () => {
	it("has a valid Official MCP Registry server.json manifest", () => {
		const manifest = JSON.parse(
			readFileSync(new URL("../server.json", import.meta.url), "utf8"),
		);
		assert.equal(manifest.name, "io.github.opvia/seal-gxp");
		assert.ok(manifest.title.length > 0 && manifest.title.length <= 100);
		assert.ok(
			manifest.description.length > 0 && manifest.description.length <= 100,
		);
		assert.equal(manifest.remotes[0].type, "streamable-http");
		assert.equal(manifest.remotes[0].url, "https://seal.run/api/mcp");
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
		assert.equal(initJson.result?.serverInfo?.version, "1.16.0");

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
		assert.ok((toolsJson.result?.tools?.length ?? 0) >= 39);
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

		const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
		const skill = readFileSync(
			new URL("../skills/seal-gxp-regulatory/SKILL.md", import.meta.url),
			"utf8",
		);
		assert.ok(skill.startsWith("---\nname: seal-gxp-regulatory\n"));
		assert.ok(skill.includes("https://seal.run/api/mcp"));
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
