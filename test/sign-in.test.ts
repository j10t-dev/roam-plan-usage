import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PluginError } from "@earendil-works/pi-roam/v1";
import { firstKey, whyNoKey } from "../sign-in.ts";

const refused = async (): Promise<never> => {
	throw new Error("sign in again");
};

describe("firstKey", () => {
	it("GIVEN two accounts WHEN the first can't be used THEN the second's key", async () => {
		assert.equal(await firstKey([refused, async () => undefined, async () => "key"]), "key");
	});

	it("GIVEN no account that gives a key WHEN one refused THEN its refusal", async () => {
		await assert.rejects(firstKey([async () => undefined, refused]), /sign in again/);
	});

	it("GIVEN no account at the company WHEN asked THEN none", async () => {
		assert.equal(await firstKey([async () => undefined]), undefined);
	});
});

describe("whyNoKey", () => {
	it("GIVEN a provider with settings of its own WHEN Roam refuses THEN the log doesn't blame the sign-in", () => {
		const refusal = new PluginError("pi.providers.needs-model", "providers: it needs a model");
		assert.match(whyNoKey(refusal), /settings of its own/);
		assert.match(whyNoKey(new Error("other")), /can't be used/);
	});
});
