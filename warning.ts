// What an agent is told when the plan it runs on is nearly used up. The words change as little as they can: every change
// of a prompt makes the model read it all anew.

import type { Plan, Readings, ShortLimit, ShortPlans } from "./contract.ts";
import { PLANS } from "./contract.ts";

const SHORT_PERCENT = 90;
const ALMOST_GONE_PERCENT = 97;
/** An older reading says too little of now. */
const OLDEST_MS = 60 * 60_000;
/** A limit over more hours than this is no gap to wait out. */
const GAP_HOURS = 24;

const COMPANY: Readonly<Record<Plan, string>> = { claude: "Claude", chatgpt: "ChatGPT", google: "Google" };

/** The plan a model provider's sign-in is to; none for a key, which is paid for by use. */
export function planOf({
	providerType,
	method,
}: {
	readonly providerType: string;
	readonly method: string;
}): Plan | undefined {
	if (method !== "oauth") return undefined;
	if (providerType === "anthropic") return "claude";
	return providerType === "openai" || providerType === "openai-codex" ? "chatgpt" : undefined;
}

/** The limits in `readings` of which at least 90% is used. */
export function shortLimits(readings: Readings): ShortLimit[] {
	return PLANS.flatMap((plan) => {
		const reading = readings[plan];
		if (reading === null) return [];
		const limits = [...(reading.fiveHours === null ? [] : [reading.fiveHours]), ...reading.others];
		return limits
			.filter(({ percent }) => percent >= SHORT_PERCENT)
			.map(({ hours, models, percent, resetsAt }) => ({
				plan,
				hours,
				models,
				level: percent >= ALMOST_GONE_PERCENT ? "97" : "90",
				resetsAt,
				at: reading.at,
			}));
	});
}

/** What an agent on `model` is told at `now`; undefined while enough is left. */
export function warningFor(
	{ plans, limits }: ShortPlans,
	model: { readonly provider: string; readonly modelId: string },
	now: number,
): string | undefined {
	const plan = plans.find(({ provider }) => provider === model.provider)?.plan;
	const mine = limits.filter(
		(limit) =>
			limit.plan === plan &&
			now - limit.at <= OLDEST_MS &&
			(limit.resetsAt === null || limit.resetsAt > now) &&
			(limit.models === null || model.modelId.includes(limit.models.toLowerCase())),
	);
	return mine.length === 0 ? undefined : mine.map(sentences).join("\n");
}

function sentences(limit: ShortLimit): string {
	const { plan, hours, models, level, resetsAt } = limit;
	const which = `${COMPANY[plan]}'s ${spanText(hours)} limit${models === null ? "" : ` for ${models}`}`;
	const isGap = hours <= GAP_HOURS;
	const again = resetsAt === null ? "" : ` and starts again ${isGap ? atTime(resetsAt) : onDay(resetsAt)}`;
	const said = `${which} is ${level === "97" ? "almost all" : "over 90%"} used${again}.`;
	return isGap
		? `${said} Until then your model may stop in the middle of a step, or cost the person extra where they allow that. ` +
				"Finish the step you are in and leave your work so that it can go on: files saved, and a line on what comes " +
				"next. Start nothing big on this model before then. It is a short gap, no reason to give work up: where your " +
				"instructions name another way to go on meanwhile, take it."
		: `${said} Tell the person once, in your next answer, unless this chat has already said it: they may be able to ` +
				"do something about it. Then go on as before.";
}

function spanText(hours: number): string {
	if (hours === 5) return "five-hour";
	return hours === 7 * 24 ? "weekly" : `${hours}-hour`;
}

function atTime(at: number): string {
	return `at ${new Date(at).toISOString().slice(11, 16)} UTC`;
}

function onDay(at: number): string {
	const day = new Date(at).toLocaleDateString("en-GB", {
		weekday: "long",
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	});
	return `on ${day.replace(",", "")} ${atTime(at)}`;
}
