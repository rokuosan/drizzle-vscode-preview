import * as vscode from 'vscode';
import { AstDrizzleAnalyzer } from './astAnalyzer';
import { SqlPreviewProvider } from './previewProvider';
import { DrizzleSqlCodeLensProvider } from './codeLensProvider';

let sqlPreviewProvider: SqlPreviewProvider;
let codeLensProvider: DrizzleSqlCodeLensProvider;
let isEnabled = true;
let decorationType: vscode.TextEditorDecorationType;

export function activate(context: vscode.ExtensionContext) {
  const analyzer = new AstDrizzleAnalyzer();
  sqlPreviewProvider = new SqlPreviewProvider(analyzer);
  codeLensProvider = new DrizzleSqlCodeLensProvider(analyzer);

  // 設定を読み込む
  const config = vscode.workspace.getConfiguration('drizzleSqlPreview');
  isEnabled = config.get<boolean>('enabled', true);
  const displayMode = config.get<string>('displayMode', 'codeLens');

  // CodeLensプロバイダーを登録
  if (displayMode === 'codeLens') {
    const codeLensDisposable = vscode.languages.registerCodeLensProvider(
      { language: 'typescript', scheme: 'file' },
      codeLensProvider
    );
    context.subscriptions.push(codeLensDisposable);
    
    const jsCodeLensDisposable = vscode.languages.registerCodeLensProvider(
      { language: 'javascript', scheme: 'file' },
      codeLensProvider
    );
    context.subscriptions.push(jsCodeLensDisposable);
  }

  // デコレーションタイプを作成（行全体の背景色を変更）
  decorationType = vscode.window.createTextEditorDecorationType({
    backgroundColor: 'rgba(106, 153, 85, 0.1)',
    isWholeLine: true
  });

  // アクティブエディターの変更を監視
  vscode.window.onDidChangeActiveTextEditor(editor => {
    if (editor && isEnabled && displayMode === 'decoration') {
      updateDecorations(editor);
    }
  }, null, context.subscriptions);

  // ドキュメントの変更を監視
  vscode.workspace.onDidChangeTextDocument(event => {
    const editor = vscode.window.activeTextEditor;
    if (editor && event.document === editor.document && isEnabled && displayMode === 'decoration') {
      updateDecorations(editor);
    }
  }, null, context.subscriptions);

  // トグルコマンドを登録
  const toggleCommand = vscode.commands.registerCommand('drizzle-sql-preview.togglePreview', () => {
    isEnabled = !isEnabled;
    codeLensProvider.setEnabled(isEnabled);
    
    const editor = vscode.window.activeTextEditor;
    if (editor && displayMode === 'decoration') {
      updateDecorations(editor);
    }
    vscode.window.showInformationMessage(`Drizzle SQL Preview ${isEnabled ? 'enabled' : 'disabled'}`);
  });

  context.subscriptions.push(toggleCommand);

  // 初期表示
  if (vscode.window.activeTextEditor && isEnabled && displayMode === 'decoration') {
    updateDecorations(vscode.window.activeTextEditor);
  }
}

async function updateDecorations(editor: vscode.TextEditor) {
  if (!isEnabled) {
    editor.setDecorations(decorationType, []);
    sqlPreviewProvider.clearVirtualText(editor);
    return;
  }

  const document = editor.document;
  const text = document.getText();
  
  const decorations = await sqlPreviewProvider.getDecorations(text, document);
  editor.setDecorations(decorationType, decorations);
  
  // 仮想テキストとして行の上にSQLを表示
  await sqlPreviewProvider.showVirtualText(editor, text);
}

export function deactivate() {}