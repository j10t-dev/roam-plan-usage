// An update replaces the plugin's code while Roam runs: nothing of the old code may stay, its loop least of all.

import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { hotSwapProbe } from "@earendil-works/pi-roam/v1/testing";

const PLUGIN = fileURLToPath(new URL("../", import.meta.url));

it("GIVEN a running Roam WHEN the plugin is updated THEN none of its old code is left", async () => {
	const report = await hotSwapProbe({ lane: "idle", plugins: [PLUGIN] }, context);
	assert.deepEqual([...report.retained, ...report.applyFailures], [], report.text);
});
