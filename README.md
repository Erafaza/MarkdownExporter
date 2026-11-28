

# AI Markdown Exporter for VS Code

A lightweight, offline-first, cross-platform VS Code extension that exports selected project scripts into clean Markdown files with an interactive sidebar ASCII tree, clickable Markdown navigation, and a local 22.7M parameter AI intent controller.

## Features

- **Interactive Sidebar ASCII Tree (`/start`)**: Click files or folders to toggle exports with green character-fitted highlights.
- **Quick Controls**: `/all`, `/reset`, `/undo`, `/redo`, `/hide` (hides non-code assets like `.png`, `.svg`, `.stl`), and custom output folder selection.
- **4 Export Modes**: `All (Root)`, `Subfolder`, `Each`, and `Split` into N files.
- **Interactive Markdown Output**: Clickable `<pre>` ASCII workspace tree (`[exported]` / `[skipped]`) and nested folder outline headings.
- **100% Offline & Cross-Platform**: Works on Linux, Windows, and macOS using WebAssembly (WASM).

## Quick Install (No Node.js Required)

### Linux / macOS

```bash
curl -L [https://github.com/Erafaza/MarkdownExporter/releases/latest/download/ai-md-exporter.vsix](https://github.com/Erafaza/MarkdownExporter/releases/latest/download/ai-md-exporter.vsix) -o /tmp/ai-md-exporter.vsix && code --install-extension /tmp/ai-md-exporter.vsix --force && rm -f /tmp/ai-md-exporter.vsix
```



### Windows (Default VS Code — PowerShell)

Open **PowerShell** (or the VS Code terminal on Windows) and run:

```powershell
$f = "$env:TEMP\ai-md-exporter.vsix"; Invoke-WebRequest "[https://github.com/Erafaza/MarkdownExporter/releases/latest/download/ai-md-exporter.vsix](https://github.com/Erafaza/MarkdownExporter/releases/latest/download/ai-md-exporter.vsix)" -OutFile $f; code --install-extension $f --force; Remove-Item$f
```
