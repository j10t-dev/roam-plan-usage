// The companies' answers about a plan's usage. None is a documented format, so only what is known is read, and an answer
// that says none of it is no reading.

import { type EpochMs, epochOf } from "@earendil-works/pi-roam/v1";
import type { Limit, Reading } from "./contract.ts";

/** Claude's answer: five hours, a week, and the models with a week of their own. */
export function claudeReading(answer: unknown, at: EpochMs): Reading | null {
	const { five_hour, seven_day, limits } = fieldsOf(answer);
	return readingOf(at, [
		limitOf({ hours: 5, percent: fieldsOf(five_hour).utilization, resets: fieldsOf(five_hour).resets_at }),
		limitOf({ hours: WEEK, percent: fieldsOf(seven_day).utilization, resets: fieldsOf(seven_day).resets_at }),
		...listOf(limits).map((limit) => {
			const { group, percent, resets_at, scope } = fieldsOf(limit);
			const models = fieldsOf(fieldsOf(scope).model).display_name;
			if (group !== "weekly" || typeof models !== "string") return null;
			return limitOf({ hours: WEEK, models, percent, resets: resets_at });
		}),
	]);
}

/** ChatGPT's answer: the plan's two windows, then those of models with a limit of their own. */
export function chatGptReading(answer: unknown, at: EpochMs): Reading | null {
	const { rate_limit, additional_rate_limits } = fieldsOf(answer);
	const windowsOf = (limit: unknown, models: string | null): (Limit | null)[] => {
		const { primary_window, secondary_window } = fieldsOf(limit);
		return [primary_window, secondary_window].map((window) => {
			const { used_percent, limit_window_seconds, reset_at } = fieldsOf(window);
			if (typeof limit_window_seconds !== "number") return null;
			return limitOf({
				hours: Math.max(1, Math.round(limit_window_seconds / 3600)),
				models,
				percent: used_percent,
				resets: reset_at,
			});
		});
	};
	return readingOf(at, [
		...windowsOf(rate_limit, null),
		...listOf(additional_rate_limits).flatMap((additional) => {
			const { limit_name, rate_limit } = fieldsOf(additional);
			return typeof limit_name === "string" ? windowsOf(rate_limit, limit_name) : [];
		}),
	]);
}

/** What ai-usagebar on another computer read of Google's Antigravity: Gemini's five hours and week. */
export function googleReading(answer: unknown, at: EpochMs): Reading | null {
	const { session_pct, session_reset, weekly_pct, weekly_reset } = fieldsOf(answer);
	return readingOf(at, [
		limitOf({ hours: 5, percent: session_pct, resets: session_reset }),
		limitOf({ hours: WEEK, percent: weekly_pct, resets: weekly_reset }),
	]);
}

/** What another computer's bar needs of Claude's answer, in the answer's own shape: nothing that names the account. */
export function keptClaude(answer: unknown): unknown {
	return kept(answer, {
		five_hour: CLAUDE_WINDOW,
		seven_day: CLAUDE_WINDOW,
		seven_day_sonnet: CLAUDE_WINDOW,
		limits: [
			{
				kind: VALUE,
				group: VALUE,
				percent: VALUE,
				resets_at: VALUE,
				scope: { model: { display_name: VALUE } },
			},
		],
		cedar_ember: {
			eligible: VALUE,
			grants: [{ label: VALUE, resets_left: VALUE, ends_at: VALUE, usable_now: VALUE, paused: VALUE }],
		},
	});
}

/** What another computer's bar needs of ChatGPT's answer, in the answer's own shape: nothing that names the account. */
export function keptChatGpt(answer: unknown): unknown {
	return kept(answer, {
		plan_type: VALUE,
		rate_limit: CHATGPT_LIMIT,
		code_review_rate_limit: CHATGPT_LIMIT,
		credits: { balance: VALUE, has_credits: VALUE, unlimited: VALUE },
		rate_limit_reset_credits: {
			available_count: VALUE,
			credits: [{ status: VALUE, title: VALUE, expires_at: VALUE }],
		},
		additional_rate_limits: [{ limit_name: VALUE, rate_limit: CHATGPT_LIMIT }],
	});
}

/** Which fields to keep: a value, an object's fields, or each item of a list. */
type Shape = typeof VALUE | { readonly [field: string]: Shape } | readonly [Shape];

const VALUE = "value";
const WEEK = 7 * 24;
const CLAUDE_WINDOW = { utilization: VALUE, resets_at: VALUE } as const;
const CHATGPT_WINDOW = {
	used_percent: VALUE,
	limit_window_seconds: VALUE,
	reset_at: VALUE,
	reset_after_seconds: VALUE,
} as const;
const CHATGPT_LIMIT = { primary_window: CHATGPT_WINDOW, secondary_window: CHATGPT_WINDOW } as const;

/** `value` with only the fields `shape` names; undefined for a value of another shape. */
function kept(value: unknown, shape: Shape): unknown {
	if (value === null) return null;
	if (shape === VALUE) return typeof value === "object" ? undefined : value;
	if (isList(shape)) return Array.isArray(value) ? value.map((item) => kept(item, shape[0])) : undefined;
	if (typeof value !== "object" || Array.isArray(value)) return undefined;
	const fields = fieldsOf(value);
	return Object.fromEntries(
		Object.entries(shape)
			.filter(([name]) => fields[name] !== undefined)
			.map(([name, inner]) => [name, kept(fields[name], inner)]),
	);
}

function isList(shape: Shape): shape is readonly [Shape] {
	return Array.isArray(shape);
}

function readingOf(at: EpochMs, said: readonly (Limit | null)[]): Reading | null {
	const limits = said.filter((limit) => limit !== null);
	if (limits.length === 0) return null;
	const fiveHours = limits.find(({ hours, models }) => hours === 5 && models === null) ?? null;
	return { at, fiveHours, others: limits.filter((limit) => limit !== fiveHours) };
}

function limitOf(said: {
	readonly hours: number;
	readonly models?: string | null;
	readonly percent: unknown;
	/** An ISO time, or seconds since 1970. */
	readonly resets: unknown;
}): Limit | null {
	const { hours, models = null, percent, resets } = said;
	if (typeof percent !== "number" || !Number.isFinite(percent)) return null;
	const ms = typeof resets === "number" ? resets * 1000 : typeof resets === "string" ? Date.parse(resets) : Number.NaN;
	return {
		hours,
		models,
		percent: Math.round(Math.min(100, Math.max(0, percent))),
		resetsAt: Number.isFinite(ms) ? epochOf(ms) : null,
	};
}

function listOf(value: unknown): readonly unknown[] {
	return Array.isArray(value) ? value : [];
}

/** An object's fields, each unknown; none for anything else. */
function fieldsOf(value: unknown): Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null ? { ...value } : {};
}
