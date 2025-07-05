import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { schema, userAccountsTable } from './schema.js';

let isSeeded = false;

export async function seedDatabase<T extends NodePgDatabase<typeof schema>>(db: T) {
  const users: (typeof userAccountsTable.$inferInsert)[] = [
    {
      name: 'Alice',
      age: 30,
      email: 'alice@example.invalid',
    },
    {
      name: 'Bob',
      age: 25,
      email: 'bob@example.invalid',
    },
    {
      name: 'Charlie',
      age: 35,
      email: 'charlie@example.invalid',
    },
  ];

  const returned = await db.insert(userAccountsTable).values(users).onConflictDoNothing().returning();
  console.log('Seeded users:', returned);

  isSeeded = true;
}
