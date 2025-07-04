// Mock implementation of VS Code API for testing

export enum DiagnosticSeverity {
  Error = 0,
  Warning = 1,
  Information = 2,
  Hint = 3,
}

export class Position {
  constructor(public line: number, public character: number) {}

  with(line?: number, character?: number): Position {
    return new Position(line ?? this.line, character ?? this.character);
  }

  translate(lineDelta?: number, characterDelta?: number): Position {
    return new Position(
      this.line + (lineDelta ?? 0),
      this.character + (characterDelta ?? 0)
    );
  }

  isEqual(other: Position): boolean {
    return this.line === other.line && this.character === other.character;
  }

  isAfter(other: Position): boolean {
    return this.line > other.line || 
      (this.line === other.line && this.character > other.character);
  }

  isBefore(other: Position): boolean {
    return this.line < other.line || 
      (this.line === other.line && this.character < other.character);
  }

  compareTo(other: Position): number {
    if (this.line < other.line) return -1;
    if (this.line > other.line) return 1;
    if (this.character < other.character) return -1;
    if (this.character > other.character) return 1;
    return 0;
  }
}

export class Range {
  constructor(
    public start: Position,
    public end: Position
  ) {}

  get isEmpty(): boolean {
    return this.start.isEqual(this.end);
  }

  get isSingleLine(): boolean {
    return this.start.line === this.end.line;
  }

  contains(positionOrRange: Position | Range): boolean {
    if (positionOrRange instanceof Position) {
      return !positionOrRange.isBefore(this.start) && !positionOrRange.isAfter(this.end);
    }
    return this.contains(positionOrRange.start) && this.contains(positionOrRange.end);
  }

  isEqual(other: Range): boolean {
    return this.start.isEqual(other.start) && this.end.isEqual(other.end);
  }

  intersection(range: Range): Range | undefined {
    const start = this.start.isAfter(range.start) ? this.start : range.start;
    const end = this.end.isBefore(range.end) ? this.end : range.end;
    if (start.isAfter(end)) {
      return undefined;
    }
    return new Range(start, end);
  }

  union(other: Range): Range {
    const start = this.start.isBefore(other.start) ? this.start : other.start;
    const end = this.end.isAfter(other.end) ? this.end : other.end;
    return new Range(start, end);
  }

  with(start?: Position, end?: Position): Range {
    return new Range(start ?? this.start, end ?? this.end);
  }
}

export class Location {
  constructor(
    public uri: Uri,
    public range: Range
  ) {}
}

export class Selection extends Range {
  constructor(
    public anchor: Position,
    public active: Position
  ) {
    super(
      anchor.isBefore(active) ? anchor : active,
      anchor.isBefore(active) ? active : anchor
    );
  }

  get isReversed(): boolean {
    return this.anchor.isAfter(this.active);
  }
}

export class Uri {
  static file(path: string): Uri {
    return new Uri('file', '', path, '', '');
  }

  static parse(value: string, strict?: boolean): Uri {
    // Simplified implementation
    return new Uri('file', '', value, '', '');
  }

  constructor(
    public scheme: string,
    public authority: string,
    public path: string,
    public query: string,
    public fragment: string
  ) {}

  get fsPath(): string {
    return this.path;
  }

  toString(skipEncoding?: boolean): string {
    return `${this.scheme}://${this.authority}${this.path}${this.query ? '?' + this.query : ''}${this.fragment ? '#' + this.fragment : ''}`;
  }

  with(change: {
    scheme?: string;
    authority?: string;
    path?: string;
    query?: string;
    fragment?: string;
  }): Uri {
    return new Uri(
      change.scheme ?? this.scheme,
      change.authority ?? this.authority,
      change.path ?? this.path,
      change.query ?? this.query,
      change.fragment ?? this.fragment
    );
  }
}

export class EventEmitter<T> {
  private listeners: Array<(e: T) => void> = [];

  event: Event<T> = (listener: (e: T) => void) => {
    this.listeners.push(listener);
    return {
      dispose: () => {
        const index = this.listeners.indexOf(listener);
        if (index >= 0) {
          this.listeners.splice(index, 1);
        }
      }
    };
  };

  fire(data: T): void {
    this.listeners.forEach(listener => listener(data));
  }

  dispose(): void {
    this.listeners = [];
  }
}

export type Event<T> = (listener: (e: T) => void) => { dispose(): void };

export interface Disposable {
  dispose(): void;
}

export interface CancellationToken {
  isCancellationRequested: boolean;
  onCancellationRequested: Event<any>;
}

export interface TextDocument {
  uri: Uri;
  fileName: string;
  isUntitled: boolean;
  languageId: string;
  version: number;
  isDirty: boolean;
  isClosed: boolean;
  eol: EndOfLine;
  lineCount: number;
  getText(range?: Range): string;
  getWordRangeAtPosition(position: Position, regex?: RegExp): Range | undefined;
  lineAt(line: number): TextLine;
  lineAt(position: Position): TextLine;
  offsetAt(position: Position): number;
  positionAt(offset: number): Position;
}

export interface TextLine {
  lineNumber: number;
  text: string;
  range: Range;
  rangeIncludingLineBreak: Range;
  firstNonWhitespaceCharacterIndex: number;
  isEmptyOrWhitespace: boolean;
}

export enum EndOfLine {
  LF = 1,
  CRLF = 2,
}

export interface WorkspaceFolder {
  uri: Uri;
  name: string;
  index: number;
}

export interface WorkspaceConfiguration {
  get<T>(section: string): T | undefined;
  get<T>(section: string, defaultValue: T): T;
  has(section: string): boolean;
  inspect<T>(section: string): {
    key: string;
    defaultValue?: T;
    globalValue?: T;
    workspaceValue?: T;
    workspaceFolderValue?: T;
  } | undefined;
  update(section: string, value: any, configurationTarget?: boolean): Thenable<void>;
}

// Mock implementations for workspace
export const workspace = {
  workspaceFolders: undefined as WorkspaceFolder[] | undefined,
  
  getConfiguration: (section?: string, scope?: Uri | null): WorkspaceConfiguration => {
    const config: { [key: string]: any } = {
      'drizzleSqlPreview.enabled': true,
      'drizzleSqlPreview.dialect': 'postgresql',
      'drizzleSqlPreview.displayMode': 'codeLens',
    };

    return {
      get: <T>(key: string, defaultValue?: T): T | undefined => {
        const fullKey = section ? `${section}.${key}` : key;
        return config[fullKey] ?? defaultValue;
      },
      has: (key: string): boolean => {
        const fullKey = section ? `${section}.${key}` : key;
        return fullKey in config;
      },
      inspect: <T>(key: string) => {
        const fullKey = section ? `${section}.${key}` : key;
        return {
          key: fullKey,
          defaultValue: config[fullKey],
          globalValue: config[fullKey],
          workspaceValue: undefined,
          workspaceFolderValue: undefined,
        };
      },
      update: async (key: string, value: any) => {
        const fullKey = section ? `${section}.${key}` : key;
        config[fullKey] = value;
      },
    };
  },

  openTextDocument: (uri: string | Uri): Thenable<TextDocument> => {
    return Promise.resolve({
      uri: typeof uri === 'string' ? Uri.parse(uri) : uri,
      fileName: typeof uri === 'string' ? uri : uri.fsPath,
      isUntitled: false,
      languageId: 'typescript',
      version: 1,
      isDirty: false,
      isClosed: false,
      eol: EndOfLine.LF,
      lineCount: 1,
      getText: (range?: Range) => '',
      getWordRangeAtPosition: (position: Position, regex?: RegExp) => undefined,
      lineAt: (line: number | Position): TextLine => ({
        lineNumber: typeof line === 'number' ? line : line.line,
        text: '',
        range: new Range(new Position(0, 0), new Position(0, 0)),
        rangeIncludingLineBreak: new Range(new Position(0, 0), new Position(0, 0)),
        firstNonWhitespaceCharacterIndex: 0,
        isEmptyOrWhitespace: true,
      }),
      offsetAt: (position: Position) => 0,
      positionAt: (offset: number) => new Position(0, 0),
    });
  },

  findFiles: (include: string, exclude?: string | null, maxResults?: number): Thenable<Uri[]> => {
    return Promise.resolve([]);
  },
};

// Mock window
export const window = {
  showInformationMessage: jest.fn(),
  showErrorMessage: jest.fn(),
  showWarningMessage: jest.fn(),
  createOutputChannel: jest.fn(() => ({
    append: jest.fn(),
    appendLine: jest.fn(),
    clear: jest.fn(),
    show: jest.fn(),
    hide: jest.fn(),
    dispose: jest.fn(),
  })),
};

// Mock languages
export const languages = {
  createDiagnosticCollection: jest.fn((name?: string) => ({
    name,
    set: jest.fn(),
    delete: jest.fn(),
    clear: jest.fn(),
    forEach: jest.fn(),
    dispose: jest.fn(),
    has: jest.fn(),
    get: jest.fn(),
  })),
  registerCodeLensProvider: jest.fn(),
  registerHoverProvider: jest.fn(),
  registerCompletionItemProvider: jest.fn(),
};

// Mock commands
export const commands = {
  registerCommand: jest.fn((command: string, callback: (...args: any[]) => any) => ({
    dispose: jest.fn(),
  })),
  executeCommand: jest.fn(),
};

// Mock extensions
export const extensions = {
  getExtension: jest.fn(),
  all: [],
};

// Export additional types that might be needed
export interface ExtensionContext {
  subscriptions: Disposable[];
  extensionPath: string;
  extensionUri: Uri;
  globalState: any;
  workspaceState: any;
  asAbsolutePath(relativePath: string): string;
}

// Export enums and constants
export const ConfigurationTarget = {
  Global: 1,
  Workspace: 2,
  WorkspaceFolder: 3,
};

export class CodeLens {
  constructor(
    public range: Range,
    public command?: any
  ) {}

  get isResolved(): boolean {
    return this.command !== undefined;
  }
}

export class Hover {
  constructor(
    public contents: any[],
    public range?: Range
  ) {}
}

export default {
  Position,
  Range,
  Selection,
  Location,
  Uri,
  EventEmitter,
  workspace,
  window,
  languages,
  commands,
  extensions,
  DiagnosticSeverity,
  EndOfLine,
  ConfigurationTarget,
  CodeLens,
  Hover,
};