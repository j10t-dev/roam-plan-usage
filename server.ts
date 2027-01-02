// Asks each company how much of its plan is used, every five minutes for as long as Roam runs, with the sign-in Roam
// has for it already. The sign-in goes to that company alone; what is kept of its answer is percentages and times.

import { join } from "node:path";
import {
	allow,
	arr,
	type Ctx,
	constant,
	defineFacet,
	deny,
	type EpochMs,
	epochNow,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	reportError,
	sleep,
	until,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { admitOwner, givesTo, NEW_AGENTS, ServerRuntime, thingAs } from "@earendil-works/pi-roam/v1/server";
import { chatGptReading, claudeReading, googleReading, keptChatGpt, keptClaude } from "./answers.ts";
import { ask } from "./ask.ts";
import { AgentPlans, type Plan, PlanOfProvider, PlanUsage, type Reading, Readings } from "./contract.ts";
import { keepReadings } from "./kept-readings.ts";
import { planUsagePlugin } from "./plugin.ts";
import { readShared, share } from "./shared-folder.ts";
import { firstKey, whyNoKey } from "./sign-in.ts";
import { planOf, shortLimits } from "./warning.ts";

const EVERY_MS = 5 * 60_000;

/** For a context nobody can end. */
const NEVER = new AbortController().signal;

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
		// "Sign in with ChatGPT" of `openai` may only ask models: the company refuses it here.
		providerTypes: ["openai-codex"],
		address: "https://chatgpt.com/backend-api/wham/usage",
		headers: {},
		kept: keptChatGpt,
		reading: chatGptReading,
	},
];

/** What another computer leaves in the folder of Google's plan. */
const GOOGLE = { plan: "google", reading: googleReading } as const;

/**
 * The newest readings, one store per Roam, which also asks for them, and the plan each provider is signed in to. In
 * memory: only a shared folder keeps the readings.
 */
const Asker = planUsagePlugin.local("asker", {
	version: 2,
	params: {},
	members: { readings: Readings, plans: arr(PlanOfProvider) },
});

export default defineFacet((host) => {
	host.serve(Asker, (_params, self) => {
		const readings = self.writable<Readings>({ claude: null, chatgpt: null, google: null });
		const plans = self.writable<PlanOfProvider[]>([]);
		const runtime = self.registry(ServerRuntime);
		const asProvider = thingAs(self, ModelProvider);
		const providers = givesTo(self, PI_WORKSPACE, NEW_AGENTS);
		const waitUntil = new Map<Company, number>();
		const lastWhy = new Map<Company, string>();

		const providerIds = (): ProviderId[] =>
			// A thing implementing `ModelProvider` is a provider, by the same id.
			Object.entries(providers.value).flatMap(([thing, { implements: kind }]) =>
				kind === ModelProvider.name ? [thing as ProviderId] : [],
			);

		const withProvider = async <T>(
			provider: ProviderId,
			read: (held: Awaited<ReturnType<typeof asProvider>>) => Promise<T>,
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<T> => {
			const held = await asProvider({ workspace: PI_WORKSPACE, thing: provider }, ctx);
			try {
				return await read(held);
			} finally {
				held.release();
			}
		};

		const keyOf = ({ providerTypes }: Company, ctx: Ctx<PiRoamPrincipal>): Promise<string | undefined> => {
			const key = async (held: Awaited<ReturnType<typeof asProvider>>): Promise<string | undefined> => {
				const { providerType, method } = await until(held.info, () => true, ctx);
				// Also one marked to sign in again: a network failure marks it too, and the next try that works clears it.
				if (!providerTypes.includes(providerType) || method !== "oauth") return undefined;
				return (await held.authorize?.({}, ctx))?.auth.apiKey;
			};
			return firstKey(providerIds().map((provider) => () => withProvider(provider, key, ctx)));
		};

		/** Notes which plan each provider is signed in to. */
		const readPlans = async (ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			const found: PlanOfProvider[] = [];
			for (const provider of providerIds()) {
				const plan = await withProvider(
					provider,
					async (held) => planOf(await until(held.info, () => true, ctx)),
					ctx,
				);
				if (plan !== undefined) found.push({ provider, plan });
			}
			plans.set(found);
		};

		/** Takes over what stands in the shared folder. */
		const readFolder = async ({ plan, reading }: Pick<Company, "reading"> & { plan: Plan }): Promise<void> => {
			const shared = await readShared(SHARED_FOLDER, plan);
			const found = shared === null ? null : reading(shared.answer, shared.at);
			if (found !== null) readings.set({ ...readings.value, [plan]: found });
		};

		/** Logs why `company` gave no reading (`""`: it did), once for as long as it stays the same. */
		const tell = (company: Company, why: string, ctx: Ctx<PiRoamPrincipal>): void => {
			if (why !== "" && why !== lastWhy.get(company))
				reportError(`plan-usage: asking for ${company.plan}`, why, ctx);
			lastWhy.set(company, why);
		};

		/**
		 * Asks `company` with Roam's sign-in there, or takes what stands in the folder where Roam has none. Without an
		 * answer the last reading stands, and ages.
		 */
		const read = async (company: Company, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			if (Date.now() < (waitUntil.get(company) ?? 0)) return;
			const key = await keyOf(company, ctx).catch((error: unknown) => {
				ctx.abortSignal?.throwIfAborted();
				tell(company, whyNoKey(error), ctx);
				return undefined;
			});
			if (key === undefined) return readFolder(company);
			const headers = { ...company.headers, authorization: `Bearer ${key}` };
			const outcome = await ask(company.address, headers, ctx.abortSignal ?? NEVER);
			ctx.abortSignal?.throwIfAborted();
			const at = epochNow();
			const reading = outcome.kind === "answer" ? company.reading(outcome.body, at) : null;
			if (outcome.kind === "none" && outcome.waitMs > 0) waitUntil.set(company, at + outcome.waitMs);
			tell(
				company,
				reading !== null ? "" : outcome.kind === "none" ? outcome.why : "its answer has no limits in it",
				ctx,
			);
			if (outcome.kind === "none" || reading === null) return;
			readings.set({ ...readings.value, [company.plan]: reading });
			await share(SHARED_FOLDER, company.plan, { at, answer: company.kept(outcome.body) });
		};

		/** Runs `reads` together; one that fails leaves its plan's last reading standing. */
		const settle = async (reads: readonly Promise<void>[], ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			for (const ended of await Promise.allSettled(reads))
				if (ended.status === "rejected" && ctx.abortSignal?.aborted !== true)
					reportError("plan-usage: reading a plan's usage", ended.reason, ctx);
		};

		self.onLive(async (ctx) => {
			await settle(COMPANIES.map(readFolder), ctx);
			for (;;) {
				await settle([...COMPANIES.map((company) => read(company, ctx)), readFolder(GOOGLE), readPlans(ctx)], ctx);
				const file = join(runtime.value.dataDir, planUsagePlugin.name, "readings.jsonl");
				await settle([keepReadings(readings.value, { file, sharedFolder: SHARED_FOLDER })], ctx);
				await sleep(EVERY_MS, ctx);
			}
		});
		return {
			readings: self.derive([readings], ([now]) => now),
			plans: self.derive([plans], ([now]) => now),
		};
	});
	host.serve(
		PlanUsage,
		(_params, _principal, _admitted, self) => {
			const asker = self.get(Asker, {});
			return { readings: self.derive([asker.readings], ([now]) => now) };
		},
		{ admit: admitOwner },
	);
	host.serve(
		AgentPlans,
		(_params, _principal, _admitted, self) => {
			const asker = self.get(Asker, {});
			return {
				short: self.derive([asker.readings, asker.plans], ([readings, plans]) => ({
					plans,
					limits: shortLimits(readings),
				})),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "worker" ? allow({}) : deny("plan-usage: for sessions' agents only")),
		},
	);
});
