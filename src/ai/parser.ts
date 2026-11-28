import { ExportMode } from '../types.js';

const LANGUAGE_ALIASES: Record<string, string[]> = {
  python: ['.py'],
  py: ['.py'],
  ocaml: ['.ml', '.mli'],
  typescript: ['.ts', '.tsx'],
  ts: ['.ts', '.tsx'],
  javascript: ['.js', '.jsx'],
  js: ['.js', '.jsx'],
  rust: ['.rs'],
  cpp: ['.cpp', '.hpp', '.h'],
  'c++': ['.cpp', '.hpp', '.h'],
  gazebo: ['.sdf'],
  sdf: ['.sdf'],
  yaml: ['.yaml', '.yml'],
  json: ['.json'],
  bash: ['.sh', '.bash'],
  shell: ['.sh', '.bash'],
  autohotkey: ['.ahk', '.ahk2'],
  ahk: ['.ahk', '.ahk2'],
  autoit: ['.au3'],
  powershell: ['.ps1', '.psm1'],
  ps1: ['.ps1', '.psm1'],
  vbscript: ['.vbs'],
  vbs: ['.vbs'],
  batch: ['.bat', '.cmd'],
  lua: ['.lua'],
  applescript: ['.applescript'],
  plc: ['.st', '.scl'],
};

export interface ParsedDetails {
  extensions: string[];
  splitCount?: number;
  includeToc: boolean;
  includeTree: boolean;
  outputDir?: string;
}

export function parsePromptDetails(prompt: string): ParsedDetails {
  const lower = prompt.toLowerCase();
  const extSet = new Set<string>();

  const explicitMatches = lower.match(/(?:^|[\s,(])(\.[a-z0-9]{1,12})\b/g);
  if (explicitMatches) {
    for (const match of explicitMatches) {
      const cleaned = match.trim().replace(/^[,(]/, '');
      extSet.add(cleaned);
    }
  }

  for (const [alias, exts] of Object.entries(LANGUAGE_ALIASES)) {
    const regex = new RegExp(`\\b${alias.replace('+', '\\+')}\\b`, 'i');
    if (regex.test(lower)) {
      for (const ext of exts) {
        extSet.add(ext);
      }
    }
  }

  let splitCount: number | undefined;
  const splitMatch =
    lower.match(/(?:split|divide|chunk|break)\s+(?:into|in|to|by)?\s*(\d+)/) ??
    lower.match(/(\d+)\s+(?:files?|parts?|markdowns?|chunks?)/);

  if (splitMatch && splitMatch[1]) {
    const parsedNum = parseInt(splitMatch[1], 10);
    if (!Number.isNaN(parsedNum) && parsedNum > 1) {
      splitCount = parsedNum;
    }
  }

  const includeToc = !/\b(no toc|without toc|no table of contents)\b/i.test(lower);
  const includeTree = !/\b(no tree|without tree|no ascii tree|without ascii tree|remove tree|hide tree)\b/i.test(lower);

  let outputDir: string | undefined;
  const quotedPath = prompt.match(
    /(?:save|export|output|put)\s+(?:to|into|in)\s+(?:folder|dir|directory|path)?\s*["']([^"']+)["']/i
  );
  const keywordPath = prompt.match(
    /(?:save|export|output|put)\s+(?:to|into|in)\s+(?:folder|dir|directory|path)\s+([^\s,]+)/i
  );
  const explicitPath = prompt.match(
    /(?:save|export|output|put)\s+(?:to|into|in)\s+((?:\/|[a-zA-Z]:\\|\.\.?\/|[a-zA-Z0-9._-]+\/)[^\s,]+)/i
  );

  const rawPath = quotedPath?.[1] ?? keywordPath?.[1] ?? explicitPath?.[1];
  if (rawPath) {
    outputDir = rawPath.trim();
  }

  return {
    extensions: Array.from(extSet),
    splitCount,
    includeToc,
    includeTree,
    outputDir,
  };
}

export function fallbackModeFromKeywords(prompt: string, splitCount?: number): ExportMode {
  const lower = prompt.toLowerCase();

  if (splitCount && splitCount > 1) {
    return 'split';
  }
  if (/\b(subfolder|folder|directory|directories|group by folder)\b/.test(lower)) {
    return 'subfolder';
  }
  if (/\b(each|separate|individual|one per|every file separately)\b/.test(lower)) {
    return 'each';
  }
  if (/\b(split|divide|chunk|parts)\b/.test(lower)) {
    return 'split';
  }
  return 'all';
}