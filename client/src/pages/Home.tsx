import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle, Bell, CalendarDays, CheckCircle2, Droplets, Download, Filter,
  FlaskConical, History, Leaf, Plus, RefreshCw, Settings2, Trash2, Upload, Wrench, Zap,
} from "lucide-react";
import {
  CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  PARAM_DEFS, TankState, WaterParams, buildReminders, daysBetween, dueLabel, emptyState,
  evaluateParam, filterNextDue, filterStatus, fmtDate, fmtDateYear, fToC, latestParams,
  loadState, paramDef, relDays, saveState, statusLabel, todayISO, trimNum, uid,
  type LogEntry,
} from "@/lib/tank";

/* ---------------- Axolotl logo (SVG) ---------------- */
function AxolotlLogo({ className = "h-11 w-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 80" className={className} role="img" aria-label="Axolotl">
      {/* gills left */}
      <g stroke="#f472b6" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M28 32 L10 24" /><path d="M27 42 L8 40" /><path d="M28 52 L12 58" />
        <path d="M72 32 L90 24" /><path d="M73 42 L92 40" /><path d="M72 52 L88 58" />
      </g>
      <ellipse cx="50" cy="44" rx="24" ry="20" fill="#fbcfe8" stroke="#ec4899" strokeWidth="2.5" />
      <circle cx="42" cy="42" r="3" fill="#1f2937" />
      <circle cx="58" cy="42" r="3" fill="#1f2937" />
      <path d="M44 52 Q50 57 56 52" stroke="#be185d" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <circle cx="36" cy="50" r="3.5" fill="#f9a8d4" opacity="0.8" />
      <circle cx="64" cy="50" r="3.5" fill="#f9a8d4" opacity="0.8" />
    </svg>
  );
}

/* ---------------- Range bar ---------------- */
function RangeBar({ paramKey, value }: { paramKey: keyof WaterParams; value?: number }) {
  const d = paramDef(paramKey);
  const pct = (v: number) => Math.min(100, Math.max(0, ((v - d.min) / (d.max - d.min)) * 100));
  const safeLeft = pct(d.safeMin);
  const safeWidth = Math.max(2, pct(d.safeMax) - safeLeft);
  const optLeft = pct(d.optimalMin);
  const optWidth = Math.max(1.5, pct(d.optimalMax) - optLeft);
  return (
    <div className="mt-3">
      <div className="relative h-1.5 rounded-full bg-slate-200">
        <div className="absolute h-full rounded-full bg-teal-200" style={{ left: `${safeLeft}%`, width: `${safeWidth}%` }} />
        <div className="absolute h-full rounded-full bg-teal-600" style={{ left: `${optLeft}%`, width: `${optWidth}%` }} />
        {value !== undefined && (
          <div
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-teal-700 shadow"
            style={{ left: `${pct(value)}%` }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400">
        <span>{trimNum(d.safeMin, d.decimals)}{d.unit ? ` ${d.unit}` : ""}</span>
        <span>{trimNum(d.safeMax, d.decimals)}{d.unit ? ` ${d.unit}` : ""}</span>
      </div>
    </div>
  );
}

function statusPillClasses(status: ReturnType<typeof evaluateParam>) {
  switch (status) {
    case "optimal": case "safe": case "balanced":
      return "bg-emerald-50 text-emerald-700 ring-emerald-200";
    case "warning": return "bg-amber-50 text-amber-700 ring-amber-200";
    case "danger": return "bg-red-50 text-red-700 ring-red-200";
    default: return "bg-slate-50 text-slate-500 ring-slate-200";
  }
}

/* ---------------- Form helpers ---------------- */
function NumField(props: {
  label: string; value: string; onChange: (v: string) => void;
  step?: string; min?: string; max?: string; placeholder?: string; unit?: string;
}) {
  return (
    <div>
      <Label className="text-xs font-medium text-slate-600">{props.label}</Label>
      <div className="relative mt-1">
        <Input
          type="number" inputMode="decimal" value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          step={props.step ?? "any"} min={props.min} max={props.max}
          placeholder={props.placeholder ?? "—"}
          className="h-10 rounded-xl border-teal-100 bg-white pr-10 focus-visible:ring-teal-500"
        />
        {props.unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{props.unit}</span>}
      </div>
    </div>
  );
}

const numOrUndef = (s: string): number | undefined => {
  if (s.trim() === "") return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};
const str = (n: number | undefined, digits = 1) => (n === undefined ? "" : trimNum(n, digits));

type DialogKind = "water" | "filter" | "settings" | null;

export default function Home() {
  const [state, setState] = useState<TankState>(() => loadState());
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [historyFilter, setHistoryFilter] = useState<"all" | "water-change" | "reading" | "filter">("all");
  const [chartMetric, setChartMetric] = useState<keyof WaterParams>("tempF");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { saveState(state); }, [state]);

  const latest = useMemo(() => latestParams(state.entries), [state.entries]);
  const reminders = useMemo(() => buildReminders(state), [state]);
  const today = todayISO();
  const health = useMemo(() => {
    const keys: (keyof WaterParams)[] = ["tempF", "ph", "ammonia", "nitrite", "nitrate"];
    const st = keys.map((k) => evaluateParam(k, latest[k])).filter((s) => s !== "unknown");
    if (!st.length) return { label: "No readings yet", tone: "unknown" as const };
    if (st.some((s) => s === "danger")) return { label: "Needs attention", tone: "danger" as const };
    if (st.some((s) => s === "warning")) return { label: "Watch closely", tone: "watch" as const };
    const t = latest.tempF !== undefined ? ` · ${trimNum(latest.tempF)}°F` : "";
    return { label: `Healthy & Stable${t}`, tone: "good" as const };
  }, [latest]);

  const chartData = useMemo(() => {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 30);
    const rows = state.entries
      .filter((e) => e.params?.[chartMetric] !== undefined)
      .filter((e) => new Date(e.dateISO + "T00:00:00") >= cutoff)
      .sort((a, b) => a.dateISO.localeCompare(b.dateISO) || a.createdAt - b.createdAt)
      .map((e) => ({
        date: e.dateISO,
        label: fmtDate(e.dateISO),
        value: e.params![chartMetric] as number,
        isWaterChange: e.kind === "water-change",
      }));
    return rows;
  }, [state.entries, chartMetric]);

  const waterChangeDots = chartData.filter((d) => d.isWaterChange);

  const history = useMemo(() => {
    const list = [...state.entries].sort(
      (a, b) => b.dateISO.localeCompare(a.dateISO) || b.createdAt - a.createdAt
    );
    return historyFilter === "all" ? list : list.filter((e) => e.kind === historyFilter);
  }, [state.entries, historyFilter]);

  /* ----- actions ----- */
  const addEntry = (entry: LogEntry) => {
    setState((s) => ({ ...s, entries: [entry, ...s.entries] }));
  };
  const deleteEntry = (id: string) => {
    setState((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) }));
    toast.success("Log entry deleted");
  };
  const logFilterDone = (filterId: string, action?: string) => {
    const f = state.filters.find((x) => x.id === filterId);
    if (!f) return;
    setState((s) => ({
      ...s,
      filters: s.filters.map((x) => (x.id === filterId ? { ...x, lastDoneISO: today } : x)),
      entries: [{
        id: uid(), kind: "filter", dateISO: today, createdAt: Date.now(),
        filterId, filterAction: action ?? "Done", notes: action ? `${f.name}: ${action}` : `${f.name} maintenance done`,
      }, ...s.entries],
    }));
    toast.success(`${f.name} marked done — next due in ${f.intervalDays} days`);
  };
  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `axolotl-log-${today}.json`; a.click();
    URL.revokeObjectURL(url);
    toast.success("Backup downloaded");
  };
  const importJSON = (file: File) => {
    file.text().then((text) => {
      try {
        const parsed = JSON.parse(text) as TankState;
        if (!parsed.settings || !Array.isArray(parsed.filters) || !Array.isArray(parsed.entries)) throw new Error("bad file");
        setState(parsed);
        toast.success("Backup restored");
      } catch { toast.error("That file doesn't look like an axolotl log backup"); }
    });
  };

  /* ----- water change form state ----- */
  const [wcDate, setWcDate] = useState(today);
  const [wcPct, setWcPct] = useState("20");
  const [wcParams, setWcParams] = useState<Record<keyof WaterParams, string>>({
    tempF: "", ph: "", ammonia: "", nitrite: "", nitrate: "", gh: "", kh: "",
  });
  const [wcConditioner, setWcConditioner] = useState("Prime");
  const [wcBehavior, setWcBehavior] = useState("");
  const [wcNotes, setWcNotes] = useState("");
  const openWater = () => {
    setWcDate(today);
    setWcPct(String(state.settings.defaultChangePct));
    setWcParams({
      tempF: str(latest.tempF), ph: str(latest.ph), ammonia: str(latest.ammonia, 2),
      nitrite: str(latest.nitrite, 2), nitrate: str(latest.nitrate, 0),
      gh: str(latest.gh, 0), kh: str(latest.kh, 0),
    });
    setWcConditioner("Prime"); setWcBehavior(""); setWcNotes("");
    setDialog("water");
  };
  const saveWater = () => {
    const pct = numOrUndef(wcPct);
    const params: WaterParams = {};
    (Object.keys(wcParams) as (keyof WaterParams)[]).forEach((k) => {
      const v = numOrUndef(wcParams[k]);
      if (v !== undefined) params[k] = v;
    });
    addEntry({
      id: uid(), kind: "water-change", dateISO: wcDate || today, createdAt: Date.now(),
      pctChanged: pct, gallonsChanged: pct !== undefined ? Math.round(((pct / 100) * state.settings.gallons) * 10) / 10 : undefined,
      params, conditioner: wcConditioner || undefined,
      behavior: wcBehavior || undefined, notes: wcNotes || undefined,
    });
    setDialog(null);
    toast.success(pct ? `${pct}% water change logged` : "Water change logged");
  };

  /* ----- filter form state ----- */
  const [fId, setFId] = useState("sponge");
  const [fAction, setFAction] = useState("Rinsed");
  const [fDate, setFDate] = useState(today);
  const [fNotes, setFNotes] = useState("");
  const openFilter = (id?: string) => {
    setFId(id ?? state.filters[0]?.id ?? "sponge");
    setFAction("Rinsed"); setFDate(today); setFNotes("");
    setDialog("filter");
  };
  const saveFilter = () => {
    const f = state.filters.find((x) => x.id === fId);
    if (!f) return;
    const when = fDate || today;
    setState((s) => ({
      ...s,
      filters: s.filters.map((x) => (x.id === fId ? { ...x, lastDoneISO: when } : x)),
      entries: [{
        id: uid(), kind: "filter", dateISO: when, createdAt: Date.now(),
        filterId: fId, filterAction: fAction, notes: fNotes || `${f.name}: ${fAction}`,
      }, ...s.entries],
    }));
    setDialog(null);
    toast.success(`${f.name} maintenance logged`);
  };

  /* ----- settings form state ----- */
  const [setForm, setSetForm] = useState({ tankName: "", axolotlName: "", gallons: "40", interval: "7", pct: "20" });
  const [filterEdits, setFilterEdits] = useState<Record<string, { name: string; actionText: string; intervalDays: string }>>({});
  const openSettings = () => {
    setSetForm({
      tankName: state.settings.tankName, axolotlName: state.settings.axolotlName,
      gallons: String(state.settings.gallons), interval: String(state.settings.waterChangeIntervalDays),
      pct: String(state.settings.defaultChangePct),
    });
    const fe: typeof filterEdits = {};
    state.filters.forEach((f) => { fe[f.id] = { name: f.name, actionText: f.actionText, intervalDays: String(f.intervalDays) }; });
    setFilterEdits(fe);
    setDialog("settings");
  };
  const saveSettings = () => {
    setState((s) => ({
      ...s,
      settings: {
        tankName: setForm.tankName || s.settings.tankName,
        axolotlName: setForm.axolotlName || s.settings.axolotlName,
        gallons: numOrUndef(setForm.gallons) ?? s.settings.gallons,
        waterChangeIntervalDays: numOrUndef(setForm.interval) ?? s.settings.waterChangeIntervalDays,
        defaultChangePct: numOrUndef(setForm.pct) ?? s.settings.defaultChangePct,
      },
      filters: s.filters.map((f) => {
        const e = filterEdits[f.id];
        if (!e) return f;
        return { ...f, name: e.name || f.name, actionText: e.actionText || f.actionText, intervalDays: numOrUndef(e.intervalDays) ?? f.intervalDays };
      }),
    }));
    setDialog(null);
    toast.success("Tank settings saved");
  };

  /* ----- quick log state ----- */
  const [quick, setQuick] = useState({ tempF: 61.8, ph: 7.4, ammonia: 0, nitrite: 0, nitrate: 10 });
  useEffect(() => {
    setQuick({
      tempF: latest.tempF ?? 61.8, ph: latest.ph ?? 7.4,
      ammonia: latest.ammonia ?? 0, nitrite: latest.nitrite ?? 0, nitrate: latest.nitrate ?? 10,
    });
    // only sync when latest actually changes from a saved entry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest.tempF, latest.ph, latest.ammonia, latest.nitrite, latest.nitrate]);
  const saveQuick = () => {
    addEntry({
      id: uid(), kind: "reading", dateISO: today, createdAt: Date.now(),
      params: { tempF: quick.tempF, ph: quick.ph, ammonia: quick.ammonia, nitrite: quick.nitrite, nitrate: quick.nitrate },
      notes: "Quick reading",
    });
    toast.success("Reading saved");
  };

  const ghValue = latest.gh !== undefined || latest.kh !== undefined
    ? `${latest.gh !== undefined ? trimNum(latest.gh, 0) : "—"} dGH / ${latest.kh !== undefined ? trimNum(latest.kh, 0) : "—"} dKH`
    : "—";

  const entryTitle = (e: LogEntry): string => {
    if (e.kind === "water-change") return e.pctChanged ? `${e.pctChanged}% Water Change + Parameters` : "Water Change + Parameters";
    if (e.kind === "reading") return "Parameter Reading";
    const f = state.filters.find((x) => x.id === e.filterId);
    return `${f?.name ?? "Filter"} Maintenance`;
  };

  return (
    <div className="min-h-screen bg-[#eef6f5] text-slate-800">
      <div className="mx-auto max-w-6xl px-3 pb-16 pt-5 sm:px-5">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <AxolotlLogo />
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">LOTLLOG</h1>
              <p className="text-sm text-slate-500">
                Axolotl Tank Parameter &amp; Filter Maintenance Log · Tank: {state.settings.tankName}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${
                health.tone === "good" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" :
                health.tone === "danger" ? "bg-red-50 text-red-700 ring-red-200" :
                health.tone === "watch" ? "bg-amber-50 text-amber-800 ring-amber-200" :
                "bg-white text-slate-600 ring-slate-200"}`}>
                <span className={`h-2 w-2 rounded-full ${health.tone === "good" ? "bg-emerald-500" : health.tone === "danger" ? "bg-red-500" : health.tone === "watch" ? "bg-amber-500" : "bg-slate-400"}`} />
                Tank Status: {health.label}
              </span>
              <Button onClick={openWater} className="h-10 rounded-xl bg-teal-600 px-4 font-semibold text-white shadow-sm hover:bg-teal-700">
                <Plus className="mr-1 h-4 w-4" /> Log Water Change &amp; Parameters
              </Button>
              <Button onClick={() => openFilter()} variant="outline" className="h-10 rounded-xl border-teal-200 bg-white px-4 font-semibold text-teal-800 hover:bg-teal-50">
                <Plus className="mr-1 h-4 w-4" /> Filter Maintenance
              </Button>
            </div>
            <p className="text-xs text-slate-400">
              {state.settings.axolotlName ? `${state.settings.axolotlName} · ` : ""}{fmtDateYear(today)} · saved on this device
            </p>
          </div>
        </header>

        {/* Latest parameters */}
        <section className="mt-6 rounded-2xl border border-teal-100 bg-white/70 p-4 shadow-sm sm:p-5">
          <h2 className="text-base font-bold text-slate-900">Latest Water Parameters</h2>
          <p className="text-sm text-slate-500">Current tank readings with safe range indicators for Axolotls</p>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {PARAM_DEFS.slice(0, 5).map((d) => {
              const v = latest[d.key];
              const st = evaluateParam(d.key, v);
              return (
                <div key={d.key} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                  <p className="text-sm font-semibold text-slate-700">{d.label}</p>
                  <p className="mt-1 text-2xl font-extrabold text-teal-700">
                    {v === undefined ? "—" : trimNum(v, d.decimals)}
                    <span className="ml-1 text-sm font-semibold text-slate-500">{d.unit}</span>
                    {d.key === "tempF" && v !== undefined && (
                      <span className="ml-2 text-sm font-medium text-slate-400">{trimNum(fToC(v))} °C</span>
                    )}
                  </p>
                  <RangeBar paramKey={d.key} value={v} />
                  <p className="mt-2">
                    {v !== undefined ? (
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${statusPillClasses(st)}`}>
                        {st === "warning" || st === "danger" ? <AlertTriangle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                        {d.key === "tempF" ? (st === "optimal" ? "Optimal (Cool)" : statusLabel(st)) : d.key === "nitrate" ? "Safe (Target: 5–15 ppm)" : statusLabel(st)}
                      </span>
                    ) : <span className="text-[11px] text-slate-400">No reading yet</span>}
                  </p>
                </div>
              );
            })}
            {/* Hardness combined */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <p className="text-sm font-semibold text-slate-700">Hardness (GH / KH)</p>
              <p className="mt-1 text-2xl font-extrabold text-teal-700">{ghValue}</p>
              <RangeBar paramKey="gh" value={latest.gh} />
              <p className="mt-2">
                {(latest.gh !== undefined || latest.kh !== undefined) ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3 w-3" /> Balanced
                  </span>
                ) : <span className="text-[11px] text-slate-400">No reading yet</span>}
              </p>
            </div>
          </div>
        </section>

        {/* Filters + reminders/quick */}
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <section className="rounded-2xl border border-teal-100 bg-white/70 p-4 shadow-sm sm:p-5 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Filter Maintenance Tracker · {state.filters.length} Systems</h2>
                <p className="text-sm text-slate-500">Each filter on its own schedule — tap “Mark done” after care.</p>
              </div>
              <Button variant="ghost" size="sm" onClick={openSettings} className="text-teal-700 hover:bg-teal-50">
                <Settings2 className="mr-1 h-4 w-4" /> Edit
              </Button>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {state.filters.map((f) => {
                const due = filterNextDue(f);
                const st = filterStatus(f, today);
                const diff = daysBetween(today, due);
                return (
                  <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                        <Filter className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{f.name}</p>
                        <p className="text-xs text-slate-500">{f.subtitle}</p>
                      </div>
                    </div>
                    <dl className="mt-3 space-y-1.5 text-[13px]">
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Actions:</dt><dd className="text-right font-medium text-slate-800">{f.actionText}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Last {f.id === "sponge" ? "Rinsed" : "Cleaned"}:</dt><dd className="font-medium text-slate-800">{fmtDate(f.lastDoneISO)} ({relDays(f.lastDoneISO, today)})</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Next Due:</dt><dd className="font-medium text-slate-800">{fmtDate(due)} <span className="text-slate-400">({diff >= 0 ? `In ${diff} day${diff === 1 ? "" : "s"}` : `${-diff} days overdue`})</span></dd></div>
                    </dl>
                    <span className={`mt-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
                      st === "good" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" :
                      st === "soon" ? "bg-amber-50 text-amber-700 ring-amber-200" :
                      "bg-red-50 text-red-700 ring-red-200"}`}>
                      {st === "good" ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                      {st === "good" ? `Good · Every ${f.intervalDays >= 28 ? `${Math.round(f.intervalDays / 7)} Weeks` : `${f.intervalDays} Days`}` : st === "soon" ? "Due Soon" : "Overdue"}
                    </span>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" onClick={() => logFilterDone(f.id)} className="h-9 flex-1 rounded-lg bg-teal-600 font-semibold text-white hover:bg-teal-700">
                        <CheckCircle2 className="mr-1 h-4 w-4" /> Mark done
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openFilter(f.id)} className="h-9 rounded-lg border-teal-200 text-teal-800 hover:bg-teal-50">
                        Log…
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="grid gap-4">
            <section className="rounded-2xl border border-teal-100 bg-white/70 p-4 shadow-sm sm:p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900"><Bell className="h-4 w-4 text-teal-600" /> Upcoming Reminders</h2>
              <div className="mt-3 space-y-2">
                {reminders.slice(0, 3).map((r) => (
                  <button
                    key={r.id} type="button"
                    onClick={() => (r.filterId ? openFilter(r.filterId) : r.id === "water-change" ? openWater() : undefined)}
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left shadow-sm transition hover:border-teal-200 hover:bg-teal-50/50"
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      r.tone === "due" ? "bg-red-50 text-red-600" : r.tone === "soon" ? "bg-amber-50 text-amber-600" : "bg-teal-50 text-teal-700"}`}>
                      {r.id === "water-change" ? <Droplets className="h-5 w-5" /> : r.id === "test" ? <CheckCircle2 className="h-5 w-5" /> : <Filter className="h-5 w-5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">{r.title}</span>
                      <span className="block truncate text-xs text-slate-500">{r.detail}</span>
                      <span className={`text-xs font-medium ${r.tone === "due" ? "text-red-600" : r.tone === "soon" ? "text-amber-600" : "text-teal-700"}`}>
                        {dueLabel(r.dueISO, today)} · {fmtDate(r.dueISO)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-teal-100 bg-white/70 p-4 shadow-sm sm:p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900"><Zap className="h-4 w-4 text-amber-500" /> Quick Log Reading</h2>
              <div className="mt-3 space-y-3">
                {([
                  { key: "tempF" as const, label: "Temp", unit: "°F", min: 55, max: 72, step: 0.1, dec: 1 },
                  { key: "ph" as const, label: "pH", unit: "", min: 6.5, max: 8.2, step: 0.1, dec: 1 },
                  { key: "ammonia" as const, label: "Ammonia", unit: "", min: 0, max: 1, step: 0.25, dec: 2 },
                  { key: "nitrite" as const, label: "Nitrite", unit: "", min: 0, max: 1, step: 0.25, dec: 2 },
                  { key: "nitrate" as const, label: "Nitrate", unit: "", min: 0, max: 40, step: 1, dec: 0 },
                ]).map((row) => (
                  <div key={row.key} className="flex items-center gap-3">
                    <span className="w-16 shrink-0 text-sm text-slate-600">{row.label}</span>
                    <Slider
                      className="flex-1"
                      min={row.min} max={row.max} step={row.step}
                      value={[quick[row.key]]}
                      onValueChange={([v]) => setQuick((q) => ({ ...q, [row.key]: v }))}
                    />
                    <span className="w-14 shrink-0 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-sm font-semibold tabular-nums">
                      {trimNum(quick[row.key], row.dec)}{row.unit}
                    </span>
                  </div>
                ))}
              </div>
              <Button onClick={saveQuick} className="mt-4 h-10 w-full rounded-xl bg-teal-600 font-semibold text-white hover:bg-teal-700">
                <FlaskConical className="mr-1.5 h-4 w-4" /> Save Reading
              </Button>
            </section>
          </div>
        </div>

        {/* Chart + history */}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-teal-100 bg-white/70 p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">Water Parameters History <span className="font-medium text-slate-400">(Last 30 Days)</span></h2>
              <div className="flex gap-1">
                {(["tempF", "ph", "nitrate", "ammonia"] as (keyof WaterParams)[]).map((m) => (
                  <button
                    key={m} type="button" onClick={() => setChartMetric(m)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${chartMetric === m ? "bg-teal-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-teal-50"}`}
                  >
                    {paramDef(m).label.replace(/ \(.*\)/, "")}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
              <Droplets className="h-3.5 w-3.5 text-sky-500" /> Blue dots = water changes
            </p>
            <div className="mt-3 h-56">
              {chartData.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: "1px solid #ccfbf1", fontSize: 13 }}
                      formatter={(v) => [`${trimNum(Number(v ?? 0), paramDef(chartMetric).decimals)} ${paramDef(chartMetric).unit}`, paramDef(chartMetric).label]}
                    />
                    <Line type="monotone" dataKey="value" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 3.5, fill: "#0d9488", stroke: "#fff", strokeWidth: 1.5 }} activeDot={{ r: 5 }} />
                    {waterChangeDots.map((d, i) => (
                      <ReferenceDot key={i} x={d.label} y={d.value} r={6} fill="#38bdf8" stroke="#0284c7" strokeWidth={1.5} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-400">Log a reading to start the chart</div>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-teal-100 bg-white/70 p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900"><History className="h-4 w-4 text-teal-600" /> Recent Log History</h2>
              <div className="flex gap-1">
                {([["all", "All"], ["water-change", "Water"], ["reading", "Readings"], ["filter", "Filters"]] as const).map(([v, l]) => (
                  <button
                    key={v} type="button" onClick={() => setHistoryFilter(v)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${historyFilter === v ? "bg-teal-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-teal-50"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {history.slice(0, 12).map((e) => (
                <div key={e.id} className="group flex items-start gap-3 py-3">
                  <span className="w-12 shrink-0 pt-0.5 text-xs font-medium text-slate-400">{fmtDate(e.dateISO)}</span>
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${e.kind === "water-change" ? "bg-sky-500" : e.kind === "filter" ? "bg-slate-400" : "bg-teal-500"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{entryTitle(e)}</p>
                    {e.kind === "filter" && e.filterAction && <p className="text-xs text-slate-500">{e.filterAction}</p>}
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-500">
                      {e.params?.tempF !== undefined && <span>Temp <b className="text-slate-700">{trimNum(e.params.tempF)}°F</b></span>}
                      {e.params?.ph !== undefined && <span>pH <b className="text-slate-700">{trimNum(e.params.ph)}</b></span>}
                      {e.params?.ammonia !== undefined && <span>NH₃ <b className="text-slate-700">{trimNum(e.params.ammonia, 2)}</b></span>}
                      {e.params?.nitrite !== undefined && <span>NO₂ <b className="text-slate-700">{trimNum(e.params.nitrite, 2)}</b></span>}
                      {e.params?.nitrate !== undefined && <span>NO₃ <b className="text-slate-700">{trimNum(e.params.nitrate, 0)} ppm</b></span>}
                      {e.gallonsChanged !== undefined && <span><b className="text-slate-700">{e.gallonsChanged} gal</b></span>}
                    </div>
                    {(e.notes || e.behavior) && (
                      <p className="mt-1 truncate text-xs text-slate-400">
                        {e.behavior ? `Behavior: ${e.behavior}` : ""}{e.behavior && e.notes ? " · " : ""}{e.notes}
                      </p>
                    )}
                  </div>
                  <button
                    type="button" aria-label="Delete entry" onClick={() => deleteEntry(e.id)}
                    className="shrink-0 rounded-lg p-1.5 text-slate-300 transition hover:bg-red-50 hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {!history.length && (
                <p className="py-8 text-center text-sm text-slate-400">No entries yet — log your first water change above.</p>
              )}
            </div>
          </section>
        </div>

        {/* Footer tools */}
        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
          <p className="flex items-center gap-1.5"><Leaf className="h-4 w-4 text-teal-600" /> Ideal axolotl water: 60–64°F · pH 7.4–7.6 · NH₃ 0 · NO₂⁻ 0 · NO₃⁻ &lt;20 ppm</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportJSON} className="rounded-lg border-teal-200 bg-white text-teal-800 hover:bg-teal-50"><Download className="mr-1 h-4 w-4" /> Export backup</Button>
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} className="rounded-lg border-teal-200 bg-white text-teal-800 hover:bg-teal-50"><Upload className="mr-1 h-4 w-4" /> Import backup</Button>
            <Button variant="outline" size="sm" onClick={() => openSettings()} className="rounded-lg border-teal-200 bg-white text-teal-800 hover:bg-teal-50"><Settings2 className="mr-1 h-4 w-4" /> Tank settings</Button>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importJSON(f); e.target.value = ""; }} />
          </div>
        </footer>
        <p className="mt-3 text-center text-xs text-slate-400">
          Sample history is included so you can see how it works — delete any entry with the trash icon, or export a backup before clearing your browser data.
        </p>
      </div>

      {/* Water change dialog */}
      <Dialog open={dialog === "water"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Droplets className="h-5 w-5 text-sky-500" /> Log Water Change &amp; Parameters</DialogTitle>
            <DialogDescription>Record today&apos;s partial change and test results in one go.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-medium text-slate-600">Date</Label>
                <Input type="date" value={wcDate} onChange={(e) => setWcDate(e.target.value)} className="mt-1 h-10 rounded-xl border-teal-100 focus-visible:ring-teal-500" />
              </div>
              <NumField label="% of tank changed" value={wcPct} onChange={setWcPct} unit="%" placeholder="20" />
            </div>
            {numOrUndef(wcPct) !== undefined && (
              <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">
                ≈ {trimNum(((numOrUndef(wcPct) ?? 0) / 100) * state.settings.gallons, 1)} gallons of your {state.settings.gallons} gal tank
              </p>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <NumField label="Temperature" value={wcParams.tempF} onChange={(v) => setWcParams((p) => ({ ...p, tempF: v }))} unit="°F" />
              <NumField label="pH" value={wcParams.ph} onChange={(v) => setWcParams((p) => ({ ...p, ph: v }))} />
              <NumField label="Ammonia (ppm)" value={wcParams.ammonia} onChange={(v) => setWcParams((p) => ({ ...p, ammonia: v }))} />
              <NumField label="Nitrite (ppm)" value={wcParams.nitrite} onChange={(v) => setWcParams((p) => ({ ...p, nitrite: v }))} />
              <NumField label="Nitrate (ppm)" value={wcParams.nitrate} onChange={(v) => setWcParams((p) => ({ ...p, nitrate: v }))} />
              <NumField label="GH (dGH)" value={wcParams.gh} onChange={(v) => setWcParams((p) => ({ ...p, gh: v }))} />
              <NumField label="KH (dKH)" value={wcParams.kh} onChange={(v) => setWcParams((p) => ({ ...p, kh: v }))} />
              <div>
                <Label className="text-xs font-medium text-slate-600">Conditioner</Label>
                <Input value={wcConditioner} onChange={(e) => setWcConditioner(e.target.value)} placeholder="e.g. Prime" className="mt-1 h-10 rounded-xl border-teal-100 focus-visible:ring-teal-500" />
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Behavior / appearance</Label>
              <Input value={wcBehavior} onChange={(e) => setWcBehavior(e.target.value)} placeholder="e.g. Active, gills fluffy" className="mt-1 h-10 rounded-xl border-teal-100 focus-visible:ring-teal-500" />
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Notes</Label>
              <Textarea value={wcNotes} onChange={(e) => setWcNotes(e.target.value)} placeholder="Anything to remember about this change…" className="mt-1 rounded-xl border-teal-100 focus-visible:ring-teal-500" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)} className="rounded-xl">Cancel</Button>
            <Button onClick={saveWater} className="rounded-xl bg-teal-600 font-semibold text-white hover:bg-teal-700"><Droplets className="mr-1.5 h-4 w-4" /> Save Water Change</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Filter dialog */}
      <Dialog open={dialog === "filter"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Wrench className="h-5 w-5 text-teal-600" /> Log Filter Maintenance</DialogTitle>
            <DialogDescription>Pick a filter and what you did — its due date resets automatically.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-xs font-medium text-slate-600">Filter</Label>
              <Select value={fId} onValueChange={setFId}>
                <SelectTrigger className="mt-1 h-10 rounded-xl border-teal-100 focus:ring-teal-500"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {state.filters.map((f) => <SelectItem key={f.id} value={f.id}>{f.name} — {f.subtitle}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-medium text-slate-600">Action</Label>
                <Select value={fAction} onValueChange={setFAction}>
                  <SelectTrigger className="mt-1 h-10 rounded-xl border-teal-100 focus:ring-teal-500"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Rinsed", "Cleaned", "Media cleaned", "Pad replaced", "Pre-filter rinsed", "Impeller inspected", "Replaced", "Other"].map((a) => (
                      <SelectItem key={a} value={a}>{a}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Date</Label>
                <Input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} className="mt-1 h-10 rounded-xl border-teal-100 focus-visible:ring-teal-500" />
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Notes</Label>
              <Textarea value={fNotes} onChange={(e) => setFNotes(e.target.value)} placeholder="e.g. Rinsed in tank water, lots of gunk" className="mt-1 rounded-xl border-teal-100 focus-visible:ring-teal-500" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)} className="rounded-xl">Cancel</Button>
            <Button onClick={saveFilter} className="rounded-xl bg-teal-600 font-semibold text-white hover:bg-teal-700"><CheckCircle2 className="mr-1.5 h-4 w-4" /> Save Maintenance</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Settings dialog */}
      <Dialog open={dialog === "settings"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Settings2 className="h-5 w-5 text-teal-600" /> Tank &amp; Filter Settings</DialogTitle>
            <DialogDescription>Rename your tank and filters, and set how often each one is due.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-medium text-slate-600">Tank name</Label>
                <Input value={setForm.tankName} onChange={(e) => setSetForm((s) => ({ ...s, tankName: e.target.value }))} className="mt-1 h-10 rounded-xl border-teal-100 focus-visible:ring-teal-500" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Axolotl name</Label>
                <Input value={setForm.axolotlName} onChange={(e) => setSetForm((s) => ({ ...s, axolotlName: e.target.value }))} className="mt-1 h-10 rounded-xl border-teal-100 focus-visible:ring-teal-500" />
              </div>
              <NumField label="Tank size (gal)" value={setForm.gallons} onChange={(v) => setSetForm((s) => ({ ...s, gallons: v }))} unit="gal" />
              <NumField label="Water change every (days)" value={setForm.interval} onChange={(v) => setSetForm((s) => ({ ...s, interval: v }))} unit="days" />
              <NumField label="Default change %" value={setForm.pct} onChange={(v) => setSetForm((s) => ({ ...s, pct: v }))} unit="%" />
            </div>
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <p className="text-sm font-bold text-slate-900">Your 3 filters</p>
              {state.filters.map((f) => (
                <div key={f.id} className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                  <div>
                    <Label className="text-xs font-medium text-slate-600">Filter name</Label>
                    <Input
                      value={filterEdits[f.id]?.name ?? f.name}
                      onChange={(e) => setFilterEdits((m) => ({ ...m, [f.id]: { ...(m[f.id] ?? { name: f.name, actionText: f.actionText, intervalDays: String(f.intervalDays) }), name: e.target.value } }))}
                      className="mt-1 h-10 rounded-xl border-teal-100 bg-white focus-visible:ring-teal-500"
                    />
                  </div>
                  <NumField
                    label="Due every (days)"
                    value={filterEdits[f.id]?.intervalDays ?? String(f.intervalDays)}
                    onChange={(v) => setFilterEdits((m) => ({ ...m, [f.id]: { ...(m[f.id] ?? { name: f.name, actionText: f.actionText, intervalDays: String(f.intervalDays) }), intervalDays: v } }))}
                    unit="days"
                  />
                  <div className="col-span-2">
                    <Label className="text-xs font-medium text-slate-600">Care action text</Label>
                    <Input
                      value={filterEdits[f.id]?.actionText ?? f.actionText}
                      onChange={(e) => setFilterEdits((m) => ({ ...m, [f.id]: { ...(m[f.id] ?? { name: f.name, actionText: f.actionText, intervalDays: String(f.intervalDays) }), actionText: e.target.value } }))}
                      className="mt-1 h-10 rounded-xl border-teal-100 bg-white focus-visible:ring-teal-500"
                    />
                  </div>
                  <p className="col-span-2 flex items-center gap-1.5 text-xs text-slate-500">
                    <CalendarDays className="h-3.5 w-3.5" /> Last done {fmtDate(f.lastDoneISO)} · Next due {fmtDate(filterNextDue(f))}
                  </p>
                </div>
              ))}
            </div>
            <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Data lives in this browser only. Use Export backup in the footer to keep a copy or move to another device.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)} className="rounded-xl">Cancel</Button>
            <Button onClick={saveSettings} className="rounded-xl bg-teal-600 font-semibold text-white hover:bg-teal-700">Save Settings</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
