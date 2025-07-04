import * as vscode from 'vscode';
import { DrizzleSchemaParser, SchemaInfo, TableInfo } from './schemaParser';
import { IDrizzleAnalyzer, SqlPreview } from './analyzerInterface';

export class DrizzleSqlAnalyzer implements IDrizzleAnalyzer {
  private schemaParser: DrizzleSchemaParser;
  private schemaCache: Map<string, SchemaInfo> = new Map();

  constructor() {
    this.schemaParser = new DrizzleSchemaParser();
  }

  async analyze(text: string, documentUri?: vscode.Uri): Promise<SqlPreview[]> {
    const previews: SqlPreview[] = [];
    const lines = text.split('\n');

    // スキーマ情報を取得
    const schemaInfo = await this.getSchemaInfo(documentUri?.fsPath || '');

    // 複数行にまたがるクエリを適切に処理するため、処理済みの行を追跡
    const processedLines = new Set<number>();

    lines.forEach((line, lineIndex) => {
      // すでに処理済みの行はスキップ
      if (processedLines.has(lineIndex)) {
        return;
      }

      // Drizzleクエリの開始を検出
      if (this.isQueryStart(line)) {
        const sql = this.generateSqlPreview(line, lines, lineIndex, schemaInfo);
        if (sql && sql !== '/* ... */') {
          previews.push({
            line: lineIndex,
            sql: sql,
            position: new vscode.Position(lineIndex, 0)
          });
          
          // このクエリに含まれる行をマーク
          const queryLines = this.extractFullQuery(lines, lineIndex);
          queryLines.forEach((_, idx) => {
            processedLines.add(lineIndex + idx);
          });
        }
      }
    });

    return previews;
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

  private isQueryStart(line: string): boolean {
    // クエリの開始を検出
    const trimmed = line.trim();
    
    // 1. 直接のDB呼び出し: db.select(), await db.insert(), etc.
    if (/^\s*await\s+db\.(select|insert|update|delete|query)/.test(trimmed) ||
        /^\s*db\.(select|insert|update|delete|query)/.test(trimmed)) {
      return true;
    }
    
    // 2. 変数宣言付き: const users = await db.select()
    if (/^\s*(const|let|var)\s+\w+\s*=\s*await\s+db\.(select|insert|update|delete|query)/.test(trimmed)) {
      return true;
    }
    
    // 3. 複数行開始: const result = await db (次の行で.select()等が続く)
    if (/^\s*(const|let|var)\s+\w+\s*=\s*await\s+db\s*$/.test(trimmed)) {
      return true;
    }
    
    return false;
  }

  private generateSqlPreview(line: string, lines: string[], startIndex: number, schemaInfo: SchemaInfo): string | null {
    // クエリ全体を取得（複数行にまたがる場合を考慮）
    const queryLines = this.extractFullQuery(lines, startIndex);
    const fullQuery = queryLines.join(' ');

    // Drizzle Query API の場合
    if (fullQuery.includes('db.query.')) {
      return this.convertDrizzleQueryToSql(fullQuery, schemaInfo);
    }

    // 従来のDrizzle ORMクエリビルダーの場合
    return this.convertToSql(fullQuery, schemaInfo);
  }

  private extractFullQuery(lines: string[], startIndex: number): string[] {
    const result: string[] = [lines[startIndex]];
    let openParens = (lines[startIndex].match(/\(/g) || []).length;
    let closeParens = (lines[startIndex].match(/\)/g) || []).length;
    let openBraces = (lines[startIndex].match(/\{/g) || []).length;
    let closeBraces = (lines[startIndex].match(/\}/g) || []).length;
    let i = startIndex + 1;

    // セミコロンで終わる行を見つけるか、括弧のバランスが取れるまで続ける
    while (i < lines.length) {
      const line = lines[i];
      result.push(line);
      
      openParens += (line.match(/\(/g) || []).length;
      closeParens += (line.match(/\)/g) || []).length;
      openBraces += (line.match(/\{/g) || []).length;
      closeBraces += (line.match(/\}/g) || []).length;
      
      // セミコロンで終わってバランスが取れていたら終了
      if (line.trim().endsWith(';') && openParens === closeParens && openBraces === closeBraces) {
        break;
      }
      
      i++;
    }

    return result;
  }

  private convertToSql(query: string, schemaInfo: SchemaInfo): string {
    let sql = '';
    let tableName = '';

    // Extract table object name from .from()
    const fromMatch = query.match(/\.from\s*\(\s*(\w+)\s*\)/);
    let tableObjectName = '';
    if (fromMatch) {
      tableObjectName = fromMatch[1];
      // スキーマ情報から実際のテーブル名を取得
      tableName = this.schemaParser.getTableName(tableObjectName, schemaInfo);
    }

    // Get quote character based on dialect
    const quote = this.getQuoteChar(schemaInfo.dialect);

    // Handle SELECT queries
    if (query.includes('db.select()') || query.match(/db\.select\s*\(\s*\)/)) {
      // Drizzle default: select all columns with table prefix
      sql = `SELECT ${quote}${tableName}${quote}.* FROM ${quote}${tableName}${quote}`;
    } else if (query.includes('db.selectDistinct()') || query.match(/db\.selectDistinct\s*\(\s*\)/)) {
      sql = `SELECT DISTINCT ${quote}${tableName}${quote}.* FROM ${quote}${tableName}${quote}`;
    } else if (query.match(/db\.select\s*\(\s*\{([^}]+)\}\s*\)/)) {
      // Handle specific field selection
      const fieldsMatch = query.match(/db\.select\s*\(\s*\{([^}]+)\}\s*\)/);
      if (fieldsMatch) {
        const fields = this.extractSelectFields(fieldsMatch[1], tableObjectName, tableName, schemaInfo);
        sql = `SELECT ${fields} FROM ${quote}${tableName}${quote}`;
      }
    }
    
    // Handle INSERT queries
    if (query.includes('db.insert(')) {
      const tableMatch = query.match(/db\.insert\s*\(\s*(\w+)\s*\)/);
      if (tableMatch) {
        tableObjectName = tableMatch[1];
        tableName = this.schemaParser.getTableName(tableObjectName, schemaInfo);
        sql = `INSERT INTO ${quote}${tableName}${quote} (...) VALUES (...)`;
      }
    }
    
    // Handle UPDATE queries
    if (query.includes('db.update(')) {
      const tableMatch = query.match(/db\.update\s*\(\s*(\w+)\s*\)/);
      if (tableMatch) {
        tableObjectName = tableMatch[1];
        tableName = this.schemaParser.getTableName(tableObjectName, schemaInfo);
        sql = `UPDATE ${quote}${tableName}${quote} SET ...`;
      }
    }
    
    // Handle DELETE queries
    if (query.includes('db.delete(')) {
      const tableMatch = query.match(/db\.delete\s*\(\s*(\w+)\s*\)/);
      if (tableMatch) {
        tableObjectName = tableMatch[1];
        tableName = this.schemaParser.getTableName(tableObjectName, schemaInfo);
      } else {
        // Fallback for db.delete() without table parameter
        if (!tableName) {
          tableName = 'unknown_table';
        }
      }
      sql = `DELETE FROM ${quote}${tableName}${quote}`;
    }

    // Handle WHERE clause
    const whereMatch = this.extractMethodContent(query, 'where');
    if (whereMatch) {
      const whereContent = whereMatch.trim();
      const whereClause = this.extractWhereClause(whereContent, tableObjectName, schemaInfo);
      sql += ` WHERE ${whereClause}`;
    }

    // Handle JOINs
    const innerJoinMatch = this.extractMethodContent(query, 'innerJoin');
    if (innerJoinMatch) {
      const joinDetails = this.extractJoinDetails(innerJoinMatch, schemaInfo);
      sql += ` INNER JOIN ${quote}${joinDetails.table}${quote} ON ${joinDetails.condition}`;
    }

    const leftJoinMatch = this.extractMethodContent(query, 'leftJoin');
    if (leftJoinMatch) {
      const joinDetails = this.extractJoinDetails(leftJoinMatch, schemaInfo);
      sql += ` LEFT JOIN ${quote}${joinDetails.table}${quote} ON ${joinDetails.condition}`;
    }

    // Handle ORDER BY
    const orderByMatch = this.extractMethodContent(query, 'orderBy');
    if (orderByMatch) {
      const orderByClause = this.extractOrderBy(orderByMatch, tableObjectName, tableName, schemaInfo);
      sql += ` ORDER BY ${orderByClause}`;
    }

    // Handle LIMIT
    const limitMatch = query.match(/\.limit\s*\(\s*(\d+)\s*\)/);
    if (limitMatch) {
      sql += ` LIMIT ${limitMatch[1]}`;
    }

    // Handle OFFSET
    const offsetMatch = query.match(/\.offset\s*\(\s*(\d+)\s*\)/);
    if (offsetMatch) {
      sql += ` OFFSET ${offsetMatch[1]}`;
    }

    return sql ? `/* ${sql} */` : '/* ... */';
  }

  private convertDrizzleQueryToSql(query: string, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    
    // デバッグ: クエリ内容をログ出力
    console.log('Converting Drizzle Query:', query);
    console.log('Schema dialect:', schemaInfo.dialect);
    console.log('Available tables:', Array.from(schemaInfo.tables.keys()));
    
    // より柔軟なパターンマッチング
    const queryMatch = query.match(/db\.query\.(\w+)\.(findMany|findFirst|findUnique|create|createMany|update|delete|deleteMany|count|aggregate)\s*\(\s*(\{[^]*?\})?\s*\)/);
    
    if (!queryMatch) {
      console.log('No query match found for:', query);
      // Fallback: 基本的なdb.queryパターンを試す
      const simpleMatch = query.match(/db\.query\.(\w+)\.(findMany|findFirst|findUnique|create|createMany|update|delete|deleteMany|count|aggregate)/);
      if (simpleMatch) {
        const tableObjectName = simpleMatch[1];
        const queryType = simpleMatch[2];
        const tableInfo = schemaInfo.tables.get(tableObjectName);
        const tableName = tableInfo ? tableInfo.tableName : tableObjectName;
        console.log('Using simple fallback for:', tableObjectName, queryType);
        
        if (queryType === 'findMany' || queryType === 'findFirst' || queryType === 'findUnique') {
          let sql = `SELECT ${quote}${tableName}${quote}.* FROM ${quote}${tableName}${quote}`;
          if (queryType === 'findFirst' || queryType === 'findUnique') {
            sql += ' LIMIT 1';
          }
          return `/* ${sql} */`;
        }
      }
      return '/* No match found */';
    }
    
    const tableObjectName = queryMatch[1];
    const queryType = queryMatch[2];
    const options = queryMatch[3] || '{}';
    
    console.log('Query match details:');
    console.log('- Table object name:', tableObjectName);
    console.log('- Query type:', queryType);  
    console.log('- Options:', options);
    
    const tableInfo = schemaInfo.tables.get(tableObjectName);
    if (!tableInfo) {
      return `/* SELECT * FROM ${quote}${tableObjectName}${quote} */`;
    }
    
    const tableName = tableInfo.tableName;
    
    // メソッドに応じてSQL生成を分岐
    switch (queryType) {
      case 'findMany':
      case 'findFirst':
      case 'findUnique':
        return this.generateSelectSql(tableName, tableObjectName, queryType, options, tableInfo, schemaInfo);
      
      case 'create':
        return this.generateInsertSql(tableName, options, tableInfo, schemaInfo);
      
      case 'createMany':
        return this.generateInsertManySql(tableName, options, tableInfo, schemaInfo);
      
      case 'update':
        return this.generateUpdateSql(tableName, tableObjectName, options, tableInfo, schemaInfo);
      
      case 'delete':
      case 'deleteMany':
        return this.generateDeleteSql(tableName, tableObjectName, queryType, options, tableInfo, schemaInfo);
      
      case 'count':
        return this.generateCountSql(tableName, tableObjectName, options, tableInfo, schemaInfo);
      
      case 'aggregate':
        return this.generateAggregateSql(tableName, tableObjectName, options, tableInfo, schemaInfo);
      
      default:
        return '/* Unsupported query type */';
    }
  }

  private generateSelectSql(tableName: string, tableObjectName: string, queryType: string, options: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    let sql = `SELECT ${quote}${tableName}${quote}.*`;
    const joins: string[] = [];
    
    // WITH オプションを解析 (ネストした括弧に対応)
    const withContent = this.extractNestedObject(options, 'with');
    if (withContent) {
      const relations = this.parseWithRelations(withContent, tableInfo, schemaInfo);
      
      for (const relation of relations) {
        if (relation.type === 'many') {
          joins.push(`LEFT JOIN ${quote}${relation.tableName}${quote} ON ${relation.joinCondition}`);
          sql += `, ${quote}${relation.tableName}${quote}.*`;
        } else if (relation.type === 'one') {
          joins.push(`INNER JOIN ${quote}${relation.tableName}${quote} ON ${relation.joinCondition}`);
          sql += `, ${quote}${relation.tableName}${quote}.*`;
        }
      }
    }
    
    // COLUMNS オプションを解析 (ネストした括弧に対応)
    const columnsMatch = this.extractNestedObject(options, 'columns');
    if (columnsMatch) {
      const columns = this.parseSelectColumns(columnsMatch, tableInfo, schemaInfo);
      sql = `SELECT ${columns}`;
    }
    
    sql += ` FROM ${quote}${tableName}${quote}`;
    
    if (joins.length > 0) {
      sql += ' ' + joins.join(' ');
    }
    
    // WHERE条件を解析
    const whereMatch = options.match(/where\s*:\s*([^,}]+)/);
    if (whereMatch) {
      const whereCondition = this.extractWhereClause(whereMatch[1].trim(), tableObjectName, schemaInfo);
      sql += ` WHERE ${whereCondition}`;
    }
    
    // ORDER BY を解析
    const orderByMatch = options.match(/orderBy\s*:\s*([^,}]+)/);
    if (orderByMatch) {
      const orderByClause = this.parseQueryOrderBy(orderByMatch[1].trim(), tableObjectName, schemaInfo);
      sql += ` ORDER BY ${orderByClause}`;
    }
    
    // LIMIT を解析
    const limitMatch = options.match(/limit\s*:\s*(\d+)/);
    if (limitMatch) {
      sql += ` LIMIT ${limitMatch[1]}`;
    }
    
    // OFFSET を解析
    const offsetMatch = options.match(/offset\s*:\s*(\d+)/);
    if (offsetMatch) {
      sql += ` OFFSET ${offsetMatch[1]}`;
    }
    
    // LIMIT for findFirst/findUnique
    if ((queryType === 'findFirst' || queryType === 'findUnique') && !limitMatch) {
      sql += ' LIMIT 1';
    }
    
    return `/* ${sql} */`;
  }

  private generateInsertSql(tableName: string, options: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    
    // data オプションを解析
    const dataMatch = options.match(/data\s*:\s*\{([^}]+)\}/);
    if (dataMatch) {
      const fields = this.parseInsertData(dataMatch[1], tableInfo, schemaInfo);
      return `/* INSERT INTO ${quote}${tableName}${quote} (${fields.columns}) VALUES (${fields.values}) */`;
    }
    
    return `/* INSERT INTO ${quote}${tableName}${quote} (...) VALUES (...) */`;
  }

  private generateInsertManySql(tableName: string, options: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    
    // data オプションを解析
    const dataMatch = options.match(/data\s*:\s*\[/);
    if (dataMatch) {
      return `/* INSERT INTO ${quote}${tableName}${quote} (...) VALUES (...), (...), ... */`;
    }
    
    return `/* INSERT INTO ${quote}${tableName}${quote} (...) VALUES (...) */`;
  }

  private generateUpdateSql(tableName: string, tableObjectName: string, options: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    let sql = `UPDATE ${quote}${tableName}${quote} SET`;
    
    // data オプションを解析
    const dataMatch = options.match(/data\s*:\s*\{([^}]+)\}/);
    if (dataMatch) {
      const setClause = this.parseUpdateData(dataMatch[1], tableInfo, schemaInfo);
      sql += ` ${setClause}`;
    } else {
      sql += ' ...';
    }
    
    // WHERE条件を解析
    const whereMatch = options.match(/where\s*:\s*([^,}]+)/);
    if (whereMatch) {
      const whereCondition = this.extractWhereClause(whereMatch[1].trim(), tableObjectName, schemaInfo);
      sql += ` WHERE ${whereCondition}`;
    }
    
    return `/* ${sql} */`;
  }

  private generateDeleteSql(tableName: string, tableObjectName: string, queryType: string, options: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    let sql = `DELETE FROM ${quote}${tableName}${quote}`;
    
    // WHERE条件を解析
    const whereMatch = options.match(/where\s*:\s*([^,}]+)/);
    if (whereMatch) {
      const whereCondition = this.extractWhereClause(whereMatch[1].trim(), tableObjectName, schemaInfo);
      sql += ` WHERE ${whereCondition}`;
    }
    
    // delete (not deleteMany) で WHERE がない場合は警告
    if (queryType === 'delete' && !whereMatch) {
      sql += ' /* WARNING: DELETE without WHERE clause */';
    }
    
    return `/* ${sql} */`;
  }

  private generateCountSql(tableName: string, tableObjectName: string, options: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    let sql = `SELECT COUNT(*) FROM ${quote}${tableName}${quote}`;
    
    // WHERE条件を解析
    const whereMatch = options.match(/where\s*:\s*([^,}]+)/);
    if (whereMatch) {
      const whereCondition = this.extractWhereClause(whereMatch[1].trim(), tableObjectName, schemaInfo);
      sql += ` WHERE ${whereCondition}`;
    }
    
    return `/* ${sql} */`;
  }

  private generateAggregateSql(tableName: string, tableObjectName: string, options: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    
    // aggregateオプションを解析
    const aggregateMatch = options.match(/aggregate\s*:\s*\{([^}]+)\}/);
    if (aggregateMatch) {
      const aggregations = this.parseAggregations(aggregateMatch[1], tableInfo, schemaInfo);
      let sql = `SELECT ${aggregations}`;
      
      sql += ` FROM ${quote}${tableName}${quote}`;
      
      // WHERE条件を解析
      const whereMatch = options.match(/where\s*:\s*([^,}]+)/);
      if (whereMatch) {
        const whereCondition = this.extractWhereClause(whereMatch[1].trim(), tableObjectName, schemaInfo);
        sql += ` WHERE ${whereCondition}`;
      }
      
      // GROUP BY を解析
      const groupByMatch = options.match(/groupBy\s*:\s*\[([^\]]+)\]/);
      if (groupByMatch) {
        const groupByColumns = this.parseGroupByColumns(groupByMatch[1], tableInfo, schemaInfo);
        sql += ` GROUP BY ${groupByColumns}`;
      }
      
      return `/* ${sql} */`;
    }
    
    return `/* SELECT COUNT(*), SUM(...), AVG(...) FROM ${quote}${tableName}${quote} */`;
  }

  private parseWithRelations(withContent: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): Array<{type: 'one' | 'many', tableName: string, joinCondition: string}> {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    const relations: Array<{type: 'one' | 'many', tableName: string, joinCondition: string}> = [];
    
    // "posts: true, author: true" のような形式を解析
    const relationItems = withContent.split(',');
    
    for (const item of relationItems) {
      const relationMatch = item.trim().match(/(\w+)\s*:\s*true/);
      if (relationMatch) {
        const relationKey = relationMatch[1];
        const relationInfo = tableInfo.relations.get(relationKey);
        
        if (relationInfo) {
          const targetTableInfo = schemaInfo.tables.get(relationInfo.targetTable);
          if (targetTableInfo) {
            let joinCondition = '';
            
            if (relationInfo.type === 'many') {
              // For many relations: posts table has authorId that references users.id
              // Assuming standard foreign key naming
              const foreignKeyColumn = this.schemaParser.getColumnName(relationInfo.targetTable, `${tableInfo.objectName}Id`, schemaInfo);
              const primaryKeyColumn = this.schemaParser.getColumnName(tableInfo.objectName, 'id', schemaInfo);
              joinCondition = `${quote}${tableInfo.tableName}${quote}.${quote}${primaryKeyColumn}${quote} = ${quote}${targetTableInfo.tableName}${quote}.${quote}${foreignKeyColumn}${quote}`;
            } else if (relationInfo.type === 'one' && relationInfo.fields && relationInfo.references) {
              // For one relations: use explicit fields and references
              const field = relationInfo.fields[0];
              const reference = relationInfo.references[0];
              const fieldColumn = this.schemaParser.getColumnName(tableInfo.objectName, field, schemaInfo);
              const refColumn = this.schemaParser.getColumnName(relationInfo.targetTable, reference, schemaInfo);
              joinCondition = `${quote}${tableInfo.tableName}${quote}.${quote}${fieldColumn}${quote} = ${quote}${targetTableInfo.tableName}${quote}.${quote}${refColumn}${quote}`;
            }
            
            relations.push({
              type: relationInfo.type,
              tableName: targetTableInfo.tableName,
              joinCondition
            });
          }
        }
      }
    }
    
    return relations;
  }

  private parseSelectColumns(columnsContent: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    const columns: string[] = [];
    
    // Handle nested braces and multiple lines
    const cleanContent = columnsContent.replace(/\s+/g, ' ').trim();
    
    // Split by comma, but handle nested objects
    const parts = this.splitColumnsContent(cleanContent);
    
    for (const part of parts) {
      const trimmed = part.trim();
      
      // Handle "fieldName: true" pattern
      const fieldTrueMatch = trimmed.match(/(\w+)\s*:\s*true/);
      if (fieldTrueMatch) {
        const fieldName = fieldTrueMatch[1];
        const actualColumnName = this.schemaParser.getColumnName(tableInfo.objectName, fieldName, schemaInfo);
        columns.push(`${quote}${tableInfo.tableName}${quote}.${quote}${actualColumnName}${quote}`);
        continue;
      }
      
      // Handle "fieldName: false" pattern (exclude column)
      const fieldFalseMatch = trimmed.match(/(\w+)\s*:\s*false/);
      if (fieldFalseMatch) {
        // Skip this column (exclusion)
        continue;
      }
      
      // Handle simple field name
      const simpleFieldMatch = trimmed.match(/^(\w+)$/);
      if (simpleFieldMatch) {
        const fieldName = simpleFieldMatch[1];
        const actualColumnName = this.schemaParser.getColumnName(tableInfo.objectName, fieldName, schemaInfo);
        columns.push(`${quote}${tableInfo.tableName}${quote}.${quote}${actualColumnName}${quote}`);
        continue;
      }
    }
    
    return columns.length > 0 ? columns.join(', ') : `${quote}${tableInfo.tableName}${quote}.*`;
  }

  private splitColumnsContent(content: string): string[] {
    const parts: string[] = [];
    let current = '';
    let depth = 0;
    
    for (let i = 0; i < content.length; i++) {
      const char = content[i];
      
      if (char === '{') {
        depth++;
        current += char;
      } else if (char === '}') {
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

  private extractNestedObject(content: string, key: string): string | null {
    // Find the key followed by : and then extract the nested object
    const keyPattern = new RegExp(`${key}\\s*:\\s*\\{`, 'g');
    const match = keyPattern.exec(content);
    
    if (!match) {
      return null;
    }
    
    const startIndex = match.index + match[0].length - 1; // Position of opening brace
    let braceCount = 1;
    let endIndex = startIndex + 1;
    
    // Find matching closing brace
    while (endIndex < content.length && braceCount > 0) {
      if (content[endIndex] === '{') {
        braceCount++;
      } else if (content[endIndex] === '}') {
        braceCount--;
      }
      endIndex++;
    }
    
    if (braceCount === 0) {
      // Extract content between braces (excluding the braces themselves)
      return content.substring(startIndex + 1, endIndex - 1);
    }
    
    return null;
  }

  private parseInsertData(dataContent: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): {columns: string, values: string} {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    const fields = dataContent.split(',');
    const columns: string[] = [];
    const values: string[] = [];
    
    for (const field of fields) {
      const trimmed = field.trim();
      const colonIndex = trimmed.indexOf(':');
      if (colonIndex > 0) {
        const fieldName = trimmed.substring(0, colonIndex).trim();
        const value = trimmed.substring(colonIndex + 1).trim();
        const actualColumnName = this.schemaParser.getColumnName(tableInfo.objectName, fieldName, schemaInfo);
        columns.push(`${quote}${actualColumnName}${quote}`);
        values.push(value);
      }
    }
    
    return {
      columns: columns.join(', '),
      values: values.join(', ')
    };
  }

  private parseUpdateData(dataContent: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    const fields = dataContent.split(',');
    const setClauses: string[] = [];
    
    for (const field of fields) {
      const trimmed = field.trim();
      const colonIndex = trimmed.indexOf(':');
      if (colonIndex > 0) {
        const fieldName = trimmed.substring(0, colonIndex).trim();
        const value = trimmed.substring(colonIndex + 1).trim();
        const actualColumnName = this.schemaParser.getColumnName(tableInfo.objectName, fieldName, schemaInfo);
        setClauses.push(`${quote}${actualColumnName}${quote} = ${value}`);
      }
    }
    
    return setClauses.join(', ') || '...';
  }

  private parseQueryOrderBy(orderByContent: string, tableObjectName: string, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    
    // Handle array format: [users.name, desc(users.createdAt)]
    if (orderByContent.startsWith('[')) {
      const items = orderByContent.slice(1, -1).split(',');
      const orderClauses: string[] = [];
      
      for (const item of items) {
        const trimmed = item.trim();
        
        // Handle desc(table.column)
        const descMatch = trimmed.match(/desc\s*\(\s*(\w+)\.(\w+)\s*\)/);
        if (descMatch) {
          const tableObj = descMatch[1];
          const field = descMatch[2];
          const tableName = this.schemaParser.getTableName(tableObj, schemaInfo);
          const columnName = this.schemaParser.getColumnName(tableObj, field, schemaInfo);
          orderClauses.push(`${quote}${tableName}${quote}.${quote}${columnName}${quote} DESC`);
          continue;
        }
        
        // Handle asc(table.column)
        const ascMatch = trimmed.match(/asc\s*\(\s*(\w+)\.(\w+)\s*\)/);
        if (ascMatch) {
          const tableObj = ascMatch[1];
          const field = ascMatch[2];
          const tableName = this.schemaParser.getTableName(tableObj, schemaInfo);
          const columnName = this.schemaParser.getColumnName(tableObj, field, schemaInfo);
          orderClauses.push(`${quote}${tableName}${quote}.${quote}${columnName}${quote} ASC`);
          continue;
        }
        
        // Handle simple table.column
        const simpleMatch = trimmed.match(/(\w+)\.(\w+)/);
        if (simpleMatch) {
          const tableObj = simpleMatch[1];
          const field = simpleMatch[2];
          const tableName = this.schemaParser.getTableName(tableObj, schemaInfo);
          const columnName = this.schemaParser.getColumnName(tableObj, field, schemaInfo);
          orderClauses.push(`${quote}${tableName}${quote}.${quote}${columnName}${quote}`);
        }
      }
      
      return orderClauses.join(', ') || 'id';
    }
    
    // Handle single field
    return this.extractOrderBy(orderByContent, tableObjectName, '', schemaInfo);
  }

  private parseAggregations(aggregateContent: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    const aggregations: string[] = [];
    
    // Simple parsing for common aggregations
    if (aggregateContent.includes('_count:')) {
      aggregations.push('COUNT(*)');
    }
    if (aggregateContent.includes('_sum:')) {
      aggregations.push('SUM(...)');
    }
    if (aggregateContent.includes('_avg:')) {
      aggregations.push('AVG(...)');
    }
    if (aggregateContent.includes('_min:')) {
      aggregations.push('MIN(...)');
    }
    if (aggregateContent.includes('_max:')) {
      aggregations.push('MAX(...)');
    }
    
    return aggregations.length > 0 ? aggregations.join(', ') : 'COUNT(*)';
  }

  private parseGroupByColumns(groupByContent: string, tableInfo: TableInfo, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    const columns = groupByContent.split(',').map(col => {
      const trimmed = col.trim();
      const dotIndex = trimmed.lastIndexOf('.');
      if (dotIndex > 0) {
        const tableObj = trimmed.substring(0, dotIndex);
        const field = trimmed.substring(dotIndex + 1);
        const tableName = this.schemaParser.getTableName(tableObj, schemaInfo);
        const columnName = this.schemaParser.getColumnName(tableObj, field, schemaInfo);
        return `${quote}${tableName}${quote}.${quote}${columnName}${quote}`;
      }
      return trimmed;
    });
    return columns.join(', ');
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

  private extractSelectFields(fieldsContent: string, tableObjectName: string, tableName: string, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    const fields = fieldsContent.split(',').map(field => {
      const fieldName = field.trim().split(':')[0].trim();
      // スキーマ情報から実際のカラム名を取得
      const actualColumnName = this.schemaParser.getColumnName(tableObjectName, fieldName, schemaInfo);
      return `${quote}${tableName}${quote}.${quote}${actualColumnName}${quote}`;
    });
    return fields.join(', ');
  }

  private extractJoinDetails(joinContent: string, schemaInfo: SchemaInfo): { table: string; condition: string } {
    // Extract table object name
    const tableMatch = joinContent.match(/^\s*(\w+)\s*,/);
    const tableObjectName = tableMatch ? tableMatch[1] : 'unknown';
    const actualTableName = this.schemaParser.getTableName(tableObjectName, schemaInfo);
    
    // Extract condition
    const conditionMatch = joinContent.match(/,\s*(.+)$/);
    const condition = conditionMatch ? this.extractJoinCondition(conditionMatch[1], schemaInfo) : 'true';
    
    return { table: actualTableName, condition };
  }

  private extractJoinCondition(condition: string, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    // Handle eq() in join conditions
    const eqMatch = condition.match(/eq\s*\(\s*(\w+)\.(\w+)\s*,\s*(\w+)\.(\w+)\s*\)/);
    if (eqMatch) {
      const table1Object = eqMatch[1];
      const field1 = eqMatch[2];
      const table2Object = eqMatch[3];
      const field2 = eqMatch[4];
      
      const table1Name = this.schemaParser.getTableName(table1Object, schemaInfo);
      const column1Name = this.schemaParser.getColumnName(table1Object, field1, schemaInfo);
      const table2Name = this.schemaParser.getTableName(table2Object, schemaInfo);
      const column2Name = this.schemaParser.getColumnName(table2Object, field2, schemaInfo);
      
      return `${quote}${table1Name}${quote}.${quote}${column1Name}${quote} = ${quote}${table2Name}${quote}.${quote}${column2Name}${quote}`;
    }
    return 'true';
  }

  private extractOrderBy(orderByContent: string, defaultTableObject: string, defaultTable: string, schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    // Handle desc() and asc()
    const descMatch = orderByContent.match(/desc\s*\(\s*(\w+)\.(\w+)\s*\)/);
    if (descMatch) {
      const tableObject = descMatch[1];
      const field = descMatch[2];
      const tableName = this.schemaParser.getTableName(tableObject, schemaInfo);
      const columnName = this.schemaParser.getColumnName(tableObject, field, schemaInfo);
      return `${quote}${tableName}${quote}.${quote}${columnName}${quote} DESC`;
    }

    const ascMatch = orderByContent.match(/asc\s*\(\s*(\w+)\.(\w+)\s*\)/);
    if (ascMatch) {
      const tableObject = ascMatch[1];
      const field = ascMatch[2];
      const tableName = this.schemaParser.getTableName(tableObject, schemaInfo);
      const columnName = this.schemaParser.getColumnName(tableObject, field, schemaInfo);
      return `${quote}${tableName}${quote}.${quote}${columnName}${quote} ASC`;
    }

    // Simple column reference
    const simpleMatch = orderByContent.match(/(\w+)\.(\w+)/);
    if (simpleMatch) {
      const tableObject = simpleMatch[1];
      const field = simpleMatch[2];
      const tableName = this.schemaParser.getTableName(tableObject, schemaInfo);
      const columnName = this.schemaParser.getColumnName(tableObject, field, schemaInfo);
      return `${quote}${tableName}${quote}.${quote}${columnName}${quote}`;
    }

    // Fallback to default table with id column
    const defaultIdColumn = this.schemaParser.getColumnName(defaultTableObject, 'id', schemaInfo);
    return `${quote}${defaultTable}${quote}.${quote}${defaultIdColumn}${quote}`;
  }

  private extractMethodContent(query: string, methodName: string): string | null {
    const methodStart = query.indexOf(`.${methodName}(`);
    if (methodStart === -1) return null;

    const start = methodStart + `.${methodName}(`.length;
    let openParens = 1;
    let i = start;

    while (i < query.length && openParens > 0) {
      if (query[i] === '(') openParens++;
      else if (query[i] === ')') openParens--;
      i++;
    }

    if (openParens === 0) {
      return query.substring(start, i - 1);
    }
    return null;
  }

  private extractWhereClause(whereContent: string, tableObjectName: string = '', schemaInfo: SchemaInfo): string {
    const quote = this.getQuoteChar(schemaInfo.dialect);
    // Common Drizzle patterns with proper column formatting using schema info
    // eq(column, value)
    const eqMatch = whereContent.match(/eq\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\)/);
    if (eqMatch) {
      const tableObj = eqMatch[1];
      const field = eqMatch[2];
      const tableName = this.schemaParser.getTableName(tableObj, schemaInfo);
      const columnName = this.schemaParser.getColumnName(tableObj, field, schemaInfo);
      return `${quote}${tableName}${quote}.${quote}${columnName}${quote} = ${eqMatch[3]}`;
    }

    // Helper function for column formatting
    const formatColumn = (tableObj: string, field: string, operator: string, value: string = '') => {
      const tableName = this.schemaParser.getTableName(tableObj, schemaInfo);
      const columnName = this.schemaParser.getColumnName(tableObj, field, schemaInfo);
      return `${quote}${tableName}${quote}.${quote}${columnName}${quote} ${operator}${value ? ' ' + value : ''}`;
    };

    // gt(column, value)
    const gtMatch = whereContent.match(/gt\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\)/);
    if (gtMatch) {
      return formatColumn(gtMatch[1], gtMatch[2], '>', gtMatch[3]);
    }

    // gte(column, value)
    const gteMatch = whereContent.match(/gte\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\)/);
    if (gteMatch) {
      return formatColumn(gteMatch[1], gteMatch[2], '>=', gteMatch[3]);
    }

    // lt(column, value)
    const ltMatch = whereContent.match(/lt\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\)/);
    if (ltMatch) {
      return formatColumn(ltMatch[1], ltMatch[2], '<', ltMatch[3]);
    }

    // lte(column, value)
    const lteMatch = whereContent.match(/lte\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\)/);
    if (lteMatch) {
      return formatColumn(lteMatch[1], lteMatch[2], '<=', lteMatch[3]);
    }

    // ne(column, value)
    const neMatch = whereContent.match(/ne\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\)/);
    if (neMatch) {
      return formatColumn(neMatch[1], neMatch[2], '<>', neMatch[3]);
    }

    // like(column, pattern)
    const likeMatch = whereContent.match(/like\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\)/);
    if (likeMatch) {
      return formatColumn(likeMatch[1], likeMatch[2], 'LIKE', likeMatch[3]);
    }

    // ilike(column, pattern)
    const ilikeMatch = whereContent.match(/ilike\s*\(\s*(\w+)\.(\w+)\s*,\s*([^)]+)\)/);
    if (ilikeMatch) {
      return formatColumn(ilikeMatch[1], ilikeMatch[2], 'ILIKE', ilikeMatch[3]);
    }

    // inArray(column, array)
    const inArrayMatch = whereContent.match(/inArray\s*\(\s*(\w+)\.(\w+)\s*,\s*(\[[^\]]+\])\)/);
    if (inArrayMatch) {
      const arrayValue = inArrayMatch[3].replace('[', '(').replace(']', ')');
      return formatColumn(inArrayMatch[1], inArrayMatch[2], 'IN', arrayValue);
    }

    // isNull(column)
    const isNullMatch = whereContent.match(/isNull\s*\(\s*(\w+)\.(\w+)\s*\)/);
    if (isNullMatch) {
      return formatColumn(isNullMatch[1], isNullMatch[2], 'IS NULL');
    }

    // isNotNull(column)
    const isNotNullMatch = whereContent.match(/isNotNull\s*\(\s*(\w+)\.(\w+)\s*\)/);
    if (isNotNullMatch) {
      return formatColumn(isNotNullMatch[1], isNotNullMatch[2], 'IS NOT NULL');
    }

    // and(...conditions)
    const andMatch = whereContent.match(/and\s*\(\s*(.+)\s*\)/);
    if (andMatch) {
      // Try to parse nested conditions
      const conditions = this.parseLogicalConditions(andMatch[1], schemaInfo);
      return conditions.join(' AND ');
    }

    // or(...conditions)
    const orMatch = whereContent.match(/or\s*\(\s*(.+)\s*\)/);
    if (orMatch) {
      // Try to parse nested conditions
      const conditions = this.parseLogicalConditions(orMatch[1], schemaInfo);
      return conditions.join(' OR ');
    }

    // Default fallback
    return 'true';
  }

  private parseLogicalConditions(conditionsContent: string, schemaInfo: SchemaInfo): string[] {
    // Simple parser for conditions separated by commas
    const conditions: string[] = [];
    let depth = 0;
    let currentCondition = '';
    
    for (let i = 0; i < conditionsContent.length; i++) {
      const char = conditionsContent[i];
      
      if (char === '(') {
        depth++;
        currentCondition += char;
      } else if (char === ')') {
        depth--;
        currentCondition += char;
      } else if (char === ',' && depth === 0) {
        if (currentCondition.trim()) {
          conditions.push(this.extractWhereClause(currentCondition.trim(), '', schemaInfo));
        }
        currentCondition = '';
      } else {
        currentCondition += char;
      }
    }
    
    if (currentCondition.trim()) {
      conditions.push(this.extractWhereClause(currentCondition.trim(), '', schemaInfo));
    }
    
    return conditions.length > 0 ? conditions : ['true'];
  }
}
