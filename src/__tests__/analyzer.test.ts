import { DrizzleSqlAnalyzer } from '../analyzer';
import * as vscode from 'vscode';

describe('DrizzleSqlAnalyzer', () => {
  let analyzer: DrizzleSqlAnalyzer;

  beforeEach(() => {
    analyzer = new DrizzleSqlAnalyzer();
  });

  describe('analyze', () => {
    it('should detect basic select queries', async () => {
      const code = `
        const users = await db.select().from(userTable);
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].line).toBe(1);
      expect(results[0].sql).toContain('SELECT');
    });

    it('should detect insert queries', async () => {
      const code = `
        await db.insert(userTable).values({ name: 'John' });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].line).toBe(1);
      expect(results[0].sql).toContain('INSERT');
    });

    it('should detect update queries', async () => {
      const code = `
        await db.update(userTable).set({ name: 'Jane' }).where(eq(userTable.id, 1));
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].line).toBe(1);
      expect(results[0].sql).toContain('UPDATE');
    });

    it('should detect delete queries', async () => {
      const code = `
        await db.delete(userTable).where(eq(userTable.id, 1));
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].line).toBe(1);
      expect(results[0].sql).toContain('DELETE');
    });

    it('should handle queries with joins', async () => {
      const code = `
        const result = await db
          .select()
          .from(userTable)
          .leftJoin(postTable, eq(userTable.id, postTable.userId));
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('LEFT JOIN');
    });

    it('should handle queries with where conditions', async () => {
      const code = `
        const users = await db
          .select()
          .from(userTable)
          .where(and(eq(userTable.active, true), gte(userTable.age, 18)));
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('WHERE');
    });

    it('should handle orderBy and limit', async () => {
      const code = `
        const users = await db
          .select()
          .from(userTable)
          .orderBy(desc(userTable.createdAt))
          .limit(10);
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('ORDER BY');
      expect(results[0].sql).toContain('LIMIT');
    });

    it('should handle Drizzle Query API findMany', async () => {
      const code = `
        const users = await db.query.users.findMany({
          where: (users, { eq }) => eq(users.active, true),
          with: {
            posts: true
          }
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].line).toBe(1);
    });

    it('should handle multiple queries in the same file', async () => {
      const code = `
        const users = await db.select().from(userTable);
        
        const posts = await db.select().from(postTable);
        
        await db.insert(userTable).values({ name: 'Test' });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(3);
      expect(results[0].line).toBe(1);
      expect(results[1].line).toBe(3);
      expect(results[2].line).toBe(5);
    });

    it('should not detect non-Drizzle queries', async () => {
      const code = `
        const data = await fetch('/api/users');
        const users = data.json();
        console.log(users);
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(0);
    });

    it('should handle multiline queries correctly', async () => {
      const code = `
        const users = await db
          .select({
            id: userTable.id,
            name: userTable.name,
            email: userTable.email,
          })
          .from(userTable)
          .where(eq(userTable.active, true));
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].line).toBe(1);
    });

    it('should provide position information', async () => {
      const code = `const users = await db.select().from(userTable);`;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].position).toBeInstanceOf(vscode.Position);
      expect(results[0].position.line).toBe(0);
      expect(results[0].position.character).toBe(0);
    });
  });

  describe('Pattern matching', () => {
    it('should match various Drizzle patterns', async () => {
      const patterns = [
        'db.select(',
        'db.insert(',
        'db.update(',
        'db.delete(',
        'db.selectDistinct(',
        '.from(',
        '.where(',
        '.innerJoin(',
        '.leftJoin(',
        '.rightJoin(',
        '.fullJoin(',
        '.orderBy(',
        '.groupBy(',
        '.having(',
        '.limit(',
        '.offset(',
        'db.query.users.findMany(',
        'db.query.posts.findFirst(',
        'db.query.comments.create(',
      ];

      for (const pattern of patterns) {
        const code = `const result = await ${pattern});`;
        const results = await analyzer.analyze(code);
        
        expect(results.length).toBeGreaterThan(0);
      }
    });
  });
});