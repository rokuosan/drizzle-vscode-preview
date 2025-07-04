import { AstDrizzleAnalyzer } from '../astAnalyzer';

describe('WHERE Clause Parsing', () => {
  let analyzer: AstDrizzleAnalyzer;

  beforeEach(() => {
    analyzer = new AstDrizzleAnalyzer();
  });

  describe('Schema-aware WHERE clauses', () => {
    it('should parse simple eq condition with proper column names', async () => {
      const code = `
        const data = await db.query.work.findMany({
          where: (work, { eq }) => eq(work.isPublic, true),
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('WHERE');
      expect(results[0].sql).toContain('"work"."is_public" = true');
      console.log('Generated SQL:', results[0].sql);
    });

    it('should handle different operators', async () => {
      const code = `
        const data1 = await db.query.users.findMany({
          where: (users, { gt }) => gt(users.age, 18),
        });
        
        const data2 = await db.query.posts.findMany({
          where: (posts, { ne }) => ne(posts.status, 'draft'),
        });
        
        const data3 = await db.query.comments.findMany({
          where: (comments, { like }) => like(comments.content, '%test%'),
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(3);
      
      // gt operator
      expect(results[0].sql).toContain('"users"."age" > 18');
      
      // ne operator  
      expect(results[1].sql).toContain('"posts"."status" <> \'draft\'');
      
      // like operator
      expect(results[2].sql).toContain('"comments"."content" LIKE \'%test%\'');
      
      results.forEach((result, i) => {
        console.log(`Query ${i + 1} SQL:`, result.sql);
      });
    });

    it('should handle camelCase to snake_case conversion', async () => {
      const code = `
        const data = await db.query.userProfiles.findMany({
          where: (userProfiles, { eq }) => eq(userProfiles.firstName, 'John'),
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('"user_profiles"."first_name" = \'John\'');
      console.log('CamelCase conversion SQL:', results[0].sql);
    });

    it('should combine WHERE with columns selection', async () => {
      const code = `
        const data = await db.query.work.findMany({
          where: (work, { eq }) => eq(work.isPublic, true),
          columns: {
            id: true,
            title: true,
          },
          limit: 5,
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('SELECT "work"."id", "work"."title"');
      expect(results[0].sql).toContain('WHERE "work"."is_public" = true');
      expect(results[0].sql).toContain('LIMIT 5');
      console.log('Combined WHERE + columns SQL:', results[0].sql);
    });

    it('should handle string values with proper quoting', async () => {
      const code = `
        const data = await db.query.users.findMany({
          where: (users, { eq }) => eq(users.name, 'John Doe'),
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('"users"."name" = \'John Doe\'');
      console.log('String value SQL:', results[0].sql);
    });

    it('should handle numeric values', async () => {
      const code = `
        const data = await db.query.users.findMany({
          where: (users, { eq, gte }) => eq(users.id, 42),
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('"users"."id" = 42');
      console.log('Numeric value SQL:', results[0].sql);
    });

    it('should handle boolean values', async () => {
      const code = `
        const data1 = await db.query.posts.findMany({
          where: (posts, { eq }) => eq(posts.published, true),
        });
        
        const data2 = await db.query.users.findMany({
          where: (users, { eq }) => eq(users.active, false),
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(2);
      expect(results[0].sql).toContain('"posts"."published" = true');
      expect(results[1].sql).toContain('"users"."active" = false');
      
      results.forEach((result, i) => {
        console.log(`Boolean ${i + 1} SQL:`, result.sql);
      });
    });
  });

  describe('Complex WHERE scenarios', () => {
    it('should handle multiple table references', async () => {
      const code = `
        const data = await db.query.posts.findMany({
          where: (posts, { eq }) => eq(posts.authorId, 123),
          with: {
            author: true
          }
        });
      `;
      
      const results = await analyzer.analyze(code);
      
      expect(results).toHaveLength(1);
      expect(results[0].sql).toContain('"posts"."author_id" = 123');
      console.log('Multi-table WHERE SQL:', results[0].sql);
    });
  });
});