import "server-only";
import { asc, eq } from "drizzle-orm";
import { env } from "@/lib/config/env";
import { getDb } from "@/lib/db/client";
import { admins } from "@/lib/db/schema";
import { hashPassword, sameSecret, verifyPassword } from "./password";

export type Admin = typeof admins.$inferSelect;

/** Usernames ignore capitals and outer spaces, so "Encircle" and "encircle" are the same person. */
export const cleanUsername = (v: string) => v.trim().toLowerCase().slice(0, 200);

/**
 * Checks a sign-in and returns the account, or null.
 *
 * ADMIN_USERNAME + ADMIN_PASSWORD in the settings are the source of truth for the main admin. Signing in with exactly
 * those always works, and brings the saved account in line with them:
 *  - no account yet: it is created;
 *  - the password changed: the saved one is replaced, the old one stops working;
 *  - the username changed (or was an email before): the only account is renamed, so the old name stops working too.
 *    With several accounts we can't tell which one was meant, so a new one is added and the others are left alone.
 * Whoever can change the settings already controls the deployment, so this grants no extra access.
 */
export async function checkSignIn(usernameInput: string, password: string): Promise<Admin | null> {
  const username = cleanUsername(usernameInput);
  if (!username || !password) return null;
  const db = await getDb();
  const [admin] = await db.select().from(admins).where(eq(admins.username, username));
  if (admin && (await verifyPassword(password, admin.passwordHash))) return admin;

  const e = env();
  const matchesSettings = !!(e.ADMIN_USERNAME && e.ADMIN_PASSWORD && username === cleanUsername(e.ADMIN_USERNAME) && sameSecret(password, e.ADMIN_PASSWORD));
  if (!matchesSettings) return null;

  const passwordHash = await hashPassword(password);
  const all = await db.select({ id: admins.id }).from(admins).orderBy(asc(admins.createdAt)).limit(2);
  const target = admin?.id ?? (all.length === 1 ? all[0].id : null);
  const [saved] = target
    ? await db.update(admins).set({ username, passwordHash }).where(eq(admins.id, target)).returning()
    : await db.insert(admins).values({ username, passwordHash }).returning();
  return saved;
}

export async function hasAdmin(): Promise<boolean> {
  return (await (await getDb()).select({ id: admins.id }).from(admins).limit(1)).length > 0;
}
