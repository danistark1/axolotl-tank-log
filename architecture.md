# Axolotl Tank Log — Architecture & Design

## Stack
- Existing Manus web-db-user starter, used as a static site (`pnpm dev:static` / `pnpm build:static`, Vite + React + Tailwind v4). No server/database features enabled; backend starter files remain unused.
- State: React state in `client/src/pages/Home.tsx`, domain types/logic/storage in `client/src/lib/tank.ts`, persisted to `localStorage` key `axolog-v1`. Export/import JSON for backup/moving devices.
- Chart: Recharts (already in starter) single-metric line chart with water-change dots.
- Icons: lucide-react. Toasts: sonner (already wired in App.tsx).

## Data model (tank.ts)
- `TankSettings`: tankName, axolotlName, gallons, waterChangeIntervalDays, defaultChangePct.
- `FilterSystem`: id (sponge|canister|hob), name, subtitle, actionText, intervalDays, lastDoneISO, accent.
- `LogEntry`: id, kind (water-change | reading | filter), dateISO, pctChanged?, gallonsChanged?, params {tempF,pH,ammonia,nitrite,nitrate,gh,kh}, conditioner?, behavior?, filterId?, filterAction?, notes?, createdAt.
- Derived: latest params (scan newest→oldest per field), filter next-due = lastDone + interval, reminder list, tank health status, safe-range evaluation per parameter.

## Design — Clean Lab (user chose option 2, design-reference B)
- Design Movement: bright aquarium-lab notebook — white cards on pale aqua, thin teal borders, clinical but friendly.
- Core Principles: latest readings first; every number gets a safe-range verdict; due dates always visible; logging takes <30 seconds on a phone.
- Color Philosophy: pale aqua background (#eef6f5), white cards, teal primary (#0d9488 family), pink axolotl accent, green/amber/red only for parameter status.
- Layout Paradigm: header action bar → latest-parameters strip → filters + reminders/quick-log row → chart + history row. Single scrolling page, no tabs for core flow.
- Signature Elements: axolotl face logo (SVG, pink external gills), range bars with safe-zone segments and markers, due-date pills.
- Interaction Philosophy: big thumb-friendly buttons, sliders for quick readings, modals for full entries, instant derived updates everywhere.
- Animation: subtle fade/rise on cards, animated slider thumbs; respect reduced motion via CSS defaults.
- Typography: Inter for UI, tight bold headings; tabular numbers for readings.
- Brand Essence: "LOTLLOG — the calm, honest notebook for a cool, clean axolotl tank." Friendly, precise, low-stress.
- Brand Voice: short factual labels. Examples: "20% Water Change + Parameters", "Due in 2 days · Nov 26".
- Signature Brand Color: lagoon teal #0E9594-ish (teal-600), axolotl pink as accent only.
