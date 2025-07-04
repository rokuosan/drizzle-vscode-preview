import * as ts from 'typescript';
import * as vscode from 'vscode';
import { DrizzleSchemaParser, SchemaInfo } from './schemaParser';
import { IDrizzleAnalyzer, SqlPreview } from './analyzerInterface';

interface DrizzleQuery {
  type: 'traditional' | 'query-api';
  method: string; // select, insert, update, delete, findMany, etc.
  table?: string;
  node: ts.Node;
  startLine: number;
  options?: any;
}

export class AstDrizzleAnalyzer implements IDrizzleAnalyzer {
  private schemaParser: DrizzleSchemaParser;
  private schemaCache: Map<string, SchemaInfo> = new Map();

  constructor() {
    this.schemaParser = new DrizzleSchemaParser();
  }

  async analyze(text: string, documentUri?: vscode.Uri): Promise<SqlPreview[]> {
    const previews: SqlPreview[] = [];
    
    try {
      // TypeScript ASTを作成
      const sourceFile = ts.createSourceFile(
        documentUri?.fsPath || 'temp.ts',
        text,
        ts.ScriptTarget.ES2020,
        true
      );

      // スキーマ情報を取得
      const schemaInfo = await this.getSchemaInfo(documentUri?.fsPath || '');

      // Drizzleクエリを抽出
      const queries = this.extractDrizzleQueries(sourceFile, text);

      // 各クエリをSQLに変換
      for (const query of queries) {
        const sql = this.generateSqlFromQuery(query, schemaInfo);
        if (sql) {
          previews.push({
            line: query.startLine,
            sql: `/* ${sql} */`,
            position: new vscode.Position(query.startLine, 0)
          });
        }
      }

    } catch (error) {
      console.error('Error during AST analysis:', error);
    }

    return previews;
  }

  private extractDrizzleQueries(sourceFile: ts.SourceFile, text: string): DrizzleQuery[] {
    const queries: DrizzleQuery[] = [];
    const lines = text.split('\n');
    const processedNodes = new Set<ts.Node>();

    const visit = (node: ts.Node) => {
      console.log(`Visiting node: ${ts.SyntaxKind[node.kind]}`);
      
      // awaitされた呼び出しを優先的に処理
      if (ts.isAwaitExpression(node) && ts.isCallExpression(node.expression)) {
        console.log('Found await expression with call');
        if (!processedNodes.has(node.expression)) {
          const query = this.analyzeCallExpression(node.expression, sourceFile, lines);
          if (query) {
            queries.push(query);
            processedNodes.add(node.expression);
          }
        }
      }
      // 通常のコールエクスプレッション（awaitされていない）
      else if (ts.isCallExpression(node) && !processedNodes.has(node)) {
        console.log('Found regular call expression');
        const query = this.analyzeCallExpression(node, sourceFile, lines);
        if (query) {
          queries.push(query);
          processedNodes.add(node);
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return queries;
  }

  private analyzeCallExpression(node: ts.CallExpression, sourceFile: ts.SourceFile, lines: string[]): DrizzleQuery | null {
    const text = node.getFullText(sourceFile);
    
    // Property access chain を解析 (例: db.select().from(table))
    let current = node.expression;
    const chain: string[] = [];

    while (ts.isPropertyAccessExpression(current)) {
      chain.unshift(current.name.text);
      current = current.expression;
    }

    if (ts.isIdentifier(current)) {
      chain.unshift(current.text);
    }

    console.log(`Analyzing call expression: ${text.trim()}`);
    console.log(`Chain: [${chain.join(', ')}]`);

    // db.xxx または db.query.xxx の形式をチェック
    if (chain.length >= 2 && chain[0] === 'db') {
      const startPos = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      
      // Traditional query builder: db.select(), db.insert(), etc.
      if (['select', 'insert', 'update', 'delete', 'selectDistinct'].includes(chain[1])) {
        return {
          type: 'traditional',
          method: chain[1],
          node: node,
          startLine: startPos.line,
          options: this.extractChainedMethods(node, sourceFile)
        };
      }

      // Query API: db.query.table.method()
      if (chain.length >= 4 && chain[1] === 'query') {
        const table = chain[2];
        const method = chain[3];
        
        console.log(`Found query API chain: ${chain.join('.')}, method: ${method}`);
        
        if (['findMany', 'findFirst', 'findUnique', 'create', 'createMany', 'update', 'delete', 'deleteMany', 'count', 'aggregate'].includes(method)) {
          return {
            type: 'query-api',
            method: method,
            table: table,
            node: node,
            startLine: startPos.line,
            options: this.extractQueryApiOptions(node)
          };
        }
      }
    }

    return null;
  }

  private extractChainedMethods(node: ts.CallExpression, sourceFile: ts.SourceFile): any {
    // メソッドチェーンを解析 (.from(table).where(condition).orderBy(...) など)
    const methods: any = {};
    
    // ここでメソッドチェーンを解析する詳細な実装
    // 現在はプレースホルダー
    return methods;
  }

  private extractQueryApiOptions(node: ts.CallExpression): any {
    // db.query.table.method({ options }) の options を抽出
    if (node.arguments.length > 0) {
      const arg = node.arguments[0];
      if (ts.isObjectLiteralExpression(arg)) {
        return this.parseObjectLiteralWithNodes(arg);
      }
    }
    return {};
  }

  private parseObjectLiteralWithNodes(obj: ts.ObjectLiteralExpression): any {
    const result: any = {};
    
    for (const prop of obj.properties) {
      if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name)) {
        const key = prop.name.text;
        
        if (key === 'where' && ts.isArrowFunction(prop.initializer)) {
          // where: (table, {eq}) => eq(table.field, value) の形式を解析
          result[key] = this.parseWhereArrowFunction(prop.initializer);
        } else {
          result[key] = this.parsePropertyValue(prop.initializer);
        }
      }
    }
    
    return result;
  }

  private parseWhereArrowFunction(arrowFunction: ts.ArrowFunction): any {
    // where: (work, {eq}) => eq(work.isPublic, true) を解析
    const body = arrowFunction.body;
    
    if (ts.isCallExpression(body)) {
      return this.parseWhereCallExpression(body);
    } else if (ts.isParenthesizedExpression(body) && ts.isCallExpression(body.expression)) {
      return this.parseWhereCallExpression(body.expression);
    }
    
    return body.getText();
  }

  private parseWhereCallExpression(callExpr: ts.CallExpression): any {
    const expression = callExpr.expression;
    
    if (ts.isIdentifier(expression)) {
      const functionName = expression.text;
      const args = callExpr.arguments;
      
      if (args.length >= 2) {
        const firstArg = args[0];
        const secondArg = args[1];
        
        // eq(work.isPublic, true) の形式
        if (ts.isPropertyAccessExpression(firstArg)) {
          const tableRef = ts.isIdentifier(firstArg.expression) ? firstArg.expression.text : '';
          const fieldName = firstArg.name.text;
          const value = secondArg.getText();
          
          return {
            type: 'comparison',
            operator: functionName,
            table: tableRef,
            field: fieldName,
            value: value
          };
        }
      }
    }
    
    return {
      type: 'raw',
      expression: callExpr.getText()
    };
  }

  private parseObjectLiteral(obj: ts.ObjectLiteralExpression): any {
    const result: any = {};
    
    for (const prop of obj.properties) {
      if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name)) {
        const key = prop.name.text;
        result[key] = this.parsePropertyValue(prop.initializer);
      }
    }
    
    return result;
  }

  private parsePropertyValue(node: ts.Expression): any {
    if (ts.isStringLiteral(node)) {
      return node.text;
    }
    if (ts.isNumericLiteral(node)) {
      return parseFloat(node.text);
    }
    if (node.kind === ts.SyntaxKind.TrueKeyword) {
      return true;
    }
    if (node.kind === ts.SyntaxKind.FalseKeyword) {
      return false;
    }
    if (ts.isObjectLiteralExpression(node)) {
      return this.parseObjectLiteral(node);
    }
    if (ts.isArrayLiteralExpression(node)) {
      return node.elements.map(el => this.parsePropertyValue(el as ts.Expression));
    }
    
    // 複雑な式の場合はテキストとして返す
    return node.getText();
  }

  private generateSqlFromQuery(query: DrizzleQuery, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);

    if (query.type === 'query-api') {
      return this.generateQueryApiSql(query, schemaInfo, quote);
    } else if (query.type === 'traditional') {
      return this.generateTraditionalSql(query, schemaInfo, quote);
    }

    return 'Unknown query type';
  }

  private generateQueryApiSql(query: DrizzleQuery, schemaInfo: SchemaInfo, quote: string): string {
    const tableInfo = schemaInfo.tables.get(query.table!);
    const tableName = tableInfo?.tableName || this.camelToSnakeCase(query.table!);

    switch (query.method) {
      case 'findMany':
      case 'findFirst':
      case 'findUnique':
        let sql = `SELECT ${quote}${tableName}${quote}.*`;
        
        // columns option
        if (query.options?.columns) {
          const columns = this.buildColumnsClause(query.options.columns, tableInfo, quote, query.table);
          sql = `SELECT ${columns}`;
        }

        sql += ` FROM ${quote}${tableName}${quote}`;

        // where option
        if (query.options?.where) {
          const whereClause = this.buildWhereClause(query.options.where, tableInfo, schemaInfo, quote);
          sql += ` WHERE ${whereClause}`;
        }

        // with (joins) option
        if (query.options?.with) {
          const joins = this.buildJoinsClause(query.options.with, tableInfo, schemaInfo, quote);
          sql += joins;
        }

        // orderBy option
        if (query.options?.orderBy) {
          const orderBy = this.buildOrderByClause(query.options.orderBy, tableInfo, quote);
          sql += ` ORDER BY ${orderBy}`;
        }

        // limit option
        if (query.options?.limit) {
          sql += ` LIMIT ${query.options.limit}`;
        }

        // offset option
        if (query.options?.offset) {
          sql += ` OFFSET ${query.options.offset}`;
        }

        // Special handling for findFirst/findUnique
        if ((query.method === 'findFirst' || query.method === 'findUnique') && !query.options?.limit) {
          sql += ' LIMIT 1';
        }

        return sql;

      case 'create':
        return `INSERT INTO ${quote}${tableName}${quote} (...) VALUES (...)`;

      case 'createMany':
        return `INSERT INTO ${quote}${tableName}${quote} (...) VALUES (...), (...), ...`;

      case 'update':
        sql = `UPDATE ${quote}${tableName}${quote} SET ...`;
        if (query.options?.where) {
          const whereClause = this.buildWhereClause(query.options.where, tableInfo, schemaInfo, quote);
          sql += ` WHERE ${whereClause}`;
        }
        return sql;

      case 'delete':
      case 'deleteMany':
        sql = `DELETE FROM ${quote}${tableName}${quote}`;
        if (query.options?.where) {
          const whereClause = this.buildWhereClause(query.options.where, tableInfo, schemaInfo, quote);
          sql += ` WHERE ${whereClause}`;
        }
        return sql;

      case 'count':
        sql = `SELECT COUNT(*) FROM ${quote}${tableName}${quote}`;
        if (query.options?.where) {
          const whereClause = this.buildWhereClause(query.options.where, tableInfo, schemaInfo, quote);
          sql += ` WHERE ${whereClause}`;
        }
        return sql;

      case 'aggregate':
        return `SELECT COUNT(*), SUM(...), AVG(...) FROM ${quote}${tableName}${quote}`;

      default:
        return `Unknown query method: ${query.method}`;
    }
  }

  private generateTraditionalSql(query: DrizzleQuery, schemaInfo: SchemaInfo, quote: string): string {
    // Traditional query builderの実装 (既存のロジックを移植)
    switch (query.method) {
      case 'select':
        return `SELECT * FROM ${quote}table${quote}`;
      case 'insert':
        return `INSERT INTO ${quote}table${quote} (...) VALUES (...)`;
      case 'update':
        return `UPDATE ${quote}table${quote} SET ...`;
      case 'delete':
        return `DELETE FROM ${quote}table${quote}`;
      default:
        return `Unknown traditional method: ${query.method}`;
    }
  }

  private buildColumnsClause(columns: any, tableInfo: any, quote: string, fallbackTableName?: string): string {
    if (!columns || typeof columns !== 'object') return '*';
    
    const selectedColumns: string[] = [];
    const tableName = tableInfo?.tableName || (fallbackTableName ? this.camelToSnakeCase(fallbackTableName) : 'table');
    
    for (const [field, include] of Object.entries(columns)) {
      if (include === true) {
        // スキーマからカラム名を取得、なければcamelCase->snake_case変換
        const actualColumn = tableInfo?.columns?.get?.(field) || 
                           field.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
        selectedColumns.push(`${quote}${tableName}${quote}.${quote}${actualColumn}${quote}`);
      }
    }
    
    return selectedColumns.length > 0 ? selectedColumns.join(', ') : '*';
  }

  private buildWhereClause(where: any, tableInfo: any, schemaInfo: SchemaInfo, quote: string): string {
    if (!where) return 'true';
    
    // AST解析で取得した構造化された条件
    if (where.type === 'comparison') {
      return this.buildComparisonClause(where, schemaInfo, quote);
    }
    
    // whereが文字列の場合（関数の呼び出しなど）
    if (typeof where === 'string') {
      return this.parseWhereFunction(where, tableInfo, schemaInfo, quote);
    }
    
    // whereがオブジェクトの場合（直接的な条件）
    if (typeof where === 'object') {
      return this.parseWhereObject(where, tableInfo, schemaInfo, quote);
    }
    
    return 'condition = value';
  }

  private buildComparisonClause(whereCondition: any, schemaInfo: SchemaInfo, quote: string): string {
    const { operator, table, field, value } = whereCondition;
    
    // スキーマから実際のテーブル名とカラム名を取得
    const actualTableName = this.getActualTableName(table, schemaInfo);
    const actualColumnName = this.getActualColumnName(table, field, schemaInfo);
    
    // SQLオペレーターに変換
    const sqlOperator = this.drizzleOperatorToSql(operator);
    
    // 値を適切にフォーマット
    const formattedValue = this.formatValue(value);
    
    return `${quote}${actualTableName}${quote}.${quote}${actualColumnName}${quote} ${sqlOperator} ${formattedValue}`;
  }

  private drizzleOperatorToSql(operator: string): string {
    switch (operator) {
      case 'eq': return '=';
      case 'ne': return '<>';
      case 'gt': return '>';
      case 'gte': return '>=';
      case 'lt': return '<';
      case 'lte': return '<=';
      case 'like': return 'LIKE';
      case 'ilike': return 'ILIKE';
      case 'isNull': return 'IS NULL';
      case 'isNotNull': return 'IS NOT NULL';
      default: return '=';
    }
  }

  private formatValue(value: string): string {
    // 値の種類に応じてフォーマット
    const trimmed = value.trim();
    
    // すでにクォートされている文字列
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
      return trimmed;
    }
    
    // ブール値
    if (trimmed === 'true' || trimmed === 'false') {
      return trimmed;
    }
    
    // 数値
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      return trimmed;
    }
    
    // null
    if (trimmed === 'null') {
      return 'NULL';
    }
    
    // その他は文字列として扱う
    return trimmed;
  }

  private camelToSnakeCase(str: string): string {
    return str.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
  }

  private parseWhereFunction(whereStr: string, tableInfo: any, schemaInfo: SchemaInfo, quote: string): string {
    const tableName = tableInfo?.tableName || 'table';
    
    // eq(work.isPublic, true) のようなパターンを解析
    const eqMatch = whereStr.match(/eq\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\s*\)/);
    if (eqMatch) {
      const tableRef = eqMatch[1];
      const fieldName = eqMatch[2];
      const value = eqMatch[3].trim();
      
      // スキーマからカラム名を取得
      const actualColumnName = this.getActualColumnName(tableRef, fieldName, schemaInfo);
      const actualTableName = this.getActualTableName(tableRef, schemaInfo);
      
      return `${quote}${actualTableName}${quote}.${quote}${actualColumnName}${quote} = ${value}`;
    }

    // ne(field, value) パターン
    const neMatch = whereStr.match(/ne\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\s*\)/);
    if (neMatch) {
      const tableRef = neMatch[1];
      const fieldName = neMatch[2];
      const value = neMatch[3].trim();
      
      const actualColumnName = this.getActualColumnName(tableRef, fieldName, schemaInfo);
      const actualTableName = this.getActualTableName(tableRef, schemaInfo);
      
      return `${quote}${actualTableName}${quote}.${quote}${actualColumnName}${quote} <> ${value}`;
    }

    // gt, gte, lt, lte パターン
    const comparisonMatch = whereStr.match(/(gt|gte|lt|lte)\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\s*\)/);
    if (comparisonMatch) {
      const operator = comparisonMatch[1];
      const tableRef = comparisonMatch[2];
      const fieldName = comparisonMatch[3];
      const value = comparisonMatch[4].trim();
      
      const actualColumnName = this.getActualColumnName(tableRef, fieldName, schemaInfo);
      const actualTableName = this.getActualTableName(tableRef, schemaInfo);
      
      const sqlOperator = this.getSqlOperator(operator);
      return `${quote}${actualTableName}${quote}.${quote}${actualColumnName}${quote} ${sqlOperator} ${value}`;
    }

    // like パターン
    const likeMatch = whereStr.match(/like\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\s*\)/);
    if (likeMatch) {
      const tableRef = likeMatch[1];
      const fieldName = likeMatch[2];
      const value = likeMatch[3].trim();
      
      const actualColumnName = this.getActualColumnName(tableRef, fieldName, schemaInfo);
      const actualTableName = this.getActualTableName(tableRef, schemaInfo);
      
      return `${quote}${actualTableName}${quote}.${quote}${actualColumnName}${quote} LIKE ${value}`;
    }

    // isNull パターン
    const isNullMatch = whereStr.match(/isNull\s*\(\s*(\w+)\.(\w+)\s*\)/);
    if (isNullMatch) {
      const tableRef = isNullMatch[1];
      const fieldName = isNullMatch[2];
      
      const actualColumnName = this.getActualColumnName(tableRef, fieldName, schemaInfo);
      const actualTableName = this.getActualTableName(tableRef, schemaInfo);
      
      return `${quote}${actualTableName}${quote}.${quote}${actualColumnName}${quote} IS NULL`;
    }

    // isNotNull パターン
    const isNotNullMatch = whereStr.match(/isNotNull\s*\(\s*(\w+)\.(\w+)\s*\)/);
    if (isNotNullMatch) {
      const tableRef = isNotNullMatch[1];
      const fieldName = isNotNullMatch[2];
      
      const actualColumnName = this.getActualColumnName(tableRef, fieldName, schemaInfo);
      const actualTableName = this.getActualTableName(tableRef, schemaInfo);
      
      return `${quote}${actualTableName}${quote}.${quote}${actualColumnName}${quote} IS NOT NULL`;
    }

    // and(...) パターン
    const andMatch = whereStr.match(/and\s*\(\s*(.+)\s*\)/);
    if (andMatch) {
      const conditions = this.parseLogicalConditions(andMatch[1], schemaInfo, quote);
      return `(${conditions.join(' AND ')})`;
    }

    // or(...) パターン
    const orMatch = whereStr.match(/or\s*\(\s*(.+)\s*\)/);
    if (orMatch) {
      const conditions = this.parseLogicalConditions(orMatch[1], schemaInfo, quote);
      return `(${conditions.join(' OR ')})`;
    }

    // フォールバック
    return whereStr;
  }

  private parseWhereObject(whereObj: any, tableInfo: any, schemaInfo: SchemaInfo, quote: string): string {
    // 直接的なオブジェクト形式の条件を処理
    const conditions: string[] = [];
    const tableName = tableInfo?.tableName || 'table';
    
    for (const [field, value] of Object.entries(whereObj)) {
      const actualColumnName = tableInfo?.columns?.get?.(field) || field;
      conditions.push(`${quote}${tableName}${quote}.${quote}${actualColumnName}${quote} = ${JSON.stringify(value)}`);
    }
    
    return conditions.join(' AND ');
  }

  private getActualColumnName(tableRef: string, fieldName: string, schemaInfo: SchemaInfo): string {
    const tableInfo = schemaInfo.tables.get(tableRef);
    if (tableInfo && tableInfo.columns.has(fieldName)) {
      return tableInfo.columns.get(fieldName)!;
    }
    
    // camelCase -> snake_case 変換
    return fieldName.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
  }

  private getActualTableName(tableRef: string, schemaInfo: SchemaInfo): string {
    const tableInfo = schemaInfo.tables.get(tableRef);
    if (tableInfo?.tableName) {
      return tableInfo.tableName;
    }
    
    // camelCase -> snake_case 変換
    return tableRef.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
  }

  private getSqlOperator(drizzleOp: string): string {
    switch (drizzleOp) {
      case 'gt': return '>';
      case 'gte': return '>=';
      case 'lt': return '<';
      case 'lte': return '<=';
      default: return '=';
    }
  }

  private parseLogicalConditions(conditionsStr: string, schemaInfo: SchemaInfo, quote: string): string[] {
    // 簡単な実装：カンマで分割して各条件を解析
    const conditions: string[] = [];
    const parts = this.splitLogicalConditions(conditionsStr);
    
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) {
        const parsed = this.parseWhereFunction(trimmed, null, schemaInfo, quote);
        conditions.push(parsed);
      }
    }
    
    return conditions.length > 0 ? conditions : ['true'];
  }

  private splitLogicalConditions(str: string): string[] {
    // 括弧のネストを考慮してカンマで分割
    const parts: string[] = [];
    let current = '';
    let depth = 0;
    
    for (let i = 0; i < str.length; i++) {
      const char = str[i];
      
      if (char === '(') {
        depth++;
        current += char;
      } else if (char === ')') {
        depth--;
        current += char;
      } else if (char === ',' && depth === 0) {
        if (current.trim()) {
          parts.push(current.trim());
        }
        current = '';
      } else {
        current += char;
      }
    }
    
    if (current.trim()) {
      parts.push(current.trim());
    }
    
    return parts;
  }

  private buildJoinsClause(withOptions: any, tableInfo: any, schemaInfo: SchemaInfo, quote: string): string {
    // with オプションからJOINクエリを構築
    return '';
  }

  private buildOrderByClause(orderBy: any, tableInfo: any, quote: string): string {
    // orderBy オプションからORDER BY句を構築
    return 'column ASC';
  }

  private getQuoteChar(dialect: 'postgresql' | 'mysql' | 'sqlite'): string {
    switch (dialect) {
      case 'mysql':
        return '`';
      case 'postgresql':
      case 'sqlite':
      default:
        return '"';
    }
  }

  private async getSchemaInfo(currentFilePath: string): Promise<SchemaInfo> {
    const cacheKey = currentFilePath || 'default';
    
    if (this.schemaCache.has(cacheKey)) {
      return this.schemaCache.get(cacheKey)!;
    }

    const schemaInfo = await this.schemaParser.getSchemaInfo(currentFilePath);
    this.schemaCache.set(cacheKey, schemaInfo);
    return schemaInfo;
  }
}