# LOTLLOG — Axolotl Tank Parameter Log

A simple, nicely designed one-page log for your axolotl tank: record every water change with full water parameters, and keep maintenance for **3 filters** on track — all on one calm, phone-friendly page.

![LOTLLOG screenshot](assets/images/icon.png)

## What it does

- **Latest Water Parameters** — temperature (°F/°C), pH, ammonia (NH₃), nitrite (NO₂⁻), nitrate (NO₃⁻), and hardness (GH/KH), each with a safe-range bar and verdict (Optimal / Safe / Balanced / Watch / Danger) for axolotls.
- **Log Water Change & Parameters** — date, % changed (auto-converts to gallons), temp, pH, ammonia, nitrite, nitrate, GH, KH, conditioner, behavior, and notes in one form.
- **Filter Maintenance Tracker · 3 Systems** — Sponge Filter, Canister Filter, and HOB Filter by default, each with its own care action, last-done date, next-due date, and status pill. Tap **Mark done** to reset the clock, or log a custom action. Filter names, care text, and intervals (in days) are fully editable in Tank Settings.
- **Upcoming Reminders** — next water change, filter care, and parameter check, sorted by due date.
- **Quick Log Reading** — sliders for a fast reading without opening the full form.
- **History chart** — last 30 days for temperature, pH, nitrate, or ammonia, with water-change days highlighted.
- **Recent Log History** — one unified timeline (water changes, readings, filter care) with filters and delete.
- **Tank settings** — tank name, axolotl name, gallons, water-change interval, and default %.

Data is saved in your browser (`localStorage`) on your device — no account needed. Use **Export backup** / **Import backup** in the footer to keep a JSON copy or move devices. Sample history is seeded on first run so you can see how it works; delete any entry with the trash icon.

Ideal axolotl ranges used in the app: 60–64 °F · pH 7.4–7.6 · NH₃ 0 ppm · NO₂⁻ 0 ppm · NO₃⁻ target 5–15 ppm (<20) · GH 7–14 dGH · KH 3–8 dKH.

## Run locally

```bash
pnpm install
pnpm dev:static   # static dev server on http://localhost:3000
pnpm build:static # production build to dist/public
pnpm check        # typecheck
```

## Tech

React + Vite + Tailwind CSS (shadcn/ui components) + Recharts, built from the Manus web starter. The app itself is a static single page (`client/src/pages/Home.tsx`) with domain logic in `client/src/lib/tank.ts`; see `requirements.md` and `architecture.md` for product and design notes.
