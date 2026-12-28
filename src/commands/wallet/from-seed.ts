import { type Command, Option } from "commander";
import { output } from "../../lib/output.js";
import type { GlobalOptions } from "../../lib/types.js";
import { walletFromSeed } from "../../lib/wallet.js";
import { formatWallet, parseAlgorithm } from "./shared.js";

async function deriveFromSeed(
	seed: string,
	opts: { algorithm?: string; masterAddress?: string },
	globalOpts: GlobalOptions,
) {
	const w = walletFromSeed(seed, {
		algorithm: opts.algorithm ? parseAlgorithm(opts.algorithm) : undefined,
		masterAddress: opts.masterAddress,
	});
	output(formatWallet(w), globalOpts);
}

export function registerFromSeed(wallet: Command, program: Command) {
	wallet
		.command("from-seed")
		.description("Derive a wallet from an existing seed")
		.argument("<seed>", "Base58-encoded seed string")
		.addOption(
			new Option(
				"--algorithm <algorithm>",
				"Key algorithm (default: the seed's own key type)",
			).choices(["ed25519", "secp256k1"]),
		)
		.option("--master-address <address>", "Account this regular key signs for")
		.action(
			(seed: string, opts: { algorithm?: string; masterAddress?: string }) =>
				deriveFromSeed(seed, opts, program.opts() as GlobalOptions),
		);
}
