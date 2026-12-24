# Test Guide

## Run the app locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 — best viewed in a narrow/mobile window. The app is a
mobile-first PWA, so use a narrow browser window (or devtools device emulation) to see the
bottom tab bar layout as intended.

## Automated suites

```bash
node tests/pbt/run_all.mjs   # property-based + smoke tests (no browser)
node run_tests.mjs           # Puppeteer browser integration tests
```

Both suites must pass before a change is considered done. If Puppeteer cannot find Chrome on
this host, run the browser suite with the local cache:

```bash
PUPPETEER_CACHE_DIR=/home/zfang/.cache/puppeteer node run_tests.mjs
```
