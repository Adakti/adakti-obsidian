import { normalizePath, Notice, Plugin, PluginSettingTab, Setting, type App, type SettingDefinitionItem } from "obsidian";
import { DASHBOARD_VIEW, DashboardView } from "./dashboard-view";
import { ImportModal } from "./import-modal";
import type { StoredJournal } from "./journal";
import { DAY_CODE_BLOCK, dayFormatter } from "./render";
import { notePath } from "./sync";
import { renderDay } from "./ui";

interface AdaktiSettings {
  folder: string;
}
interface StoredData {
  settings?: Partial<AdaktiSettings>;
  journal?: StoredJournal;
}

const DEFAULT_SETTINGS: AdaktiSettings = { folder: "Adakti" };

export default class AdaktiJournalPlugin extends Plugin {
  settings: AdaktiSettings = DEFAULT_SETTINGS;
  journal: StoredJournal | null = null;

  async onload(): Promise<void> {
    const stored = (await this.loadData()) as StoredData | null;
    this.settings = { ...DEFAULT_SETTINGS, ...stored?.settings };
    this.journal = stored?.journal ?? null;

    this.registerView(DASHBOARD_VIEW, (leaf) => new DashboardView(leaf, this));
    this.registerMarkdownCodeBlockProcessor(DAY_CODE_BLOCK, (source, el) => this.drawDay(source.trim(), el));
    this.addRibbonIcon("candlestick-chart", "Open Adakti dashboard", () => void this.openDashboard());
    this.addCommand({ id: "open-dashboard", name: "Open dashboard", callback: () => void this.openDashboard() });
    this.addCommand({ id: "import-export-file", name: "Import journal export", callback: () => this.openImport() });
    this.addSettingTab(new AdaktiSettingTab(this.app, this));
  }

  openImport(): void {
    new ImportModal(this.app, this.settings.folder, async (journal) => {
      this.journal = journal;
      await this.save();
      for (const leaf of this.app.workspace.getLeavesOfType(DASHBOARD_VIEW)) {
        if (leaf.view instanceof DashboardView) leaf.view.draw();
      }
      await this.openDashboard();
    }).open();
  }

  async openDashboard(): Promise<void> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(DASHBOARD_VIEW)[0];
    const leaf = existing ?? workspace.getLeaf("tab");
    if (!existing) await leaf.setViewState({ type: DASHBOARD_VIEW, active: true });
    await workspace.revealLeaf(leaf);
  }

  async openDay(date: string): Promise<void> {
    const path = normalizePath(notePath(this.settings.folder, date));
    const file = this.app.vault.getFileByPath(path);
    if (!file) {
      new Notice(`Adakti: the note ${path} was not found. Import your export again to create it.`);
      return;
    }
    await this.app.workspace.getLeaf("tab").openFile(file);
  }

  async save(): Promise<void> {
    await this.saveData({ settings: this.settings, journal: this.journal ?? undefined } satisfies StoredData);
  }

  private drawDay(date: string, el: HTMLElement): void {
    const { journal } = this;
    const day = journal ? dayFormatter(journal.timezone) : null;
    const trades = journal && day ? journal.trades.filter((t) => day(t.exit_time ?? t.entry_time) === date) : [];
    if (!journal || trades.length === 0) {
      el.createEl("p", { cls: "adakti-day-missing", text: "Import your Adakti export on this device to see this day. The trades are also listed as text below." });
      return;
    }
    renderDay(el.createDiv(), trades, journal.timezone);
  }
}

const FOLDER = {
  name: "Notes folder",
  desc: "Where the daily notes are created, with one subfolder per year. Notes already imported are not moved.",
};

class AdaktiSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: AdaktiJournalPlugin,
  ) {
    super(app, plugin);
  }

  /** Obsidian 1.13 and later: the setting also shows in the settings search. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return [{ name: FOLDER.name, desc: FOLDER.desc, control: { type: "text", key: "folder", placeholder: DEFAULT_SETTINGS.folder } }];
  }

  async setControlValue(_key: string, value: unknown): Promise<void> {
    await this.setFolder(String(value));
  }

  /** Obsidian before 1.13. */
  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName(FOLDER.name)
      .setDesc(FOLDER.desc)
      .addText((t) => t.setPlaceholder(DEFAULT_SETTINGS.folder).setValue(this.plugin.settings.folder).onChange((value) => this.setFolder(value)));
  }

  private async setFolder(value: string): Promise<void> {
    const folder = normalizePath(value.trim());
    this.plugin.settings = { folder: folder === "/" ? "" : folder };
    await this.plugin.save();
  }
}
