/** A company's answer, or why there is none and how long it asks to wait (0: it doesn't). */
export type Outcome =
	| { readonly kind: "answer"; readonly body: unknown }
	| { readonly kind: "none"; readonly why: string; readonly waitMs: number };

const LONGEST_MS = 20_000;

/**
 * Asks `address` with a sign-in in `headers`, which goes nowhere else, until `stopped`. Never rejects, and no reason
 * repeats a header.
 */
export async function ask(
	address: string,
	headers: Readonly<Record<string, string>>,
	stopped: AbortSignal,
): Promise<Outcome> {
	try {
		const response = await fetch(address, {
			headers: { accept: "application/json", "user-agent": "roam-plan-usage", ...headers },
			redirect: "error",
			signal: AbortSignal.any([stopped, AbortSignal.timeout(LONGEST_MS)]),
		});
		if (response.ok) return { kind: "answer", body: await response.json() };
		const waitMs = Number(response.headers.get("retry-after")) * 1000 || 0;
		return { kind: "none", why: `it answered ${response.status}`, waitMs };
	} catch {
		// The error's own words may quote the request.
		return { kind: "none", why: "no answer that can be read", waitMs: 0 };
	}
}
