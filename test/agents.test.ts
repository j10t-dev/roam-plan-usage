// The numbers' whole way to an agent: from the folder through the server to the prompt of its next request.

import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import {
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText } from "@earendil-works/pi-roam/v1/worker";
import { AgentPlans } from "../contract.ts";

const PLUGIN = fileURLToPath(new URL("../", import.meta.url));
/** The plugin taking every model for one of Claude's plan: no test can sign in to a company. Roam loads no plugin from inside another. */
const TAKES_ALL_FOR_CLAUDE = fileURLToPath(new URL("../../takes-all-for-claude/", import.meta.url));

describe("a plan that runs short", () => {
	let folder: string;
	let server: TestServer;
	let harness: TestHarness;
	before(async () => {
		folder = await mkdtemp(join(tmpdir(), "plan-usage-"));
		process.env.PLAN_USAGE_FOLDER = folder;
		const now = Math.floor(Date.now() / 1000);
		const five_hour = { utilization: 93, resets_at: new Date((now + 3600) * 1000).toISOString() };
		await writeFile(join(folder, "claude.json"), JSON.stringify({ readAt: now, answer: { five_hour } }));
		server = await testServer({ plugins: [PLUGIN, TEST_MODEL_PROVIDER] }, context);
		harness = await testHarness(server, { plugins: [PLUGIN] }, context);
	});
	after(async () => {
		await harness?.close(context);
		await server?.close(context);
		await rm(folder, { recursive: true, force: true });
	});

	it("GIVEN 93% in the folder WHEN a session's process asks THEN it gets the limit as over 90%, and a person's page gets nothing", async () => {
		const session = await server.client({ kind: "worker", session: harness.session }, context);
		await session.root(async (ctx) => {
			const plans = await ctx.get(AgentPlans, {});
			await until(plans.short, ({ limits }) => limits.length === 1, within("the limit", ctx));
			assert.deepEqual(
				plans.short.value.limits.map(({ plan, hours, level }) => [plan, hours, level]),
				[["claude", 5, "90"]],
			);
		}, context);
		const page = await server.client(await owner(server, context), context);
		await assert.rejects(
			page.root((ctx) => ctx.get(AgentPlans, {}), context),
			/for sessions' agents only/,
		);
	});

	it("GIVEN an agent on a model that is no part of that plan WHEN it is asked something THEN its prompt says nothing of it", async () => {
		harness.respond([fauxAssistantMessage([fauxText("Hello.")])]);
		await harness.ask("Hello?", context);
		assert.equal(harness.sections().get("plan"), undefined);
	});
});

describe("an agent on a plan that runs short", () => {
	it("GIVEN 93% WHEN it is asked something THEN its prompt says which limit, and until when", async () => {
		await cp(PLUGIN, TAKES_ALL_FOR_CLAUDE, { recursive: true });
		const warning = join(TAKES_ALL_FOR_CLAUDE, "warning.ts");
		const code = await readFile(warning, "utf8");
		const patched = code.replace("plans.find(({ provider }) => provider === model.provider)?.plan", '"claude"');
		assert.notEqual(patched, code);
		await writeFile(warning, patched);
		const folder = await mkdtemp(join(tmpdir(), "plan-usage-"));
		process.env.PLAN_USAGE_FOLDER = folder;
		const now = Math.floor(Date.now() / 1000);
		const five_hour = { utilization: 93, resets_at: new Date((now + 3600) * 1000).toISOString() };
		await writeFile(join(folder, "claude.json"), JSON.stringify({ readAt: now, answer: { five_hour } }));
		const server = await testServer({ plugins: [TAKES_ALL_FOR_CLAUDE, TEST_MODEL_PROVIDER] }, context);
		// The server reads the folder before it first answers, so the line is there with the first request.
		try {
			const harness = await testHarness(server, { plugins: [TAKES_ALL_FOR_CLAUDE] }, context);
			try {
				await harness.ask("Hello?", context);
				assert.match(
					harness.sections().get("plan") ?? "",
					/Claude's five-hour limit is over 90% used and starts again at/,
				);
			} finally {
				await harness.close(context);
			}
		} finally {
			await server.close(context);
			await rm(folder, { recursive: true, force: true });
		}
	});
});
