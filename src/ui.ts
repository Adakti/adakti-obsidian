/**
 * The Adakti dashboard inside Obsidian: same head, same widgets and same wording
 * as the app. Built with plain DOM nodes, never with HTML strings.
 */
import {
  balanceCurve,
  type DashboardAccount,
  type DashboardData,
  type DashboardDay,
  type DashboardMoney,
  type DashboardTag,
  type DatedAmount,
} from "./dashboard-data";
import type { ExportTrade } from "./export-file";
import { dayFormatter } from "./render";

type Child = Node | string | null;
type H = (tag: string, cls?: string, ...kids: Child[]) => HTMLElement;
type S = (tag: string, attrs: Record<string, string | number>, ...kids: Child[]) => SVGElement;

export interface DashboardHandlers {
  openDay(date: string): void;
}

function maker(doc: Document): { h: H; s: S } {
  return {
    h: (tag, cls = "", ...kids) => {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      for (const k of kids) if (k !== null) e.append(k);
      return e;
    },
    s: (tag, attrs, ...kids) => {
      const e = doc.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      for (const k of kids) if (k !== null) e.append(k);
      return e;
    },
  };
}

const SYMBOLS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£" };

export function amount(v: number, currency: string, opts: { sign?: boolean; whole?: boolean } = {}): string {
  const digits = opts.whole ? 0 : 2;
  const body = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const sign = v < 0 ? "-" : opts.sign && v > 0 ? "+" : "";
  const symbol = SYMBOLS[currency];
  return symbol ? `${sign}${symbol}${body}` : `${sign}${body} ${currency}`;
}

export function duration(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 1) return `${Math.round(sec)}s`;
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

const tone = (v: number) => (v > 0 ? "is-up" : v < 0 ? "is-down" : "is-flat");
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const utc = (date: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const short = (date: string) => utc(date, { day: "numeric", month: "short" });
const isOpen = (t: ExportTrade) => t.exit_time === null || t.status === "OPEN";

function clock(timezone: string): (iso: string) => string {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" });
  return (iso) => f.format(new Date(iso));
}

function card(h: H, title: string, aside: Child, ...body: Child[]): HTMLElement {
  return h("section", "adk-card", h("header", "adk-card-head", h("h3", "", title), aside), h("div", "adk-card-body", ...body));
}

function filled(e: HTMLElement, percent: number): HTMLElement {
  e.style.setProperty("--fill", `${clamp(percent)}%`);
  return e;
}

interface ChartSpec {
  dates: string[];
  lines: { values: number[]; cls: string; area?: boolean }[];
  marks: { value: number; cls: string }[];
  label(v: number): string;
  aria: string;
}

/** Line chart. The labels are HTML, so they never stretch with the drawing. */
function chart(doc: Document, o: ChartSpec): HTMLElement {
  const { h, s } = maker(doc);
  const W = 600;
  const T = 200;
  const all = [...o.lines.flatMap((l) => l.values), ...o.marks.map((m) => m.value)];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo || 1) * 0.06;
  const y = (v: number) => (1 - (v - lo + pad) / (hi - lo + pad * 2 || 1)) * T;
  const n = o.dates.length;
  const x = (i: number) => (n < 2 ? 0 : (i / (n - 1)) * W);
  const path = (v: number[]) => v.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join("");
  const base = y(Math.max(lo, Math.min(hi, 0)));
  const svg = s(
    "svg",
    { viewBox: `0 0 ${W} ${T}`, preserveAspectRatio: "none", "aria-hidden": "true" },
    ...o.marks.map((m) => s("line", { x1: 0, x2: W, y1: y(m.value), y2: y(m.value), class: `adk-line ${m.cls}` })),
    ...o.lines.flatMap((l) => [
      l.area ? s("path", { d: `${path(l.values)}L${W},${base}L0,${base}Z`, class: "adk-area" }) : null,
      s("path", { d: path(l.values), class: `adk-line ${l.cls}` }),
    ]),
  );
  const levels: number[] = [];
  for (const v of [...new Set([...o.marks.map((m) => m.value), hi, lo])]) {
    if (levels.every((other) => Math.abs(y(other) - y(v)) > 18)) levels.push(v);
  }
  const scale = levels.map((v) => {
    const e = h("span", "", o.label(v));
    e.style.setProperty("--y", `${(y(v) / T) * 100}%`);
    return e;
  });
  const ticks = [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => o.dates[Math.round(f * (n - 1))] ?? ""))];
  const box = h("div", "adk-chart", h("div", "adk-scale", ...scale), h("div", "adk-plot", svg), h("div", "adk-ticks", ...ticks.map((d) => h("span", "", short(d)))));
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", o.aria);
  return box;
}

interface Reading {
  label: string;
  note: string;
  value: string;
  caption?: string;
  warn?: boolean;
  fill: number | null;
  left?: [label: string, value: string, cls?: string];
  right?: [label: string, value: string];
}

function roomNote(a: DashboardAccount, low: boolean): string {
  if (low) return "More than half the drawdown is gone. One bad session can end this account.";
  if (!a.trailing) return "Static floor: it never moves.";
  return a.locked ? "The floor has locked: it no longer moves up." : "The floor follows your best balance.";
}

function dailyReading(a: DashboardAccount, m: (v: number, sign?: boolean) => string): Reading {
  const label = "Left to lose that day";
  if (a.dailyLimit === null || a.dailyLimit <= 0) {
    return { label, note: "No daily loss limit on this account. Only the floor counts.", value: "None", fill: null };
  }
  const left = Math.max(0, a.dailyLimit + Math.min(0, a.today));
  const ratio = left / a.dailyLimit;
  return {
    label,
    note: left === 0 ? "Limit reached: the day is locked." : ratio < 0.35 ? "Close to the limit: one more loss can lock your day." : "Plenty of room left on the day of the export.",
    value: m(left),
    warn: ratio < 0.35,
    fill: ratio * 100,
    left: ["Day", m(a.today, true)],
    right: ["Limit", m(a.dailyLimit)],
  };
}

function readings(a: DashboardAccount): Reading[] {
  const m = (v: number, sign = false) => amount(v, a.currency, { whole: true, sign });
  const low = a.room < a.maxLoss / 2;
  const last: Reading = a.funded
    ? {
        label: "Payout",
        note: a.payout === null ? "This account's payout conditions are not known." : a.payout.eligible ? "Requirements met. You can request it." : "Not eligible for a payout yet.",
        value: a.payout ? `${a.payout.met}/${a.payout.total}` : "-",
        caption: a.payout ? "requirements met" : undefined,
        fill: a.payout && a.payout.total > 0 ? (a.payout.met / a.payout.total) * 100 : null,
        left: ["Profit", m(a.profit, true)],
      }
    : {
        label: "Withdrawable",
        note: "Still in evaluation: no payout yet. Here is what is left to pass.",
        value: m(a.toTarget),
        caption: "left to pass",
        fill: a.target > 0 ? (a.profit / a.target) * 100 : null,
        left: ["Profit", m(a.profit, true)],
        right: ["Target", m(a.target)],
      };
  return [
    {
      label: "Room before liquidation",
      note: roomNote(a, low),
      value: m(a.room),
      warn: low,
      fill: (a.room / Math.max(a.room, a.maxLoss)) * 100,
      left: ["Floor", m(a.floor), "is-down"],
      right: ["Balance", m(a.balance)],
    },
    dailyReading(a, m),
    last,
  ];
}

function readingRow(h: H, r: Reading): HTMLElement {
  const gauge = r.fill === null ? h("span", "adk-gauge is-none") : filled(h("span", "adk-gauge"), r.fill);
  return h(
    "div",
    `adk-reading${r.warn ? " is-warn" : ""}`,
    h("div", "", h("p", "adk-label", r.label), h("p", "adk-reading-note", r.note)),
    h("div", "", h("p", "adk-reading-value", r.value), r.caption ? h("p", "adk-note", r.caption) : null),
    h(
      "div",
      "adk-reading-gauge",
      gauge,
      h(
        "p",
        "adk-note adk-marks",
        r.left ? h("span", "", `${r.left[0]} `, h("b", r.left[2] ?? "", r.left[1])) : null,
        r.right ? h("span", "", `${r.right[0]} `, h("b", "", r.right[1])) : null,
      ),
    ),
  );
}

interface Selection {
  get(): DashboardAccount | undefined;
  set(a: DashboardAccount): void;
  onChange(f: () => void): void;
}

function netColumn(h: H, data: DashboardData): HTMLElement | null {
  const st = data.stats;
  if (!st) return null;
  const c = data.currency;
  const m = data.money;
  const whole = (v: number, cur: string, sign = false) => amount(v, cur, { whole: true, sign });
  const hero = h("p", "adk-hero");
  const sub = h("p", "adk-sub");
  const tabs = h("div", "adk-tabs");
  const firms = new Set(data.accounts.map((a) => a.firm)).size;
  const across = data.accounts.length > 0 ? `across ${count(data.accounts.length, "account")}, ${count(firms, "prop firm")}. ` : "";
  const show = (real: boolean) => {
    const v = real && m ? m.net : st.net;
    hero.textContent = whole(v, real && m ? m.currency : c, true);
    hero.className = `adk-hero ${tone(v)}`;
    sub.textContent =
      real && m
        ? `payouts ${whole(m.payouts, m.currency)}, costs ${whole(m.costs, m.currency)} | accounts P&L ${whole(st.net, c, true)}`
        : `${across}${m ? `real net ${whole(m.net, m.currency, true)}` : ""}`;
    for (const [i, b] of [...tabs.children].entries()) b.setAttribute("aria-pressed", String((i === 1) === real));
  };
  for (const [i, name] of (m ? ["Consolidated net", "Real net"] : ["Consolidated net"]).entries()) {
    const b = h("button", "adk-label", name);
    b.addEventListener("click", () => show(i === 1));
    tabs.append(b);
  }
  show(false);
  const stat = (label: string, ...v: Child[]) => h("div", "", h("dt", "adk-label", label), h("dd", "", ...v));
  return h(
    "div",
    "adk-col",
    tabs,
    hero,
    h("span", "adk-rule"),
    sub,
    h(
      "dl",
      "adk-stats",
      stat("Win rate", `${st.winRate.toFixed(1)}%`),
      stat("Profit factor", st.profitFactor === null ? "-" : st.profitFactor.toFixed(2)),
      stat("Expectancy", h("span", tone(st.expectancy), amount(st.expectancy, c, { sign: true }))),
      stat("Trades", String(st.trades)),
      stat("Max drawdown", h("span", "is-down", amount(-Math.abs(st.maxDrawdown), c))),
      stat("Avg hold", duration(st.avgHold)),
      stat("Avg win / avg loss", h("span", "is-up", amount(Math.abs(st.avgWin), c)), h("i", "", " / "), h("span", "is-down", amount(Math.abs(st.avgLoss), c))),
    ),
  );
}

function head(h: H, data: DashboardData, selection: Selection): HTMLElement {
  const rows = data.accounts.map((a) => {
    const net = h("b", a.profit >= 0 ? "is-up" : "is-down", amount(a.profit, a.currency, { whole: true, sign: true }));
    const b = h("button", "adk-account", h("span", "", h("strong", "", a.name), h("small", "", a.label)), net);
    b.addEventListener("click", () => selection.set(a));
    selection.onChange(() => b.setAttribute("aria-pressed", String(selection.get() === a)));
    return h("li", "", b);
  });
  if (rows.length === 0) return h("section", "adk-head is-alone", netColumn(h, data));
  const reads = h("div", "adk-col adk-readings");
  reads.setAttribute("aria-live", "polite");
  selection.onChange(() => {
    const a = selection.get();
    reads.replaceChildren(...(a ? readings(a).map((r) => readingRow(h, r)) : []));
  });
  return h("section", "adk-head", netColumn(h, data), h("div", "adk-col", h("p", "adk-label", `Accounts | ${rows.length}`), h("ul", "adk-accounts", ...rows)), reads);
}

function calendar(h: H, days: readonly DashboardDay[], c: string, on: DashboardHandlers): HTMLElement {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const months = [...new Set(days.map((d) => d.date.slice(0, 7)))].sort();
  const strongest = Math.max(1, ...days.map((d) => Math.abs(d.pnl)));
  let weekends = days.some((d) => [0, 6].includes(new Date(`${d.date}T12:00:00Z`).getUTCDay()));
  let at = months.length - 1;
  const title = h("strong", "adk-month");
  const total = h("b", "");
  const grid = h("div", "adk-cal");
  const signed = (v: number) => amount(v, c, { sign: true });

  const dayCell = (date: string, inMonth: boolean): HTMLElement => {
    const n = h("i", "", String(Number(date.slice(8))));
    const d = byDate.get(date);
    if (!d || !inMonth) return h("span", `adk-day${inMonth ? "" : " is-out"}`, n);
    const b = h("button", `adk-day ${tone(d.pnl)}`, n, h("b", "", signed(d.pnl)), h("small", "", count(d.trades, "trade")));
    b.style.setProperty("--power", `${Math.round(12 + Math.sqrt(Math.abs(d.pnl) / strongest) * 38)}%`);
    b.setAttribute("aria-label", `${utc(date, { weekday: "long", month: "long", day: "numeric" })}, ${signed(d.pnl)}, ${count(d.trades, "trade")}. Open the note.`);
    b.addEventListener("click", () => on.openDay(date));
    return b;
  };
  const weekCell = (week: string[]): HTMLElement => {
    const traded = week.flatMap((date) => byDate.get(date) ?? []);
    if (traded.length === 0) return h("span", "adk-week", h("i", "", "-"));
    const sum = traded.reduce((a, d) => a + d.pnl, 0);
    return h("span", `adk-week ${tone(sum)}`, h("i", "", "Wk"), h("b", "", signed(sum)), h("small", "", count(traded.reduce((a, d) => a + d.trades, 0), "trade")));
  };
  const draw = () => {
    const ym = months[at];
    if (!ym) return;
    prev.disabled = at === 0;
    next.disabled = at === months.length - 1;
    toggle.setAttribute("aria-checked", String(weekends));
    title.textContent = utc(`${ym}-01`, { month: "long", year: "numeric" });
    const sum = days.filter((d) => d.date.startsWith(ym)).reduce((a, d) => a + d.pnl, 0);
    total.textContent = signed(sum);
    total.className = tone(sum);
    const cols = weekends ? 7 : 5;
    grid.style.setProperty("--cols", String(cols));
    const cells = [...["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].slice(0, cols), "Wk"].map((d) => h("span", "adk-cal-head", d));
    const first = new Date(`${ym}-01T12:00:00Z`);
    let monday = first.getTime() - ((first.getUTCDay() + 6) % 7) * 864e5;
    while (new Date(monday).toISOString().slice(0, 7) <= ym) {
      const start = monday;
      const week = Array.from({ length: 7 }, (_, i) => new Date(start + i * 864e5).toISOString().slice(0, 10));
      if (week.slice(0, cols).some((date) => date.startsWith(ym))) {
        cells.push(...week.slice(0, cols).map((date) => dayCell(date, date.startsWith(ym))), weekCell(week.filter((date) => date.startsWith(ym))));
      }
      monday += 7 * 864e5;
    }
    grid.replaceChildren(...cells);
  };
  const button = (label: string, text: string, step: number): HTMLButtonElement => {
    const b = h("button", "adk-nav", text) as HTMLButtonElement;
    b.setAttribute("aria-label", label);
    b.addEventListener("click", () => {
      at += step;
      draw();
    });
    return b;
  };
  const prev = button("Previous month", "‹", -1);
  const next = button("Next month", "›", 1);
  const toggle = h("button", "adk-toggle", "Weekends", h("i"));
  toggle.setAttribute("role", "switch");
  toggle.addEventListener("click", () => {
    weekends = !weekends;
    draw();
  });
  draw();
  return card(h, "P&L calendar", toggle, h("div", "adk-cal-bar", prev, title, next, h("span", "adk-label", "P&L this month"), total), grid);
}

function challenge(doc: Document, a: DashboardAccount, days: readonly DatedAmount[]): HTMLElement {
  const { h } = maker(doc);
  const m = (v: number, sign = false) => amount(v, a.currency, { sign });
  const box = (label: string, value: string, cls: string, note = "") => h("div", "", h("p", "adk-label", label), h("b", cls, value), note ? h("small", "", note) : null);
  const line = (label: string, value: string, cls = "") => h("p", "adk-row", h("span", "", label), h("b", cls, value));
  const used = clamp((1 - a.room / Math.max(a.room, a.maxLoss)) * 100);
  const curve = balanceCurve(a, days);
  const status = a.status === "PASSED" ? "Passed" : a.status === "FAILED" ? "Failed" : "In progress";
  return h(
    "div",
    "adk-challenge",
    h("header", "", h("div", "", h("small", "", a.label), h("strong", "", a.name)), h("span", `adk-badge is-${a.status.toLowerCase()}`, status)),
    h(
      "div",
      "adk-boxes",
      box("Start", m(a.start), ""),
      box("Current balance", m(a.balance), tone(a.profit), m(a.profit, true)),
      a.target > 0 ? box("Target", m(a.start + a.target), "is-up", a.toTarget > 0 ? `${m(a.toTarget)} to go` : "reached") : null,
      box("Liquidation", m(a.floor), "is-down"),
    ),
    curve.length > 0
      ? h(
          "div",
          "",
          h("p", "adk-label", "Balance curve"),
          chart(doc, {
            dates: curve.map((p) => p.date),
            lines: [{ values: curve.map((p) => p.balance), cls: "is-ink", area: true }],
            marks: [...(a.target > 0 ? [{ value: a.start + a.target, cls: "is-up is-dashed" }] : []), { value: a.floor, cls: "is-down" }],
            label: (v) => `${SYMBOLS[a.currency] ?? ""}${(v / 1000).toFixed(1).replace(".0", "")}k`,
            aria: `Balance of ${a.name}, from ${m(a.start)} to ${m(a.balance)}.`,
          }),
        )
      : null,
    h(
      "div",
      "adk-limit",
      h("p", "adk-label", `Max loss limit (${a.trailing ? "trailing" : "static"})`),
      h("div", "adk-three", line("Margin remaining", m(a.room), a.room > 0 ? "is-up" : "is-down"), line("Max loss", m(a.maxLoss)), a.minRoom === null ? null : line("Min margin", m(a.minRoom))),
      h("p", "adk-row", h("small", "", "Margin used"), h("small", "", `${used.toFixed(1)} %`)),
      filled(h("span", `adk-bar ${used > 50 ? "is-down" : "is-up"}`), used),
    ),
    h(
      "div",
      "adk-two",
      h(
        "div",
        "",
        h("p", "adk-label", "Daily loss limit"),
        line("Session P&L", m(a.today, true), tone(a.today)),
        line("Limit / day", a.dailyLimit === null ? "None" : m(-a.dailyLimit)),
        a.worstDay ? line(`Worst day (${a.worstDay.date})`, m(a.worstDay.pnl), "is-down") : null,
      ),
      a.bestShare === null
        ? null
        : h("div", "", h("p", "adk-label", "Consistency"), line("Best-day share", `${a.bestShare.toFixed(1)} %`), a.bestDay ? line(`Best day (${a.bestDay.date})`, m(a.bestDay.pnl, true), "is-up") : null),
    ),
    h("footer", "adk-note", count(a.tradingDays, "trading day")),
  );
}

const COSTS: Record<string, string> = { subscription: "Subscriptions", activation: "Activations", reset: "Resets", data: "Data", other: "Other" };

function economics(doc: Document, m: DashboardMoney): HTMLElement {
  const { h } = maker(doc);
  const f = (v: number, sign = false) => amount(v, m.currency, { sign });
  const tile = (label: string, value: string, cls: string) => h("div", `adk-tile ${cls}`, h("p", "adk-label", label), h("b", "", value));
  return card(
    h,
    "Prop firm: economics",
    null,
    h(
      "div",
      "adk-tiles",
      tile("Expenses", f(m.costs), "is-down"),
      tile("Payouts received", f(m.payouts), "is-up"),
      tile("Net", f(m.net, true), tone(m.net)),
      tile("ROI", m.roi === null ? "-" : `${m.roi > 0 ? "+" : ""}${Math.round(m.roi)} %`, `is-plain ${tone(m.roi ?? 0)}`),
    ),
    h("p", "adk-facts", h("span", "", count(m.payoutCount, "payout")), h("span", "", count(m.resetCount, "reset")), ...m.costsByType.map(([k, v]) => h("span", "", `${COSTS[k] ?? k}: ${f(v)}`))),
    m.flow.length > 1
      ? chart(doc, {
          dates: m.flow.map((p) => p.date),
          lines: [
            { values: m.flow.map((p) => p.costs), cls: "is-down is-dashed" },
            { values: m.flow.map((p) => p.payouts), cls: "is-up is-dashed" },
            { values: m.flow.map((p) => p.payouts - p.costs), cls: "is-ink", area: true },
          ],
          marks: [{ value: 0, cls: "is-zero is-dashed" }],
          label: (v) => amount(v, m.currency, { whole: true }),
          aria: `Expenses ${f(m.costs)}, payouts ${f(m.payouts)}, net ${f(m.net, true)}.`,
        })
      : null,
  );
}

function worstMistakes(h: H, tags: readonly DashboardTag[], c: string): HTMLElement | null {
  const worst = tags
    .filter((t) => t.mistake && t.compared && t.lift < 0)
    .sort((a, b) => a.total - b.total)
    .slice(0, 5);
  if (worst.length === 0) return null;
  const row = (t: DashboardTag) =>
    h(
      "li",
      "",
      h("div", "", h("strong", "", t.name), h("small", "", `${count(t.trades, "trade")} | ${Math.round(t.winRate)}% WR`)),
      h("div", "adk-right", h("b", "is-down", amount(t.lift, c)), h("small", "", "/ tr vs base"), h("small", "", `total ${amount(t.total, c)}`)),
    );
  return card(h, "Worst mistakes", null, h("ul", "adk-list", ...worst.map(row)));
}

function byTag(h: H, tags: readonly DashboardTag[], c: string): HTMLElement | null {
  if (tags.length === 0) return null;
  const rows = [...tags].sort((a, b) => b.net - a.net).slice(0, 12);
  const top = Math.max(1, ...rows.map((t) => Math.abs(t.net)));
  const row = (t: DashboardTag) =>
    h(
      "div",
      "adk-tag",
      h("p", "adk-row", h("span", "", h("strong", "", t.name), h("small", "", ` ${t.trades}T | ${Math.round(t.winRate)}%`)), h("b", tone(t.net), amount(t.net, c, { sign: true }))),
      filled(h("span", "adk-bar is-ink"), (Math.abs(t.net) / top) * 100),
    );
  return card(h, "Performance by tag", null, ...rows.map(row));
}

const sideMark = (h: H, t: ExportTrade) => h("span", `adk-side ${t.side === "SHORT" ? "is-down" : "is-up"}`, t.side === "SHORT" ? "S" : "L");

function recentTrades(h: H, trades: readonly ExportTrade[], timezone: string, on: DashboardHandlers): HTMLElement {
  const time = clock(timezone);
  const day = dayFormatter(timezone);
  const closed = trades.flatMap((t) => (t.exit_time !== null && !isOpen(t) ? [{ ...t, exit: t.exit_time }] : []));
  closed.sort((a, b) => Date.parse(b.exit) - Date.parse(a.exit));
  const when = (iso: string) => `${short(day(iso))}, ${time(iso)}`;
  const body = closed.slice(0, 10).map((t) => {
    const open = h("button", "adk-link", t.symbol);
    open.setAttribute("aria-label", `${t.symbol}, open the note of ${day(t.exit)}`);
    open.addEventListener("click", () => on.openDay(day(t.exit)));
    return h(
      "tr",
      "",
      h("td", "", open),
      h("td", "", sideMark(h, t)),
      h("td", "", when(t.entry_time)),
      h("td", "", when(t.exit)),
      h("td", "", duration((Date.parse(t.exit) - Date.parse(t.entry_time)) / 1000)),
      h("td", tone(t.net_pnl), amount(t.net_pnl, t.currency, { sign: true })),
    );
  });
  const titles = ["Symbol", "Side", "Entry", "Exit", "Duration", "Net P&L"].map((x) => h("th", "", x));
  return card(h, "Recent trades", null, h("div", "adk-scroll", h("table", "", h("thead", "", h("tr", "", ...titles)), h("tbody", "", ...body))));
}

/** Result of one account per trading day, from its closed trades. */
function accountDays(name: string, trades: readonly ExportTrade[], day: (iso: string) => string): DatedAmount[] {
  const sums = new Map<string, number>();
  for (const t of trades) {
    if (t.account_name !== name || t.exit_time === null || isOpen(t)) continue;
    const date = day(t.exit_time);
    sums.set(date, (sums.get(date) ?? 0) + t.net_pnl);
  }
  return [...sums].sort(([a], [b]) => a.localeCompare(b)).map(([date, pnl]) => ({ date, pnl }));
}

export function renderDashboard(root: HTMLElement, data: DashboardData, trades: readonly ExportTrade[], timezone: string, on: DashboardHandlers): void {
  const doc = root.ownerDocument;
  const { h } = maker(doc);
  root.classList.add("adakti-view");
  if (!data.stats || data.days.length === 0) {
    root.replaceChildren(h("p", "adk-nothing", "No closed trade in this export yet. Import a newer export after your next trade."));
    return;
  }
  let current = data.accounts[0];
  const listeners: (() => void)[] = [];
  const notify = () => {
    for (const f of listeners) f();
  };
  const selection: Selection = {
    get: () => current,
    set: (a) => {
      current = a;
      notify();
    },
    onChange: (f) => listeners.push(f),
  };
  const top = head(h, data, selection);
  const single = h("div");
  const day = dayFormatter(timezone);
  selection.onChange(() => {
    if (current) single.replaceChildren(challenge(doc, current, accountDays(current.name, trades, day)));
  });
  notify();
  root.replaceChildren(
    h("div", "adk-title", h("h2", "", "Dashboard"), h("span", "adk-note", "Figures computed by Adakti at the time of your export")),
    top,
    h(
      "div",
      "adk-widgets",
      h("div", "", calendar(h, data.days, data.currency, on), data.money ? economics(doc, data.money) : null, byTag(h, data.tags, data.currency)),
      h("div", "", current ? card(h, "Challenge account (single)", null, single) : null, worstMistakes(h, data.tags, data.currency), recentTrades(h, trades, timezone, on)),
    ),
  );
}

/** The trades of one day, shown at the top of its note. */
export function renderDay(root: HTMLElement, trades: readonly ExportTrade[], timezone: string): void {
  const { h } = maker(root.ownerDocument);
  const time = clock(timezone);
  const ordered = [...trades].sort((a, b) => Date.parse(a.entry_time) - Date.parse(b.entry_time));
  const closed = ordered.filter((t) => !isOpen(t));
  const sums = new Map<string, number>();
  for (const t of closed) sums.set(t.currency, (sums.get(t.currency) ?? 0) + t.net_pnl);
  const stat = (label: string, value: string) => h("div", "", h("dt", "adk-label", label), h("dd", "", value));
  const row = (t: ExportTrade) => {
    const open = isOpen(t);
    const prices = [t.avg_entry_price, t.avg_exit_price].flatMap((p) => (p === null ? [] : [p.toLocaleString("en-US", { maximumFractionDigits: 5 })]));
    return h(
      "article",
      "adk-trade",
      h(
        "div",
        "adk-trade-line",
        sideMark(h, t),
        h("strong", "", t.symbol),
        h("span", "", `x${t.qty}`),
        h("span", "", t.exit_time ? `${time(t.entry_time)} to ${time(t.exit_time)}` : `since ${time(t.entry_time)}`),
        h("span", "", prices.join(" → ")),
      ),
      h("div", "adk-right", h("b", open ? "" : tone(t.net_pnl), open ? "Open" : amount(t.net_pnl, t.currency, { sign: true })), t.r_multiple === null ? null : h("small", "", `${t.r_multiple > 0 ? "+" : ""}${t.r_multiple}R`)),
      h("div", "adk-chips", t.playbook ? h("span", "is-book", t.playbook.name) : null, ...t.tags.map((x) => h("span", "", x.name)), t.account_name ? h("small", "", t.account_name) : null),
      t.note ? h("p", "adk-trade-note", t.note) : null,
    );
  };
  root.classList.add("adakti-view", "adk-daynote");
  root.replaceChildren(
    h(
      "header",
      "adk-day-top",
      h("div", "", h("p", "adk-label", "Net P&L"), ...(sums.size > 0 ? [...sums].map(([c, v]) => h("p", `adk-hero ${tone(v)}`, amount(v, c, { sign: true }))) : [h("p", "adk-hero is-flat", "-")]), h("span", "adk-rule")),
      h("dl", "adk-stats", stat("Trades", String(closed.length)), stat("Won", `${closed.filter((t) => t.net_pnl > 0).length}/${closed.length}`)),
    ),
    ...ordered.map(row),
  );
}
