# Working on ETF Optima Competition

Use Node 22.12+ and Python 3.11. Install the web dependencies with `npm --prefix web ci`. The demo is designed for anonymous use. Never commit environment files, session data or private user records.

- Keep allocation estimation separate from price shocks. The lab consumes whole-unit baskets. Changes to the shock sliders must never change baseline weights.
- Reconcile budget, invested value and cash in paise. Keep percentage points distinct from decimal returns. Use the same calculation for the UI and both exports.
- Preserve evidence of the original ETF Optima application. Describe new contributions and inherited methods separately.
- Run `node --test tests/*.test.mjs`, `python -m pytest -q` and `VITE_PUBLIC_DEMO=1 npm --prefix web run build`. The database integration uses an isolated PGlite instance via PGLITE_MODULE.
- Verify a zero shock, a complete loss, an all-cash basket and the two leadership reversals. Inspect the downloadable sample when changing report layouts.
- Regenerate the saved example with `node research/sample.mjs` only when intended. That command replaces the study model JSON and sample PDF.
