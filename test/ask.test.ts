import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { ask } from "../ask.ts";

describe("asking a company", () => {
	let company: Server;
	let address: string;
	before(async () => {
		company = createServer((request, response) => {
			if (request.url === "/usage" && request.headers.authorization === "Bearer key")
				return response.end('{"five_hour":{"utilization":42}}');
			if (request.url === "/busy") return response.writeHead(429, { "retry-after": "1800" }).end();
			if (request.url === "/moved") return response.writeHead(302, { location: "/usage" }).end();
			if (request.url === "/text") return response.end("<html>");
			return response.writeHead(401).end("Bearer key is wrong");
		});
		await new Promise<void>((resolve) => company.listen(0, "127.0.0.1", resolve));
		address = `http://127.0.0.1:${(company.address() as AddressInfo).port}`;
	});
	after(() => company.close());

	for (const [path, outcome] of [
		["/usage", { kind: "answer", body: { five_hour: { utilization: 42 } } }],
		["/busy", { kind: "none", why: "it answered 429", waitMs: 1_800_000 }],
		["/refused", { kind: "none", why: "it answered 401", waitMs: 0 }],
		["/text", { kind: "none", why: "no answer that can be read", waitMs: 0 }],
	] as const)
		it(`GIVEN ${path} WHEN asked THEN ${outcome.kind === "answer" ? "its answer" : outcome.why}`, async () => {
			assert.deepEqual(await ask(`${address}${path}`, { authorization: "Bearer key" }), outcome);
		});

	it("GIVEN an address that sends one on WHEN asked THEN the sign-in doesn't follow", async () => {
		assert.deepEqual(await ask(`${address}/moved`, { authorization: "Bearer key" }), {
			kind: "none",
			why: "no answer that can be read",
			waitMs: 0,
		});
	});
});
