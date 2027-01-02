// Getting the sign-in of a plan from Roam, which may hold several accounts of one company.

import { PluginError } from "@earendil-works/pi-roam/v1";

/** The first key one of `accounts` gives. Where none does and one refused, rejects with the first refusal. */
export async function firstKey(accounts: readonly (() => Promise<string | undefined>)[]): Promise<string | undefined> {
	const refusals: unknown[] = [];
	for (const account of accounts) {
		try {
			const key = await account();
			if (key !== undefined) return key;
		} catch (error) {
			refusals.push(error);
		}
	}
	if (refusals.length > 0) throw refusals[0];
	return undefined;
}

/** Why Roam gave no key, for its log. */
export function whyNoKey(refusal: unknown): string {
	// Roam then gives a key for a request of one model alone, and tells no plugin what such a request has to name.
	return refusal instanceof PluginError && refusal.code === "pi.providers.needs-model"
		? "Roam gives no sign-in for it while its provider has settings of its own"
		: "its sign-in can't be used";
}
