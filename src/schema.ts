import { pgTable, serial, varchar, text, timestamp, boolean, integer } from 'drizzle-orm/pg-core';

// Example schema file to test the schema parser
// This demonstrates the mapping from TypeScript object names to actual database names

export const userAccount = pgTable('user_account', {
  id: serial('id').primaryKey(),
  firstName: varchar('first_name', { length: 255 }),
  lastName: varchar('last_name', { length: 255 }),
  emailAddress: varchar('email_address', { length: 255 }).unique(),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow()
});

export const userProfile = pgTable('user_profile', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => userAccount.id),
  profileData: text('profile_data'),
  lastLogin: timestamp('last_login')
});

export const orderHistory = pgTable('order_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => userAccount.id),
  orderNumber: varchar('order_number', { length: 100 }),
  totalAmount: integer('total_amount'),
  orderStatus: varchar('order_status', { length: 50 }),
  orderDate: timestamp('order_date').defaultNow()
});

// This should demonstrate various patterns:
// - userAccount -> user_account (camelCase to snake_case table name)
// - firstName -> first_name (camelCase to snake_case column name)
// - emailAddress -> email_address (explicit column name different from field name)
// - isActive -> is_active (boolean field with snake_case column)
// - createdAt -> created_at (timestamp with explicit column name)