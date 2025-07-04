import { eq } from 'drizzle-orm';
import * as schema from './src/relational-schema';
import { drizzle } from 'drizzle-orm/postgres-js';

// Test file for Drizzle Query API with relational queries
const db = drizzle({ schema });

// Basic findMany with relations
const query1 = await db.query.users.findMany({
    with: {
        posts: true
    }
});

// findFirst with relations
const query2 = await db.query.users.findFirst({
    with: {
        posts: true
    }
});

// findMany with WHERE condition and relations
const query3 = await db.query.users.findMany({
    where: eq(schema.users.name, 'John'),
    with: {
        posts: true
    }
});

// findMany posts with author relation
const query4 = await db.query.posts.findMany({
    with: {
        author: true
    }
});

// Complex query with multiple relations
const query5 = await db.query.users.findMany({
    where: eq(schema.users.id, 1),
    with: {
        posts: {
            where: eq(schema.posts.content, 'Hello World')
        }
    }
});

// findUnique with relations
const query6 = await db.query.users.findUnique({
    where: eq(schema.users.id, 1),
    with: {
        posts: true
    }
});

// Expected SQL outputs:
// query1: SELECT "users".*, "posts".* FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id"
// query2: SELECT "users".*, "posts".* FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id" LIMIT 1
// query3: SELECT "users".*, "posts".* FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id" WHERE "users"."name" = 'John'
// query4: SELECT "posts".*, "users".* FROM "posts" INNER JOIN "users" ON "posts"."author_id" = "users"."id"
// query6: SELECT "users".*, "posts".* FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id" WHERE "users"."id" = 1 LIMIT 1