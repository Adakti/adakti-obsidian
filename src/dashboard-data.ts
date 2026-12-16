/** The figures of the dashboard, read from the export as Adakti computed them. Nothing is recomputed here. */

export interface DashboardDay {
  date: string;
  pnl: number;
  trades: number;
}
export interface DashboardAccount {
  name: string;
  label: string;
  status: string;
  currency: string;
  profit: number;
  target: number;
  progressPct: number;
  buffer: number;
  maxLoss: number;
  dailyLimit: number | null;
  todayPnl: number;
}
export interface DashboardTag {
  name: string;
  trades: number;
  total: number;
}
export interface DashboardPlaybook {
  name: string;
  trades: number;
  net: number;
  winRatePct: number;
  avgR: number | null;
}
export interface DashboardData {
  currency: string;
  stats: {
    net: number;
    trades: number;
    winRatePct: number;
    profitFactor: number | null;
    expectancy: number;
    maxDrawdown: number;
  } | null;
  days: DashboardDay[];
  accounts: DashboardAccount[];
  tags: DashboardTag[];
  playbooks: DashboardPlaybook[];
  money: { costs: number; payouts: number; net: number; currency: string } | null;
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : {});
const list = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(rec) : []);
const str = (v: unknown, or = ""): string => (typeof v === "string" ? v : or);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** A section that is missing or malformed gives an empty panel, never a made up figure. */
export function readDashboard(raw: unknown): DashboardData {
  const d = rec(raw);
  const summary = rec(d.performance_summary);
  const s = rec(summary.stats);
  const net = num(s.net_pnl);
  const daily = rec(d.daily_pnl);
  const economics = list(rec(d.payouts).summary_by_currency)[0];
  return {
    currency: str(summary.currency) || str(daily.currency) || "USD",
    stats:
      net === null
        ? null
        : {
            net,
            trades: num(s.closed_trades) ?? 0,
            winRatePct: num(s.win_rate_pct) ?? 0,
            profitFactor: num(s.profit_factor),
            expectancy: num(s.expectancy) ?? 0,
            maxDrawdown: num(s.max_drawdown) ?? 0,
          },
    days: list(daily.days).flatMap((x) => {
      const pnl = num(x.net_pnl);
      const date = str(x.date);
      return pnl === null || !/^\d{4}-\d{2}-\d{2}$/.test(date) ? [] : [{ date, pnl, trades: num(x.trades) ?? 0 }];
    }),
    accounts: list(rec(d.challenge_progress).accounts).flatMap((a) => {
      const rules = rec(a.rules);
      const profit = rec(a.profit);
      const buffer = num(rec(a.drawdown).buffer_before_liquidation);
      const maxLoss = num(rules.max_loss_limit);
      const current = num(profit.current);
      if (a.archived === true || buffer === null || maxLoss === null || current === null) return [];
      return [
        {
          name: str(a.account_name, "Account"),
          label: str(rules.label),
          status: str(a.status),
          currency: str(a.currency, "USD"),
          profit: current,
          target: num(profit.effective_target) ?? 0,
          progressPct: num(profit.progress_pct) ?? 0,
          buffer,
          maxLoss,
          dailyLimit: num(rules.daily_loss_limit),
          todayPnl: num(rec(a.daily_loss).today_pnl) ?? 0,
        },
      ];
    }),
    tags: list(rec(d.tag_performance).rows).flatMap((t) => {
      const total = num(t.marginal_total);
      return total === null || t.below_min_sample === true || t.has_baseline === false
        ? []
        : [{ name: str(t.tag), trades: num(t.trades) ?? 0, total }];
    }),
    playbooks: list(rec(d.playbook_performance).playbooks).flatMap((p) => {
      const st = rec(p.stats);
      const trades = num(st.closed_trades) ?? 0;
      return p.archived === true || trades === 0
        ? []
        : [{ name: str(p.name), trades, net: num(st.net_pnl) ?? 0, winRatePct: num(st.win_rate_pct) ?? 0, avgR: num(st.avg_r) }];
    }),
    money: economics
      ? {
          costs: num(economics.total_costs) ?? 0,
          payouts: num(economics.total_payouts_net_received) ?? 0,
          net: num(economics.net) ?? 0,
          currency: str(economics.currency, "USD"),
        }
      : null,
  };
}
