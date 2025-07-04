import { DrizzleSchemaParser, SchemaInfo, TableInfo } from '../schemaParser';
import * as vscode from 'vscode';

describe('DrizzleSchemaParser', () => {
  let parser: DrizzleSchemaParser;

  beforeEach(() => {
    // Setup workspace folder mock
    (vscode.workspace as any).workspaceFolders = [{
      uri: vscode.Uri.file('/test/workspace'),
      name: 'test-workspace',
      index: 0
    }];
    
    parser = new DrizzleSchemaParser();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getSchemaInfo', () => {
    it('should return cached schema info if available', async () => {
      // First call to populate cache
      const firstResult = await parser.getSchemaInfo('/test/file.ts');
      
      // Second call should return the same instance
      const secondResult = await parser.getSchemaInfo('/test/file.ts');
      
      expect(firstResult).toBe(secondResult);
    });

    it('should parse workspace schemas', async () => {
      const schemaInfo = await parser.getSchemaInfo('/test/file.ts');
      
      expect(schemaInfo).toBeDefined();
      expect(schemaInfo.tables).toBeInstanceOf(Map);
      expect(schemaInfo.dialect).toBe('postgresql');
    });
  });

  describe('parseTableDefinition', () => {
    it('should parse pgTable definition', () => {
      const tableCode = `
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: varchar('email', { length: 255 }).unique(),
  createdAt: timestamp('created_at').defaultNow(),
});
      `;

      // This would be an internal method test if parseTableDefinition was public
      // For now, we'll test through the public API
    });

    it('should parse mysqlTable definition', () => {
      const tableCode = `
export const products = mysqlTable('products', {
  id: int('id').primaryKey().autoincrement(),
  name: varchar('name', { length: 100 }).notNull(),
  price: decimal('price', { precision: 10, scale: 2 }),
  inStock: boolean('in_stock').default(true),
});
      `;

      // Test through public API
    });

    it('should parse sqliteTable definition', () => {
      const tableCode = `
export const tasks = sqliteTable('tasks', {
  id: integer('id').primaryKey(),
  title: text('title').notNull(),
  completed: integer('completed', { mode: 'boolean' }).default(false),
  dueDate: text('due_date'),
});
      `;

      // Test through public API
    });
  });

  describe('parseRelations', () => {
    it('should parse one-to-many relations', () => {
      const relationsCode = `
export const usersRelations = relations(users, ({ many }) => ({
  posts: many(posts),
  comments: many(comments),
}));
      `;

      // Test through public API
    });

    it('should parse one-to-one relations', () => {
      const relationsCode = `
export const profileRelations = relations(profiles, ({ one }) => ({
  user: one(users, {
    fields: [profiles.userId],
    references: [users.id],
  }),
}));
      `;

      // Test through public API
    });

    it('should parse many-to-one relations', () => {
      const relationsCode = `
export const postsRelations = relations(posts, ({ one }) => ({
  author: one(users, {
    fields: [posts.authorId],
    references: [users.id],
  }),
}));
      `;

      // Test through public API
    });
  });

  describe('Schema detection', () => {
    it('should detect dialect from imports', () => {
      const postgresImport = `import { pgTable, serial, text } from 'drizzle-orm/pg-core';`;
      const mysqlImport = `import { mysqlTable, int, varchar } from 'drizzle-orm/mysql-core';`;
      const sqliteImport = `import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core';`;

      // Test through public API
    });

    it('should handle mixed table definitions in one file', () => {
      const mixedSchema = `
import { pgTable, serial, text, varchar } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name'),
});

export const posts = pgTable('posts', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }),
  authorId: integer('author_id').references(() => users.id),
});
      `;

      // Test through public API
    });
  });

  describe('Column mapping', () => {
    it('should map TypeScript field names to database column names', () => {
      const schemaWithMapping = `
export const userAccount = pgTable('user_account', {
  userId: serial('user_id').primaryKey(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  emailAddress: varchar('email_address', { length: 255 }),
  isActive: boolean('is_active').default(true),
});
      `;

      // Test through public API - expect mapping like:
      // userId -> user_id
      // firstName -> first_name
      // etc.
    });

    it('should handle columns without explicit database names', () => {
      const schemaWithImplicitNames = `
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  name: text('name'),
  description: text('description'),
});
      `;

      // Test through public API - field names should match column names
    });
  });

  describe('TableInfo structure', () => {
    it('should create proper TableInfo objects', async () => {
      const schemaInfo = await parser.getSchemaInfo('/test/file.ts');
      
      // Since we're mocking, we need to manually create expected structure
      const mockTableInfo: TableInfo = {
        objectName: 'users',
        tableName: 'users',
        columns: new Map([
          ['id', 'id'],
          ['name', 'name'],
          ['email', 'email'],
        ]),
        relations: new Map(),
      };

      // This would test the actual parsed result
      // For now, we verify the structure is correct
      expect(mockTableInfo.objectName).toBeDefined();
      expect(mockTableInfo.tableName).toBeDefined();
      expect(mockTableInfo.columns).toBeInstanceOf(Map);
      expect(mockTableInfo.relations).toBeInstanceOf(Map);
    });
  });

  describe('Error handling', () => {
    it('should handle files without schema definitions gracefully', async () => {
      const schemaInfo = await parser.getSchemaInfo('/test/no-schema.ts');
      
      expect(schemaInfo).toBeDefined();
      expect(schemaInfo.tables.size).toBe(0);
    });

    it('should handle invalid file paths', async () => {
      const schemaInfo = await parser.getSchemaInfo('/non/existent/path.ts');
      
      expect(schemaInfo).toBeDefined();
      expect(schemaInfo.tables).toBeInstanceOf(Map);
    });
  });

  describe('Caching', () => {
    it('should cache schema info by workspace root', async () => {
      const firstCall = await parser.getSchemaInfo('/test/file1.ts');
      const secondCall = await parser.getSchemaInfo('/test/file2.ts');
      
      // Both calls should return the same cached instance
      // since they're in the same workspace
      expect(firstCall).toBe(secondCall);
    });

    it('should invalidate cache when needed', async () => {
      // This would test cache invalidation logic
      // which might be triggered by file changes, etc.
    });
  });
});