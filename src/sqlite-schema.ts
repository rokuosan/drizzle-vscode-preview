import { sqliteTable, integer, text, blob } from 'drizzle-orm/sqlite-core';

// SQLite schema example to test SQLite table parsing
// This demonstrates SQLite-specific syntax and data types

export const userAccount = sqliteTable('user_account', {
  id: integer('id').primaryKey(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  emailAddress: text('email_address').unique(),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
});

export const userProfile = sqliteTable('user_profile', {
  id: integer('id').primaryKey(),
  userId: integer('user_id'),
  profileData: text('profile_data'),
  profileImage: blob('profile_image'),
  lastLogin: integer('last_login', { mode: 'timestamp' })
});

export const orderHistory = sqliteTable('order_history', {
  id: integer('id').primaryKey(),
  userId: integer('user_id'),
  orderNumber: text('order_number'),
  totalAmount: integer('total_amount'),
  orderStatus: text('order_status'),
  orderDate: integer('order_date', { mode: 'timestamp' })
});

// SQLite-specific features:
// - Uses `integer` for all numeric types
// - Uses `text` for string types
// - Uses `blob` for binary data
// - Boolean mode for integer columns
// - Timestamp mode for date/time columns