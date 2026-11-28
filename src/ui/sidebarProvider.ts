import * as vscode from 'vscode';
import { LocalAIController } from '../ai/controller.js';
import { scanWorkspace } from '../core/scanner.js';
import { createDryRunPlan, executeExportPlan } from '../core/exporter.js';
import { buildInteractiveTreeRows } from '../core/treeBuilder.js';
import { SelectionState } from './selectionState.js';
import { ExportConfig, ExportMode, ScannedFile } from '../types.js';
import { formatDisplayOutputPath, resolveOutputUri } from '../utils/paths.js';

interface WebviewMessage {
  type:
    | 'prompt'
    | 'toggleFile'
    | 'toggleFolder'
    | 'slash'
    | 'setMode'
    | 'setSplitCount'
    | 'toggleTreeInMd'
    | 'chooseFolder'
    | 'confirm'
    | 'cancel';
  text?: string;
  path?: string;
  command?: 'all' | 'reset' | 'undo' | 'redo' | 'hide';
  mode?: ExportMode;
  splitCount?: number;
}

export class SidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'ai-md-exporter.chatView';

  private view?: vscode.WebviewView;
  private readonly selectionState = new SelectionState();
  private activeConfig: ExportConfig | null = null;
  private activeAllFiles: ScannedFile[] = [];
  private hideNonCode = false;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly aiController: LocalAIController
  ) {}

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')],
    };

    webviewView.webview.html = this.getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (message: WebviewMessage) => {
      switch (message.type) {
        case 'prompt':
          if (message.text) {
            await this.handlePrompt(message.text);
          }
          break;
        case 'toggleFile':
          if (message.path && this.activeConfig) {
            this.selectionState.toggleFile(message.path);
            this.sendPreviewUpdate();
          }
          break;
        case 'toggleFolder':
          if (message.path && this.activeConfig) {
            this.selectionState.toggleFolder(message.path, this.getVisibleFiles());
            this.sendPreviewUpdate();
          }
          break;
        case 'slash':
          if (message.command) {
            this.handleSlashCommand(message.command);
          }
          break;
        case 'setMode':
          if (message.mode && this.activeConfig) {
            this.activeConfig.mode = message.mode;
            if (message.mode === 'split' && !this.activeConfig.splitCount) {
              this.activeConfig.splitCount = 2;
            }
            this.sendPreviewUpdate();
          }
          break;
        case 'setSplitCount':
          if (this.activeConfig && typeof message.splitCount === 'number' && message.splitCount >= 2) {
            this.activeConfig.splitCount = Math.floor(message.splitCount);
            this.sendPreviewUpdate();
          }
          break;
        case 'toggleTreeInMd':
          if (this.activeConfig) {
            this.activeConfig.includeTree = !this.activeConfig.includeTree;
            this.sendPreviewUpdate();
          }
          break;
        case 'chooseFolder':
          await this.handleChooseFolder();
          break;
        case 'confirm':
          await this.handleConfirm();
          break;
        case 'cancel':
          this.activeConfig = null;
          this.activeAllFiles = [];
          this.postMessage({ type: 'info', text: 'Export cancelled.' });
          break;
      }
    });
  }

  private getVisibleFiles(): ScannedFile[] {
    return this.hideNonCode
      ? this.activeAllFiles.filter((f) => f.isSupported)
      : this.activeAllFiles;
  }

  private async handlePrompt(prompt: string): Promise<void> {
    const trimmed = prompt.trim().toLowerCase();

    if (
      trimmed === '/all' ||
      trimmed === '/reset' ||
      trimmed === '/undo' ||
      trimmed === '/redo' ||
      trimmed === '/hide'
    ) {
      const cmd = trimmed.slice(1) as 'all' | 'reset' | 'undo' | 'redo' | 'hide';
      this.handleSlashCommand(cmd);
      return;
    }

    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
      this.postMessage({
        type: 'error',
        text: 'No folder is open in VS Code. Open a project folder first.',
      });
      return;
    }

    try {
      let config: ExportConfig;

      if (trimmed === '/start') {
        config = {
          mode: 'all',
          extensions: [],
          outputDir: 'markdown_docs',
          includeToc: true,
          includeTree: true,
        };
      } else {
        this.postMessage({ type: 'info', text: 'Scanning workspace...' });
        const intent = await this.aiController.interpretPrompt(prompt);
        config = intent.config;
      }

      const scan = await scanWorkspace(workspaceFolder.uri, config);
      if (scan.allFiles.length === 0) {
        this.activeConfig = null;
        this.postMessage({
          type: 'error',
          text: 'No files were found in this workspace.',
        });
        return;
      }

      this.activeConfig = config;
      this.activeAllFiles = scan.allFiles;
      this.hideNonCode = false;
      this.selectionState.initialize(scan.matchedPaths);

      this.postMessage({
        type: 'preview',
        data: this.buildPreviewPayload(workspaceFolder),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.postMessage({ type: 'error', text: `Failed to scan workspace: ${msg}` });
    }
  }

  private handleSlashCommand(command: 'all' | 'reset' | 'undo' | 'redo' | 'hide'): void {
    if (!this.activeConfig) {
      this.postMessage({
        type: 'error',
        text: 'Type /start first to load the ASCII tree.',
      });
      return;
    }

    switch (command) {
      case 'all':
        this.selectionState.selectAll(this.getVisibleFiles());
        break;
      case 'reset':
        this.selectionState.reset();
        break;
      case 'undo':
        this.selectionState.undo();
        break;
      case 'redo':
        this.selectionState.redo();
        break;
      case 'hide': {
        this.hideNonCode = !this.hideNonCode;
        if (this.hideNonCode) {
          const allowed = new Set(this.getVisibleFiles().map((f) => f.relativePath));
          this.selectionState.keepOnly(allowed);
        }
        break;
      }
    }

    this.sendPreviewUpdate();
  }

  private async handleChooseFolder(): Promise<void> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder || !this.activeConfig) {
      return;
    }

    const picked = await vscode.window.showOpenDialog({
      title: 'Choose Export Destination Folder',
      openLabel: 'Select Export Folder',
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      defaultUri: resolveOutputUri(workspaceFolder.uri, this.activeConfig.outputDir),
    });

    if (picked && picked[0]) {
      this.activeConfig.outputDir = picked[0].fsPath;
      this.sendPreviewUpdate();
    }
  }

  private sendPreviewUpdate(): void {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder || !this.activeConfig) {
      return;
    }

    this.postMessage({
      type: 'updatePreview',
      data: this.buildPreviewPayload(workspaceFolder),
    });
  }

  private buildPreviewPayload(workspaceFolder: vscode.WorkspaceFolder) {
    const config = this.activeConfig!;
    const visibleFiles = this.getVisibleFiles();
    const selectedSet = this.selectionState.getSelected();
    const plan = createDryRunPlan(
      config,
      visibleFiles,
      selectedSet,
      workspaceFolder.name
    );
    const treeRows = buildInteractiveTreeRows(
      workspaceFolder.name,
      visibleFiles,
      selectedSet
    );

    return {
      workspaceName: workspaceFolder.name,
      mode: plan.config.mode,
      splitCount: plan.config.splitCount ?? 2,
      includeTree: plan.config.includeTree,
      hideNonCode: this.hideNonCode,
      displayOutputDir: formatDisplayOutputPath(workspaceFolder.uri, plan.config.outputDir),
      totalFiles: plan.totalFiles,
      outputCount: plan.outputs.length,
      treeRows,
      canUndo: this.selectionState.canUndo(),
      canRedo: this.selectionState.canRedo(),
    };
  }

  private async handleConfirm(): Promise<void> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder || !this.activeConfig) {
      this.postMessage({ type: 'error', text: 'No pending export plan found.' });
      return;
    }

    const selectedSet = this.selectionState.getSelected();
    if (selectedSet.size === 0) {
      this.postMessage({
        type: 'error',
        text: 'No files are selected. Click files in the tree or use /all before exporting.',
      });
      return;
    }

    const planToRun = createDryRunPlan(
      this.activeConfig,
      this.getVisibleFiles(),
      selectedSet,
      workspaceFolder.name
    );

    this.activeConfig = null;
    this.activeAllFiles = [];

    try {
      const start = Date.now();
      const writtenFiles = await executeExportPlan(workspaceFolder.uri, planToRun);
      const elapsedMs = Date.now() - start;

      this.postMessage({
        type: 'result',
        elapsedMs,
        files: writtenFiles,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.postMessage({ type: 'error', text: `Export failed: ${msg}` });
    }
  }

  private postMessage(payload: unknown): void {
    this.view?.webview.postMessage(payload);
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'chat.css')
    );
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'chat.js')
    );
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link href="${styleUri}" rel="stylesheet" />
  <title>MD Exporter</title>
</head>
<body>
  <div id="messages"></div>
  <form id="input-form">
    <input id="prompt-input" type="text" placeholder="Type /start, /hide, /all, /reset..." autocomplete="off" />
    <button type="submit" class="primary">Send</button>
  </form>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 32; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}