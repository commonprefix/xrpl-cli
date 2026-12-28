import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ECDSA, Wallet } from "xrpl";
import { registerFromSeed } from "../src/commands/wallet/from-seed.js";
import { registerImport } from "../src/commands/wallet/import.js";
import {
	encryptSeed,
	loadKeystore,
	saveKeystore,
} from "../src/lib/keystore.js";
import type { GlobalOptions } from "../src/lib/types.js";
import { loadWallet } from "../src/lib/wallet.js";

function generate(algorithm: ECDSA) {
	const { seed, address } = Wallet.generate(algorithm);
	return { algorithm, seed: seed as string, address };
}

const SECP256K1 = generate(ECDSA.secp256k1);
const ED25519 = generate(ECDSA.ed25519);
// The account xrpl 4.x derives from the secp256k1 seed by default.
const WRONG_ADDRESS = Wallet.fromSeed(SECP256K1.seed, {
	algorithm: ECDSA.ed25519,
}).address;

const opts = (o: Partial<GlobalOptions>) => o as GlobalOptions;

describe("seed key type", () => {
	let dir: string;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "xrpl-seed-"));
		vi.stubEnv("XDG_CONFIG_HOME", dir);
	});

	afterEach(() => {
		vi.unstubAllEnvs();
		vi.restoreAllMocks();
		rmSync(dir, { recursive: true, force: true });
	});

	async function runWallet(...args: string[]) {
		const log = vi.spyOn(console, "log").mockImplementation(() => {});
		const program = new Command().option("--json", "", false);
		const wallet = program.command("wallet");
		registerFromSeed(wallet, program);
		registerImport(wallet, program);
		await program.parseAsync(["--json", "wallet", ...args], { from: "user" });
		return JSON.parse(log.mock.calls[0][0]);
	}

	it.each([
		SECP256K1,
		ED25519,
	])("--seed signs for the $algorithm account", async (key) => {
		const wallet = await loadWallet(opts({ seed: key.seed }));
		expect(wallet.address).toBe(key.address);
	});

	it("--keyfile signs for the secp256k1 account", async () => {
		const keyfile = join(dir, "key.json");
		writeFileSync(keyfile, JSON.stringify({ seed: SECP256K1.seed }));
		const wallet = await loadWallet(opts({ keyfile }));
		expect(wallet.address).toBe(SECP256K1.address);
	});

	it("wallet import saves the secp256k1 address and --from uses it", async () => {
		const saved = await runWallet(
			"import",
			"alice",
			"--seed",
			SECP256K1.seed,
			"--unsafe-password",
			"pw",
		);
		expect(saved.address).toBe(SECP256K1.address);
		const wallet = await loadWallet(opts({ from: "alice", password: "pw" }));
		expect(wallet.address).toBe(SECP256K1.address);
	});

	it("--from keeps the address of a keystore saved by an older version", async () => {
		saveKeystore(encryptSeed("old", SECP256K1.seed, WRONG_ADDRESS, "pw"));
		expect(loadKeystore("old").address).toBe(WRONG_ADDRESS);
		const wallet = await loadWallet(opts({ from: "old", password: "pw" }));
		expect(wallet.address).toBe(WRONG_ADDRESS);
	});

	it("wallet from-seed follows the seed unless --algorithm is given", async () => {
		const inferred = await runWallet("from-seed", SECP256K1.seed);
		expect(inferred.address).toBe(SECP256K1.address);
		vi.restoreAllMocks();
		const forced = await runWallet(
			"from-seed",
			SECP256K1.seed,
			"--algorithm",
			"ed25519",
		);
		expect(forced.address).toBe(WRONG_ADDRESS);
	});
});
