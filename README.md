# rgaa-assist

An audit assistant for RGAA 4.1.2. It examines declared pages and states in Chromium and organises evidence for a human reviewer. Every coverage entry is still disabled. A completed command says that the run finished. It gives no conformance decision.

## Use the local CLI

Use Node 24, the pnpm version pinned in `package.json` and the matching Playwright Chromium browser. From a prepared checkout, run these commands on a sample you control.

```sh
node src/cli/main.ts check-sample sample.json
node src/cli/main.ts audit sample.json --out runs/first
```

Choose a **new folder**. The audit saves `run.json`, then publishes `grid.csv` and `report.html` in the sample's report language. The `evidence/` folder stays empty. The HTML report opens offline. Start with the work lists, or find a page or criterion directly. A question links to the individual record where available and otherwise to the surrounding criterion. Use the return link to resume that question. The English and French reports both retain the official French questions, themes and criterion titles. Open the sections you need before printing. The CSV grid is for manual transcription. Its page cells show the process result. NT covers both cases awaiting review and untested cases. Use the HTML or JSON to distinguish them.

To make a second language version, put a copy of the saved run in a separate private folder. Each command below creates one output beside the copy. Existing outputs are refused.

```sh
mkdir runs/french
cp runs/first/run.json runs/french/run.json
node src/cli/main.ts report runs/french/run.json --format html --lang fr
node src/cli/main.ts report runs/french/run.json --format csv --lang fr
```

Keep run folders private and stable. The saved `run.json` can include the sample’s fill values and session file path. The HTML omits those fields. Evidence can contain page text, including text from authenticated pages. Check the files before sharing. After an output failure, check which files were saved. Each published file remains in place.

## Project records

- [M4 gate report](docs/m4/gate-report.md) and [pending human review](docs/m4/human-review.md)
- [Current reporting work and verification](docs/m4-status.md)
- [Specification and command exit codes](docs/spec.md#11-interfaces)
- [Report structure](docs/m4/report-structure.md) and [privacy rules](docs/m4/privacy-design.md)
- [Decisions](docs/decisions.md) and [usage log](docs/cost-log.md)

Run `pnpm typecheck`, `pnpm test` and `pnpm test:privacy` in sequence. Both test suites check for leftover temporary files. Run `node scripts/check-report-working-set.ts` separately to compare the 97 synthetic working cases with the M3 baseline.

The [GitHub self-audit](.github/workflows/report-self-audit.yml) runs on manual dispatch. From this checkout, use `gh workflow run report-self-audit.yml --ref main` to check the English and French HTML and Linux filename handling. The human WCAG 2.2 AA review still has to cover the final presentation.
