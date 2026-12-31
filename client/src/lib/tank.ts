export type LogKind = "water-change" | "reading" | "filter";

export interface WaterParams {
  tempF?: number;
  ph?: number;
  ammonia?: number;
  nitrite?: number;
  nitrate?: number;
  gh?: number;
  kh?: number;
}

export interface LogEntry {
  id: string;
  kind: LogKind;
  dateISO: string; // yyyy-mm-dd
  pctChanged?: number;
  gallonsChanged?: number;
  params?: WaterParams;
  conditioner?: string;
  behavior?: string;
  filterId?: string;
  filterAction?: string;
  notes?: string;
  createdAt: number;
}

export interface FilterSystem {
  id: string;
  name: string;
  subtitle: string;
  actionText: string;
  intervalDays: number;
  lastDoneISO: string; // yyyy-mm-dd
}

export interface TankSettings {
  tankName: string;
  axolotlName: string;
  gallons: number;
  waterChangeIntervalDays: number;
  defaultChangePct: number;
}

export interface TankState {
  settings: TankSettings;
  filters: FilterSystem[];
  entries: LogEntry[];
}

export const STORAGE_KEY = "axolog-v1";

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

export function todayISO(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return todayISO(d);
}

export function daysBetween(fromISO: string, toISO: string): number {
  const ms = parseISO(toISO).getTime() - parseISO(fromISO).getTime();
  return Math.round(ms / 86400000);
}

export function fmtDate(iso: string): string {
  return parseISO(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function fmtDateYear(iso: string): string {
  return parseISO(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function relDays(iso: string, today = todayISO()): string {
  const diff = daysBetween(iso, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff > 1) return `${diff} days ago`;
  if (diff === -1) return "Tomorrow";
  return `In ${-diff} days`;
}

export function dueLabel(iso: string, today = todayISO()): string {
  const diff = daysBetween(today, iso); // positive = future
  if (diff === 0) return "Due today";
  if (diff === 1) return "Due tomorrow";
  if (diff > 1) return `Due in ${diff} days`;
  if (diff === -1) return "Overdue by 1 day";
  return `Overdue by ${-diff} days`;
}

export function fToC(f: number): number {
  return ((f - 32) * 5) / 9;
}

export function trimNum(n: number, digits = 1): string {
  return Number(n.toFixed(digits)).toString();
}

/* ---------- Safe ranges for axolotls ---------- */

export type ParamStatus = "optimal" | "safe" | "balanced" | "warning" | "danger" | "unknown";

export interface ParamDef {
  key: keyof WaterParams;
  label: string;
  unit: string;
  min: number;
  max: number;
  safeMin: number;
  safeMax: number;
  optimalMin: number;
  optimalMax: number;
  warnMargin: number; // distance beyond safe range that is warning vs danger
  step: number;
  decimals: number;
  hint: string;
}

export const PARAM_DEFS: ParamDef[] = [
  {
    key: "tempF", label: "Water Temperature", unit: "°F",
    min: 50, max: 80, safeMin: 59, safeMax: 64, optimalMin: 60, optimalMax: 64,
    warnMargin: 2, step: 0.1, decimals: 1, hint: "Optimal (Cool)",
  },
  {
    key: "ph", label: "pH Level", unit: "",
    min: 6, max: 8.5, safeMin: 7.2, safeMax: 7.8, optimalMin: 7.4, optimalMax: 7.6,
    warnMargin: 0.2, step: 0.1, decimals: 1, hint: "Optimal",
  },
  {
    key: "ammonia", label: "Ammonia (NH₃)", unit: "ppm",
    min: 0, max: 2, safeMin: 0, safeMax: 0, optimalMin: 0, optimalMax: 0,
    warnMargin: 0.25, step: 0.25, decimals: 2, hint: "0 ppm · Safe",
  },
  {
    key: "nitrite", label: "Nitrite (NO₂⁻)", unit: "ppm",
    min: 0, max: 2, safeMin: 0, safeMax: 0, optimalMin: 0, optimalMax: 0,
    warnMargin: 0.25, step: 0.25, decimals: 2, hint: "0 ppm · Safe",
  },
  {
    key: "nitrate", label: "Nitrate (NO₃⁻)", unit: "ppm",
    min: 0, max: 40, safeMin: 0, safeMax: 20, optimalMin: 5, optimalMax: 15,
    warnMargin: 5, step: 1, decimals: 0, hint: "Safe (Target: 5–15 ppm)",
  },
  {
    key: "gh", label: "Hardness — GH", unit: "dGH",
    min: 0, max: 20, safeMin: 7, safeMax: 14, optimalMin: 7, optimalMax: 14,
    warnMargin: 3, step: 1, decimals: 0, hint: "GH 7–14",
  },
  {
    key: "kh", label: "Hardness — KH", unit: "dKH",
    min: 0, max: 12, safeMin: 3, safeMax: 8, optimalMin: 3, optimalMax: 8,
    warnMargin: 2, step: 1, decimals: 0, hint: "KH 3–8",
  },
];

export function paramDef(key: keyof WaterParams): ParamDef {
  return PARAM_DEFS.find((d) => d.key === key)!;
}

export function evaluateParam(key: keyof WaterParams, value: number | undefined): ParamStatus {
  if (value === undefined || Number.isNaN(value)) return "unknown";
  const d = paramDef(key);
  if (value >= d.optimalMin && value <= d.optimalMax) {
    if (key === "ammonia" || key === "nitrite") return "safe";
    if (key === "gh" || key === "kh") return "balanced";
    return "optimal";
  }
  if (value >= d.safeMin && value <= d.safeMax) return "safe";
  const below = d.safeMin - value;
  const above = value - d.safeMax;
  const dist = Math.max(below, above);
  return dist <= d.warnMargin ? "warning" : "danger";
}

export function statusLabel(status: ParamStatus): string {
  switch (status) {
    case "optimal": return "Optimal";
    case "safe": return "Safe";
    case "balanced": return "Balanced";
    case "warning": return "Watch";
    case "danger": return "Danger";
    default: return "No reading";
  }
}

/* ---------- Derived state ---------- */

export function latestParams(entries: LogEntry[]): WaterParams {
  const sorted = [...entries].sort(
    (a, b) => b.dateISO.localeCompare(a.dateISO) || b.createdAt - a.createdAt
  );
  const out: WaterParams = {};
  for (const e of sorted) {
    if (!e.params) continue;
    (Object.keys(e.params) as (keyof WaterParams)[]).forEach((k) => {
      if (out[k] === undefined && e.params![k] !== undefined) out[k] = e.params![k];
    });
  }
  return out;
}

export function latestEntryDate(entries: LogEntry[], kind?: LogKind): string | null {
  const filtered = kind ? entries.filter((e) => e.kind === kind) : entries;
  if (!filtered.length) return null;
  return [...filtered].sort((a, b) => b.dateISO.localeCompare(a.dateISO))[0].dateISO;
}

export function filterNextDue(f: FilterSystem): string {
  return addDaysISO(f.lastDoneISO, f.intervalDays);
}

export function filterStatus(f: FilterSystem, today = todayISO()): "good" | "soon" | "overdue" {
  const diff = daysBetween(today, filterNextDue(f));
  if (diff < 0) return "overdue";
  if (diff <= 3) return "soon";
  return "good";
}

export interface Reminder {
  id: string;
  title: string;
  detail: string;
  dueISO: string;
  tone: "due" | "soon" | "ok";
  filterId?: string;
}

export function buildReminders(state: TankState, today = todayISO()): Reminder[] {
  const out: Reminder[] = [];
  const lastChange = latestEntryDate(state.entries, "water-change");
  const wcDue = lastChange
    ? addDaysISO(lastChange, state.settings.waterChangeIntervalDays)
    : today;
  const wcDiff = daysBetween(today, wcDue);
  out.push({
    id: "water-change",
    title: "Water Change Due",
    detail: `${state.settings.defaultChangePct}% partial water change`,
    dueISO: wcDue,
    tone: wcDiff < 0 ? "due" : wcDiff <= 2 ? "soon" : "ok",
  });
  for (const f of state.filters) {
    const due = filterNextDue(f);
    const diff = daysBetween(today, due);
    out.push({
      id: `filter-${f.id}`,
      title: `${f.name} Maintenance`,
      detail: f.actionText,
      dueISO: due,
      tone: diff < 0 ? "due" : diff <= 3 ? "soon" : "ok",
      filterId: f.id,
    });
  }
  const lastReading = latestEntryDate(state.entries);
  const testDue = lastReading
    ? addDaysISO(lastReading, state.settings.waterChangeIntervalDays)
    : today;
  const testDiff = daysBetween(today, testDue);
  out.push({
    id: "test",
    title: "Parameter Check",
    detail: "Full testing due",
    dueISO: testDue,
    tone: testDiff < 0 ? "due" : testDiff <= 2 ? "soon" : "ok",
  });
  return out.sort((a, b) => a.dueISO.localeCompare(b.dueISO));
}

export function tankHealth(params: WaterParams): { label: string; tone: "good" | "watch" | "danger" | "unknown" } {
  const keys: (keyof WaterParams)[] = ["tempF", "ph", "ammonia", "nitrite", "nitrate"];
  const statuses = keys.map((k) => evaluateParam(k, params[k])).filter((s) => s !== "unknown");
  if (!statuses.length) return { label: "No readings yet", tone: "unknown" };
  if (statuses.some((s) => s === "danger")) return { label: "Needs attention", tone: "danger" };
  if (statuses.some((s) => s === "warning")) return { label: "Watch closely", tone: "watch" };
  const t = params.tempF !== undefined ? ` · ${trimNum(params.tempF)}°F` : "";
  return { label: `Healthy & Stable${t}`, tone: "good" };
}

/* ---------- Seed / defaults ---------- */

export function seedState(): TankState {
  const t = todayISO();
  const daysAgo = (n: number) => addDaysISO(t, -n);
  const mk = (
    kind: LogKind, ago: number, rest: Partial<LogEntry>
  ): LogEntry => ({
    id: uid(),
    kind,
    dateISO: daysAgo(ago),
    createdAt: Date.now() - ago * 86400000,
    ...rest,
  });
  return {
    settings: {
      tankName: "Boba (40 Gal)",
      axolotlName: "Boba",
      gallons: 40,
      waterChangeIntervalDays: 7,
      defaultChangePct: 20,
    },
    filters: [
      {
        id: "sponge",
        name: "Sponge Filter",
        subtitle: "Gentle Biological",
        actionText: "Rinse in tank water",
        intervalDays: 14,
        lastDoneISO: daysAgo(12),
      },
      {
        id: "canister",
        name: "Canister Filter",
        subtitle: "Main Bio & Mechanical",
        actionText: "Clean media & inspect impeller",
        intervalDays: 56,
        lastDoneISO: daysAgo(35),
      },
      {
        id: "hob",
        name: "HOB Filter",
        subtitle: "Mechanical & Chemical",
        actionText: "Rinse pre-filter / replace pad",
        intervalDays: 14,
        lastDoneISO: daysAgo(12),
      },
    ],
    entries: [
      mk("water-change", 21, {
        pctChanged: 20, gallonsChanged: 8,
        params: { tempF: 61.0, ph: 7.4, ammonia: 0, nitrite: 0, nitrate: 15, gh: 8, kh: 4 },
        conditioner: "Prime", notes: "Weekly partial change",
      }),
      mk("filter", 12, {
        filterId: "sponge", filterAction: "Rinsed",
        params: { tempF: 61.5, ph: 7.5 },
        notes: "Rinsed in tank water",
      }),
      mk("water-change", 7, {
        pctChanged: 25, gallonsChanged: 10,
        params: { tempF: 62.0, ph: 7.4, ammonia: 0, nitrite: 0, nitrate: 12, gh: 8, kh: 4 },
        conditioner: "Prime", notes: "Weekly partial change",
      }),
      mk("water-change", 0, {
        pctChanged: 20, gallonsChanged: 8,
        params: { tempF: 61.8, ph: 7.4, ammonia: 0, nitrite: 0, nitrate: 10, gh: 8, kh: 4 },
        conditioner: "Prime", behavior: "Active, gills fluffy", notes: "Boba active, gills fluffy, water clear",
      }),
    ],
  };
}

export function emptyState(): TankState {
  const t = todayISO();
  return {
    settings: {
      tankName: "My Axolotl Tank",
      axolotlName: "Axolotl",
      gallons: 40,
      waterChangeIntervalDays: 7,
      defaultChangePct: 20,
    },
    filters: [
      { id: "sponge", name: "Sponge Filter", subtitle: "Gentle Biological", actionText: "Rinse in tank water", intervalDays: 14, lastDoneISO: t },
      { id: "canister", name: "Canister Filter", subtitle: "Main Bio & Mechanical", actionText: "Clean media & inspect impeller", intervalDays: 56, lastDoneISO: t },
      { id: "hob", name: "HOB Filter", subtitle: "Mechanical & Chemical", actionText: "Rinse pre-filter / replace pad", intervalDays: 14, lastDoneISO: t },
    ],
    entries: [],
  };
}

export function loadState(): TankState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TankState;
      if (parsed && parsed.settings && Array.isArray(parsed.filters) && Array.isArray(parsed.entries)) {
        return parsed;
      }
    }
  } catch {
    /* fall through to seed */
  }
  const seeded = seedState();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded)); } catch { /* ignore */ }
  return seeded;
}

export function saveState(state: TankState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}
