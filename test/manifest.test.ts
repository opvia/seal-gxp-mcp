/**
 * Offline checks on what this repository publishes about itself. A value that is
 * stated in several files is the same in all of them, a release waits for its
 * checks, and the package works once it is installed.
 */
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $, Glob, TOML, YAML } from "bun";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const files = [...new Glob("*.{cff,json,md,yaml}").scanSync(root)].map(
	(name) => [name, read(name)] as const,
);
const readme = read("README.md");
const pkg = JSON.parse(read("package.json"));
const server = JSON.parse(read("server.json"));
const citation = YAML.parse(read("CITATION.cff")) as Record<string, string>;

/** Each place in the files above that matches, as its file and what it says. */
const stated = (pattern: RegExp) =>
	files.flatMap(([name, text]) =>
		[...text.matchAll(pattern)].map(([, value]) => [name, value]),
	);

test("every file and the release tag state the version in server.json", () => {
	const versions = [
		["package.json", pkg.version],
		["CITATION.cff", citation.version],
		...stated(/\bv(\d+\.\d+\.\d+)\b/g),
	];
	// GitHub sets these. The publish workflow runs this file on the tag.
	if (process.env.GITHUB_REF_TYPE === "tag") {
		versions.push(["tag", process.env.GITHUB_REF_NAME?.replace(/^v/, "")]);
	}
	expect(versions.filter(([, version]) => version !== server.version)).toEqual(
		[],
	);
});

test("every file states the name, repository and website in server.json", () => {
	const names = stated(/\b(io\.github\.[\w-]+\/[\w-]+)/g);
	expect(names.filter(([, name]) => name !== server.name)).toEqual([]);
	expect(pkg.mcpName).toBe(server.name);
	expect(pkg.repository.url).toBe(`${server.repository.url}.git`);
	expect(citation["repository-code"]).toBe(server.repository.url);
	expect(pkg.homepage).toBe(server.websiteUrl);
	expect(citation.url).toBe(server.websiteUrl);
});

test("the bridge and every setup snippet use the endpoint in server.json", () => {
	const [{ url }] = server.remotes;
	// The release check asks this one address for its version, over this transport.
	expect(server.remotes).toEqual([{ type: "streamable-http", url }]);
	expect(read("bin/seal-gxp-mcp.mjs")).toContain(`"${url}"`);

	const snippets = [...readme.matchAll(/^```(\w+)\n([^]*?)^```/gm)];
	const urls = snippets.flatMap(([, language, code]) => {
		if (language === "json") JSON.parse(code);
		if (language === "toml") TOML.parse(code);
		return code.match(/https?:\/\/[^\s"]+/g) ?? [];
	});
	expect([...new Set(urls)]).toEqual([url]);
});

test("every tool count is the number of tools that the README lists", () => {
	const tools = new Set(readme.match(/^\| `\w+` \|/gm));
	expect(tools.size).toBeGreaterThan(0);
	const counts = stated(/\b(\d+) (?:[\w/]+ )?tools\b/g);
	expect(counts.filter(([, count]) => Number(count) !== tools.size)).toEqual(
		[],
	);
});

test("server.json is within the registry's length limits", () => {
	expect(server.title.length).toBeLessThanOrEqual(100);
	expect(server.description.length).toBeLessThanOrEqual(100);
});

test("only a job that waits for the checks can get an identity token", () => {
	const { permissions, jobs } = YAML.parse(
		read(".github/workflows/publish-mcp-registry.yml"),
	) as { permissions: object; jobs: Record<string, any> };
	expect(permissions).toEqual({});
	const trusted = Object.values(jobs).filter(
		(job) => job.permissions?.["id-token"],
	);
	expect(trusted.map(({ needs }) => needs)).toEqual([["test", "verify"]]);
});

test("the package runs once it is installed", async () => {
	const dir = mkdtempSync(join(tmpdir(), "seal-gxp-mcp-"));
	const upstream = Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		fetch: async (request) => {
			const { id } = await request.json();
			return Response.json({ jsonrpc: "2.0", id, result: {} });
		},
	});
	try {
		await $`bun pm pack --destination ${dir}`.cwd(root).quiet();
		await $`bun add ./${pkg.name.replace("@", "").replace("/", "-")}-${pkg.version}.tgz`
			.cwd(dir)
			.quiet();
		const [command] = Object.keys(pkg.bin);
		const program = realpathSync(join(dir, "node_modules/.bin", command));
		// CI sets BRIDGE_RUNTIME, to run the bridge on Node.js instead of Bun.
		const runtime = process.env.BRIDGE_RUNTIME ?? process.execPath;
		const bridge = Bun.spawn([runtime, program], {
			env: { ...process.env, SEAL_MCP_URL: upstream.url.href },
			stdin: new Blob(['{"jsonrpc":"2.0","id":1,"method":"ping"}\n']),
			stdout: "pipe",
		});
		expect(await new Response(bridge.stdout).json()).toEqual({
			jsonrpc: "2.0",
			id: 1,
			result: {},
		});
	} finally {
		await upstream.stop(true);
		rmSync(dir, { recursive: true, force: true });
	}
});
