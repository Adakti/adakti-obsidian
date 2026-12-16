/** Builds the visual parts with plain DOM, so they look native in every Obsidian theme. */
import type { DashboardAccount, DashboardData, DashboardDay } from "./dashboard-data";
import type { ExportTrade } from "./export-file";

type Child = Node | string | null;
const SVG = "http://www.w3.org/2000/svg";

function make(doc: Document) {
  const h = (tag: string, cls = "", ...kids: Child[]): HTMLElement => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    for (const k of kids) if (k !== null) e.append(k);
    return e;
  };
  const s = (tag: string, attrs: Record<string, string | number>, ...kids: Child[]): SVGElement => {
    const e = doc.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    for (const k of kids) if (k !== null) e.append(k);
    return e;
  };
  return { h, s };
}

const SYMBOLS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£" };

/** "+$1,240", with cents only for small amounts. */
export function amount(v: number, currency: string, signed = true): string {
  const abs = Math.abs(v);
  const digits = abs < 100 && Math.round(abs * 100) % 100 !== 0 ? 2 : 0;
  const body = abs.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const symbol = SYMBOLS[currency];
  const sign = v < 0 ? "-" : signed && v > 0 ? "+" : "";
  return symbol ? `${sign}${symbol}${body}` : `${sign}${body} ${currency}`;
}

const tone = (v: number) => (v > 0 ? "is-up" : v < 0 ? "is-down" : "is-flat");
const pct = (v: number) => `${Math.max(0, Math.min(100, v))}%`;
const monthName = (ym: string) =>
  new Date(`${ym}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = (date: string, weekday: "short" | "long" = "short") =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday, month: "short", day: "numeric", timeZone: "UTC" });

export interface DashboardHandlers {
  openDay(date: string): void;
}

/** Cumulative result, one step per trading day, readable with the pointer or the arrow keys. */
function equityCurve(doc: Document, days: readonly DashboardDay[], currency: string, on: DashboardHandlers): HTMLElement {
  const { h, s } = make(doc);
  const W = 1000;
  const H = 240;
  let sum = 0;
  const points = days.map((d) => ({ ...d, total: (sum += d.pnl) }));
  const values = [0, ...points.map((p) => p.total)];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const x = (i: number) => (i / Math.max(1, points.length)) * W;
  const y = (v: number) => 12 + (1 - (v - low) / span) * (H - 24);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const svg = s(
    "svg",
    { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", class: `adakti-curve ${tone(sum)}`, "aria-hidden": "true" },
    s("path", { d: `${line}L${W},${y(0)}L0,${y(0)}Z`, class: "adakti-curve-area" }),
    s("line", { x1: 0, x2: W, y1: y(0), y2: y(0), class: "adakti-curve-zero" }),
    s("path", { d: line, class: "adakti-curve-line" }),
  );
  const dot = h("span", "adakti-curve-dot");
  const tip = h("span", "adakti-curve-tip");
  const box = h("div", "adakti-curve-box", svg, dot, tip);
  box.tabIndex = 0;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", `Cumulative result over ${points.length} trading days, ${amount(sum, currency)}. Use the arrow keys to read each day, Enter to open its note.`);
  let at = points.length - 1;
  const show = (i: number) => {
    const p = points[i];
    if (!p) return;
    at = i;
    const left = (x(i + 1) / W) * 100;
    dot.style.setProperty("--x", `${left}%`);
    dot.style.setProperty("--y", `${(y(p.total) / H) * 100}%`);
    tip.style.setProperty("--x", `${left}%`);
    tip.replaceChildren(h("b", "", amount(p.total, currency)), ` ${dayName(p.date)} `, h("span", tone(p.pnl), amount(p.pnl, currency)));
    box.classList.add("is-active");
  };
  const index = (clientX: number) => {
    const r = box.getBoundingClientRect();
    return Math.max(0, Math.min(points.length - 1, Math.round(((clientX - r.left) / (r.width || 1)) * points.length) - 1));
  };
  box.addEventListener("pointermove", (e) => show(index(e.clientX)));
  box.addEventListener("pointerleave", () => box.classList.remove("is-active"));
  box.addEventListener("focus", () => show(at));
  box.addEventListener("blur", () => box.classList.remove("is-active"));
  box.addEventListener("click", (e) => {
    const p = points[index(e.clientX)];
    if (p) on.openDay(p.date);
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") show(Math.max(0, at - 1));
    else if (e.key === "ArrowRight") show(Math.min(points.length - 1, at + 1));
    else if (e.key === "Enter") {
      const p = points[at];
      if (p) on.openDay(p.date);
    } else return;
    e.preventDefault();
  });
  return box;
}

function calendar(doc: Document, days: readonly DashboardDay[], currency: string, on: DashboardHandlers): HTMLElement {
  const { h } = make(doc);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const months = [...new Set(days.map((d) => d.date.slice(0, 7)))].sort();
  const strongest = Math.max(1, ...days.map((d) => Math.abs(d.pnl)));
  let at = months.length - 1;
  const title = h("strong", "adakti-cal-title");
  const total = h("span", "adakti-cal-total");
  const grid = h("div", "adakti-cal");
  const nav = (label: string, text: string, step: number) => {
    const b = h("button", "adakti-nav", text) as HTMLButtonElement;
    b.setAttribute("aria-label", label);
    b.addEventListener("click", () => {
      at += step;
      draw();
    });
    return b;
  };
  const prev = nav("Previous month", "‹", -1);
  const next = nav("Next month", "›", 1);
  const draw = () => {
    const ym = months[at];
    if (!ym) return;
    prev.disabled = at === 0;
    next.disabled = at === months.length - 1;
    title.textContent = monthName(ym);
    const sum = days.filter((d) => d.date.startsWith(ym)).reduce((a, d) => a + d.pnl, 0);
    total.textContent = amount(sum, currency);
    total.className = `adakti-cal-total ${tone(sum)}`;
    const [year = 0, month = 1] = ym.split("-").map(Number);
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
    const cells: HTMLElement[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => h("span", "adakti-cal-head", d));
    for (let i = 0; i < lead; i += 1) cells.push(h("span", "adakti-cal-empty"));
    for (let n = 1; n <= count; n += 1) {
      const date = `${ym}-${String(n).padStart(2, "0")}`;
      const d = byDate.get(date);
      if (!d) {
        cells.push(h("span", "adakti-cal-day", h("i", "", String(n))));
        continue;
      }
      const b = h("button", `adakti-cal-day has-trades ${tone(d.pnl)}`, h("i", "", String(n)), h("b", "", amount(d.pnl, currency)), h("small", "", `${d.trades} ${d.trades === 1 ? "trade" : "trades"}`));
      b.style.setProperty("--power", `${Math.round(14 + (Math.abs(d.pnl) / strongest) * 46)}%`);
      b.setAttribute("aria-label", `${dayName(date, "long")}, ${amount(d.pnl, currency)}, ${d.trades} trades. Open note.`);
      b.addEventListener("click", () => on.openDay(date));
      cells.push(b);
    }
    grid.replaceChildren(...cells);
  };
  draw();
  return h("section", "adakti-panel adakti-panel-cal", h("header", "adakti-cal-bar", title, total, h("span", "adakti-cal-nav", prev, next)), grid);
}

function meter(doc: Document, label: string, value: string, fill: number, cls: string, note: string): HTMLElement {
  const { h } = make(doc);
  const bar = h("span", `adakti-meter-bar ${cls}`);
  bar.style.setProperty("--fill", pct(fill));
  return h("div", "adakti-meter", h("span", "adakti-meter-label", label), h("b", "", value), bar, h("small", "", note));
}

function account(doc: Document, a: DashboardAccount): HTMLElement {
  const { h } = make(doc);
  const room = a.maxLoss > 0 ? (a.buffer / a.maxLoss) * 100 : 0;
  const status = a.status === "PASSED" ? "Passed" : a.status === "FAILED" ? "Failed" : "In progress";
  const left = a.dailyLimit === null ? null : Math.max(0, a.dailyLimit + Math.min(0, a.todayPnl));
  return h(
    "article",
    "adakti-account",
    h("header", "", h("strong", "", a.name), h("span", `adakti-status is-${a.status.toLowerCase()}`, status)),
    meter(doc, "Room before liquidation", amount(a.buffer, a.currency, false), room, room < 25 ? "is-danger" : room < 50 ? "is-warning" : "is-safe", `of ${amount(a.maxLoss, a.currency, false)}`),
    a.target > 0 ? meter(doc, "Profit target", amount(a.profit, a.currency), a.progressPct, "is-accent", `of ${amount(a.target, a.currency, false)}`) : null,
    left === null || a.dailyLimit === null ? null : meter(doc, "Left to lose on the export day", amount(left, a.currency, false), (left / a.dailyLimit) * 100, "is-plain", `of ${amount(a.dailyLimit, a.currency, false)}`),
  );
}

export function renderDashboard(root: HTMLElement, data: DashboardData, on: DashboardHandlers): void {
  const { h } = make(root.ownerDocument);
  const doc = root.ownerDocument;
  const cur = data.currency;
  const st = data.stats;
  const fact = (label: string, value: string, cls = "") => h("div", "adakti-fact", h("span", "", label), h("b", cls, value));
  const worst = Math.max(1, ...data.tags.map((t) => Math.abs(t.total)));
  const tags = [...data.tags].sort((a, b) => a.total - b.total);
  const shownTags = tags.length > 8 ? [...tags.slice(0, 4), ...tags.slice(-4)] : tags;

  root.classList.add("adakti-view");
  root.replaceChildren();
  if (!st || data.days.length === 0) {
    root.append(h("p", "adakti-nothing", "No closed trade in this export yet. Import a newer export after your next trade."));
    return;
  }
  root.append(
    h(
      "section",
      "adakti-hero",
      h(
        "div",
        "adakti-hero-top",
        h("div", "", h("span", "adakti-hero-label", "Net result"), h("strong", `adakti-hero-value ${tone(st.net)}`, amount(st.net, cur))),
        h(
          "div",
          "adakti-facts",
          fact("Win rate", `${st.winRatePct.toFixed(1)}%`),
          fact("Profit factor", st.profitFactor === null ? "-" : st.profitFactor.toFixed(2)),
          fact("Per trade", amount(st.expectancy, cur), tone(st.expectancy)),
          fact("Max drawdown", amount(-Math.abs(st.maxDrawdown), cur)),
          fact("Trades", String(st.trades)),
        ),
      ),
      equityCurve(doc, data.days, cur, on),
    ),
    h(
      "div",
      "adakti-columns",
      calendar(doc, data.days, cur, on),
      data.accounts.length > 0 ? h("section", "adakti-panel", h("h3", "", "Your prop firm accounts"), ...data.accounts.map((a) => account(doc, a))) : null,
    ),
    h(
      "div",
      "adakti-columns",
      shownTags.length > 0
        ? h(
            "section",
            "adakti-panel",
            h("h3", "", "What your habits are worth"),
            h("p", "adakti-hint", "Result with each tag, compared with your other trades."),
            ...shownTags.map((t) => {
              const bar = h("span", `adakti-habit-bar ${tone(t.total)}`);
              bar.style.setProperty("--size", pct((Math.abs(t.total) / worst) * 100));
              return h("div", "adakti-habit", h("span", "adakti-habit-name", t.name, h("small", "", `${t.trades} trades`)), h("span", "adakti-habit-track", bar), h("b", tone(t.total), amount(t.total, cur)));
            }),
          )
        : null,
      h(
        "div",
        "adakti-stack",
        data.playbooks.length > 0
          ? h(
              "section",
              "adakti-panel",
              h("h3", "", "Playbooks"),
              ...data.playbooks.map((p) =>
                h("div", "adakti-book", h("strong", "", p.name), h("small", "", `${p.trades} trades, ${p.winRatePct.toFixed(0)}% won${p.avgR === null ? "" : `, ${p.avgR > 0 ? "+" : ""}${p.avgR.toFixed(2)}R on average`}`), h("b", tone(p.net), amount(p.net, cur))),
              ),
            )
          : null,
        data.money
          ? h(
              "section",
              "adakti-panel",
              h("h3", "", "Is prop trading paying off?"),
              h(
                "div",
                "adakti-money",
                fact("Paid to firms", amount(-data.money.costs, data.money.currency)),
                fact("Payouts received", amount(data.money.payouts, data.money.currency)),
                fact("Real result", amount(data.money.net, data.money.currency), tone(data.money.net)),
              ),
            )
          : null,
      ),
    ),
    h("footer", "adakti-foot", "Figures computed by Adakti at the time of your export."),
  );
}

/** The visual summary at the top of a daily note. */
export function renderDay(root: HTMLElement, trades: readonly ExportTrade[], timezone: string): void {
  const { h } = make(root.ownerDocument);
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" });
  const time = (iso: string) => clock.format(new Date(iso));
  const ordered = [...trades].sort((a, b) => Date.parse(a.entry_time) - Date.parse(b.entry_time));
  const closed = ordered.filter((t) => t.exit_time !== null && t.status !== "OPEN");
  const sums = new Map<string, number>();
  for (const t of closed) sums.set(t.currency, (sums.get(t.currency) ?? 0) + t.net_pnl);
  const strongest = Math.max(1, ...closed.map((t) => Math.abs(t.net_pnl)));
  root.classList.add("adakti-view", "adakti-day");
  root.replaceChildren(
    h(
      "header",
      "adakti-day-head",
      ...(sums.size > 0 ? [...sums].map(([c, v]) => h("strong", `adakti-hero-value ${tone(v)}`, amount(v, c))) : [h("strong", "adakti-hero-value", "No closed trade")]),
      h("span", "", `${closed.length} ${closed.length === 1 ? "trade" : "trades"}`),
    ),
    ...ordered.map((t) => {
      const open = t.exit_time === null || t.status === "OPEN";
      const bar = h("span", `adakti-habit-bar ${tone(t.net_pnl)}`);
      bar.style.setProperty("--size", pct(open ? 0 : (Math.abs(t.net_pnl) / strongest) * 100));
      const prices = [t.avg_entry_price, t.avg_exit_price].map((p) => (p === null ? null : p.toLocaleString("en-US", { maximumFractionDigits: 5 }))).filter((p) => p !== null);
      return h(
        "article",
        `adakti-trade ${open ? "is-flat" : tone(t.net_pnl)}`,
        h("div", "adakti-trade-main", h("strong", "", t.symbol), h("span", "adakti-side", `${t.side === "SHORT" ? "Short" : "Long"} ${t.qty}`), h("span", "adakti-trade-time", t.exit_time ? `${time(t.entry_time)} to ${time(t.exit_time)}` : `since ${time(t.entry_time)}`), h("span", "adakti-trade-price", prices.join(" → "))),
        h("div", "adakti-trade-result", h("b", open ? "" : tone(t.net_pnl), open ? "Open" : amount(t.net_pnl, t.currency)), t.r_multiple === null ? null : h("small", "", `${t.r_multiple > 0 ? "+" : ""}${t.r_multiple}R`)),
        h("span", "adakti-habit-track", bar),
        h("div", "adakti-chips", t.playbook ? h("span", "adakti-chip is-book", t.playbook.name) : null, ...t.tags.map((x) => h("span", "adakti-chip", x.name)), t.account_name ? h("span", "adakti-chip is-quiet", t.account_name) : null),
        t.note ? h("p", "adakti-trade-note", t.note) : null,
      );
    }),
  );
}
