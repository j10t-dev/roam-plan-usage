// What an agent is told when the plan it runs on is nearly used up for a few hours: to see to it that its work can be
// picked up, never to save. The words stay the same until the limit starts again: every change of a prompt makes the model
// read it all anew.

import type { Plan, Readings, ShortLimit, ShortPlans } from "./contract.ts";
import { PLANS } from "./contract.ts";

const SHORT_PERCENT = 90;
/** An older reading says too little of now. */
const OLDEST_MS = 60 * 60_000;
/** A limit over more hours than this is no gap to bridge: no agent can wait for it. */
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

/** The limits of a few hours in `readings` of which at least 90% is used. */
export function shortLimits(readings: Readings): ShortLimit[] {
	return PLANS.flatMap((plan) => {
		const reading = readings[plan];
		if (reading === null) return [];
		const limits = [...(reading.fiveHours === null ? [] : [reading.fiveHours]), ...reading.others];
		return limits
			.filter(({ hours, percent }) => hours <= GAP_HOURS && percent >= SHORT_PERCENT)
			.map(({ hours, models, resetsAt }) => ({ plan, hours, models, resetsAt, at: reading.at }));
	});
}

/** What an agent on `model` is told at `now`; undefined while enough is left. */
export function warningFor(
	{ plans, limits }: ShortPlans,
	model: { readonly provider: string; readonly modelId: string },
	now: number,
): string | undefined {
	const plan = plans.find(({ provider }) => provider === model.provider)?.plan;
	const mine = limits.find(
		(limit) =>
			limit.plan === plan &&
			now - limit.at <= OLDEST_MS &&
			(limit.resetsAt === null || limit.resetsAt > now) &&
			(limit.models === null || model.modelId.includes(limit.models.toLowerCase())),
	);
	return mine === undefined ? undefined : sentence(mine);
}

function sentence({ plan, hours, models, resetsAt }: ShortLimit): string {
	const which = `${COMPANY[plan]}'s ${hours === 5 ? "five" : hours}-hour limit${models === null ? "" : ` for ${models}`}`;
	const again = resetsAt === null ? "" : ` and starts again at ${new Date(resetsAt).toISOString().slice(11, 16)} UTC`;
	return (
		`${which} is nearly used up${again}. Work on at full speed: it is there to be used, so this is no reason to save, ` +
		"to wait or to end early. Only see to it that your work can be picked up if your model stops in the middle of a " +
		"step: files saved, and the next step written down where whoever goes on will find it. After that time it goes on."
	);
}
