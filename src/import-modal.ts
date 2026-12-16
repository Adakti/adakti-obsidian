import { Modal, Notice, Setting, type App } from "obsidian";
import { ExportFileError, parseExport } from "./export-file";
import { toStoredJournal, type StoredJournal } from "./journal";
import { renderDays, type DayNote } from "./render";
import { syncNotes } from "./sync";
import { vaultStore } from "./vault-store";

export class ImportModal extends Modal {
  private days: DayNote[] = [];
  private journal: StoredJournal | null = null;

  constructor(
    app: App,
    private readonly folder: string,
    private readonly onImported: (journal: StoredJournal) => Promise<void>,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle("Import your Adakti journal");
    const { contentEl } = this;
    contentEl.createEl("p", {
      text: "In Adakti, open settings, then AI connectors, and download the export for your AI. Then choose that file here.",
    });

    const status = contentEl.createEl("p", { text: "No file chosen." });
    const input = contentEl.createEl("input", { type: "file", attr: { accept: ".json,application/json", "aria-label": "Adakti export file" } });

    let importButton: { setDisabled(disabled: boolean): unknown } | null = null;
    new Setting(contentEl).addButton((b) => {
      importButton = b;
      b.setButtonText("Import")
        .setCta()
        .setDisabled(true)
        .onClick(() => void this.runImport(b));
    });

    input.addEventListener("change", () => {
      void (async () => {
        this.days = [];
        this.journal = null;
        importButton?.setDisabled(true);
        const file = input.files?.[0];
        if (!file) {
          status.setText("No file chosen.");
          return;
        }
        try {
          const raw = await file.text();
          const data = parseExport(raw);
          this.days = renderDays(data);
          this.journal = toStoredJournal(data, raw);
        } catch (e) {
          status.setText(e instanceof ExportFileError ? e.message : "This file cannot be read.");
          return;
        }
        if (this.days.length === 0) {
          status.setText("This export has no trades and no journal entries.");
          return;
        }
        status.setText(`${this.days.length} days found, from ${this.days[0]?.date} to ${this.days[this.days.length - 1]?.date}.`);
        importButton?.setDisabled(false);
      })();
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private async runImport(button: { setDisabled(disabled: boolean): unknown }): Promise<void> {
    button.setDisabled(true);
    try {
      const r = await syncNotes(vaultStore(this.app), this.folder, this.days);
      new Notice(`Adakti: ${r.created} notes created, ${r.updated} updated, ${r.unchanged} already up to date.`);
      if (r.skipped.length > 0) {
        new Notice(`Adakti: ${r.skipped.length} notes left unchanged because the import block was edited: ${r.skipped.join(", ")}`, 0);
      }
      this.close();
      if (this.journal) await this.onImported(this.journal);
    } catch (e) {
      console.error("Adakti import failed", e);
      new Notice("Adakti: the import stopped before the end. Run it again: notes already written will not be duplicated.", 0);
      button.setDisabled(false);
    }
  }
}
