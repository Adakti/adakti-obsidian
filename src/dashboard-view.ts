import { ItemView, type WorkspaceLeaf } from "obsidian";
import type AdaktiJournalPlugin from "./main";
import { renderDashboard } from "./ui";

export const DASHBOARD_VIEW = "adakti-dashboard";

export class DashboardView extends ItemView {
  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: AdaktiJournalPlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return DASHBOARD_VIEW;
  }

  getDisplayText(): string {
    return "Adakti dashboard";
  }

  getIcon(): string {
    return "candlestick-chart";
  }

  async onOpen(): Promise<void> {
    this.addAction("download", "Import journal export", () => this.plugin.openImport());
    this.draw();
  }

  draw(): void {
    this.contentEl.empty();
    this.contentEl.addClass("adakti-pane");
    const { journal } = this.plugin;
    this.contentEl.toggleClass("is-empty", !journal);
    if (!journal) {
      const empty = this.contentEl.createDiv({ cls: "adakti-empty" });
      empty.createEl("p", { text: "Import your Adakti export to see your dashboard here." });
      empty.createEl("button", { text: "Import journal export", cls: "mod-cta" }).addEventListener("click", () => this.plugin.openImport());
      return;
    }
    renderDashboard(this.contentEl.createDiv(), journal.dashboard, journal.trades, journal.timezone, {
      openDay: (date) => void this.plugin.openDay(date),
    });
  }
}
