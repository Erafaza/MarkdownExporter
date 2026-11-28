import * as path from 'path';
import * as vscode from 'vscode';

export function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, '/');
}

export function getExtension(filePath: string): string {
  return path.extname(filePath).toLowerCase();
}

export function getParentFolderName(relativePath: string): string {
  const normalized = normalizePath(relativePath);
  const dir = path.posix.dirname(normalized);
  if (dir === '.' || dir === '') {
    return 'root';
  }
  return path.posix.basename(dir);
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function isAbsolutePath(targetPath: string): boolean {
  return path.isAbsolute(targetPath) || /^[a-zA-Z]:[\\/]/.test(targetPath);
}

export function resolveOutputUri(
  workspaceRoot: vscode.Uri,
  outputDir: string
): vscode.Uri {
  const cleaned = outputDir.trim() || 'markdown_docs';
  if (isAbsolutePath(cleaned)) {
    return vscode.Uri.file(cleaned);
  }
  const segments = normalizePath(cleaned)
    .split('/')
    .filter((s) => s.length > 0 && s !== '.');
  return vscode.Uri.joinPath(workspaceRoot, ...segments);
}

export function formatDisplayOutputPath(
  workspaceRoot: vscode.Uri,
  outputDir: string
): string {
  const cleaned = outputDir.trim() || 'markdown_docs';
  if (isAbsolutePath(cleaned)) {
    return cleaned;
  }
  return `${path.basename(workspaceRoot.fsPath)}/${normalizePath(cleaned).replace(/^\/+|\/+$/g, '')}/`;
}