import { serve } from '@hono/node-server';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Hono } from 'hono';
import { seedDatabase } from './db/seed.js';
import { schema, userAccountsTable } from './db/schema.js';

const app = new Hono();
const db = drizzle(process.env.DATABASE_URL!, {
  schema,
  logger: true,
});

seedDatabase(db);

app.get('/users', async (c) => {
  const users = await db.select().from(userAccountsTable);
  return c.json(users);
});

serve(
  {
    fetch: app.fetch,
    port: 3000,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`);
  }
);
