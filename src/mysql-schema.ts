import { mysqlTable, serial, varchar, text, timestamp, boolean, int } from 'drizzle-orm/mysql-core';

// MySQL schema example to test MySQL table parsing
// This demonstrates MySQL-specific syntax and data types

export const userAccount = mysqlTable('user_account', {
  id: serial('id').primaryKey(),
  firstName: varchar('first_name', { length: 255 }),
  lastName: varchar('last_name', { length: 255 }),
  emailAddress: varchar('email_address', { length: 255 }).unique(),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow()
});

export const userProfile = mysqlTable('user_profile', {
  id: serial('id').primaryKey(),
  userId: int('user_id'),
  profileData: text('profile_data'),
  lastLogin: timestamp('last_login')
});

export const orderHistory = mysqlTable('order_history', {
  id: serial('id').primaryKey(),
  userId: int('user_id'),
  orderNumber: varchar('order_number', { length: 100 }),
  totalAmount: int('total_amount'),
  orderStatus: varchar('order_status', { length: 50 }),
  orderDate: timestamp('order_date').defaultNow()
});

// MySQL-specific features:
// - Uses `int` instead of `integer`
// - Uses `serial` for auto-increment
// - Timestamp with defaultNow() support
// - VARCHAR with length specification