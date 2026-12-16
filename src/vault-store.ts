import { normalizePath, TFile, type App } from "obsidian";
import type { NoteStore } from "./sync";

export function vaultStore(app: App): NoteStore {
  const fileAt = (path: string): TFile => {
    const file = app.vault.getFileByPath(normalizePath(path));
    if (!file) throw new Error(`Note not found: ${path}`);
    return file;
  };
  const ensureFolder = async (path: string) => {
    const parts = normalizePath(path).split("/").slice(0, -1);
    for (let i = 1; i <= parts.length; i += 1) {
      const folder = parts.slice(0, i).join("/");
      if (!app.vault.getFolderByPath(folder)) await app.vault.createFolder(folder);
    }
  };
  return {
    async read(path) {
      const file = app.vault.getFileByPath(normalizePath(path));
      return file ? app.vault.read(file) : null;
    },
    async create(path, content) {
      await ensureFolder(path);
      await app.vault.create(normalizePath(path), content);
    },
    async update(path, change) {
      await app.vault.process(fileAt(path), change);
    },
    async setProperties(path, properties, ours) {
      await app.fileManager.processFrontMatter(fileAt(path), (fm: Record<string, unknown>) => {
        for (const key of ours) {
          if (key in properties) fm[key] = properties[key];
          else delete fm[key];
        }
      });
    },
  };
}
