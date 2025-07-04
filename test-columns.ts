import { eq } from 'drizzle-orm';
import * as schema from './src/relational-schema';
import { drizzle } from 'drizzle-orm/postgres-js';

// Test file for columns option parsing
const db = drizzle({ schema });

// Test case 1: Simple columns selection
const data1 = await db.query.users.findMany({
    columns: {
        id: true,
    },
});

// Test case 2: Multiple columns
const data2 = await db.query.users.findMany({
    columns: {
        id: true,
        name: true,
    },
});

// Test case 3: Exclude columns (false)
const data3 = await db.query.users.findMany({
    columns: {
        id: true,
        name: false,
    },
});

// Test case 4: Columns with WHERE
const data4 = await db.query.users.findMany({
    where: eq(schema.users.name, 'John'),
    columns: {
        id: true,
        name: true,
    },
});

// Test case 5: Columns with relations
const data5 = await db.query.users.findMany({
    columns: {
        id: true,
        name: true,
    },
    with: {
        posts: {
            columns: {
                id: true,
                content: true,
            }
        }
    },
});

// Test case 6: Complex nested structure (multi-line)
const data6 = await db.query.users.findMany({
    columns: {
        id: true,
        name: true,
    },
    where: eq(schema.users.id, 1),
    with: {
        posts: true
    },
    orderBy: schema.users.name,
    limit: 10,
});

// Expected SQL outputs:
// data1: SELECT "users"."id" FROM "users"
// data2: SELECT "users"."id", "users"."name" FROM "users"
// data3: SELECT "users"."id" FROM "users" (name excluded)
// data4: SELECT "users"."id", "users"."name" FROM "users" WHERE "users"."name" = 'John'
// data5: SELECT "users"."id", "users"."name", "posts"."id", "posts"."content" FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id"
// data6: SELECT "users"."id", "users"."name", "posts".* FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id" WHERE "users"."id" = 1 ORDER BY "users"."name" LIMIT 10