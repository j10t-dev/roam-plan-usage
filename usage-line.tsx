// The line: each plan's mark and percentage. Pointing at it or pressing it shows every limit and when it starts again.

import { builtInKindOf } from "@earendil-works/pi-roam/v1/providers";
import { Popover, useMessages } from "@earendil-works/pi-roam/v1/web";
import { ProviderMark } from "@earendil-works/pi-roam/v1/web/providers";
import { useEffect, useState } from "react";
import { ageOf, ageToShow, isOld, isOver } from "./age.ts";
import { type Limit, PLANS, type Plan, type Reading, type Readings } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./usage-line.module.css";

/** Roam's own marks of the companies. */
const MARKS = {
	claude: builtInKindOf("anthropic")!.name,
	chatgpt: builtInKindOf("openai")!.name,
	google: builtInKindOf("google")!.name,
} as const;

/** From here on a percentage warns, and then alarms. */
const NEAR = 75;
const FULL = 90;

export function UsageLine({ readings }: { readonly readings: Readings }) {
	const { t } = useMessages(messages);
	const now = useNow();
	return (
		<Popover.Root>
			<Popover.Trigger aria-label={t("title")} className={styles.line} data-plan-usage="" openOnHover>
				{PLANS.map((plan) => (
					<Shown key={plan} now={now} plan={plan} reading={readings[plan]} />
				))}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start" side="top" sideOffset={4}>
					<Popover.Popup className={styles.details} data-plan-usage-details="">
						{PLANS.map((plan) => (
							<Details key={plan} now={now} plan={plan} reading={readings[plan]} />
						))}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

type PlanProps = { readonly plan: Plan; readonly reading: Reading | null; readonly now: number };

/** A plan on the line; an old number is grey, with its age. */
function Shown({ plan, reading, now }: PlanProps) {
	const { t } = useMessages(messages);
	const age = useAge(reading, now);
	const limit = reading?.fiveHours ?? null;
	return (
		<span className={styles.plan} data-level={levelOf(limit, age !== undefined)} data-plan={plan}>
			<ProviderMark kind={MARKS[plan]} labelled name={t(plan)} />
			{limit === null ? t("unknown") : t("percent", limit.percent)}
			{age === undefined ? null : <span className={styles.age}>{age}</span>}
		</span>
	);
}

function Details({ plan, reading, now }: PlanProps) {
	const { t } = useMessages(messages);
	const limits = [reading?.fiveHours ?? null, ...(reading?.others ?? [])].filter((limit) => limit !== null);
	const at = reading?.at ?? now;
	const { unit, count } = ageOf(at, now);
	const old = isOld(at, now);
	return (
		<section className={styles.section}>
			<h3 className={styles.name}>
				<ProviderMark kind={MARKS[plan]} />
				{t(plan)}
				<span className={styles.read}>{reading === null ? t("notKnown") : t("readAgo", t(unit, count))}</span>
			</h3>
			{limits.map((limit) => (
				<LimitRow key={`${limit.hours} ${limit.models}`} limit={limit} now={now} old={old} />
			))}
		</section>
	);
}

type LimitProps = { readonly limit: Limit; readonly now: number; readonly old: boolean };

function LimitRow({ limit, now, old }: LimitProps) {
	const { t } = useMessages(messages);
	const { hours, models, percent, resetsAt } = limit;
	const window = hours === 168 ? t("week") : hours < 48 ? t("hours", hours) : t("days", Math.round(hours / 24));
	return (
		<div className={styles.limit}>
			<span>{models === null ? window : t("ofModels", window, models)}</span>
			<span className={styles.resets}>{resetsAt === null ? null : t("resets", timeText(resetsAt, now))}</span>
			<span className={styles.percent} data-level={levelOf(limit, old || isOver(limit, now))}>
				{t("percent", percent)}
			</span>
		</div>
	);
}

/** The age of `reading` in words, where it has to be shown. */
function useAge(reading: Reading | null, now: number): string | undefined {
	const { t } = useMessages(messages);
	const age = reading === null ? undefined : ageToShow(reading, now);
	return age === undefined ? undefined : t(age.unit, age.count);
}

/** How a percentage is coloured: an old one says nothing of now. */
function levelOf(limit: Limit | null, old: boolean): "low" | "near" | "full" | "unknown" {
	if (limit === null || old) return "unknown";
	if (limit.percent >= FULL) return "full";
	return limit.percent >= NEAR ? "near" : "low";
}

/** The time of day, with the weekday where it is a day or more off. */
function timeText(at: number, now: number): string {
	const weekday = Math.abs(at - now) < 24 * 3_600_000 ? undefined : "short";
	return new Intl.DateTimeFormat(undefined, { weekday, hour: "2-digit", minute: "2-digit" }).format(at);
}

/** The time now, to the minute: an old number's age grows without anything new from the server. */
function useNow(): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 60_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}
