import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { epochOf } from "@earendil-works/pi-roam/v1";
import { readShared, share } from "../shared-folder.ts";

const AT = epochOf(1767279600_000);

describe("the folder shared with a bar on another computer", () => {
	let folder: string;
	before(async () => {
		folder = await mkdtemp(join(tmpdir(), "plan-usage-"));
	});
	after(() => rm(folder, { recursive: true, force: true }));

	it("GIVEN the folder WHEN an answer is shared THEN it stands there whole with its time, readable to others", async () => {
		await share(folder, "claude", { at: AT, answer: { five_hour: { utilization: 42 } } });

		const file = join(folder, "claude.json");
		assert.deepEqual(JSON.parse(await readFile(file, "utf8")), {
			readAt: 1767279600,
			answer: { five_hour: { utilization: 42 } },
		});
		assert.equal((await stat(file)).mode & 0o777, 0o644);
		assert.deepEqual(await readdir(folder), ["claude.json"]);
	});

	it("GIVEN what another computer put there WHEN read THEN its answer and time", async () => {
		await writeFile(join(folder, "google.json"), '{"readAt":1767279600,"answer":{"session_pct":4}}');

		assert.deepEqual(await readShared(folder, "google"), { at: AT, answer: { session_pct: 4 } });
	});

	it("GIVEN half a file, or none WHEN read THEN nothing", async () => {
		await writeFile(join(folder, "google.json"), '{"readAt":17988');

		assert.equal(await readShared(folder, "google"), null);
		assert.equal(await readShared(join(folder, "missing"), "google"), null);
	});

	it("GIVEN a time still to come, as of milliseconds taken for seconds WHEN read THEN nothing, as it would never age", async () => {
		await writeFile(join(folder, "google.json"), `{"readAt":${Date.now()},"answer":{"session_pct":4}}`);

		assert.equal(await readShared(folder, "google"), null);
	});

	it("GIVEN no such folder WHEN an answer is shared THEN none is made", async () => {
		await share(join(folder, "missing"), "claude", { at: AT, answer: {} });

		await assert.rejects(stat(join(folder, "missing")), { code: "ENOENT" });
	});
});
