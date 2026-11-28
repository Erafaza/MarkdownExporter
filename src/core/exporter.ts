import * as vscode from 'vscode';
import { DryRunPlan, ExportConfig, PlannedOutput, ScannedFile } from '../types.js';
import { formatMarkdownDocument } from './formatter.js';
import { buildMarkdownAsciiTree } from './treeBuilder.js';
import { resolveOutputUri, sanitizeFileName } from '../utils/paths.js';

export function createDryRunPlan(
  config: ExportConfig,
  allFiles: ScannedFile[],
  selectedPaths: Set<string>,
  workspaceName: string
): DryRunPlan {
  const files = allFiles.filter((f) => selectedPaths.has(f.relativePath));
  const outputs: PlannedOutput[] = [];

  if (files.length === 0) {
    return { config, totalFiles: 0, outputs, asciiTree: '' };
  }

  switch (config.mode) {
    case 'all': {
      outputs.push({
        outputFileName: 'all_scripts.md',
        files,
      });
      break;
    }

    case 'each': {
      for (const file of files) {
        const safeName = sanitizeFileName(file.relativePath.replace(/\//g, '__'));
        outputs.push({
          outputFileName: `${safeName}.md`,
          files: [file],
        });
      }
      break;
    }

    case 'subfolder': {
      const groups = new Map<string, ScannedFile[]>();
      for (const file of files) {
        const list = groups.get(file.folderName) ?? [];
        list.push(file);
        groups.set(file.folderName, list);
      }
      for (const [folder, groupFiles] of groups.entries()) {
        outputs.push({
          outputFileName: `${sanitizeFileName(folder)}.md`,
          files: groupFiles,
        });
      }
      break;
    }

    case 'split': {
      const count = Math.max(1, Math.min(config.splitCount ?? 2, files.length));
      const buckets: ScannedFile[][] = Array.from({ length: count }, () => []);
      files.forEach((file, index) => {
        buckets[index % count].push(file);
      });
      buckets.forEach((bucket, index) => {
        if (bucket.length > 0) {
          outputs.push({
            outputFileName: `part_${index + 1}.md`,
            files: bucket,
          });
        }
      });
      break;
    }
  }

  const fileToOutputMap = new Map<string, string>();
  for (const output of outputs) {
    for (const file of output.files) {
      fileToOutputMap.set(file.relativePath, output.outputFileName);
    }
  }

  const asciiTree = config.includeTree
    ? buildMarkdownAsciiTree(
        workspaceName,
        allFiles,
        selectedPaths,
        fileToOutputMap,
        outputs[0]?.outputFileName
      )
    : '';

  return {
    config,
    totalFiles: files.length,
    outputs,
    asciiTree,
  };
}

export async function executeExportPlan(
  workspaceRoot: vscode.Uri,
  plan: DryRunPlan
): Promise<string[]> {
  const encoder = new TextEncoder();
  const outputFolderUri = resolveOutputUri(workspaceRoot, plan.config.outputDir);

  await vscode.workspace.fs.createDirectory(outputFolderUri);

  const writtenFiles: string[] = [];

  for (let i = 0; i < plan.outputs.length; i++) {
    const output = plan.outputs[i];
    const title = output.outputFileName.replace(/\.md$/, '');
    const treeForThisPage = i === 0 && plan.config.includeTree ? plan.asciiTree : undefined;

    const markdown = await formatMarkdownDocument(
      title,
      output.files,
      plan.config.includeToc,
      treeForThisPage
    );

    const targetUri = vscode.Uri.joinPath(outputFolderUri, output.outputFileName);
    await vscode.workspace.fs.writeFile(targetUri, encoder.encode(markdown));
    writtenFiles.push(targetUri.fsPath);
  }

  return writtenFiles;
}