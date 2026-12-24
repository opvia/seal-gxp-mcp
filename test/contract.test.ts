/** Offline checks on the committed contract. `bun contracts/refresh.mjs` updates it. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { LISTS, listAll, serialise } from "../contracts/refresh.mjs";

type Property = {
	type: string;
	description?: string;
	enum?: unknown[];
	minimum?: number;
	maximum?: number;
	items?: Property;
};
type Tool = {
	name: string;
	title?: string;
	description?: string;
	annotations?: Record<string, boolean>;
	inputSchema: {
		type: string;
		properties?: Record<string, Property>;
		required?: string[];
	};
	_meta?: { ui?: { resourceUri?: string } };
};

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), "utf8");
const snapshot = read("../contracts/seal-gxp.json");
const contract = JSON.parse(snapshot);
const tools: Tool[] = contract.tools;

/**
 * These state their range only in the description, so a client cannot catch a bad value
 * before the call. Remove each one when the server publishes its bounds.
 */
const RANGE_ONLY_IN_PROSE = `
	compare_gxp_software.limit
	estimate_validation_cost.consultantHourlyRate
	estimate_validation_cost.consultantSharePct
	estimate_validation_cost.internalHourlyRate
	estimate_validation_cost.releasesPerYear
	estimate_validation_cost.siteCount
	estimate_validation_cost.workflowCount
	get_seal_customer_evidence.limit
	lookup_fda_device_classification.limit
	lookup_gxp_regulation_clause.limit
	search_eu_uk_gmp_inspections.limit
	search_fda_483_citations.limit
	search_fda_503b_facilities.limit
	search_fda_510k_clearances.limit
	search_fda_crls.limit
	search_fda_dmfs.limit
	search_fda_drug_shortages.limit
	search_fda_establishments.limit
	search_fda_guidance_documents.limit
	search_fda_maude_events.limit
	search_fda_orange_book.cliffYear
	search_fda_orange_book.limit
	search_fda_pma_approvals.limit
	search_fda_purple_book.limit
	search_fda_warning_letters.limit
	search_gxp_blueprints_and_neil_jobs.limit
	search_gxp_consultants.limit
	search_gxp_glossary.limit
	search_gxp_guidance.limit
	search_gxp_templates.limit
	search_lab_instruments.limit
`
	.trim()
	.split(/\s+/)
	.map((argument) => `${argument}: range differs from its description`);

const JSON_TYPES: Record<string, (value: unknown) => boolean> = {
	array: Array.isArray,
	boolean: (value) => typeof value === "boolean",
	integer: Number.isInteger,
	number: Number.isFinite,
	string: (value) => typeof value === "string",
};

/** Lists what would mislead a client or model about one tool. */
function lint(tool: Tool): string[] {
	const { annotations = {}, inputSchema, name } = tool;
	const { properties = {}, required = [], type } = inputSchema;
	const card = tool._meta?.ui?.resourceUri;
	const cards = contract.resources.map(({ uri }: { uri: string }) => uri);
	// The characters and length that both the MCP specification and the Claude API accept.
	const checks: [string, unknown][] = [
		["name", /^[\w-]{1,128}$/.test(name)],
		["title", tool.title?.trim()],
		["description", tool.description?.trim()],
		["schema type", type === "object"],
		["read-only hint", annotations.readOnlyHint === true],
		["destructive hint", annotations.destructiveHint === false],
		["open-world hint", typeof annotations.openWorldHint === "boolean"],
		["interface card", card === undefined || cards.includes(card)],
		["required arguments", required.every((key) => key in properties)],
	];
	for (const [key, property] of Object.entries(properties)) {
		const { description = "", items, maximum, minimum } = property;
		const accepts = JSON_TYPES[property.type];
		const options = property.enum;
		const range = description
			.match(/\((\d+) to (\d+)\b/)
			?.slice(1)
			.map(Number);
		checks.push(
			[`${key}: type`, accepts && (property.type !== "array" || items?.type)],
			[`${key}: description`, description.trim()],
			[
				`${key}: enum`,
				options === undefined ||
					(options.length > 0 &&
						options.every((option) => accepts?.(option)) &&
						new Set(options).size === options.length),
			],
			[
				`${key}: range differs from its description`,
				!["integer", "number"].includes(property.type) ||
					range === undefined ||
					(range[0] === minimum && range[1] === maximum),
			],
		);
	}
	return checks
		.filter(([, ok]) => !ok)
		.map(([problem]) =>
			problem.includes(": ") ? `${name}.${problem}` : `${name}: ${problem}`,
		);
}

/** Lists why a tool would not receive these arguments as written. */
function mismatches(tool: Tool, args: Record<string, unknown>): string[] {
	const { properties = {}, required = [] } = tool.inputSchema;
	const missing = required.filter((key) => !(key in args));
	const wrong = Object.entries(args).filter(([key, value]) => {
		const property = properties[key];
		return !(
			property &&
			JSON_TYPES[property.type](value) &&
			(property.enum?.includes(value) ?? true)
		);
	});
	return [...missing, ...wrong.map(([key]) => key)].map(
		(key) => `${tool.name}.${key}`,
	);
}

describe("public tool contract", () => {
	it("is exactly what refresh.mjs writes, with unique names", () => {
		assert.equal(snapshot, serialise(contract));
		for (const [field, key] of Object.entries(LISTS)) {
			const names = contract[field].map(
				(item: Record<string, string>) => item[key],
			);
			assert.ok(names.length > 0, `no ${field}`);
			assert.deepEqual(names, [...new Set(names)]);
		}
	});

	it("describes every tool and argument, apart from the known gaps", () => {
		assert.deepEqual(tools.flatMap(lint), RANGE_ONLY_IN_PROSE);
	});

	it("matches the tools and example calls in the README", () => {
		const readme = read("../README.md");
		const undocumented = tools.filter(
			({ name }) => !readme.includes(`\`${name}\``),
		);
		assert.deepEqual(undocumented, []);

		const known = [...tools, ...contract.prompts].map(({ name }) => name);
		const named = [...readme.matchAll(/`([a-z0-9]+(?:_[a-z0-9]+)+)`/g)];
		assert.deepEqual(
			named.map(([, name]) => name).filter((name) => !known.includes(name)),
			[],
		);

		const examples = readme.split("\n").flatMap((row) => {
			const tool = tools.find(({ name }) => row.startsWith(`| \`${name}\` |`));
			const calls = [...row.matchAll(/`(\{.*?\})`/g)];
			return tool ? calls.map(([, json]) => ({ tool, json })) : [];
		});
		assert.ok(examples.length > 0, "found no example calls in the README");
		assert.deepEqual(
			examples.flatMap(({ tool, json }) => mismatches(tool, JSON.parse(json))),
			[],
		);
	});
});

describe("contract lint", () => {
	const sound: Tool = {
		name: "find_part",
		title: "Find a part",
		description: "Finds a part.",
		annotations: {
			readOnlyHint: true,
			destructiveHint: false,
			openWorldHint: false,
		},
		inputSchema: {
			type: "object",
			properties: {
				kind: { type: "string", description: "Kind", enum: ["a", "b"] },
				limit: {
					type: "integer",
					description: "Rows (1 to 5)",
					minimum: 1,
					maximum: 5,
				},
			},
			required: ["kind"],
		},
	};
	const withArgument = (name: string, property: Partial<Property>) => ({
		...sound,
		inputSchema: {
			...sound.inputSchema,
			properties: {
				...sound.inputSchema.properties,
				[name]: { ...sound.inputSchema.properties[name], ...property },
			},
		},
	});

	it("reports each kind of defect", () => {
		assert.deepEqual(lint(sound), []);
		const defects: [Tool, string][] = [
			[{ ...sound, name: "find part" }, "find part: name"],
			[{ ...sound, title: " " }, "find_part: title"],
			[{ ...sound, description: undefined }, "find_part: description"],
			[
				{
					...sound,
					annotations: { ...sound.annotations, readOnlyHint: false },
				},
				"find_part: read-only hint",
			],
			[
				{ ...sound, _meta: { ui: { resourceUri: "ui://seal/gone.html" } } },
				"find_part: interface card",
			],
			[
				{ ...sound, inputSchema: { ...sound.inputSchema, required: ["size"] } },
				"find_part: required arguments",
			],
			[
				withArgument("kind", { type: "text", enum: undefined }),
				"find_part.kind: type",
			],
			[
				withArgument("kind", { type: "array", enum: undefined }),
				"find_part.kind: type",
			],
			[
				withArgument("kind", { description: "" }),
				"find_part.kind: description",
			],
			[withArgument("kind", { enum: ["a", "a"] }), "find_part.kind: enum"],
			[withArgument("kind", { enum: ["a", 1] }), "find_part.kind: enum"],
			[
				withArgument("limit", { maximum: 50 }),
				"find_part.limit: range differs from its description",
			],
		];
		for (const [tool, problem] of defects)
			assert.deepEqual(lint(tool), [problem]);
	});

	it("reports arguments a tool would not receive as written", () => {
		assert.deepEqual(mismatches(sound, { kind: "a", limit: 3 }), []);
		assert.deepEqual(mismatches(sound, { type: "a" }), [
			"find_part.kind",
			"find_part.type",
		]);
		assert.deepEqual(mismatches(sound, { kind: "A", limit: "3" }), [
			"find_part.kind",
			"find_part.limit",
		]);
	});
});

describe("contract refresh", () => {
	const pages =
		(...replies: object[]) =>
		async (method: string, { cursor }: { cursor?: string }) => {
			assert.equal(method, "tools/list");
			return replies[Number(cursor ?? 0)];
		};

	it("reads every page", async () => {
		const request = pages({ tools: ["a"], nextCursor: "1" }, { tools: ["b"] });
		assert.deepEqual(await listAll(request, "tools"), ["a", "b"]);
	});

	it("fails instead of looping when a cursor repeats", async () => {
		const request = pages(
			{ tools: ["a"], nextCursor: "1" },
			{ tools: ["a"], nextCursor: "1" },
		);
		await assert.rejects(listAll(request, "tools"), /repeated cursor 1/);
	});

	it("ignores the order the server replies in", () => {
		const item = (name: string) => ({ name, uri: name });
		const lists = (names: string[]) => ({
			prompts: names.map(item),
			resources: names.map(item),
			tools: names.map(item),
		});
		assert.equal(serialise(lists(["b", "a"])), serialise(lists(["a", "b"])));
	});
});
