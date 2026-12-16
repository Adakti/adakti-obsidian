/** What the plugin keeps between two imports, to draw the dashboard and the day cards. */
import { readDashboard, type DashboardData } from "./dashboard-data";
import type { AdaktiExport, ExportTrade } from "./export-file";

export interface StoredJournal {
  timezone: string;
  trades: ExportTrade[];
  dashboard: DashboardData;
}

export function toStoredJournal(data: AdaktiExport, raw: string): StoredJournal {
  return { timezone: data.timezone, trades: data.trades, dashboard: readDashboard(JSON.parse(raw)) };
}
