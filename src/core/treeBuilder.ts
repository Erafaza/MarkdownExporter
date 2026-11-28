import { ScannedFile, TreeRow } from '../types.js';

interface InternalNode {
  name: string;
  relativePath: string;
  isFolder: boolean;
  children: Map<string, InternalNode>;
}

export function makeFileAnchorId(relativePath: string): string {
  const slug = relativePath
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `file-${slug}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInternalTree(workspaceName: string, files: ScannedFile[]): InternalNode {
  const root: InternalNode = {
    name: workspaceName,
    relativePath: '',
    isFolder: true,
    children: new Map(),
  };

  for (const file of files) {
    const parts = file.relativePath.split('/');
    let current = root;
    let currentPath = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isFile = i === parts.length - 1;

      let next = current.children.get(part);
      if (!next) {
        next = {
          name: part,
          relativePath: currentPath,
          isFolder: !isFile,
          children: new Map(),
        };
        current.children.set(part, next);
      }
      current = next;
    }
  }

  return root;
}

function getSortedChildren(node: InternalNode): InternalNode[] {
  return Array.from(node.children.values()).sort((a, b) => {
    if (a.isFolder !== b.isFolder) {
      return a.isFolder ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

function getDescendantFilePaths(node: InternalNode): string[] {
  if (!node.isFolder) {
    return [node.relativePath];
  }
  const results: string[] = [];
  for (const child of node.children.values()) {
    results.push(...getDescendantFilePaths(child));
  }
  return results;
}

export function buildInteractiveTreeRows(
  workspaceName: string,
  allFiles: ScannedFile[],
  selectedPaths: Set<string>
): TreeRow[] {
  const root = buildInternalTree(workspaceName, allFiles);
  const rows: TreeRow[] = [];

  function walk(node: InternalNode, ancestorPrefix: string): void {
    const children = getSortedChildren(node);
    children.forEach((child, index) => {
      const isLast = index === children.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const nextAncestorPrefix = ancestorPrefix + (isLast ? '    ' : '│   ');

      if (child.isFolder) {
        const descendants = getDescendantFilePaths(child);
        const selectedCount = descendants.filter((p) => selectedPaths.has(p)).length;
        const isSelected = descendants.length > 0 && selectedCount === descendants.length;
        const isPartial = selectedCount > 0 && selectedCount < descendants.length;

        rows.push({
          prefix: ancestorPrefix + connector,
          name: `${child.name}/`,
          relativePath: child.relativePath,
          isFolder: true,
          isSelected,
          isPartial,
        });

        walk(child, nextAncestorPrefix);
      } else {
        rows.push({
          prefix: ancestorPrefix + connector,
          name: child.name,
          relativePath: child.relativePath,
          isFolder: false,
          isSelected: selectedPaths.has(child.relativePath),
          isPartial: false,
        });
      }
    });
  }

  walk(root, '');
  return rows;
}

export function buildMarkdownAsciiTree(
  workspaceName: string,
  allFiles: ScannedFile[],
  selectedPaths: Set<string>,
  fileToOutputMap?: Map<string, string>,
  currentOutputFileName?: string
): string {
  const root = buildInternalTree(workspaceName, allFiles);
  const lines: string[] = [`${escapeHtml(workspaceName)}/`];

  function walk(node: InternalNode, ancestorPrefix: string): void {
    const children = getSortedChildren(node);
    children.forEach((child, index) => {
      const isLast = index === children.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const nextAncestorPrefix = ancestorPrefix + (isLast ? '    ' : '│   ');
      const safeName = escapeHtml(child.name);

      if (child.isFolder) {
        lines.push(`${ancestorPrefix}${connector}${safeName}/`);
        walk(child, nextAncestorPrefix);
      } else if (selectedPaths.has(child.relativePath)) {
        const anchor = makeFileAnchorId(child.relativePath);
        const targetOutput = fileToOutputMap?.get(child.relativePath);
        const href =
          targetOutput && currentOutputFileName && targetOutput !== currentOutputFileName
            ? `${encodeURI(targetOutput)}#${anchor}`
            : `#${anchor}`;
        lines.push(`${ancestorPrefix}${connector}<a href="${href}">${safeName}</a>  [exported]`);
      } else {
        lines.push(`${ancestorPrefix}${connector}${safeName}  [skipped]`);
      }
    });
  }

  walk(root, '');
  return lines.join('\n');
}