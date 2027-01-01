// A folder on Roam's computer through which a bar on another computer shows the same numbers: Roam puts there what it
// read, and may find there what only that computer can read. It is used only if someone made it.

import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type EpochMs, epochOf } from "@earendil-works/pi-roam/v1";
import type { Plan } from "./contract.ts";

/** An answer about a plan, and when it was read. */
export type Dated = { readonly at: EpochMs; readonly answer: unknown };

/** Puts an answer into `folder` for others to read, whole or not at all; nothing where there is no such folder. */
export async function share(folder: string, plan: Plan, { at, answer }: Dated): Promise<void> {
	const file = fileOf(folder, plan);
	try {
		await writeFile(`${file}.new`, JSON.stringify({ readAt: Math.floor(at / 1000), answer }), { mode: 0o644 });
		await rename(`${file}.new`, file);
	} catch (error) {
		if (!isMissing(error)) throw error;
	}
}

/** What another computer put into `folder` about `plan`; null for nothing, or nothing that can be read. */
export async function readShared(folder: string, plan: Plan): Promise<Dated | null> {
	let said: unknown;
	try {
		said = JSON.parse(await readFile(fileOf(folder, plan), "utf8"));
	} catch (error) {
		if (isMissing(error) || error instanceof SyntaxError) return null;
		throw error;
	}
	if (typeof said !== "object" || said === null || !("readAt" in said) || !("answer" in said)) return null;
	// A time still to come would never age; a minute is what two clocks may differ.
	if (typeof said.readAt !== "number" || said.readAt * 1000 > Date.now() + 60_000) return null;
	return { at: epochOf(said.readAt * 1000), answer: said.answer };
}

function fileOf(folder: string, plan: Plan): string {
	return join(folder, `${plan}.json`);
}

function isMissing(error: unknown): boolean {
	return error instanceof Error && "code" in error && error.code === "ENOENT";
}
