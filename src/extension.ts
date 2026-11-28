import * as vscode from 'vscode';
import * as path from 'path';
import { LocalAIController } from './ai/controller.js';
import { SidebarProvider } from './ui/sidebarProvider.js';
import { scanWorkspace } from './core/scanner.js';
import { createDryRunPlan, executeExportPlan } from './core/exporter.js';

export function activate(context: vscode.ExtensionContext): void {
  const cacheDir = path.join(context.globalStorageUri.fsPath, 'model-cache');
  const aiController = new LocalAIController(context.extensionPath, cacheDir);

  const sidebarProvider = new SidebarProvider(context.extensionUri, aiController);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      SidebarProvider.viewType,
      sidebarProvider
    )
  );

  const quickExportCmd = vscode.commands.registerCommand(
    'ai-md-exporter.quickExport',
    async () => {
      const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
      if (!workspaceFolder) {
        vscode.window.showErrorMessage('Open a workspace folder before exporting.');
        return;
      }

      const prompt = await vscode.window.showInputBox({
        prompt: 'Describe how you want to export your scripts to Markdown',
        placeHolder: 'e.g. Export all .py and .ml files grouped by subfolder',
      });

      if (!prompt) {
        return;
      }

      const intent = await aiController.interpretPrompt(prompt);
      const scan = await scanWorkspace(workspaceFolder.uri, intent.config);
      if (scan.matchedPaths.length === 0) {
        vscode.window.showWarningMessage('No matching files found.');
        return;
      }

      const plan = createDryRunPlan(
        intent.config,
        scan.allFiles,
        new Set(scan.matchedPaths),
        workspaceFolder.name
      );

      const choice = await vscode.window.showInformationMessage(
        `Export ${plan.totalFiles} file(s) into ${plan.outputs.length} Markdown file(s) using "${plan.config.mode}" mode?`,
        'Confirm',
        'Cancel'
      );

      if (choice === 'Confirm') {
        const written = await executeExportPlan(workspaceFolder.uri, plan);
        vscode.window.showInformationMessage(
          `Exported ${written.length} Markdown file(s) to ${plan.config.outputDir}`
        );
      }
    }
  );

  context.subscriptions.push(quickExportCmd);
}

export function deactivate(): void {
  // Nothing to clean up
}