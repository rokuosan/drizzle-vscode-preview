import { eq, ne, gt, and, or, desc, asc } from 'drizzle-orm';
import * as schema from './src/relational-schema';
import { drizzle } from 'drizzle-orm/postgres-js';

// Complete test file for all Drizzle Query API methods
const db = drizzle({ schema });

// ===== SELECT OPERATIONS =====

// Basic findMany
const query1 = await db.query.users.findMany();

// findMany with WHERE
const query2 = await db.query.users.findMany({
    where: eq(schema.users.name, 'John')
});

// findMany with relations
const query3 = await db.query.users.findMany({
    with: {
        posts: true
    }
});

// findMany with complex WHERE and relations
const query4 = await db.query.users.findMany({
    where: and(
        eq(schema.users.name, 'John'),
        ne(schema.users.id, 1)
    ),
    with: {
        posts: {
            where: gt(schema.posts.id, 10)
        }
    }
});

// findMany with ordering
const query5 = await db.query.users.findMany({
    orderBy: [desc(schema.users.name), asc(schema.users.id)],
    limit: 10,
    offset: 20
});

// findMany with column selection
const query6 = await db.query.users.findMany({
    columns: {
        id: true,
        name: true
    }
});

// findFirst
const query7 = await db.query.users.findFirst({
    where: eq(schema.users.name, 'John'),
    with: {
        posts: true
    }
});

// findUnique
const query8 = await db.query.users.findUnique({
    where: eq(schema.users.id, 1),
    with: {
        posts: true
    }
});

// ===== INSERT OPERATIONS =====

// create single record
const query9 = await db.query.users.create({
    data: {
        name: 'New User'
    }
});

// createMany
const query10 = await db.query.users.createMany({
    data: [
        { name: 'User 1' },
        { name: 'User 2' },
        { name: 'User 3' }
    ]
});

// ===== UPDATE OPERATIONS =====

// update with WHERE
const query11 = await db.query.users.update({
    where: eq(schema.users.id, 1),
    data: {
        name: 'Updated Name'
    }
});

// ===== DELETE OPERATIONS =====

// delete with WHERE
const query12 = await db.query.users.delete({
    where: eq(schema.users.id, 1)
});

// deleteMany with WHERE
const query13 = await db.query.users.deleteMany({
    where: gt(schema.users.id, 100)
});

// ===== AGGREGATION OPERATIONS =====

// count
const query14 = await db.query.users.count();

// count with WHERE
const query15 = await db.query.users.count({
    where: eq(schema.users.name, 'John')
});

// aggregate
const query16 = await db.query.posts.aggregate({
    _count: true,
    _sum: {
        id: true
    },
    _avg: {
        id: true
    },
    _min: {
        id: true
    },
    _max: {
        id: true
    }
});

// aggregate with WHERE and GROUP BY
const query17 = await db.query.posts.aggregate({
    where: gt(schema.posts.id, 5),
    groupBy: [schema.posts.authorId],
    _count: true,
    _sum: {
        id: true
    }
});

// Expected SQL outputs:
// query1: SELECT "users".* FROM "users"
// query2: SELECT "users".* FROM "users" WHERE "users"."name" = 'John'
// query3: SELECT "users".*, "posts".* FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id"
// query5: SELECT "users".* FROM "users" ORDER BY "users"."name" DESC, "users"."id" ASC LIMIT 10 OFFSET 20
// query7: SELECT "users".*, "posts".* FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id" WHERE "users"."name" = 'John' LIMIT 1
// query8: SELECT "users".*, "posts".* FROM "users" LEFT JOIN "posts" ON "users"."id" = "posts"."author_id" WHERE "users"."id" = 1 LIMIT 1
// query9: INSERT INTO "users" ("name") VALUES ('New User')
// query10: INSERT INTO "users" (...) VALUES (...), (...), ...
// query11: UPDATE "users" SET "name" = 'Updated Name' WHERE "users"."id" = 1
// query12: DELETE FROM "users" WHERE "users"."id" = 1
// query13: DELETE FROM "users" WHERE "users"."id" > 100
// query14: SELECT COUNT(*) FROM "users"
// query15: SELECT COUNT(*) FROM "users" WHERE "users"."name" = 'John'
// query16: SELECT COUNT(*), SUM(...), AVG(...), MIN(...), MAX(...) FROM "posts"
// query17: SELECT COUNT(*), SUM(...) FROM "posts" WHERE "posts"."id" > 5 GROUP BY "posts"."author_id"