import * as vscode from 'vscode';
import { ScannedFile } from '../types.js';
import { makeFileAnchorId } from './treeBuilder.js';

const LANG_MAP: Record<string, string> = {
  '.py': 'python',
  '.ml': 'ocaml',
  '.mli': 'ocaml',
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.js': 'javascript',
  '.jsx': 'jsx',
  '.c': 'c',
  '.cpp': 'cpp',
  '.h': 'c',
  '.hpp': 'cpp',
  '.rs': 'rust',
  '.go': 'go',
  '.java': 'java',
  '.sh': 'bash',
  '.bash': 'bash',
  '.sdf': 'xml',
  '.xml': 'xml',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.json': 'json',
  '.ahk': 'autohotkey',
  '.ahk2': 'autohotkey',
  '.au3': 'autoit',
  '.ps1': 'powershell',
  '.psm1': 'powershell',
  '.vbs': 'vbscript',
  '.bat': 'bat',
  '.cmd': 'bat',
  '.lua': 'lua',
  '.applescript': 'applescript',
  '.st': 'iecst',
  '.scl': 'iecst',
};

interface FolderNode {
  name: string;
  folders: Map<string, FolderNode>;
  files: ScannedFile[];
}

export function getLanguageTag(extension: string): string {
  return LANG_MAP[extension.toLowerCase()] ?? '';
}

function escapeMarkdownText(text: string): string {
  return text.replace(/([\\`*_{}[\]])/g, '\\$1');
}

function buildFileHierarchy(files: ScannedFile[]): FolderNode {
  const root: FolderNode = {
    name: '',
    folders: new Map(),
    files: [],
  };

  for (const file of files) {
    const parts = file.relativePath.split('/');
    let current = root;

    for (let i = 0; i < parts.length - 1; i++) {
      const folderName = parts[i];
      let next = current.folders.get(folderName);
      if (!next) {
        next = { name: folderName, folders: new Map(), files: [] };
        current.folders.set(folderName, next);
      }
      current = next;
    }

    current.files.push(file);
  }

  return root;
}

export async function formatMarkdownDocument(
  title: string,
  files: ScannedFile[],
  includeToc: boolean,
  asciiTree?: string
): Promise<string> {
  const decoder = new TextDecoder('utf-8');
  const sections: string[] = [];

  sections.push(`# ${escapeMarkdownText(title)}\n`);
  sections.push(`> Exported ${files.length} file(s).\n`);

  if (asciiTree) {
    sections.push('## Workspace Structure\n');
    sections.push(`<pre>\n${asciiTree}\n</pre>\n`);
  } else if (includeToc && files.length > 1) {
    sections.push('## Table of Contents\n');
    for (const file of files) {
      const anchor = makeFileAnchorId(file.relativePath);
      sections.push(`- [${escapeMarkdownText(file.relativePath)}](#${anchor})`);
    }
    sections.push('\n---\n');
  }

  const root = buildFileHierarchy(files);

  async function appendNode(node: FolderNode, depth: number): Promise<void> {
    const sortedFolders = Array.from(node.folders.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const sortedFiles = [...node.files].sort((a, b) =>
      a.fileName.localeCompare(b.fileName)
    );

    const headingPrefix = '#'.repeat(Math.min(6, depth + 2));

    for (const folder of sortedFolders) {
      sections.push(`${headingPrefix} ${escapeMarkdownText(folder.name)}/\n`);
      await appendNode(folder, depth + 1);
    }

    for (const file of sortedFiles) {
      const rawBytes = await vscode.workspace.fs.readFile(file.uri);
      const content = decoder.decode(rawBytes).trimEnd();
      const lang = getLanguageTag(file.extension);
      const anchorId = makeFileAnchorId(file.relativePath);

      sections.push(`<a id="${anchorId}"></a>\n`);
      sections.push(`${headingPrefix} ${escapeMarkdownText(file.fileName)}\n`);
      sections.push(`\`${file.relativePath}\`\n`);
      sections.push(`\`\`\`${lang}\n${content}\n\`\`\`\n`);
    }
  }

  await appendNode(root, 0);
  return sections.join('\n');
}