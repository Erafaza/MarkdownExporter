import * as vscode from 'vscode';

const DEFAULT_IGNORED_DIRS = [
  'node_modules',
  '.git',
  '_build',
  '__pycache__',
  'dist',
  'build',
  '.venv',
  'venv',
  'markdown_docs',
];

export async function buildExcludeGlob(
  workspaceRoot: vscode.Uri,
  outputDir: string
): Promise<string> {
  const ignored = new Set<string>(DEFAULT_IGNORED_DIRS);
  if (outputDir) {
    ignored.add(outputDir.replace(/^\/+|\/+$/g, ''));
  }

  try {
    const gitignoreUri = vscode.Uri.joinPath(workspaceRoot, '.gitignore');
    const raw = await vscode.workspace.fs.readFile(gitignoreUri);
    const lines = new TextDecoder('utf-8').decode(raw).split(/\r?\n/);

    for (const line of lines) {
      const cleaned = line.trim();
      if (!cleaned || cleaned.startsWith('#') || cleaned.startsWith('!')) {
        continue;
      }
      const folderName = cleaned.replace(/^\/+|\/+$/g, '');
      if (folderName && !folderName.includes('*')) {
        ignored.add(folderName);
      }
    }
  } catch {
    // No .gitignore found; continue using defaults
  }

  const patternList = Array.from(ignored).join(',');
  return `**/{${patternList}}/**`;
}