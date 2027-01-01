// Asks each company how much of its plan is used, every five minutes for as long as Roam runs, with the sign-in Roam
// has for it already. The sign-in goes to that company alone; what is kept of its answer is percentages and times.

import {
	type Ctx,
	defineFacet,
	type EpochMs,
	epochNow,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	reportError,
	sleep,
	until,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { admitOwner, givesTo, NEW_AGENTS, thingAs } from "@earendil-works/pi-roam/v1/server";
import { chatGptReading, claudeReading, googleReading, keptChatGpt, keptClaude } from "./answers.ts";
import { ask } from "./ask.ts";
import { type Plan, PlanUsage, type Reading, Readings } from "./contract.ts";
import { planUsagePlugin } from "./plugin.ts";
import { readShared, share } from "./shared-folder.ts";

const EVERY_MS = 5 * 60_000;

/** Where a bar on another computer finds the answers, and leaves Google's: see the README. */
const SHARED_FOLDER = process.env.PLAN_USAGE_FOLDER ?? "/run/plan-usage";

type Company = {
	readonly plan: "claude" | "chatgpt";
	/** pi-ai's providers whose sign-in with an account is one to this plan. */
	readonly providerTypes: readonly string[];
	readonly address: string;
	readonly headers: Readonly<Record<string, string>>;
	readonly kept: (answer: unknown) => unknown;
	readonly reading: (answer: unknown, at: EpochMs) => Reading | null;
};

/** The addresses Claude Code's and Codex's own usage displays ask. Neither is documented. */
const COMPANIES: readonly Company[] = [
	{
		plan: "claude",
		providerTypes: ["anthropic"],
		address: "https://api.anthropic.com/api/oauth/usage",
		headers: { "anthropic-beta": "oauth-2025-04-20" },
		kept: keptClaude,
		reading: claudeReading,
	},
	{
		plan: "chatgpt",
		providerTypes: ["openai", "openai-codex"],
		address: "https://chatgpt.com/backend-api/wham/usage",
		headers: {},
		kept: keptChatGpt,
		reading: chatGptReading,
	},
];

/** What another computer leaves in the folder of Google's plan. */
const GOOGLE = { plan: "google", reading: googleReading } as const;

/** The newest readings, one store per Roam, which also asks for them. In memory: only a shared folder keeps them. */
const Asker = planUsagePlugin.local("asker", { version: 1, params: {}, members: { readings: Readings } });

export default defineFacet((host) => {
	host.serve(Asker, (_params, self) => {
		const readings = self.writable<Readings>({ claude: null, chatgpt: null, google: null });
		const asProvider = thingAs(self, ModelProvider);
		const providers = givesTo(self, PI_WORKSPACE, NEW_AGENTS);
		const waitUntil = new Map<Company, number>();
		const lastWhy = new Map<Company, string>();

		const keyOf = async ({ providerTypes }: Company, ctx: Ctx<PiRoamPrincipal>): Promise<string | undefined> => {
			for (const [thing, { implements: kind }] of Object.entries(providers.value)) {
				if (kind !== ModelProvider.name) continue;
				// A thing implementing `ModelProvider` is a provider, by the same id.
				const held = await asProvider({ workspace: PI_WORKSPACE, thing: thing as ProviderId }, ctx);
				try {
					const { providerType, method, status } = await until(held.info, () => true, ctx);
					if (providerTypes.includes(providerType) && method === "oauth" && status === "signedIn")
						return (await held.authorize?.({}, ctx))?.auth.apiKey;
				} finally {
					held.release();
				}
			}
			return undefined;
		};

		/** Asks `company`, if Roam has an account there; without an answer the last reading stands, and ages. */
		const read = async (company: Company, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			if (Date.now() < (waitUntil.get(company) ?? 0)) return;
			const key = await keyOf(company, ctx);
			if (key === undefined) return;
			const outcome = await ask(company.address, { ...company.headers, authorization: `Bearer ${key}` });
			const at = epochNow();
			const reading = outcome.kind === "answer" ? company.reading(outcome.body, at) : null;
			if (outcome.kind === "none" && outcome.waitMs > 0) waitUntil.set(company, at + outcome.waitMs);
			const why = reading !== null ? "" : outcome.kind === "none" ? outcome.why : "its answer has no limits in it";
			if (why !== "" && why !== lastWhy.get(company))
				reportError(`plan-usage: asking for ${company.plan}`, why, ctx);
			lastWhy.set(company, why);
			if (outcome.kind === "none" || reading === null) return;
			readings.set({ ...readings.value, [company.plan]: reading });
			await share(SHARED_FOLDER, company.plan, { at, answer: company.kept(outcome.body) });
		};

		/** Takes over what stands in the shared folder. */
		const readFolder = async ({ plan, reading }: Pick<Company, "reading"> & { plan: Plan }): Promise<void> => {
			const shared = await readShared(SHARED_FOLDER, plan);
			const found = shared === null ? null : reading(shared.answer, shared.at);
			if (found !== null) readings.set({ ...readings.value, [plan]: found });
		};

		/** Runs `reads` together; one that fails leaves its plan's last reading standing. */
		const settle = async (reads: readonly Promise<void>[], ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			for (const ended of await Promise.allSettled(reads))
				if (ended.status === "rejected") reportError("plan-usage: reading a plan's usage", ended.reason, ctx);
		};

		self.onLive(async (ctx) => {
			await settle(COMPANIES.map(readFolder), ctx);
			for (;;) {
				await settle([...COMPANIES.map((company) => read(company, ctx)), readFolder(GOOGLE)], ctx);
				await sleep(EVERY_MS, ctx);
			}
		});
		return { readings: self.derive([readings], ([now]) => now) };
	});
	host.serve(
		PlanUsage,
		(_params, _principal, _admitted, self) => {
			const asker = self.get(Asker, {});
			return { readings: self.derive([asker.readings], ([now]) => now) };
		},
		{ admit: admitOwner },
	);
});
