import { DrizzleSqlAnalyzer } from '../analyzer';
import { DrizzleSchemaParser } from '../schemaParser';
import * as vscode from 'vscode';

describe('Integration Tests', () => {
  let analyzer: DrizzleSqlAnalyzer;
  let parser: DrizzleSchemaParser;

  beforeEach(() => {
    // Setup workspace folder mock
    (vscode.workspace as any).workspaceFolders = [{
      uri: vscode.Uri.file('/test/workspace'),
      name: 'test-workspace',
      index: 0
    }];

    analyzer = new DrizzleSqlAnalyzer();
    parser = new DrizzleSchemaParser();
  });

  describe('Analyzer with Schema Context', () => {
    it('should generate SQL with proper table and column names', async () => {
      // Mock a simple query
      const code = `
import { db } from './db';
import { users, posts } from './schema';

const activeUsers = await db
  .select({
    id: users.id,
    name: users.name,
    postCount: count(posts.id)
  })
  .from(users)
  .leftJoin(posts, eq(users.id, posts.authorId))
  .where(eq(users.isActive, true))
  .groupBy(users.id);
      `;

      const results = await analyzer.analyze(code, vscode.Uri.file('/test/workspace/queries.ts'));

      expect(results).toHaveLength(1);
      expect(results[0].sql).toBeDefined();
      expect(results[0].line).toBe(4); // Line where the query starts
    });

    it('should handle Drizzle Query API with relations', async () => {
      const code = `
const usersWithPosts = await db.query.users.findMany({
  where: (users, { eq }) => eq(users.isActive, true),
  with: {
    posts: {
      where: (posts, { gte }) => gte(posts.likes, 10),
      limit: 5
    }
  }
});
      `;

      const results = await analyzer.analyze(code);

      expect(results).toHaveLength(1);
      expect(results[0].sql).toBeDefined();
    });

    it('should handle complex multi-table queries', async () => {
      const code = `
const result = await db
  .select({
    userName: users.name,
    postTitle: posts.title,
    commentCount: count(comments.id)
  })
  .from(users)
  .innerJoin(posts, eq(users.id, posts.authorId))
  .leftJoin(comments, eq(posts.id, comments.postId))
  .where(and(
    eq(users.isActive, true),
    gte(posts.publishedAt, new Date('2024-01-01'))
  ))
  .groupBy(users.id, posts.id)
  .orderBy(desc(count(comments.id)))
  .limit(10);
      `;

      const results = await analyzer.analyze(code);

      expect(results).toHaveLength(1);
      const sql = results[0].sql;
      
      // Check that SQL contains expected elements
      expect(sql).toMatch(/SELECT/i);
      expect(sql).toMatch(/FROM/i);
      expect(sql).toMatch(/INNER JOIN/i);
      expect(sql).toMatch(/LEFT JOIN/i);
      expect(sql).toMatch(/WHERE/i);
      expect(sql).toMatch(/GROUP BY/i);
      expect(sql).toMatch(/ORDER BY/i);
      expect(sql).toMatch(/LIMIT/i);
    });

    it('should handle insert with returning clause', async () => {
      const code = `
const newUser = await db
  .insert(users)
  .values({
    name: 'John Doe',
    email: 'john@example.com',
    isActive: true
  })
  .returning();
      `;

      const results = await analyzer.analyze(code);

      expect(results).toHaveLength(1);
      expect(results[0].sql).toMatch(/INSERT INTO/i);
      expect(results[0].sql).toMatch(/RETURNING/i);
    });

    it('should handle batch operations', async () => {
      const code = `
await db.insert(users).values([
  { name: 'User 1', email: 'user1@example.com' },
  { name: 'User 2', email: 'user2@example.com' },
  { name: 'User 3', email: 'user3@example.com' }
]);

await db
  .update(posts)
  .set({ published: true })
  .where(inArray(posts.id, [1, 2, 3, 4, 5]));

await db
  .delete(comments)
  .where(lt(comments.createdAt, new Date('2023-01-01')));
      `;

      const results = await analyzer.analyze(code);

      expect(results).toHaveLength(3);
      expect(results[0].sql).toMatch(/INSERT INTO/i);
      expect(results[1].sql).toMatch(/UPDATE/i);
      expect(results[2].sql).toMatch(/DELETE FROM/i);
    });
  });

  describe('Schema Parser Integration', () => {
    it('should cache schema information efficiently', async () => {
      const firstParse = await parser.getSchemaInfo('/test/file1.ts');
      const secondParse = await parser.getSchemaInfo('/test/file2.ts');

      // Both should return the same cached instance
      expect(firstParse).toBe(secondParse);
    });

    it('should handle schema updates', async () => {
      // This would test how the system handles schema changes
      // In a real implementation, you might watch for file changes
      // and invalidate the cache when schema files are modified
    });
  });

  describe('Error Handling', () => {
    it('should handle malformed queries gracefully', async () => {
      const code = `
const result = await db.select().from(
  // Missing closing parenthesis
      `;

      const results = await analyzer.analyze(code);

      // Should either return empty results or handle the error gracefully
      expect(results).toBeDefined();
    });

    it('should handle queries with syntax errors', async () => {
      const code = `
const users = await db.select().from(users).where(eq(users.`;

      const results = await analyzer.analyze(code);

      expect(results).toBeDefined();
    });
  });

  describe('Performance', () => {
    it('should analyze large files efficiently', async () => {
      // Generate a large file with many queries
      const queries = Array.from({ length: 100 }, (_, i) => `
        const result${i} = await db.select().from(users).where(eq(users.id, ${i}));
      `).join('\n');

      const startTime = Date.now();
      const results = await analyzer.analyze(queries);
      const endTime = Date.now();

      expect(results).toHaveLength(100);
      expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second
    });
  });
});