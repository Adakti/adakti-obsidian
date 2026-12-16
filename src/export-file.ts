/** Reads the JSON file that Adakti creates in Settings, AI connectors, Export for your AI. */

export interface ExportTrade {
  id: string;
  account_name: string | null;
  symbol: string;
  side: string;
  status: string;
  qty: number;
  entry_time: string;
  exit_time: string | null;
  avg_entry_price: number | null;
  avg_exit_price: number | null;
  net_pnl: number;
  currency: string;
  r_multiple: number | null;
  playbook: { name: string } | null;
  tags: { name: string }[];
  note: string | null;
}

export interface ExportEntry {
  id: string;
  date: string;
  title: string | null;
  mood_1_to_5: number | null;
  mood_before_1_to_5: number | null;
  mindset_words: string[];
  content: string;
}

export interface AdaktiExport {
  timezone: string;
  trades: ExportTrade[];
  entries: ExportEntry[];
}

/** An error whose message can be shown to the user as is. */
export class ExportFileError extends Error {}

const NOT_AN_EXPORT =
  "This file is not an Adakti export. In Adakti, open settings, then AI connectors, and use the export for your AI.";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function names(v: unknown): { name: string }[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((t: unknown) => {
    const name = isRecord(t) ? text(t.name) : null;
    return name ? [{ name }] : [];
  });
}

function readTrade(v: unknown, index: number): ExportTrade {
  const fail = () => new ExportFileError(`Trade ${index + 1} of this file cannot be read. Nothing was imported.`);
  if (!isRecord(v)) throw fail();
  const id = text(v.id);
  const symbol = text(v.symbol);
  const entry = text(v.entry_time);
  const pnl = num(v.net_pnl);
  const qty = num(v.qty);
  if (!id || !symbol || !entry || Number.isNaN(Date.parse(entry)) || pnl === null || qty === null) throw fail();
  const exit = text(v.exit_time);
  if (exit && Number.isNaN(Date.parse(exit))) throw fail();
  const playbook = isRecord(v.playbook) ? text(v.playbook.name) : null;
  return {
    id,
    symbol,
    qty,
    entry_time: entry,
    exit_time: exit,
    net_pnl: pnl,
    account_name: text(v.account_name),
    side: text(v.side) ?? "",
    status: text(v.status) ?? "",
    avg_entry_price: num(v.avg_entry_price),
    avg_exit_price: num(v.avg_exit_price),
    currency: text(v.currency) ?? "USD",
    r_multiple: num(v.r_multiple),
    playbook: playbook ? { name: playbook } : null,
    tags: names(v.tags),
    note: text(v.note),
  };
}

function readEntry(v: unknown, index: number): ExportEntry {
  const date = isRecord(v) ? text(v.date) : null;
  if (!isRecord(v) || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ExportFileError(`Journal entry ${index + 1} of this file cannot be read. Nothing was imported.`);
  }
  return {
    id: text(v.id) ?? `${date}-${index}`,
    date,
    title: text(v.title),
    mood_1_to_5: num(v.mood_1_to_5),
    mood_before_1_to_5: num(v.mood_before_1_to_5),
    mindset_words: Array.isArray(v.mindset_words)
      ? v.mindset_words.filter((w): w is string => typeof w === "string")
      : [],
    content: text(v.content) ?? "",
  };
}

export function parseExport(raw: string): AdaktiExport {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ExportFileError(NOT_AN_EXPORT);
  }
  if (!isRecord(data) || data.format !== "adakti-ai-export") throw new ExportFileError(NOT_AN_EXPORT);
  if (data.version !== 1) {
    throw new ExportFileError("This export was made by a newer version of Adakti. Update this plugin, then try again.");
  }
  if (!Array.isArray(data.trades) || !Array.isArray(data.journal_entries)) throw new ExportFileError(NOT_AN_EXPORT);
  const timezone = (isRecord(data.daily_pnl) ? text(data.daily_pnl.timezone) : null) ?? "UTC";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
  } catch {
    throw new ExportFileError(`Unknown time zone in this file: ${timezone}.`);
  }
  return {
    timezone,
    trades: data.trades.map(readTrade),
    entries: data.journal_entries.map(readEntry),
  };
}
