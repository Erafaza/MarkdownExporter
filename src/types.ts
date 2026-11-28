import * as vscode from 'vscode';

export type ExportMode = 'each' | 'subfolder' | 'split' | 'all';

export interface ExportConfig {
  mode: ExportMode;
  extensions: string[];     // Example: ['.py', '.ml'] or [] for all supported scripts
  splitCount?: number;      // Used only when mode is 'split'
  outputDir: string;        // Relative (e.g. 'markdown_docs') or absolute path
  includeToc: boolean;      // Adds a Table of Contents at the top of each file
  includeTree: boolean;     // Adds an ASCII tree on the initial Markdown page (default: true)
}

export interface ScannedFile {
  uri: vscode.Uri;
  relativePath: string;     // Always uses '/' on both Linux and Windows
  folderName: string;       // Immediate parent folder (e.g. 'Gazebo', 'Rviz', or 'root')
  fileName: string;
  extension: string;        // Lowercase extension (e.g. '.py', '.ml')
  isSupported: boolean;     // True if the file is a recognized code/script file
}

export interface ScanResult {
  allFiles: ScannedFile[];  // Every non-ignored file in the workspace
  matchedPaths: string[];   // Relative paths matching the user's initial filter
}

export interface TreeRow {
  prefix: string;           // ASCII connectors (e.g. '│   ├── ')
  name: string;             // Display label (e.g. 'DDMR.py' or 'Gazebo/')
  relativePath: string;     // Relative path for toggling files or folders
  isFolder: boolean;
  isSelected: boolean;      // Green highlight in sidebar
  isPartial: boolean;       // Folder with only some files selected
}

export interface PlannedOutput {
  outputFileName: string;   // Example: 'Gazebo.md' or 'part_1.md'
  files: ScannedFile[];
}

export interface DryRunPlan {
  config: ExportConfig;
  totalFiles: number;
  outputs: PlannedOutput[];
  asciiTree: string;        // Plain-text ASCII tree for the exported Markdown
}