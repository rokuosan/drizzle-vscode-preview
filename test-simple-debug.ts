// Simple debug test file for Drizzle Query API
// This file tests the most basic db.query patterns

// Test 1: Very simple findMany without options
const test1 = db.query.users.findMany();

// Test 2: Simple findMany with empty options
const test2 = db.query.users.findMany({});

// Test 3: Simple findMany with columns
const test3 = db.query.users.findMany({
    columns: {
        id: true
    }
});

// Test 4: Multi-line format
const test4 = db.query.users.findMany({
    columns: {
        id: true,
    },
});

// Test 5: Traditional query builder (should work)
const test5 = db.select().from(users);

// Expected outputs:
// test1: SELECT "users".* FROM "users"
// test2: SELECT "users".* FROM "users" 
// test3: SELECT "users"."id" FROM "users"
// test4: SELECT "users"."id" FROM "users"
// test5: SELECT "users".* FROM "users" (traditional syntax)