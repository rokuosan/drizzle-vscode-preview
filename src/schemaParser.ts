import * as vscode from 'vscode';
import * as path from 'path';

export interface RelationInfo {
  type: 'one' | 'many';
  targetTable: string;
  fields?: string[];
  references?: string[];
}

export interface TableInfo {
  objectName: string;  // TypeScriptのオブジェクト名 (e.g., userAccount)
  tableName: string;   // 実際のテーブル名 (e.g., user_account)
  columns: Map<string, string>; // カラム名マッピング (objectField -> actual_column)
  relations: Map<string, RelationInfo>; // リレーション定義
}

export interface SchemaInfo {
  tables: Map<string, TableInfo>;
  dialect: 'postgresql' | 'mysql' | 'sqlite';
}

export class DrizzleSchemaParser {
  private schemaCache: Map<string, SchemaInfo> = new Map();
  private workspaceRoot: string;

  constructor() {
    this.workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '';
  }

  async getSchemaInfo(currentFilePath: string): Promise<SchemaInfo> {
    const cacheKey = this.workspaceRoot;
    
    if (this.schemaCache.has(cacheKey)) {
      return this.schemaCache.get(cacheKey)!;
    }

    const schemaInfo = await this.parseWorkspaceSchemas();
    this.schemaCache.set(cacheKey, schemaInfo);
    return schemaInfo;
  }

  private async parseWorkspaceSchemas(): Promise<SchemaInfo> {
    const schemaInfo: SchemaInfo = {
      tables: new Map(),
      dialect: 'postgresql' // default
    };

    try {
      // スキーマファイルを探す
      const schemaFiles = await this.findSchemaFiles();
      console.log('Found schema files:', schemaFiles);
      
      for (const schemaFile of schemaFiles) {
        console.log('Parsing schema file:', schemaFile);
        await this.parseSchemaFile(schemaFile, schemaInfo);
      }
      
      console.log('Schema parsing completed. Found tables:', Array.from(schemaInfo.tables.keys()));
      console.log('Detected dialect:', schemaInfo.dialect);
    } catch (error) {
      console.error('Error parsing schema files:', error);
    }

    return schemaInfo;
  }

  private async findSchemaFiles(): Promise<string[]> {
    const schemaFiles: string[] = [];
    
    // 一般的なスキーマファイルの場所を探す
    const commonPaths = [
      'src/db/schema.ts',
      'src/schema.ts',
      'src/database/schema.ts',
      'src/relational-schema.ts', // Add our test schema file
      'lib/db/schema.ts',
      'lib/schema.ts',
      'db/schema.ts',
      'schema.ts'
    ];

    for (const commonPath of commonPaths) {
      const fullPath = path.join(this.workspaceRoot, commonPath);
      try {
        const stat = await vscode.workspace.fs.stat(vscode.Uri.file(fullPath));
        if (stat.type === vscode.FileType.File) {
          schemaFiles.push(fullPath);
        }
      } catch {
        // ファイルが存在しない場合は無視
      }
    }

    // パターンでも探す
    const schemaPattern = new vscode.RelativePattern(this.workspaceRoot, '**/{schema,*.schema}.{ts,js}');
    const foundFiles = await vscode.workspace.findFiles(schemaPattern);
    
    for (const file of foundFiles) {
      if (!schemaFiles.includes(file.fsPath)) {
        schemaFiles.push(file.fsPath);
      }
    }

    return schemaFiles;
  }

  private async parseSchemaFile(filePath: string, schemaInfo: SchemaInfo): Promise<void> {
    try {
      const document = await vscode.workspace.openTextDocument(filePath);
      const content = document.getText();
      
      // テーブル定義を解析
      this.parseTableDefinitions(content, schemaInfo);
    } catch (error) {
      console.error(`Error parsing schema file ${filePath}:`, error);
    }
  }

  private parseTableDefinitions(content: string, schemaInfo: SchemaInfo): void {
    // Drizzleのテーブル定義パターンを探す
    // 例: export const users = pgTable('user_account', { ... })
    const tableRegex = /export\s+const\s+(\w+)\s*=\s*(pgTable|mysqlTable|sqliteTable)\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*\{([^}]+)\}/g;
    
    let match;
    while ((match = tableRegex.exec(content)) !== null) {
      const objectName = match[1];
      const tableFunction = match[2];
      const tableName = match[3];
      const columnsText = match[4];
      
      // ダイアレクトを検出
      if (tableFunction === 'mysqlTable') {
        schemaInfo.dialect = 'mysql';
      } else if (tableFunction === 'sqliteTable') {
        schemaInfo.dialect = 'sqlite';
      } else if (tableFunction === 'pgTable') {
        schemaInfo.dialect = 'postgresql';
      }
      
      const columns = this.parseColumns(columnsText);
      
      const tableInfo: TableInfo = {
        objectName,
        tableName,
        columns,
        relations: new Map()
      };
      
      schemaInfo.tables.set(objectName, tableInfo);
    }

    // pgTable以外のパターンも探す
    this.parseAlternativeTablePatterns(content, schemaInfo);
    
    // リレーション定義を解析
    this.parseRelations(content, schemaInfo);
  }

  private parseAlternativeTablePatterns(content: string, schemaInfo: SchemaInfo): void {
    // 別のパターン: const users = pgTable('user_account', { ... })
    const altTableRegex = /const\s+(\w+)\s*=\s*(pgTable|mysqlTable|sqliteTable)\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*\{([^}]+)\}/g;
    
    let match;
    while ((match = altTableRegex.exec(content)) !== null) {
      const objectName = match[1];
      const tableFunction = match[2];
      const tableName = match[3];
      const columnsText = match[4];
      
      // 既に存在する場合はスキップ
      if (schemaInfo.tables.has(objectName)) {
        continue;
      }
      
      // ダイアレクトを検出
      if (tableFunction === 'mysqlTable') {
        schemaInfo.dialect = 'mysql';
      } else if (tableFunction === 'sqliteTable') {
        schemaInfo.dialect = 'sqlite';
      } else if (tableFunction === 'pgTable') {
        schemaInfo.dialect = 'postgresql';
      }
      
      const columns = this.parseColumns(columnsText);
      
      const tableInfo: TableInfo = {
        objectName,
        tableName,
        columns,
        relations: new Map()
      };
      
      schemaInfo.tables.set(objectName, tableInfo);
    }
  }

  private parseColumns(columnsText: string): Map<string, string> {
    const columns = new Map<string, string>();
    
    // カラム定義を解析
    // 例: id: serial('id').primaryKey(), name: varchar('user_name', { length: 255 })
    const columnRegex = /(\w+)\s*:\s*\w+\s*\(\s*['"`]([^'"`]+)['"`]/g;
    
    let match;
    while ((match = columnRegex.exec(columnsText)) !== null) {
      const objectField = match[1];
      const columnName = match[2];
      columns.set(objectField, columnName);
    }

    // カラム名が省略された場合の処理
    const simpleColumnRegex = /(\w+)\s*:\s*\w+\s*\(\s*\)/g;
    const usedFields = new Set(columns.keys());
    
    let simpleMatch;
    while ((simpleMatch = simpleColumnRegex.exec(columnsText)) !== null) {
      const objectField = simpleMatch[1];
      if (!usedFields.has(objectField)) {
        // カラム名が省略された場合、通常はスネークケースに変換
        const columnName = this.camelToSnakeCase(objectField);
        columns.set(objectField, columnName);
      }
    }
    
    return columns;
  }

  private camelToSnakeCase(str: string): string {
    return str.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
  }

  // 外部から利用するメソッド
  getTableName(objectName: string, schemaInfo: SchemaInfo): string {
    const tableInfo = schemaInfo.tables.get(objectName);
    return tableInfo?.tableName || this.camelToSnakeCase(objectName);
  }

  getColumnName(objectName: string, fieldName: string, schemaInfo: SchemaInfo): string {
    const tableInfo = schemaInfo.tables.get(objectName);
    if (tableInfo?.columns.has(fieldName)) {
      return tableInfo.columns.get(fieldName)!;
    }
    return this.camelToSnakeCase(fieldName);
  }

  private parseRelations(content: string, schemaInfo: SchemaInfo): void {
    // リレーション定義を探す
    // 例: export const usersRelations = relations(users, ({ many, one }) => ({ posts: many(posts) }));
    const relationsRegex = /export\s+const\s+(\w+)Relations\s*=\s*relations\s*\(\s*(\w+)\s*,\s*\(\s*\{\s*([^}]+)\s*\}\s*\)\s*=>\s*\(\s*\{([^}]+)\}\s*\)\s*\)/g;
    
    let match;
    while ((match = relationsRegex.exec(content)) !== null) {
      const relationName = match[1];
      const tableName = match[2];
      const helpers = match[3];
      const relationDefs = match[4];
      
      const tableInfo = schemaInfo.tables.get(tableName);
      if (tableInfo) {
        this.parseRelationDefinitions(relationDefs, tableInfo);
      }
    }
  }

  private parseRelationDefinitions(relationDefs: string, tableInfo: TableInfo): void {
    // relationDefs: "posts: many(posts), author: one(users, { fields: [...], references: [...] })"
    const relationItems = relationDefs.split(',');
    
    for (const item of relationItems) {
      const trimmedItem = item.trim();
      
      // many(table) パターン
      const manyMatch = trimmedItem.match(/(\w+)\s*:\s*many\s*\(\s*(\w+)\s*\)/);
      if (manyMatch) {
        const relationKey = manyMatch[1];
        const targetTable = manyMatch[2];
        
        tableInfo.relations.set(relationKey, {
          type: 'many',
          targetTable
        });
        continue;
      }
      
      // one(table, { fields: [...], references: [...] }) パターン
      const oneMatch = trimmedItem.match(/(\w+)\s*:\s*one\s*\(\s*(\w+)\s*,\s*\{([^}]+)\}\s*\)/);
      if (oneMatch) {
        const relationKey = oneMatch[1];
        const targetTable = oneMatch[2];
        const options = oneMatch[3];
        
        // fields と references を抽出
        const fieldsMatch = options.match(/fields\s*:\s*\[([^\]]+)\]/);
        const referencesMatch = options.match(/references\s*:\s*\[([^\]]+)\]/);
        
        const fields = fieldsMatch ? this.parseFieldArray(fieldsMatch[1]) : [];
        const references = referencesMatch ? this.parseFieldArray(referencesMatch[1]) : [];
        
        tableInfo.relations.set(relationKey, {
          type: 'one',
          targetTable,
          fields,
          references
        });
      }
    }
  }

  private parseFieldArray(fieldStr: string): string[] {
    // "posts.authorId, users.id" -> ["authorId", "id"]
    return fieldStr.split(',').map(field => {
      const trimmed = field.trim();
      const dotIndex = trimmed.lastIndexOf('.');
      return dotIndex >= 0 ? trimmed.substring(dotIndex + 1) : trimmed;
    });
  }

  clearCache(): void {
    this.schemaCache.clear();
  }
}