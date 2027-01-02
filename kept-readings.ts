// The readings of weeks, a line every quarter of an hour, in Roam's data folder: how much of a week one full window takes
// can only be told from many. The last two months also stand in the shared folder, for programs on other computers.

import { appendFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { PLANS, type Plan, type Reading, type Readings } from "./contract.ts";

const EVERY_MS = 15 * 60_000;
/** The readings come every five minutes, a little more or less. */
const EARLY_MS = 60_000;
const SHARED_LINES = 60 * 24 * 4;
const WEEK_HOURS = 7 * 24;

/** What of a plan is used, in percent; null where the plan has no such limit now. */
type Used = { readonly fiveHours: number | null; readonly week: number | null };

/** One line for `readings`: the plans that were read since `since`; undefined when none was. */
export function lineOf(
	readings: Readings,
	{ now, since }: { readonly now: number; readonly since: number },
): string | undefined {
	const used = PLANS.flatMap((plan): [Plan, Used][] => {
		const reading = readings[plan];
		return reading === null || reading.at <= since ? [] : [[plan, usedOf(reading)]];
	});
	if (used.length === 0) return undefined;
	return JSON.stringify({ at: `${new Date(now).toISOString().slice(0, 19)}Z`, ...Object.fromEntries(used) });
}

/** Adds a line to `file` when the last one is a quarter of an hour old, and puts the newest ones into `sharedFolder`. */
export async function keepReadings(
	readings: Readings,
	{ file, sharedFolder }: { readonly file: string; readonly sharedFolder: string },
	now = Date.now(),
): Promise<void> {
	const last = await stat(file).then(
		({ mtimeMs }) => mtimeMs,
		() => 0,
	);
	if (now - last < EVERY_MS - EARLY_MS) return;
	const line = lineOf(readings, { now, since: last });
	if (line === undefined) return;
	await mkdir(dirname(file), { recursive: true });
	await appendFile(file, `${line}\n`);
	const newest = (await readFile(file, "utf8")).trimEnd().split("\n").slice(-SHARED_LINES);
	const shared = join(sharedFolder, "readings.jsonl");
	try {
		await writeFile(`${shared}.new`, `${newest.join("\n")}\n`, { mode: 0o644 });
		await rename(`${shared}.new`, shared);
	} catch (error) {
		// No such folder: nobody asked for it.
		if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
	}
}

function usedOf({ fiveHours, others }: Reading): Used {
	const week = others.find(({ hours, models }) => hours === WEEK_HOURS && models === null);
	return { fiveHours: fiveHours?.percent ?? null, week: week?.percent ?? null };
}
