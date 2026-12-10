SHELL := /bin/bash
.DEFAULT_GOAL := check
PNPM ?= pnpm
AEVUM_RPC ?= https://rpc-test.qday.info

.PHONY: install build test test-fork check mutation anvil fork dev

install:
	@if test -e .git; then git submodule update --init --recursive; else test -f contracts/lib/forge-std/src/Test.sol && test -f contracts/lib/openzeppelin-contracts/contracts/utils/cryptography/EIP712.sol; fi
	$(PNPM) install --frozen-lockfile

build:
	cd contracts && forge build
	node tools/check-shanghai.mjs contracts/out
	$(PNPM) --filter web build

test:
	cd contracts && forge test --no-match-path 'test/fork/*' -vv
	$(PNPM) exec vitest run

test-fork:
	cd contracts && forge test --match-path 'test/fork/*' --fork-url $(AEVUM_RPC) -vv

check: build test
	$(PNPM) --filter web typecheck

mutation:
	python3 scripts/mutation-check.py

anvil:
	anvil --hardfork shanghai --host 127.0.0.1

fork:
	anvil --fork-url $(AEVUM_RPC) --hardfork shanghai --chain-id 440050 --host 127.0.0.1 --port 8555

dev:
	$(PNPM) --filter web dev --hostname 127.0.0.1 --port 3018
