"""Run regression tests against three isolated, temporary changes to the Solidity source."""
import pathlib
import shutil
import subprocess
import tempfile

repo = pathlib.Path(__file__).resolve().parents[1]
changes = [
    ("per-invoice cap", "if (invoiceSpend > key.perInvoiceCap)", "if (invoiceSpend < key.perInvoiceCap)", "testPerInvoiceCap"),
    ("nonce replay", "if (usedOrder[o.buyer][o.nonce]) revert OrderReplayed();", "", "testReplayRejected"),
    ("VAT validation", "if (t.vat != expected) revert VatMismatch(expected, t.vat);", "", "testChangedVatRejected"),
]
with tempfile.TemporaryDirectory(prefix="paybyirn-mutation-") as working:
    contracts = pathlib.Path(working) / "contracts"
    original = repo / "contracts"
    for part in ("src", "test"):
        shutil.copytree(original / part, contracts / part)
    shutil.copy(original / "foundry.toml", contracts)
    (contracts / "lib").symlink_to(original / "lib", target_is_directory=True)
    source = contracts / "src/InvoiceSettlement.sol"
    baseline = source.read_text()
    for label, pattern, replacement, test in changes:
        assert baseline.count(pattern) == 1, f"Missing mutation site for {label}"
        source.write_text(baseline.replace(pattern, replacement))
        result = subprocess.run(["forge", "test", "--offline", "--match-test", "^" + test + r"\("], cwd=contracts, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        if result.returncode != 1 or "[FAIL" not in result.stdout:
            raise SystemExit(f"{label} mutation did not fail the expected assertion\n{result.stdout}")
        print(label + " mutation killed by " + test)
