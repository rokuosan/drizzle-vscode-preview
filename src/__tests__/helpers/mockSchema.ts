import { TableInfo, SchemaInfo, RelationInfo } from '../../schemaParser';

export function createMockTableInfo(
  objectName: string,
  tableName: string,
  columns: Record<string, string>,
  relations: Record<string, RelationInfo> = {}
): TableInfo {
  return {
    objectName,
    tableName,
    columns: new Map(Object.entries(columns)),
    relations: new Map(Object.entries(relations)),
  };
}

export function createMockSchemaInfo(
  tables: Record<string, TableInfo>,
  dialect: 'postgresql' | 'mysql' | 'sqlite' = 'postgresql'
): SchemaInfo {
  return {
    tables: new Map(Object.entries(tables)),
    dialect,
  };
}

// Common mock tables for testing
export const mockUserTable = createMockTableInfo(
  'users',
  'users',
  {
    id: 'id',
    name: 'name',
    email: 'email',
    isActive: 'is_active',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  },
  {
    posts: {
      type: 'many',
      targetTable: 'posts',
    },
    profile: {
      type: 'one',
      targetTable: 'profiles',
    },
  }
);

export const mockPostTable = createMockTableInfo(
  'posts',
  'posts',
  {
    id: 'id',
    title: 'title',
    content: 'content',
    authorId: 'author_id',
    publishedAt: 'published_at',
    likes: 'likes',
  },
  {
    author: {
      type: 'one',
      targetTable: 'users',
      fields: ['authorId'],
      references: ['id'],
    },
    comments: {
      type: 'many',
      targetTable: 'comments',
    },
  }
);

export const mockCommentTable = createMockTableInfo(
  'comments',
  'comments',
  {
    id: 'id',
    content: 'content',
    postId: 'post_id',
    userId: 'user_id',
    createdAt: 'created_at',
  },
  {
    post: {
      type: 'one',
      targetTable: 'posts',
      fields: ['postId'],
      references: ['id'],
    },
    user: {
      type: 'one',
      targetTable: 'users',
      fields: ['userId'],
      references: ['id'],
    },
  }
);

export const mockProfileTable = createMockTableInfo(
  'profiles',
  'profiles',
  {
    id: 'id',
    userId: 'user_id',
    bio: 'bio',
    avatarUrl: 'avatar_url',
  },
  {
    user: {
      type: 'one',
      targetTable: 'users',
      fields: ['userId'],
      references: ['id'],
    },
  }
);

// Create a complete mock schema
export const mockSchema = createMockSchemaInfo({
  users: mockUserTable,
  posts: mockPostTable,
  comments: mockCommentTable,
  profiles: mockProfileTable,
});

// Helper to create custom schemas for specific tests
export function createTestSchema(
  tables: Array<{
    objectName: string;
    tableName: string;
    columns: Record<string, string>;
    relations?: Record<string, RelationInfo>;
  }>,
  dialect: 'postgresql' | 'mysql' | 'sqlite' = 'postgresql'
): SchemaInfo {
  const tableMap: Record<string, TableInfo> = {};
  
  tables.forEach(table => {
    tableMap[table.objectName] = createMockTableInfo(
      table.objectName,
      table.tableName,
      table.columns,
      table.relations || {}
    );
  });
  
  return createMockSchemaInfo(tableMap, dialect);
}