// What the page and the agents get of each plan: percentages and times, never a sign-in.

import { arr, EpochMs, int, nul, obj, oneOf, Server, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { planUsagePlugin } from "./plugin.ts";

/** One limit of a plan: over how many hours it counts, for which models (null: all), and how much of it is used. */
export const Limit = obj({
	hours: int({ min: 1 }),
	models: union([str(), nul()]),
	percent: int({ min: 0, max: 100 }),
	/** When it starts again; null while nothing of it is used. */
	resetsAt: union([EpochMs, nul()]),
});
export type Limit = Static<typeof Limit>;

/** A plan's limits as they were at `at`. The line shows the five hours; null: the plan has no such limit now. */
export const Reading = obj({ at: EpochMs, fiveHours: union([Limit, nul()]), others: arr(Limit) });
export type Reading = Static<typeof Reading>;

/** Each plan's newest reading; null: none since Roam started. */
export const Readings = obj({
	claude: union([Reading, nul()]),
	chatgpt: union([Reading, nul()]),
	google: union([Reading, nul()]),
});
export type Readings = Static<typeof Readings>;

export const PLANS = ["claude", "chatgpt", "google"] as const;
export type Plan = (typeof PLANS)[number];

/** The readings, live. Owners only. */
export const PlanUsage = planUsagePlugin.remote("usage", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { readings: Readings },
});

/** A limit of which little is left. `level`: what of it is used at least, so that it changes twice, not with each percent. */
export const ShortLimit = obj({
	plan: oneOf(...PLANS),
	hours: int({ min: 1 }),
	models: union([str(), nul()]),
	level: oneOf("90", "97"),
	resetsAt: union([EpochMs, nul()]),
	/** When it was read. */
	at: EpochMs,
});
export type ShortLimit = Static<typeof ShortLimit>;

/** The plan a model provider is signed in to. */
export const PlanOfProvider = obj({ provider: str(), plan: oneOf(...PLANS) });
export type PlanOfProvider = Static<typeof PlanOfProvider>;

/** The limits of which little is left, and the plans of the providers. */
export const ShortPlans = obj({
	plans: arr(PlanOfProvider),
	limits: arr(ShortLimit),
});
export type ShortPlans = Static<typeof ShortPlans>;

/** What a session's agents hear of, live. Sessions' workers only. */
export const AgentPlans = planUsagePlugin.remote("agents", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { short: ShortPlans },
});
