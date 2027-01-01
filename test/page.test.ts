// The line in the real sidebar: where Roam's own parts stand around it, at both widths, on numbers from a shared folder.

import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { DESKTOP, type OpenedPage, openPage, owner } from "@earendil-works/pi-roam/v1/testing";

const HOUR = 3600;
const now = Math.floor(Date.now() / 1000);
const LINE = "[data-plan-usage]";

let folder: string;
let page: OpenedPage;

before(async () => {
	folder = await mkdtemp(join(tmpdir(), "plan-usage-"));
	process.env.PLAN_USAGE_FOLDER = folder;
	const put = (plan: string, readAt: number, answer: object) =>
		writeFile(join(folder, `${plan}.json`), JSON.stringify({ readAt, answer }));
	const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
	const window = (used_percent: number, hours: number, reset_at: number) => ({
		used_percent,
		limit_window_seconds: hours * HOUR,
		reset_at,
	});
	await put("claude", now - 60, {
		five_hour: { utilization: 42, resets_at: iso(now + HOUR) },
		seven_day: { utilization: 27, resets_at: iso(now + 100 * HOUR) },
	});
	await put("chatgpt", now - 60, {
		rate_limit: {
			primary_window: window(91, 5, now + 3 * HOUR),
			secondary_window: window(18, 168, now + 150 * HOUR),
		},
	});
	await put("google", now - 3 * HOUR, {
		session_pct: 4,
		session_reset: iso(now - HOUR),
		weekly_pct: 20,
		weekly_reset: iso(now + 90 * HOUR),
	});
	const plugin = fileURLToPath(new URL("../", import.meta.url));
	page = await openPage({ plugins: [plugin], as: owner, viewport: DESKTOP }, context);
	await page.open("/?app=pi.coding.app");
});
after(async () => {
	await page?.close(context);
	await rm(folder, { recursive: true, force: true });
});

describe("the line at the foot of the sidebar", () => {
	it("GIVEN readings, one of them old WHEN the owner looks THEN each percentage, the old one with its age", async () => {
		await page.browser.wait(`document.querySelector('${LINE}')?.textContent.includes("42%")`);

		assert.deepEqual(
			await page.browser.evaluate(
				`[...document.querySelectorAll('${LINE} [data-plan]')].map((plan) => [plan.dataset.plan, plan.textContent, plan.dataset.level])`,
			),
			[
				["claude", "42%", "low"],
				["chatgpt", "91%", "full"],
				["google", "4%3h", "unknown"],
			],
		);
	});

	it("GIVEN the sidebar WHEN shown and folded THEN the line stands right above the Pi mark, or is gone with the rows", async () => {
		const gap = `(() => {
			const shown = (found) => [...document.querySelectorAll(found)].find((each) => each.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }));
			const line = shown('${LINE}');
			if (line === undefined) return "no line";
			const foot = shown("[data-coding-rail-foot]").getBoundingClientRect();
			const { bottom } = line.getBoundingClientRect();
			return foot.top - bottom >= 0 && foot.top - bottom < 30 ? "above the foot" : "elsewhere";
		})()`;
		assert.equal(await page.browser.evaluate(gap), "above the foot");

		await page.browser.click("[data-coding-rail-collapse]");
		await page.browser.wait(`${gap} === "no line"`);
		await page.browser.click("[data-coding-rail-collapse]");
		await page.browser.wait(`${gap} === "above the foot"`);
	});

	it("GIVEN the line WHEN pressed THEN every limit and when it starts again", async () => {
		await page.browser.click(LINE);
		await page.browser.wait(`document.querySelector("[data-plan-usage-details]") !== null`);

		const details = String(
			await page.browser.evaluate(`document.querySelector("[data-plan-usage-details]").innerText`),
		);
		assert.match(details, /5 hours\s+resets \d\d:\d\d.*\s+42%/);
		assert.match(details, /Week\s+resets \w{3} \d\d:\d\d.*\s+27%/);
		assert.match(details, /Google Antigravity\s+read 3h ago/);
		assert.deepEqual(
			await page.browser.evaluate(
				`[...document.querySelectorAll("[data-plan-usage-details] [data-level]")].map((percent) => percent.dataset.level)`,
			),
			["low", "low", "full", "low", "unknown", "unknown"],
		);
		assert.deepEqual(page.browser.errors.splice(0), []);
	});
});
