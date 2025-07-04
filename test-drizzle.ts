import { eq, ne, gt, gte, lt, lte, like, ilike, inArray, isNull, isNotNull, and, or } from 'drizzle-orm';
import { userAccount, userProfile, orderHistory } from './src/schema';

// Test file for Drizzle SQL Preview extension with actual schema
// This file demonstrates various WHERE clause patterns using real schema

// Basic queries with WHERE conditions using schema objects
const query1 = db.select().from(userAccount).where(eq(userAccount.id, 1));

const query2 = db.select().from(userAccount).where(ne(userAccount.emailAddress, 'test@example.com'));

const query3 = db.select().from(orderHistory).where(gt(orderHistory.totalAmount, 100));

const query4 = db.select().from(orderHistory).where(gte(orderHistory.totalAmount, 500));

const query5 = db.select().from(userAccount).where(like(userAccount.firstName, '%john%'));

const query6 = db.select().from(userAccount).where(isNull(userAccount.lastName));

// More complex queries with schema
const query7 = db.select().from(userAccount).where(ilike(userAccount.emailAddress, '%@example.com'));

// Array operations with schema
const query8 = db.select().from(userAccount).where(isNotNull(userAccount.firstName));

// Logical operators with schema
const query9 = db.select().from(userAccount).where(and(eq(userAccount.isActive, true), isNotNull(userAccount.emailAddress)));

const query10 = db.select().from(orderHistory).where(or(eq(orderHistory.orderStatus, 'completed'), eq(orderHistory.orderStatus, 'shipped')));

// Complex nested query with schema
const query11 = db
  .select()
  .from(orderHistory)
  .where(
    and(
      eq(orderHistory.orderStatus, 'completed'),
      gte(orderHistory.totalAmount, 100)
    )
  )
  .orderBy(orderHistory.orderDate)
  .limit(10);

// Join query with schema
const query12 = db
  .select()
  .from(userAccount)
  .innerJoin(userProfile, eq(userAccount.id, userProfile.userId))
  .where(eq(userAccount.isActive, true))
  .orderBy(userAccount.firstName)
  .limit(20);

// Field selection with schema
const query13 = db
  .select({
    id: userAccount.id,
    name: userAccount.firstName,
    email: userAccount.emailAddress
  })
  .from(userAccount)
  .where(eq(userAccount.isActive, true));