import { Command } from "commander";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentFlags, TrustSetFlags } from "xrpl";
import { registerSendCommand } from "../src/commands/tx/send.js";
import { registerTrustSetCommand } from "../src/commands/tx/trust-set.js";

const { submitOrPrepare } = vi.hoisted(() => ({ submitOrPrepare: vi.fn() }));

// Parse real argv, but stop before the network and capture the transaction.
vi.mock("../src/lib/client.js", () => ({
	withClient: (_opts: unknown, fn: (client: unknown) => unknown) => fn({}),
}));
vi.mock("../src/lib/tx.js", async (importOriginal) => ({
	...(await importOriginal<typeof import("../src/lib/tx.js")>()),
	loadWalletForTx: async () => null,
	outputResult: () => {},
	submitOrPrepare,
}));

const ISSUER = "rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B";

async function buildTx(...args: string[]) {
	const program = new Command()
		.exitOverride()
		.configureOutput({ writeErr: () => {} });
	registerSendCommand(program);
	registerTrustSetCommand(program);
	await program.parseAsync(args, { from: "user" });
	return submitOrPrepare.mock.calls[0][2];
}

beforeEach(() => submitOrPrepare.mockReset());

describe("trust-set flags", () => {
	const base = ["trust-set", "USD", ISSUER, "--limit", "100"];

	it("sets no flags by default", async () => {
		expect((await buildTx(...base)).Flags).toBeUndefined();
	});

	it("--no-ripple sets tfSetNoRipple", async () => {
		const tx = await buildTx(...base, "--no-ripple");
		expect(tx.Flags).toBe(TrustSetFlags.tfSetNoRipple);
	});

	it("--clear-no-ripple sets only tfClearNoRipple", async () => {
		const tx = await buildTx(...base, "--clear-no-ripple");
		expect(tx.Flags).toBe(TrustSetFlags.tfClearNoRipple);
	});

	it.each([
		[["--no-ripple", "--clear-no-ripple"]],
		[["--clear-no-ripple", "--no-ripple"]],
	])("rejects %j", async (flags) => {
		await expect(buildTx(...base, ...flags)).rejects.toThrow(
			"cannot be used with",
		);
		expect(submitOrPrepare).not.toHaveBeenCalled();
	});
});

describe("send flags", () => {
	const base = [
		"send",
		"--to",
		ISSUER,
		"--amount",
		"100",
		"--token",
		`USD.${ISSUER}`,
	];

	it("sets no flags by default", async () => {
		expect((await buildTx(...base)).Flags).toBeUndefined();
	});

	it("--no-direct sets tfNoRippleDirect", async () => {
		const tx = await buildTx(...base, "--no-direct");
		expect(tx.Flags).toBe(PaymentFlags.tfNoRippleDirect);
	});

	it("--deliver-min-amount with its token sets DeliverMin", async () => {
		const tx = await buildTx(
			...base,
			"--deliver-min-amount",
			"95",
			"--deliver-min-token",
			`USD.${ISSUER}`,
		);
		expect(tx.Flags).toBe(PaymentFlags.tfPartialPayment);
		expect(tx.DeliverMin).toEqual({
			currency: "USD",
			issuer: ISSUER,
			value: "95",
		});
	});

	it("rejects an empty --deliver-min-amount next to its token", async () => {
		await expect(
			buildTx(
				...base,
				"--deliver-min-amount",
				"",
				"--deliver-min-token",
				`USD.${ISSUER}`,
			),
		).rejects.toThrow("must be used together");
		expect(submitOrPrepare).not.toHaveBeenCalled();
	});

	it.each([
		["--deliver-min-amount", "95", "deliver-min"],
		["--deliver-min-token", `USD.${ISSUER}`, "deliver-min"],
		["--send-max-amount", "105", "send-max"],
		["--send-max-token", "XRP", "send-max"],
	])("rejects %s on its own", async (flag, value, name) => {
		await expect(buildTx(...base, flag, value)).rejects.toThrow(
			`--${name}-amount and --${name}-token must be used together.`,
		);
		expect(submitOrPrepare).not.toHaveBeenCalled();
	});
});
