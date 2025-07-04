import { AstDrizzleAnalyzer } from '../astAnalyzer';
import * as vscode from 'vscode';

describe('AstDrizzleAnalyzer', () => {
  let analyzer: AstDrizzleAnalyzer;

  beforeEach(() => {
    analyzer = new AstDrizzleAnalyzer();
  });

  describe('Query API Analysis', () => {
    it('should detect simple findMany queries', async () => {
      const code = `
        const users = await db.query.users.findMany();
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].line).toBe(1);
      expect(results[0].sql).toContain('SELECT');
      expect(results[0].sql).toContain('FROM');
    });

    it('should detect findMany with columns option', async () => {
      const code = `
        const users = await db.query.users.findMany({
          columns: {
            id: true,
            name: true
          }
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('SELECT');
      expect(results[0].sql).not.toContain('*');
    });

    it('should detect findMany with where option', async () => {
      const code = `
        const users = await db.query.users.findMany({
          where: eq(users.active, true)
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('WHERE');
    });

    it('should detect findFirst queries', async () => {
      const code = `
        const user = await db.query.users.findFirst({
          where: eq(users.id, 1)
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('LIMIT 1');
    });

    it('should detect create queries', async () => {
      const code = `
        const newUser = await db.query.users.create({
          data: { name: 'John', email: 'john@example.com' }
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('INSERT INTO');
    });

    it('should detect update queries', async () => {
      const code = `
        await db.query.users.update({
          where: eq(users.id, 1),
          data: { name: 'Jane' }
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('UPDATE');
      expect(results[0].sql).toContain('WHERE');
    });

    it('should detect delete queries', async () => {
      const code = `
        await db.query.users.delete({
          where: eq(users.id, 1)
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('DELETE FROM');
      expect(results[0].sql).toContain('WHERE');
    });

    it('should detect count queries', async () => {
      const code = `
        const count = await db.query.users.count();
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('SELECT COUNT(*)');
    });

    it('should handle multiple queries', async () => {
      const code = `
        const users = await db.query.users.findMany();
        const posts = await db.query.posts.findMany({
          where: eq(posts.published, true)
        });
        const newUser = await db.query.users.create({
          data: { name: 'Test' }
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(3);
      expect(results[0].sql).toContain('SELECT');
      expect(results[1].sql).toContain('WHERE');
      expect(results[2].sql).toContain('INSERT');
    });

    it('should handle complex nested options', async () => {
      const code = `
        const usersWithPosts = await db.query.users.findMany({
          columns: {
            id: true,
            name: true,
            email: false
          },
          with: {
            posts: {
              columns: {
                id: true,
                title: true
              },
              where: eq(posts.published, true)
            }
          },
          where: and(
            eq(users.active, true),
            gte(users.age, 18)
          ),
          orderBy: [desc(users.createdAt), asc(users.name)],
          limit: 10,
          offset: 20
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('SELECT');
      expect(results[0].sql).toContain('WHERE');
      expect(results[0].sql).toContain('ORDER BY');
      expect(results[0].sql).toContain('LIMIT 10');
      expect(results[0].sql).toContain('OFFSET 20');
    });
  });

  describe('Traditional Query Builder Analysis', () => {
    it('should detect basic select queries', async () => {
      const code = `
        const users = await db.select().from(userTable);
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('SELECT');
    });

    it('should detect insert queries', async () => {
      const code = `
        await db.insert(userTable).values({ name: 'John' });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('INSERT');
    });

    it('should detect update queries', async () => {
      const code = `
        await db.update(userTable).set({ name: 'Jane' }).where(eq(userTable.id, 1));
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('UPDATE');
    });

    it('should detect delete queries', async () => {
      const code = `
        await db.delete(userTable).where(eq(userTable.id, 1));
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('DELETE');
    });
  });

  describe('Variable Declarations', () => {
    it('should handle different variable declaration types', async () => {
      const code = `
        const users = await db.query.users.findMany();
        let posts = await db.query.posts.findMany();
        var comments = await db.query.comments.findMany();
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result.sql).toContain('SELECT');
      });
    });

    it('should handle queries without variable assignment', async () => {
      const code = `
        await db.query.users.create({ data: { name: 'Test' } });
        await db.query.posts.delete({ where: eq(posts.id, 1) });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(2);
      expect(results[0].sql).toContain('INSERT');
      expect(results[1].sql).toContain('DELETE');
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid TypeScript code gracefully', async () => {
      const code = `
        const users = await db.query.users.findMany(
          // Missing closing parenthesis and semicolon
      `;
      
      const results = await analyzer.analyze(code);
      
      // Should not throw and return empty array
      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
    });

    it('should handle non-Drizzle code', async () => {
      const code = `
        const data = await fetch('/api/users');
        const result = JSON.parse(data);
        console.log('Hello world');
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(0);
    });
  });

  describe('Position Information', () => {
    it('should provide correct line numbers', async () => {
      const code = `// Line 0
        const users = await db.query.users.findMany(); // Line 1
        
        // Line 3 - empty line above
        const posts = await db.query.posts.findMany(); // Line 4
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(2);
      expect(results[0].line).toBe(1);
      expect(results[1].line).toBe(4);
    });

    it('should provide position objects', async () => {
      const code = `const users = await db.query.users.findMany();`;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].position).toBeInstanceOf(vscode.Position);
      expect(results[0].position.line).toBe(0);
      expect(results[0].position.character).toBe(0);
    });
  });
});