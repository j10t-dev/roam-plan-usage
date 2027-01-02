import type { Limit, Reading } from "./contract.ts";

/** A reading older than this missed its turn, also one that came by way of another computer and the shared folder. */
const OLD_MS = 20 * 60_000;

/** How old something is, in its largest whole unit. */
export type Age = { readonly unit: "minutes" | "hoursShort" | "daysShort"; readonly count: number };

export function ageOf(at: number, now: number): Age {
	const minutes = Math.max(0, Math.floor((now - at) / 60_000));
	if (minutes < 60) return { unit: "minutes", count: minutes };
	if (minutes < 48 * 60) return { unit: "hoursShort", count: Math.floor(minutes / 60) };
	return { unit: "daysShort", count: Math.floor(minutes / (24 * 60)) };
}

export function isOld(at: number, now: number): boolean {
	return now - at > OLD_MS;
}

/** Whether `limit` has started again since it was read: its percentage is of before. */
export function isOver({ resetsAt }: Limit, now: number): boolean {
	return resetsAt !== null && resetsAt <= now;
}

/** The age to show beside `reading`'s five hours; undefined while they can be taken for what is used now. */
export function ageToShow({ at, fiveHours }: Reading, now: number): Age | undefined {
	return isOld(at, now) || (fiveHours !== null && isOver(fiveHours, now)) ? ageOf(at, now) : undefined;
}
