import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import { ageToShow } from "../age.ts";
import type { Reading } from "../contract.ts";

const MINUTE = 60_000;
const NOW = 1_000 * MINUTE;

describe("the age beside a percentage", () => {
	const cases: [string, number, number | null, string | undefined][] = [
		["read a moment ago", 4, 60, undefined],
		["read a moment ago, with nothing used", 4, null, undefined],
		["read a while ago", 25, 60, "25 minutes"],
		["read before its five hours started again", 4, -1, "4 minutes"],
	];
	for (const [what, minutesAgo, resetsIn, shown] of cases)
		it(`GIVEN a number ${what} WHEN shown THEN ${shown ?? "no age"}`, () => {
			const resetsAt = resetsIn === null ? null : ((NOW + resetsIn * MINUTE) as EpochMs);
			const reading: Reading = {
				at: (NOW - minutesAgo * MINUTE) as EpochMs,
				fiveHours: { hours: 5, models: null, percent: 95, resetsAt },
				others: [],
			};
			const age = ageToShow(reading, NOW);
			assert.equal(age && `${age.count} ${age.unit}`, shown);
		});
});
