import { eq, ne, gt, gte, lt, lte, like, and, or } from 'drizzle-orm';
import { userAccount, userProfile, orderHistory } from './src/mysql-schema';

// Test file for MySQL schema with Drizzle SQL Preview extension
// This demonstrates MySQL-specific table and column name handling

// Basic MySQL queries
const query1 = db.select().from(userAccount).where(eq(userAccount.id, 1));

const query2 = db.select().from(userAccount).where(like(userAccount.firstName, '%john%'));

const query3 = db.select().from(orderHistory).where(gt(orderHistory.totalAmount, 1000));

// MySQL join query
const query4 = db
  .select()
  .from(userAccount)
  .innerJoin(userProfile, eq(userAccount.id, userProfile.userId))
  .where(eq(userAccount.isActive, true));

// MySQL complex query with multiple conditions
const query5 = db
  .select({
    id: userAccount.id,
    name: userAccount.firstName,
    email: userAccount.emailAddress,
    orderCount: orderHistory.id
  })
  .from(userAccount)
  .leftJoin(orderHistory, eq(userAccount.id, orderHistory.userId))
  .where(
    and(
      eq(userAccount.isActive, true),
      gte(orderHistory.totalAmount, 500)
    )
  )
  .orderBy(userAccount.firstName)
  .limit(10);

// MySQL-specific test cases:
// - userAccount -> user_account (table name conversion)
// - firstName -> first_name (column name conversion)
// - emailAddress -> email_address (explicit column mapping)
// - totalAmount -> total_amount (camelCase to snake_case)