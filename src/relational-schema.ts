import { integer, serial, text, pgTable } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Schema with relations for testing Drizzle Query API
export const users = pgTable('users', {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
    posts: many(posts),
}));

export const posts = pgTable('posts', {
    id: serial('id').primaryKey(),
    content: text('content').notNull(),
    authorId: integer('author_id').notNull(),
});

export const postsRelations = relations(posts, ({ one }) => ({
    author: one(users, { fields: [posts.authorId], references: [users.id] }),
}));

// Additional tables for more complex testing
export const categories = pgTable('categories', {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
});

export const postCategories = pgTable('post_categories', {
    id: serial('id').primaryKey(),
    postId: integer('post_id').notNull(),
    categoryId: integer('category_id').notNull(),
});

export const categoriesRelations = relations(categories, ({ many }) => ({
    postCategories: many(postCategories),
}));

export const postCategoriesRelations = relations(postCategories, ({ one }) => ({
    post: one(posts, { fields: [postCategories.postId], references: [posts.id] }),
    category: one(categories, { fields: [postCategories.categoryId], references: [categories.id] }),
}));