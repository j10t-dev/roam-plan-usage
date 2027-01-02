import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { epochOf } from "@earendil-works/pi-roam/v1";
import type { Readings } from "../contract.ts";
import { keepReadings } from "../kept-readings.ts";

const NOON = Date.parse("2027-01-02T12:00:00Z");
const MINUTE = 60_000;
const week = (percent: number) => ({ hours: 168, models: null, percent, resetsAt: null });
const reading = (minute: number, fiveHours: number | null, weekly: number) => ({
	at: epochOf(NOON + minute * MINUTE),
	fiveHours: fiveHours === null ? null : { hours: 5, models: null, percent: fiveHours, resetsAt: null },
	others: [{ ...week(1), models: "Fable" }, week(weekly)],
});

describe("the readings that are kept", () => {
	let folder: string;
	before(async () => {
		folder = await mkdtemp(join(tmpdir(), "plan-usage-"));
		await mkdir(join(folder, "shared"));
	});
	after(() => rm(folder, { recursive: true, force: true }));

	it("GIVEN readings every five minutes WHEN half an hour goes by THEN a line for each quarter, also a percentage that dropped, and none for a plan not read since", async () => {
		const file = join(folder, "roam", "readings.jsonl");
		const places = { file, sharedFolder: join(folder, "shared") };
		const at = async (minute: number, readings: Readings) => {
			await keepReadings(readings, places, NOON + minute * MINUTE);
			// The file's own time is the real clock's.
			const written = (await readFile(file, "utf8")).trimEnd().split("\n").length;
			if (written > lines) await utimes(file, new Date(), new Date(NOON + minute * MINUTE));
			lines = written;
		};
		let lines = 0;
		const google = reading(0, null, 34);
		await at(0, { claude: reading(0, 88, 67), chatgpt: null, google });
		await at(5, { claude: reading(5, 92, 68), chatgpt: null, google });
		await at(10, { claude: reading(10, 97, 69), chatgpt: null, google });
		await at(15, { claude: reading(15, 99, 70), chatgpt: null, google });
		await at(30, { claude: reading(30, 2, 0), chatgpt: null, google });

		const kept = await readFile(file, "utf8");
		assert.deepEqual(
			kept
				.trimEnd()
				.split("\n")
				.map((line) => JSON.parse(line)),
			[
				{ at: "2027-01-02T12:00:00Z", claude: { fiveHours: 88, week: 67 }, google: { fiveHours: null, week: 34 } },
				{ at: "2027-01-02T12:15:00Z", claude: { fiveHours: 99, week: 70 } },
				{ at: "2027-01-02T12:30:00Z", claude: { fiveHours: 2, week: 0 } },
			],
		);
		assert.equal(await readFile(join(folder, "shared", "readings.jsonl"), "utf8"), kept);
	});

	it("GIVEN no shared folder WHEN a line is kept THEN none is made, and nothing fails", async () => {
		const file = join(folder, "alone", "readings.jsonl");
		await keepReadings(
			{ claude: reading(0, 1, 1), chatgpt: null, google: null },
			{ file, sharedFolder: join(folder, "missing") },
			NOON,
		);
		assert.equal((await readFile(file, "utf8")).split("\n").length, 2);
	});
});
