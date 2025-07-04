import * as vscode from 'vscode';
import { IDrizzleAnalyzer } from './analyzerInterface';

export class SqlPreviewProvider {
  private sqlDecorations = new Map<string, vscode.TextEditorDecorationType>();
  
  constructor(private analyzer: IDrizzleAnalyzer) {}

  async getDecorations(text: string, document: vscode.TextDocument): Promise<vscode.DecorationOptions[]> {
    const sqlPreviews = await this.analyzer.analyze(text, document.uri);
    
    return sqlPreviews.map(preview => {
      const line = document.lineAt(preview.line);
      const startPos = new vscode.Position(preview.line, 0);
      const endPos = new vscode.Position(preview.line, line.text.length);
      
      return {
        range: new vscode.Range(startPos, endPos),
        hoverMessage: new vscode.MarkdownString(`**Generated SQL:**\n\`\`\`sql\n${preview.sql.replace('/* ', '').replace(' */', '')}\n\`\`\``)
      };
    });
  }

  async showVirtualText(editor: vscode.TextEditor, text: string) {
    // 既存のデコレーションをクリア
    this.clearVirtualText(editor);
    
    const sqlPreviews = await this.analyzer.analyze(text, editor.document.uri);
    
    sqlPreviews.forEach(preview => {
      // 行番号の左側（ガター）にSQLプレビューを表示
      const decorationType = vscode.window.createTextEditorDecorationType({
        gutterIconPath: vscode.Uri.parse('data:image/svg+xml;base64,'),
        gutterIconSize: 'contain',
        before: {
          contentText: '',
          textDecoration: `none; position: absolute; top: -1.2em; left: 0; white-space: pre; color: #6A9955; font-style: italic; content: '${preview.sql}';`
        }
      });
      
      // より良い方法：行の最初の非空白文字の前に表示
      const line = editor.document.lineAt(preview.line);
      const firstNonWhitespaceChar = line.firstNonWhitespaceCharacterIndex;
      
      const sqlDecorationType = vscode.window.createTextEditorDecorationType({
        before: {
          contentText: preview.sql + '\n' + ' '.repeat(firstNonWhitespaceChar),
          color: '#6A9955',
          fontStyle: 'italic',
          textDecoration: 'none; display: block; margin-top: -1.3em;'
        }
      });
      
      // デコレーションを保存
      const key = `${editor.document.uri.toString()}-${preview.line}`;
      this.sqlDecorations.set(key, sqlDecorationType);
      
      // 行の先頭にデコレーションを適用
      const range = new vscode.Range(
        new vscode.Position(preview.line, firstNonWhitespaceChar),
        new vscode.Position(preview.line, firstNonWhitespaceChar)
      );
      
      editor.setDecorations(sqlDecorationType, [{
        range: range
      }]);
    });
  }

  clearVirtualText(editor: vscode.TextEditor) {
    // エディターに関連するすべてのデコレーションをクリア
    const uriPrefix = editor.document.uri.toString();
    
    this.sqlDecorations.forEach((decorationType, key) => {
      if (key.startsWith(uriPrefix)) {
        editor.setDecorations(decorationType, []);
        decorationType.dispose();
        this.sqlDecorations.delete(key);
      }
    });
  }
}