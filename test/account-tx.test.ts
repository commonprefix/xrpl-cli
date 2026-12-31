import { Command } from "commander";
import { describe, expect, it, vi } from "vitest";
import { registerAccountTx } from "../src/commands/account/tx.js";

const request = vi.hoisted(() => vi.fn().mockResolvedValue({ result: {} }));
vi.mock("../src/lib/client.js", () => ({
	withClient: (
		_opts: unknown,
		run: (client: { request: typeof request }) => Promise<void>,
	) => run({ request }),
}));
vi.mock("../src/lib/output.js", () => ({ output: vi.fn() }));

describe("account-tx pagination", () => {
	it.each([
		{
			input: '{"ledger":98918099,"seq":20}',
			expected: { ledger: 98918099, seq: 20 },
		},
		{ input: '  {"cursor":["abc",1]}', expected: { cursor: ["abc", 1] } },
		{ input: '["a",2]', expected: ["a", 2] },
		{ input: '"[1,2]"', expected: "[1,2]" },
		{ input: "opaque:123", expected: "opaque:123" },
		{ input: "123", expected: "123" },
		{ input: "{opaque}", expected: "{opaque}" },
		{ input: undefined, expected: undefined },
	])("sends $input as the original marker", async ({ input, expected }) => {
		request.mockClear();
		const program = new Command().option("--json");
		registerAccountTx(program);
		const args = ["--json", "account-tx", "rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh"];
		if (input !== undefined) args.push("--marker", input);
		await program.parseAsync(args, { from: "user" });

		expect(request).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ command: "account_tx", marker: expected }),
		);
	});
});
