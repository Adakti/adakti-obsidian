import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ExportFileError, parseExport } from "./export-file";
import { BLOCK_END, BLOCK_START, mergeBlock, money, renderDays, type DayNote } from "./render";
import { notePath, OUR_PROPERTIES, syncNotes, type NoteStore } from "./sync";

const raw = readFileSync("samples/adakti-ai-export-sample.json", "utf8");
type Json = { trades: Record<string, unknown>[]; journal_entries: Record<string, unknown>[]; daily_pnl: { timezone: string } };
const sample = () => JSON.parse(raw) as Json;
const daysOf = (data: unknown) => renderDays(parseExport(JSON.stringify(data)));
const dayOf = (data: unknown, date: string): DayNote => {
  const d = daysOf(data).find((x) => x.date === date);
  if (!d) throw new Error(`no day ${date}`);
  return d;
};

function memoryStore(files: Record<string, string> = {}) {
  const props: Record<string, Record<string, unknown>> = {};
  let writes = 0;
  const store: NoteStore = {
    read: async (p) => files[p] ?? null,
    create: async (p, c) => void ((files[p] = c), (writes += 1)),
    update: async (p, f) => void ((files[p] = f(files[p] ?? "")), (writes += 1)),
    setProperties: async (p, v, ours) => {
      const cur = (props[p] ??= {});
      for (const k of ours) if (k in v) cur[k] = v[k]; else delete cur[k];
    },
  };
  return { store, files, props, writes: () => writes };
}

describe("parseExport", () => {
  it("refuses a file that is not an Adakti export", () => {
    for (const bad of ["", "{", "[]", "{}", '{"format":"other"}']) expect(() => parseExport(bad)).toThrow(ExportFileError);
  });
  it("refuses an unknown version instead of guessing", () => {
    expect(() => parseExport(JSON.stringify({ ...sample(), version: 2 }))).toThrow(/newer version/);
  });
  it("refuses the whole file when one trade is broken, and says which one", () => {
    const d = sample();
    d.trades[2] = { ...d.trades[2], net_pnl: "575" };
    expect(() => parseExport(JSON.stringify(d))).toThrow(/Trade 3/);
  });
  it("refuses an entry date that could leave the folder", () => {
    const d = sample();
    d.journal_entries[0] = { ...d.journal_entries[0], date: "../../x" };
    expect(() => parseExport(JSON.stringify(d))).toThrow(ExportFileError);
  });
});

describe("renderDays", () => {
  it("makes one note per day that has a trade or an entry", () => {
    expect(daysOf(sample()).map((d) => d.date)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  });
  it("sums the day", () => {
    const d = dayOf(sample(), "2026-12-01");
    expect(d.properties).toMatchObject({ trades: 2, net_pnl: 265, currency: "USD", mood: 3, trade_tags: ["A+ setup", "FOMO"] });
    expect(d.block).toContain("+265.00 USD");
  });
  it("never adds up two currencies", () => {
    const d = dayOf(sample(), "2026-12-03");
    expect(d.properties).not.toHaveProperty("net_pnl");
    expect(d.block).toContain("+125.00 EUR | -440.00 USD");
  });
  it("does not count an open trade as a result", () => {
    const d = dayOf(sample(), "2026-12-04");
    expect(d.properties).toMatchObject({ trades: 0 });
    expect(d.properties).not.toHaveProperty("net_pnl");
    expect(d.block).toContain("| Open |");
  });
  it("uses the exit day in the time zone of the export", () => {
    const d = sample();
    d.trades = [{ ...d.trades[0], entry_time: "2026-12-02T03:00:00Z", exit_time: "2026-12-02T04:30:00Z" }];
    d.journal_entries = [];
    expect(daysOf(d).map((x) => x.date)).toEqual(["2026-12-01"]);
  });
  it("keeps the table intact when user text has pipes or line breaks", () => {
    const d = sample();
    d.trades = [{ ...d.trades[0], tags: [{ name: "a|b\nc" }], note: null }];
    const row = dayOf(d, "2026-12-01").block.split("\n").find((l) => l.startsWith("| 09:35"));
    expect(row).toContain("a\\|b c");
  });
  it("user text cannot contain our markers", () => {
    const d = sample();
    d.trades[0] = { ...d.trades[0], note: `x ${BLOCK_END} y`, tags: [{ name: BLOCK_START }] };
    d.journal_entries[0] = { ...d.journal_entries[0], title: BLOCK_END, content: `a ${BLOCK_START} b ${BLOCK_END}` };
    const b = dayOf(d, "2026-12-01").block;
    expect(b.split(BLOCK_START)).toHaveLength(2);
    expect(b.split(BLOCK_END)).toHaveLength(2);
  });
  it("formats amounts", () => {
    expect([money(1234.5, "USD"), money(-0.004, "USD"), money(0, "EUR")]).toEqual(["+1,234.50 USD", "0.00 USD", "0.00 EUR"]);
  });
});

describe("syncNotes", () => {
  it("creates the notes, then changes nothing on a second import", async () => {
    const m = memoryStore();
    const days = daysOf(sample());
    expect(await syncNotes(m.store, "Adakti", days)).toMatchObject({ created: 5, updated: 0 });
    const writes = m.writes();
    expect(await syncNotes(m.store, "Adakti", days)).toMatchObject({ created: 0, updated: 0, unchanged: 5 });
    expect(m.writes()).toBe(writes);
  });
  it("keeps the text and the properties written by the user", async () => {
    const path = notePath("Adakti", "2026-12-01");
    const m = memoryStore();
    await syncNotes(m.store, "Adakti", daysOf(sample()));
    m.files[path] = `My title\n\n${m.files[path]}\nMy own lesson $& $1`;
    m.props[path] = { ...m.props[path], rating: 5 };
    const d = sample();
    d.trades[0] = { ...d.trades[0], net_pnl: 600 };
    expect(await syncNotes(m.store, "Adakti", daysOf(d))).toMatchObject({ updated: 1, unchanged: 4 });
    expect(m.files[path]?.startsWith("My title\n\n")).toBe(true);
    expect(m.files[path]).toContain("My own lesson $& $1");
    expect(m.files[path]).toContain("+350.00 USD");
    expect(m.props[path]).toMatchObject({ rating: 5, net_pnl: 350 });
  });
  it("adds the block after a daily note that already exists", () => {
    expect(mergeBlock("Hello", "BLOCK")).toBe("Hello\n\nBLOCK\n");
  });
  it("leaves a note alone when a marker is missing or doubled", async () => {
    for (const body of [`text ${BLOCK_START} rest`, `text ${BLOCK_END}`, `${BLOCK_END} ${BLOCK_START}`, `${BLOCK_START}${BLOCK_END}${BLOCK_START}${BLOCK_END}`]) {
      const path = notePath("", "2026-12-01");
      const m = memoryStore({ [path]: body });
      const r = await syncNotes(m.store, "", daysOf(sample()).slice(0, 1));
      expect(r.skipped).toEqual([path]);
      expect(m.files[path]).toBe(body);
    }
  });
  it("owns exactly the properties it writes", () => {
    const written = new Set(daysOf(sample()).flatMap((d) => Object.keys(d.properties)));
    for (const k of written) expect(OUR_PROPERTIES).toContain(k);
  });
});
