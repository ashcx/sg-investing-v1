# Freshness (real dataset)

Prove the built site serves the refreshed real dataset, not the fixture.
The fixture publishes 10 securities, so a four-digit count is decidable
against it from the doctor output alone.

## Serve the built real site

From the repo root, with the site built by
`build-site --data <canonical-data> --out site`:

```bash
node tools/serve.mjs --root <site> --data <site>/data \
  --base /sg-investing-v1/ --port 4173
```

The sprint-pinned instance is
`node tools/serve.mjs --root /tmp/opencode/sg-site-check --data /tmp/opencode/sg-site-check/data --base /sg-investing-v1/ --port 4173`.

## Journey

1. Run `./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/`
   and record the output. Exit 0 means the page, `data/status.json`
   (`last_price_date`, published count, `generated_at`), and
   `data/universe.json` (count agreeing with status) are all healthy.
2. In the browser, open `http://127.0.0.1:4173/sg-investing-v1/#about`.
   Record the About stats verbatim: `Prices up to`, `Last refreshed`,
   `Investments covered`, and `Left out for quality`.
3. Assert against the canonical dataset's `status.json`:
   - `Investments covered` equals `status.securities` and the
     `universe.json` length, and is a four-digit count (the fixture
     produces 10).
   - `Prices up to` equals `status.last_price_date` and is within five
     weekdays of the run date.
   - `Left out for quality` equals the `status.excluded` length.
4. Record any console errors. None is the expectation.

## Interim evidence when no browser harness exists

If the browser tools do not resolve in the session, record
`BLOCKED-HARNESS` with the observed error and use the doctor plus
HTTP/status assertions as interim evidence, labelled as interim:
fetch the served `data/status.json` and `data/universe.json`, assert
the same equalities the About view renders from (`catalog.status` and
`catalog.universe`), and save the outputs. Interim evidence never
relabels itself as the browser journey.

## Sprint 16 record

2026-12-11: served `/tmp/opencode/sg-site-check` (built from the
refreshed, check-data-clean dataset). Doctor exit 0 with 1158
published securities and `last_price_date` 2026-12-10. An interim
doctor plus HTTP/status pass was recorded first when no browser
harness resolved; the harness then became available in the same
session and the About journey was driven in a real browser:
Prices up to 10 Dec 2026, Last refreshed 11 Dec 2026, Investments
covered 1,158, Left out for quality 131, no console errors.
Evidence in `docs/sprint-evidence/sprint-16/t5.txt` (interim section
retained as history, browser addendum as the journey record) and
`freshness-about.jpg`.
