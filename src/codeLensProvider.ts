// src/codeLensProvider.ts
import * as vscode from 'vscode';
import { IDrizzleAnalyzer } from './analyzerInterface';

export class DrizzleSqlCodeLensProvider implements vscode.CodeLensProvider {
  private _onDidChangeCodeLenses: vscode.EventEmitter<void> = new vscode.EventEmitter<void>();
  public readonly onDidChangeCodeLenses: vscode.Event<void> = this._onDidChangeCodeLenses.event;
  private enabled = true;

  constructor(private analyzer: IDrizzleAnalyzer) {}

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this._onDidChangeCodeLenses.fire();
  }

  async provideCodeLenses(document: vscode.TextDocument, token: vscode.CancellationToken): Promise<vscode.CodeLens[]> {
    if (!this.enabled) {
      return [];
    }

    const text = document.getText();
    const sqlPreviews = await this.analyzer.analyze(text, document.uri);
    const codeLenses: vscode.CodeLens[] = [];

    sqlPreviews.forEach(preview => {
      const line = document.lineAt(preview.line);
      const range = new vscode.Range(preview.line, 0, preview.line, line.text.length);
      
      const codeLens = new vscode.CodeLens(range, {
        title: preview.sql,
        command: '',
        tooltip: `Generated SQL: ${preview.sql.replace('/* ', '').replace(' */', '')}`
      });
      
      codeLenses.push(codeLens);
    });

    return codeLenses;
  }
}