/** Pure rendering: an Adakti export in, the content of the daily notes out. */
import type { AdaktiExport, ExportEntry, ExportTrade } from "./export-file";

export const BLOCK_START = "%% adakti:start %%";
export const BLOCK_END = "%% adakti:end %%";
/** Code block that shows the trades of one day. Its content is the date. */
export const DAY_CODE_BLOCK = "adakti-day";

export interface DayNote {
  /** YYYY-MM-DD, in the time zone the user chose in Adakti. */
  date: string;
  properties: Record<string, string | number | string[]>;
  /** Everything between the two markers, markers included. */
  block: string;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function dayFormatter(timezone: string): (iso: string) => string {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  return (iso) => f.format(new Date(iso));
}

function timeFormatter(timezone: string): (iso: string) => string {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" });
  return (iso) => f.format(new Date(iso));
}

export function money(amount: number, currency: string): string {
  const value = round2(amount);
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  const digits = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign}${digits} ${currency}`;
}

/** One line, safe inside a Markdown table. */
function cell(s: string): string {
  return s.replace(/\s+/g, " ").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").trim();
}

/** User text can never close or reopen our block. */
function withoutMarkers(s: string): string {
  return s.split(BLOCK_START).join("").split(BLOCK_END).join("");
}

/** Amounts are never converted: one total per currency. */
export function totals(trades: readonly ExportTrade[]): [currency: string, total: number][] {
  const sums = new Map<string, number>();
  for (const t of trades) sums.set(t.currency, (sums.get(t.currency) ?? 0) + t.net_pnl);
  return [...sums].map(([c, v]): [string, number] => [c, round2(v)]).sort(([a], [b]) => a.localeCompare(b));
}

const isClosed = (t: ExportTrade) => t.exit_time !== null && t.status !== "OPEN";

function tradeTable(trades: readonly ExportTrade[], time: (iso: string) => string): string[] {
  const rows = trades.map((t) => {
    const hours = t.exit_time ? `${time(t.entry_time)} to ${time(t.exit_time)}` : time(t.entry_time);
    const prices = [t.avg_entry_price, t.avg_exit_price].map((p) => (p === null ? "-" : String(p))).join(" to ");
    const result = isClosed(t) ? money(t.net_pnl, t.currency) : "Open";
    const cells = [
      hours,
      t.symbol,
      t.side,
      String(t.qty),
      prices,
      result,
      t.r_multiple === null ? "" : `${t.r_multiple}R`,
      t.playbook?.name ?? "",
      t.tags.map((x) => x.name).join(", "),
      t.account_name ?? "",
    ];
    return `| ${cells.map(cell).join(" | ")} |`;
  });
  return [
    "| Time | Symbol | Side | Qty | Prices | Result | R | Playbook | Tags | Account |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
  ];
}

function renderEntry(e: ExportEntry): string[] {
  const facts = [
    e.mood_before_1_to_5 === null ? null : `Before the session: ${e.mood_before_1_to_5}/5`,
    e.mood_1_to_5 === null ? null : `After the session: ${e.mood_1_to_5}/5`,
    e.mindset_words.length > 0 ? `Mindset: ${e.mindset_words.join(", ")}` : null,
  ].filter((x): x is string => x !== null);
  return [
    `## ${e.title ? withoutMarkers(e.title).replace(/\s+/g, " ").trim() : "Journal"}`,
    "",
    ...(facts.length > 0 ? [withoutMarkers(facts.join(" | ")), ""] : []),
    ...(e.content ? [withoutMarkers(e.content).trim(), ""] : []),
  ];
}

export function renderDays(data: AdaktiExport): DayNote[] {
  const day = dayFormatter(data.timezone);
  const time = timeFormatter(data.timezone);
  const days = new Map<string, { trades: ExportTrade[]; entries: ExportEntry[] }>();
  const at = (date: string) => {
    let d = days.get(date);
    if (!d) days.set(date, (d = { trades: [], entries: [] }));
    return d;
  };
  // Same rule as the Adakti calendar: a trade belongs to the day of its exit.
  for (const t of data.trades) at(day(t.exit_time ?? t.entry_time)).trades.push(t);
  for (const e of data.entries) at(e.date).entries.push(e);

  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => {
      const trades = [...d.trades].sort((a, b) => Date.parse(a.entry_time) - Date.parse(b.entry_time));
      const closed = trades.filter(isClosed);
      const sums = totals(closed);
      const tags = [...new Set(trades.flatMap((t) => t.tags.map((x) => x.name)))].sort((a, b) => a.localeCompare(b));
      const notes = trades.filter((t) => t.note);

      const properties: DayNote["properties"] = { date, trades: closed.length };
      const only = sums.length === 1 ? sums[0] : undefined;
      if (only) {
        properties.net_pnl = only[1];
        properties.currency = only[0];
      }
      if (tags.length > 0) properties.trade_tags = tags;
      const mood = d.entries.find((e) => e.mood_1_to_5 !== null)?.mood_1_to_5;
      if (mood !== null && mood !== undefined) properties.mood = mood;

      // Plain Markdown copy of the trades, folded: the note stays complete without the plugin.
      const asText = [
        ...(sums.length > 0 ? [`**Net result: ${sums.map(([c, v]) => money(v, c)).join(" | ")}** (${closed.length} ${closed.length === 1 ? "trade" : "trades"})`, ""] : []),
        ...tradeTable(trades, time).map(withoutMarkers),
        ...notes.flatMap((t) => ["", `**${cell(withoutMarkers(`${t.symbol} ${time(t.entry_time)}`))}**`, "", ...withoutMarkers(t.note ?? "").trim().split("\n")]),
      ];
      const lines = [
        BLOCK_START,
        ...(trades.length > 0 ? [`\`\`\`${DAY_CODE_BLOCK}`, date, "```", ""] : []),
        ...d.entries.flatMap(renderEntry),
        ...(trades.length > 0 ? ["> [!note]- Trades as text", ...asText.map((l) => (l === "" ? ">" : `> ${l}`)), ""] : []),
        "*Imported from [Adakti](https://adakti.com). Write outside this block: your own text is never changed.*",
        BLOCK_END,
      ];
      return { date, properties, block: lines.join("\n") };
    });
}

/**
 * Puts the block in an existing note. Returns null when only one of the two
 * markers is left: the limits of our block are unknown, so the note is not touched.
 */
export function mergeBlock(note: string, block: string): string | null {
  const start = note.indexOf(BLOCK_START);
  const end = note.indexOf(BLOCK_END);
  if (start === -1 && end === -1) return note.trim() === "" ? `${block}\n` : `${note.trimEnd()}\n\n${block}\n`;
  if (start === -1 || end === -1 || end < start) return null;
  if (note.indexOf(BLOCK_START, start + 1) !== -1 || note.indexOf(BLOCK_END, end + 1) !== -1) return null;
  return note.slice(0, start) + block + note.slice(end + BLOCK_END.length);
}
