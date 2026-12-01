import { v } from "convex/values";
import {
  query,
  mutation,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { auth } from "./auth";
import schema from "./schema";
import { partial } from "convex-helpers/validators";

export const update = mutation({
  args: {
    id: v.id("users"),
    patch: v.object(partial(schema.tables.users.validator.fields)),
  },
  handler: async (ctx, args) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) throw new Error("User not authenticated");
    await ctx.db.patch(args.id, args.patch);
  },
});

// Handlers that other functions also run are plain functions, because
// Convex no longer lets one registered function call another directly.
export async function getViewer(ctx: QueryCtx) {
  const userId = await auth.getUserId(ctx);
  return userId ? await ctx.db.get(userId) : null;
}

export const viewer = query({
  args: {},
  handler: getViewer,
});

async function getAuthoredPosts(ctx: QueryCtx, args: { userId: Id<"users"> }) {
  return await ctx.db
    .query("posts")
    .withIndex("by_authorId", (q) => q.eq("authorId", args.userId))
    .collect();
}

export const authoredPosts = query({
  args: { userId: v.id("users") },
  handler: getAuthoredPosts,
});

export const listAuthors = query({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    const withPosts = await Promise.all(
      users.map(async (u) => {
        const posts = await getAuthoredPosts(ctx, { userId: u._id });
        return posts.length ? { ...u, posts } : null;
      }),
    );
    return withPosts.filter((u) => !!u);
  },
});

export async function getUserByEmail(ctx: QueryCtx, args: { email: string }) {
  return await ctx.db
    .query("users")
    .filter((q) => q.eq(q.field("email"), args.email))
    .unique();
}

export const byEmail = query({
  args: {
    email: v.string(),
  },
  handler: getUserByEmail,
});

export async function getOrSetUserSlug(
  ctx: MutationCtx,
  args: { id: Id<"users"> },
) {
  const user = await ctx.db.get(args.id);
  if (user === null) return null;
  if (user.slug) return user.slug;

  let slug;
  if (user.name) {
    slug = encodeURIComponent(user.name.toLowerCase().replaceAll(" ", "-"));
  } else if (user.email) {
    slug = encodeURIComponent(user.email);
  } else {
    slug = user._id;
  }
  await ctx.db.patch(user._id, { slug });
  return slug;
}

export const getOrSetSlug = mutation({
  args: { id: v.id("users") },
  handler: getOrSetUserSlug,
});

export const bySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .filter((q) => q.eq(q.field("slug"), args.slug))
      .unique();
  },
});
