/** The figures of the dashboard, read from the export as Adakti computed them. */

export interface DatedAmount {
  date: string;
  pnl: number;
}
export interface DashboardDay extends DatedAmount {
  trades: number;
}
export interface DashboardAccount {
  id: string;
  name: string;
  firm: string;
  label: string;
  status: string;
  funded: boolean;
  currency: string;
  profit: number;
  start: number;
  balance: number;
  target: number;
  toTarget: number;
  floor: number;
  trailing: boolean;
  locked: boolean;
  room: number;
  maxLoss: number;
  minRoom: number | null;
  dailyLimit: number | null;
  today: number;
  worstDay: DatedAmount | null;
  bestDay: DatedAmount | null;
  bestShare: number | null;
  tradingDays: number;
  payout: { eligible: boolean; met: number; total: number } | null;
}
export interface DashboardTag {
  name: string;
  mistake: boolean;
  trades: number;
  net: number;
  winRate: number;
  lift: number;
  total: number;
  /** False when Adakti has too few trades to compare this tag with the others. */
  compared: boolean;
}
export interface DashboardMoney {
  currency: string;
  costs: number;
  payouts: number;
  net: number;
  roi: number | null;
  payoutCount: number;
  resetCount: number;
  costsByType: [type: string, amount: number][];
  /** Running totals, one point per dated entry. Empty when they do not add up to the summary. */
  flow: { date: string; costs: number; payouts: number }[];
}
export interface DashboardStats {
  net: number;
  trades: number;
  winRate: number;
  profitFactor: number | null;
  expectancy: number;
  maxDrawdown: number;
  avgWin: number;
  avgLoss: number;
  avgHold: number;
}
export interface DashboardData {
  currency: string;
  stats: DashboardStats | null;
  days: DashboardDay[];
  accounts: DashboardAccount[];
  tags: DashboardTag[];
  money: DashboardMoney | null;
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : {});
const list = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(rec) : []);
const str = (v: unknown, or = ""): string => (typeof v === "string" ? v : or);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const near = (a: number, b: number) => Math.abs(a - b) < 1;

function dated(v: unknown): DatedAmount | null {
  const d = rec(v);
  const pnl = num(d.pnl) ?? num(d.net_pnl);
  const date = str(d.date);
  return pnl === null || !date ? null : { date, pnl };
}

function readAccount(a: Rec): DashboardAccount[] {
  const rules = rec(a.rules);
  const balance = rec(a.balance);
  const profit = rec(a.profit);
  const drawdown = rec(a.drawdown);
  const daily = rec(a.daily_loss);
  const consistency = rec(a.consistency);
  const room = num(drawdown.buffer_before_liquidation);
  const maxLoss = num(rules.max_loss_limit);
  const start = num(balance.starting);
  const current = num(balance.current);
  const floor = num(balance.liquidation_floor);
  const gain = num(profit.current);
  if (a.archived === true || room === null || maxLoss === null || start === null || current === null || floor === null || gain === null) return [];
  const eligibility = typeof a.payout_eligibility === "object" && a.payout_eligibility !== null ? rec(a.payout_eligibility) : null;
  const checks = eligibility ? list(eligibility.checks) : [];
  return [
    {
      id: str(a.account_id),
      name: str(a.account_name, "Account"),
      firm: str(rules.prop_firm),
      label: str(rules.label),
      status: str(a.status),
      funded: str(rules.stage) === "FUNDED",
      currency: str(a.currency, "USD"),
      profit: gain,
      start,
      balance: current,
      target: num(profit.effective_target) ?? 0,
      toTarget: num(profit.remaining_to_target) ?? 0,
      floor,
      trailing: str(rules.drawdown_type) !== "STATIC",
      locked: str(drawdown.floor_locked_by) !== "",
      room,
      maxLoss,
      minRoom: num(drawdown.min_buffer_ever),
      dailyLimit: num(rules.daily_loss_limit),
      today: num(daily.today_pnl) ?? 0,
      worstDay: dated(daily.worst_day),
      bestDay: dated(consistency.best_day),
      bestShare: num(consistency.best_day_share_pct),
      tradingDays: num(a.trading_days) ?? 0,
      payout: eligibility ? { eligible: eligibility.eligible === true, met: checks.filter((c) => c.ok === true).length, total: checks.length } : null,
    },
  ];
}

function readMoney(payouts: Rec): DashboardMoney | null {
  const e = list(payouts.summary_by_currency)[0];
  if (!e) return null;
  const currency = str(e.currency, "USD");
  const costs = num(e.total_costs) ?? 0;
  const received = num(e.total_payouts_net_received) ?? 0;
  let paid = 0;
  let got = 0;
  const flow = list(payouts.entries)
    .filter((x) => str(x.currency, "USD") === currency && /^\d{4}-\d{2}-\d{2}/.test(str(x.date)))
    .sort((a, b) => str(a.date).localeCompare(str(b.date)))
    .flatMap((x) => {
      const value = num(x.amount) ?? 0;
      if (x.type === "PAYOUT") got += num(x.payout_net_received) ?? value;
      else if (x.type === "COST" || x.type === "RESET") paid += value;
      else return [];
      return [{ date: str(x.date).slice(0, 10), costs: paid, payouts: got }];
    });
  return {
    currency,
    costs,
    payouts: received,
    net: num(e.net) ?? 0,
    roi: num(e.roi_pct),
    payoutCount: num(e.payout_count) ?? 0,
    resetCount: num(e.reset_count) ?? 0,
    costsByType: Object.entries(rec(e.costs_by_type)).flatMap(([k, v]): [string, number][] => {
      const value = num(v);
      return value ? [[k, value]] : [];
    }),
    flow: near(paid, costs) && near(got, received) ? flow : [],
  };
}

/** A section that is missing or malformed gives an empty panel, never a made up figure. */
export function readDashboard(raw: unknown): DashboardData {
  const d = rec(raw);
  const summary = rec(d.performance_summary);
  const s = rec(summary.stats);
  const net = num(s.net_pnl);
  const daily = rec(d.daily_pnl);
  return {
    currency: str(summary.currency) || str(daily.currency) || "USD",
    stats:
      net === null
        ? null
        : {
            net,
            trades: num(s.closed_trades) ?? 0,
            winRate: num(s.win_rate_pct) ?? 0,
            profitFactor: num(s.profit_factor),
            expectancy: num(s.expectancy) ?? 0,
            maxDrawdown: num(s.max_drawdown) ?? 0,
            avgWin: num(s.avg_win) ?? 0,
            avgLoss: num(s.avg_loss) ?? 0,
            avgHold: num(s.avg_hold_sec) ?? 0,
          },
    days: list(daily.days).flatMap((x) => {
      const day = dated(x);
      return day && /^\d{4}-\d{2}-\d{2}$/.test(day.date) ? [{ ...day, trades: num(x.trades) ?? 0 }] : [];
    }),
    accounts: list(rec(d.challenge_progress).accounts).flatMap(readAccount),
    tags: list(rec(d.tag_performance).rows).map((t) => ({
      name: str(t.tag),
      mistake: t.category_kind === "MISTAKE",
      trades: num(t.trades) ?? 0,
      net: num(t.net_pnl) ?? 0,
      winRate: num(t.win_rate_pct) ?? 0,
      lift: num(t.lift_per_trade) ?? 0,
      total: num(t.marginal_total) ?? 0,
      compared: t.has_baseline !== false && t.below_min_sample !== true,
    })),
    money: readMoney(rec(d.payouts)),
  };
}

/**
 * Balance of one account after each of its trading days. Returns nothing when
 * the trades do not lead from the starting balance to the current one (a
 * withdrawal, trades missing from the export): no curve is better than a wrong one.
 */
export function balanceCurve(a: DashboardAccount, days: readonly DatedAmount[]): { date: string; balance: number }[] {
  if (a.tradingDays < 2) return [];
  const own = days.slice(-a.tradingDays);
  const total = own.reduce((sum, d) => sum + d.pnl, 0);
  if (own.length !== a.tradingDays || !near(a.start + total, a.balance)) return [];
  let balance = a.start;
  return own.map((d) => ({ date: d.date, balance: (balance += d.pnl) }));
}
