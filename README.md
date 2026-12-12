# CSV Dedupe & Merge

Drop two or more CSV files, choose the columns that identify a duplicate, and the tool merges matching rows into one record per key. For each group it keeps the most complete record as the base, fills blanks from the other records, and flags any column where the records disagree so you can review conflicts side by side. It exports a single deduplicated CSV plus a change log CSV.

All processing happens in the browser. Nothing is uploaded and no network requests are made.

## Capability beyond the earlier projects

Unlike the earlier CSV tools in this portfolio, this one performs **cross-file record linkage and conflict reconciliation**: it groups rows across multiple files by a user-chosen (possibly composite) key, scores each record by completeness, merges fields, and surfaces per-column conflicts with their source file. It also emits a per-key change log.

## How to run

Open `index.html` directly from the file system in a modern browser. No server, build step, or install is required.

1. Drop two or more `.csv` files onto the drop zone (or click to choose).
2. Tick the key column(s) that identify a duplicate.
3. Click **Merge duplicates**.
4. Review the merged rows, conflicts, and change log tabs.
5. Use **Export deduplicated CSV** and **Export change log CSV**.

## How to test

Requires Node.js (any recent LTS). From the project root:

```
node tests/logic.test.js
```

Expected output:

```
ok - 30 checks passed
```

The test suite uses only Node's built-in `assert` and exits non-zero on failure.

## Limits

- CSV parsing handles quoted fields, escaped quotes, and CRLF/LF line endings, but assumes a single header row and comma delimiters. Semicolon/tab delimiters are not auto-detected.
- Key matching is case-insensitive and trims surrounding whitespace, but does not normalise internal whitespace, punctuation, or Unicode forms.
- "Most complete" means the record with the most non-blank fields across the union of all columns; ties go to the first record seen.
- Conflicts are reported when non-blank values differ after case-insensitive comparison; the base record's value is kept in the merged output.
- Very large files are limited by browser memory; there is no streaming.
- No persistence: closing the tab discards everything.

## Repository

Public repository: `agent-csv-dedupe-merge`
