import * as vscode from 'vscode';
import * as path from 'path';
import { ExportConfig, ScannedFile, ScanResult } from '../types.js';
import { buildExcludeGlob } from '../utils/ignore.js';
import {
  getExtension,
  getParentFolderName,
  isAbsolutePath,
  normalizePath,
} from '../utils/paths.js';

const DEFAULT_CODE_EXTENSIONS = new Set([
  // General & robotics scripting
  '.py', '.ml', '.mli', '.ts', '.tsx', '.js', '.jsx',
  '.c', '.cpp', '.h', '.hpp', '.rs', '.go', '.java',
  '.sh', '.bash', '.sdf', '.xml', '.yaml', '.yml', '.json',
  // Desktop macro, GUI click automation & PLC languages
  '.ahk', '.ahk2', '.au3', '.ps1', '.psm1',
  '.vbs', '.bat', '.cmd', '.lua', '.applescript', '.st', '.scl',
]);

export async function scanWorkspace(
  workspaceRoot: vscode.Uri,
  config: ExportConfig
): Promise<ScanResult> {
  const relativeOutputDir = isAbsolutePath(config.outputDir) ? '' : config.outputDir;
  const excludeGlob = await buildExcludeGlob(workspaceRoot, relativeOutputDir);
  const pattern = new vscode.RelativePattern(workspaceRoot, '**/*');
  const uris = await vscode.workspace.findFiles(pattern, excludeGlob);

  const filterSet =
    config.extensions.length > 0
      ? new Set(config.extensions.map((ext) => ext.toLowerCase()))
      : DEFAULT_CODE_EXTENSIONS;

  const allFiles: ScannedFile[] = [];
  const matchedPaths: string[] = [];

  for (const uri of uris) {
    const relativePath = normalizePath(vscode.workspace.asRelativePath(uri, false));
    const extension = getExtension(relativePath);
    const isSupported = DEFAULT_CODE_EXTENSIONS.has(extension);

    allFiles.push({
      uri,
      relativePath,
      folderName: getParentFolderName(relativePath),
      fileName: path.posix.basename(relativePath),
      extension,
      isSupported,
    });

    if (filterSet.has(extension)) {
      matchedPaths.push(relativePath);
    }
  }

  allFiles.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  matchedPaths.sort((a, b) => a.localeCompare(b));

  return { allFiles, matchedPaths };
}