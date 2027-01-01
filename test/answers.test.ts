import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { epochOf } from "@earendil-works/pi-roam/v1";
import { chatGptReading, claudeReading, googleReading, keptChatGpt, keptClaude } from "../answers.ts";

const AT = epochOf(Date.parse("2027-01-01T15:00:00Z"));
const at = (time: string) => epochOf(Date.parse(time));

const CLAUDE = {
	five_hour: { utilization: 42.4, resets_at: "2027-01-01T16:40:00+00:00", limit_dollars: null },
	seven_day: { utilization: 27, resets_at: "2027-01-06T06:00:00+00:00" },
	limits: [
		{ kind: "session", group: "session", percent: 42, resets_at: "2027-01-01T16:40:00+00:00", scope: null },
		{ kind: "weekly_all", group: "weekly", percent: 27, resets_at: "2027-01-06T06:00:00+00:00", scope: null },
		{
			kind: "weekly_scoped",
			group: "weekly",
			percent: 7,
			resets_at: "2027-01-06T06:00:00+00:00",
			scope: { model: { id: null, display_name: "Fable" }, surface: null },
		},
	],
	account: { email: "person@example.com" },
};

const CHATGPT = {
	user_id: "user-1",
	email: "person@example.com",
	plan_type: "plus",
	rate_limit: {
		allowed: true,
		primary_window: { used_percent: 11, limit_window_seconds: 18000, reset_at: 1798828473, reset_after_seconds: 9 },
		secondary_window: { used_percent: 18, limit_window_seconds: 604800, reset_at: 1799372288 },
	},
	credits: { balance: "12499.99", has_credits: true, unlimited: false },
	additional_rate_limits: null,
};

describe("reading a company's answer", () => {
	it("GIVEN Claude's answer WHEN read THEN the five hours come first, then the week and the models with a week of their own", () => {
		assert.deepEqual(claudeReading(CLAUDE, AT), {
			at: AT,
			fiveHours: { hours: 5, models: null, percent: 42, resetsAt: at("2027-01-01T16:40:00Z") },
			others: [
				{ hours: 168, models: null, percent: 27, resetsAt: at("2027-01-06T06:00:00Z") },
				{ hours: 168, models: "Fable", percent: 7, resetsAt: at("2027-01-06T06:00:00Z") },
			],
		});
	});

	it("GIVEN five hours not begun WHEN read THEN they are 0% with no reset", () => {
		const answer = { five_hour: { utilization: 0, resets_at: null } };

		assert.deepEqual(claudeReading(answer, AT)?.fiveHours, { hours: 5, models: null, percent: 0, resetsAt: null });
	});

	it("GIVEN a plan with a week but no five hours WHEN read THEN the week is not taken for the five hours", () => {
		const answer = {
			rate_limit: { primary_window: { used_percent: 80, limit_window_seconds: 604800, reset_at: 1799372288 } },
		};

		assert.deepEqual(chatGptReading(answer, AT), {
			at: AT,
			fiveHours: null,
			others: [{ hours: 168, models: null, percent: 80, resetsAt: epochOf(1799372288_000) }],
		});
	});

	it("GIVEN ChatGPT's answer WHEN read THEN its two windows, the shorter first", () => {
		assert.deepEqual(chatGptReading(CHATGPT, AT), {
			at: AT,
			fiveHours: { hours: 5, models: null, percent: 11, resetsAt: epochOf(1798828473_000) },
			others: [{ hours: 168, models: null, percent: 18, resetsAt: epochOf(1799372288_000) }],
		});
	});

	it("GIVEN the laptop's Google numbers WHEN read THEN Gemini's five hours and week", () => {
		const answer = {
			session_pct: 4,
			session_reset: "2027-01-01T17:59:09+00:00",
			weekly_pct: 20,
			weekly_reset: "2027-01-05T17:21:46+00:00",
		};

		assert.deepEqual(googleReading(answer, AT), {
			at: AT,
			fiveHours: { hours: 5, models: null, percent: 4, resetsAt: at("2027-01-01T17:59:09Z") },
			others: [{ hours: 168, models: null, percent: 20, resetsAt: at("2027-01-05T17:21:46Z") }],
		});
	});

	for (const [what, answer] of [
		["an error", { error: { type: "x" } }],
		["text", "<html>"],
		["nothing", null],
		["a percentage that is no number", { five_hour: { utilization: "42" }, rate_limit: {}, session_pct: null }],
	] as const)
		it(`GIVEN ${what} instead of an answer WHEN read THEN there is no reading, and nothing is guessed`, () => {
			assert.deepEqual(
				[claudeReading(answer, AT), chatGptReading(answer, AT), googleReading(answer, AT)],
				[null, null, null],
			);
		});
});

describe("what is kept of an answer for a bar on another computer", () => {
	it("GIVEN answers that name the account WHEN kept THEN the numbers stay and the account is gone", () => {
		const { account: _account, ...claude } = CLAUDE;
		assert.deepEqual(keptClaude(CLAUDE), {
			...claude,
			five_hour: { utilization: 42.4, resets_at: "2027-01-01T16:40:00+00:00" },
			limits: claude.limits.map((limit) =>
				limit.scope === null ? limit : { ...limit, scope: { model: { display_name: "Fable" } } },
			),
		});
		assert.deepEqual(keptChatGpt(CHATGPT), {
			plan_type: "plus",
			rate_limit: {
				primary_window: CHATGPT.rate_limit.primary_window,
				secondary_window: CHATGPT.rate_limit.secondary_window,
			},
			credits: CHATGPT.credits,
			additional_rate_limits: null,
		});
	});
});
