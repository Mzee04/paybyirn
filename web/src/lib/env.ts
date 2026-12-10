import { isAddress, type Address, type Chain } from "viem";
import { aevumFork, aevumTestnet, localAnvil } from "@aevum-kit/aevum";

const address = (value: string | undefined): Address | undefined => value && isAddress(value) ? value : undefined;
const block = (value: string | undefined): bigint | undefined => value && /^\d+$/.test(value) ? BigInt(value) : undefined;

interface Network {
  chain: Chain;
  label: string;
  settlement?: Address;
  deployBlock?: bigint;
  hasExplorer: boolean;
}

const networks: Record<string, Network> = {
  aevum: {
    chain: aevumTestnet,
    label: "Aevum testnet",
    settlement: address(process.env.NEXT_PUBLIC_SETTLEMENT_AEVUM),
    deployBlock: block(process.env.NEXT_PUBLIC_DEPLOY_BLOCK_AEVUM),
    hasExplorer: true,
  },
  fork: {
    chain: aevumFork,
    label: "Aevum local fork",
    settlement: address(process.env.NEXT_PUBLIC_SETTLEMENT_FORK),
    deployBlock: block(process.env.NEXT_PUBLIC_DEPLOY_BLOCK_FORK),
    hasExplorer: false,
  },
  local: {
    chain: localAnvil,
    label: "Local Shanghai test",
    settlement: address(process.env.NEXT_PUBLIC_SETTLEMENT_LOCAL),
    deployBlock: block(process.env.NEXT_PUBLIC_DEPLOY_BLOCK_LOCAL),
    hasExplorer: false,
  },
};

const selected = process.env.NEXT_PUBLIC_NETWORKS ?? "aevum";
export const network = Object.hasOwn(networks, selected) ? networks[selected] : networks.aevum;
export const repoUrl = "https://github.com/Mzee04/PayByIRN";
