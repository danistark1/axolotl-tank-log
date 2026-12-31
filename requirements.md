# Axolotl Tank Log — Requirements

## User request
Build a simple, nicely designed one-page axolotl tank parameter log to record every water change, with water parameters and filter maintenance for 3 types of filters. Push to GitHub when done.

## Product requirements
- One page, phone-friendly, Clean Lab visual direction (chosen by user): bright aqua-white, tidy cards, teal primary actions.
- Header shows tank status pill (derived from latest readings), tank name/size, and quick actions: "Log Water Change & Parameters" and "Filter Maintenance".
- Latest Water Parameters: temperature (°F/°C), pH, ammonia (NH₃), nitrite (NO₂⁻), nitrate (NO₃⁻), hardness GH/KH — each with axolotl safe-range bar and status (Optimal / Safe / Balanced / Warning / Danger). Axolotl ranges: temp 60–64 °F optimal, pH 7.4–7.6 optimal, ammonia 0, nitrite 0, nitrate target 5–15 ppm (<20 safe), GH 7–14 dGH, KH 3–8 dKH.
- Filter Maintenance Tracker for 3 systems (editable names/defaults):
  - Sponge Filter — gentle biological, rinse in tank water, default every 14 days.
  - Canister Filter — main bio & mechanical, clean media & inspect impeller, default every 56 days.
  - HOB Filter — mechanical & chemical, rinse pre-filter / replace pad, default every 14 days.
  Each card shows actions, last done (relative), next due date, and status pill (Good / On Track / Due Soon / Overdue). Logging maintenance resets the due date. Names, action text, interval and last-done date are editable.
- Upcoming Reminders: next water change, due/overdue filter care, and parameter check, sorted by due date.
- Quick Log Reading: sliders + numeric readouts for temp/pH/ammonia/nitrite/nitrate that save a parameter-only entry in one tap.
- Log Water Change form: date, % changed (with auto gallons), temperature, pH, ammonia, nitrite, nitrate, GH, KH, conditioner used, behavior/notes. Saving updates Latest Parameters, reminders, chart and history.
- Filter Maintenance form: choose one of the 3 filters, action (rinse/clean/replace/inspect/custom), date, notes.
- History: parameter chart (last 30 days, switchable metric: temperature/pH/nitrate/ammonia) and a unified Recent Log History timeline (water changes, readings, filter care) with type filters and delete.
- Tank settings: tank name, axolotl name, tank gallons, water-change interval days and default %.
- Persistence: everything stored in the browser (localStorage) on this device; seed sample history on first run so the page demonstrates value immediately and can be deleted. Export/import JSON backup.
- No account, no server, no database needed for this static one-pager.

## Out of scope
- Multi-tank/multi-user sync, cloud backup, notifications, dosing calculators.
