import * as vscode from 'vscode';

export interface SqlPreview {
  line: number;
  sql: string;
  position: vscode.Position;
}

export interface IDrizzleAnalyzer {
  analyze(text: string, documentUri?: vscode.Uri): Promise<SqlPreview[]>;
}