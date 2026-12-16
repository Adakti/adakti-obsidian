/** Writes the daily notes. The vault is behind a small interface so this can be tested without the app. */
import type { DayNote } from "./render";
import { mergeBlock } from "./render";

export interface NoteStore {
  read(path: string): Promise<string | null>;
  create(path: string, content: string): Promise<void>;
  update(path: string, change: (current: string) => string): Promise<void>;
  setProperties(path: string, properties: DayNote["properties"], ours: readonly string[]): Promise<void>;
}

export interface SyncResult {
  created: number;
  updated: number;
  unchanged: number;
  /** Notes left alone because a marker of our block is missing. */
  skipped: string[];
}

/** Properties this plugin owns. Any other property of a note is never changed. */
export const OUR_PROPERTIES = ["date", "trades", "net_pnl", "currency", "trade_tags", "mood"] as const;

export function notePath(folder: string, date: string): string {
  const year = date.slice(0, 4);
  return folder ? `${folder}/${year}/${date}.md` : `${year}/${date}.md`;
}

export async function syncNotes(store: NoteStore, folder: string, days: readonly DayNote[]): Promise<SyncResult> {
  const result: SyncResult = { created: 0, updated: 0, unchanged: 0, skipped: [] };
  for (const d of days) {
    const path = notePath(folder, d.date);
    const current = await store.read(path);
    if (current === null) {
      await store.create(path, `${d.block}\n`);
      await store.setProperties(path, d.properties, OUR_PROPERTIES);
      result.created += 1;
      continue;
    }
    const next = mergeBlock(current, d.block);
    if (next === null) {
      result.skipped.push(path);
      continue;
    }
    if (next === current) {
      result.unchanged += 1;
      continue;
    }
    // The note may have changed since it was read: merge again on the live content.
    await store.update(path, (live) => mergeBlock(live, d.block) ?? live);
    await store.setProperties(path, d.properties, OUR_PROPERTIES);
    result.updated += 1;
  }
  return result;
}
