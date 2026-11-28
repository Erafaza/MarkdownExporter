import { ScannedFile } from '../types.js';

export class SelectionState {
  private history: Set<string>[] = [];
  private cursor = -1;

  public initialize(matchedPaths: string[]): void {
    this.history = [new Set(matchedPaths)];
    this.cursor = 0;
  }

  public getSelected(): Set<string> {
    if (this.cursor < 0 || this.cursor >= this.history.length) {
      return new Set();
    }
    return new Set(this.history[this.cursor]);
  }

  public toggleFile(relativePath: string): void {
    const next = this.getSelected();
    if (next.has(relativePath)) {
      next.delete(relativePath);
    } else {
      next.add(relativePath);
    }
    this.pushSnapshot(next);
  }

  public toggleFolder(folderRelativePath: string, visibleFiles: ScannedFile[]): void {
    const prefix = `${folderRelativePath}/`;
    const folderFiles = visibleFiles
      .map((f) => f.relativePath)
      .filter((p) => p.startsWith(prefix));

    if (folderFiles.length === 0) {
      return;
    }

    const next = this.getSelected();
    const allSelected = folderFiles.every((p) => next.has(p));

    if (allSelected) {
      for (const file of folderFiles) {
        next.delete(file);
      }
    } else {
      for (const file of folderFiles) {
        next.add(file);
      }
    }
    this.pushSnapshot(next);
  }

  public selectAll(visibleFiles: ScannedFile[]): void {
    this.pushSnapshot(new Set(visibleFiles.map((f) => f.relativePath)));
  }

  public reset(): void {
    this.pushSnapshot(new Set());
  }

  public keepOnly(allowedPaths: Set<string>): void {
    const current = this.getSelected();
    const filtered = new Set<string>();
    for (const p of current) {
      if (allowedPaths.has(p)) {
        filtered.add(p);
      }
    }
    if (filtered.size !== current.size) {
      this.pushSnapshot(filtered);
    }
  }

  public undo(): boolean {
    if (!this.canUndo()) {
      return false;
    }
    this.cursor -= 1;
    return true;
  }

  public redo(): boolean {
    if (!this.canRedo()) {
      return false;
    }
    this.cursor += 1;
    return true;
  }

  public canUndo(): boolean {
    return this.cursor > 0;
  }

  public canRedo(): boolean {
    return this.cursor >= 0 && this.cursor < this.history.length - 1;
  }

  private pushSnapshot(next: Set<string>): void {
    this.history = this.history.slice(0, this.cursor + 1);
    this.history.push(new Set(next));
    this.cursor = this.history.length - 1;
  }
}