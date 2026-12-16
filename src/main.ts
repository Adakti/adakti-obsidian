import { normalizePath, Plugin, PluginSettingTab, Setting, type App } from "obsidian";
import { ImportModal } from "./import-modal";

interface AdaktiSettings {
  folder: string;
}

const DEFAULT_SETTINGS: AdaktiSettings = { folder: "Adakti" };

export default class AdaktiJournalPlugin extends Plugin {
  settings: AdaktiSettings = DEFAULT_SETTINGS;

  async onload(): Promise<void> {
    this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<AdaktiSettings> | null) };
    const open = () => new ImportModal(this.app, this.settings.folder).open();
    this.addRibbonIcon("candlestick-chart", "Import Adakti journal", open);
    this.addCommand({ id: "import-export-file", name: "Import journal export", callback: open });
    this.addSettingTab(new AdaktiSettingTab(this.app, this));
  }
}

class AdaktiSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: AdaktiJournalPlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName("Notes folder")
      .setDesc("Where the daily notes are created, with one subfolder per year. Notes already imported are not moved.")
      .addText((t) =>
        t
          .setPlaceholder(DEFAULT_SETTINGS.folder)
          .setValue(this.plugin.settings.folder)
          .onChange(async (value) => {
            const folder = normalizePath(value.trim());
            this.plugin.settings.folder = folder === "/" ? "" : folder;
            await this.plugin.saveData(this.plugin.settings);
          }),
      );
  }
}
