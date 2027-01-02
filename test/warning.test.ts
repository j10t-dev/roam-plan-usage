// What an agent is told when the plan it runs on is nearly used up, and when it is told nothing.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { epochOf } from "@earendil-works/pi-roam/v1";
import type { Limit, Readings, ShortPlans } from "../contract.ts";
import { planOf, shortLimits, warningFor } from "../warning.ts";

const NOW = Date.parse("2027-01-02T03:00:00Z");
const HOUR = 3_600_000;
const limit = (percent: number, over: Partial<Limit> = {}): Limit => ({
	hours: 5,
	models: null,
	percent,
	resetsAt: epochOf(NOW + 2 * HOUR),
	...over,
});
const claude = (fiveHours: Limit | null, others: readonly Limit[] = [], at = NOW): Readings => ({
	claude: { at: epochOf(at), fiveHours, others: [...others] },
	chatgpt: null,
	google: null,
});
const FABLE = { provider: "p1", modelId: "claude-fable-5-2" };
const told = (readings: Readings, model = FABLE, now = NOW): string | undefined => {
	const short: ShortPlans = { plans: [{ provider: "p1", plan: "claude" }], limits: shortLimits(readings) };
	return warningFor(short, model, now);
};

describe("an agent on a plan whose five hours are nearly used up", () => {
	it("GIVEN 90% WHEN it asks its model THEN it hears which limit, when it starts again, and to leave its work so that it can go on", () => {
		const text = told(claude(limit(90)));
		assert.match(text!, /Claude's five-hour limit is over 90% used and starts again at 05:00 UTC/);
		assert.match(text!, /leave your work so that it can go on/);
	});
	it("GIVEN 91% and then 96% WHEN it asks again THEN the words are the same, as each change of them costs", () => {
		assert.equal(told(claude(limit(91))), told(claude(limit(96), [], NOW + 60_000)));
	});
	it("GIVEN 97% WHEN it asks THEN it hears that it is almost gone", () => {
		assert.match(told(claude(limit(97)))!, /almost all used/);
	});
	for (const [name, readings, model] of [
		["89%", claude(limit(89)), FABLE],
		["a limit that has started again since", claude(limit(95, { resetsAt: epochOf(NOW - 1) })), FABLE],
		["a reading older than an hour", claude(limit(95), [], NOW - HOUR - 1), FABLE],
		["another company's model", claude(limit(95)), { provider: "p2", modelId: "gpt-6.3-astra" }],
		["a limit of other models", claude(null, [limit(95, { hours: 168, models: "Opus" })]), FABLE],
		["no reading", { claude: null, chatgpt: null, google: null }, FABLE],
	] as const) {
		it(`GIVEN ${name} WHEN it asks its model THEN it is told nothing`, () => {
			assert.equal(told(readings, model), undefined);
		});
	}
});

describe("an agent on a plan whose week is nearly used up", () => {
	const week = limit(92, { hours: 168, resetsAt: epochOf(Date.parse("2027-01-06T06:00:00Z")) });
	it("GIVEN 92% of the week WHEN it asks THEN it is to tell the person once and go on", () => {
		const text = told(claude(limit(20), [week]));
		assert.match(
			text!,
			/Claude's weekly limit is over 90% used and starts again on Wednesday 6 January at 06:00 UTC/,
		);
		assert.match(text!, /Tell the person once/);
		assert.doesNotMatch(text!, /start nothing big/);
	});
	it("GIVEN a week for its own model alone WHEN it asks THEN the limit's model is named", () => {
		const text = told(claude(null, [{ ...week, models: "Fable" }]));
		assert.match(text!, /Claude's weekly limit for Fable is over 90% used/);
	});
	it("GIVEN both WHEN it asks THEN it hears of both", () => {
		const text = told(claude(limit(93), [week]))!;
		assert.ok(text.includes("five-hour") && text.includes("weekly"));
	});
});

describe("which plan a sign-in is to", () => {
	for (const [providerType, method, plan] of [
		["anthropic", "oauth", "claude"],
		["openai", "oauth", "chatgpt"],
		["openai-codex", "oauth", "chatgpt"],
		["anthropic", "api_key", undefined],
		["google", "oauth", undefined],
	] as const) {
		it(`GIVEN ${providerType} by ${method} WHEN asked THEN ${plan ?? "none"}`, () => {
			assert.equal(planOf({ providerType, method }), plan);
		});
	}
});
