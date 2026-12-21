"use server";

import { eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env, envWarnings } from "@/lib/config/env";
import { getDb } from "@/lib/db/client";
import { admins } from "@/lib/db/schema";
import { hashPassword, sameSecret, verifyPassword } from "@/lib/auth/password";
import { ADMIN_COOKIE, SESSION_TTL_S, sessionSecret, signSession } from "@/lib/auth/session";

export interface LoginState {
  error?: string;
  email?: string;
}

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 200);
  // Constant delay blunts password guessing and timing differences between "no account" and "wrong password".
  await new Promise((r) => setTimeout(r, 400));
  if (!email || !password) return { error: "Enter your email and password.", email };

  const db = await getDb();
  let [admin] = await db.select().from(admins).where(eq(admins.email, email));
  const e = env();
  // True only for exactly the admin email + password set in the hosting settings (Vercel / .env).
  const isEnvAdmin = !!(e.ADMIN_EMAIL && e.ADMIN_PASSWORD && email === e.ADMIN_EMAIL.toLowerCase() && sameSecret(password, e.ADMIN_PASSWORD));

  // The settings are the source of truth for that one admin: after ADMIN_PASSWORD is changed in the settings (and
  // redeployed), signing in with the new password updates the stored hash, and the old password stops working.
  // Whoever can change the settings already controls the deployment, so this grants no extra access.
  if (admin && isEnvAdmin && !(await verifyPassword(password, admin.passwordHash))) {
    [admin] = await db.update(admins).set({ passwordHash: await hashPassword(password) }).where(eq(admins.id, admin.id)).returning();
  }

  // First-admin bootstrap: only while no admin exists, and only with the credentials set in the environment.
  if (!admin) {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(admins);
    if (count === 0 && isEnvAdmin) {
      [admin] = await db.insert(admins).values({ email, passwordHash: await hashPassword(password) }).returning();
    }
    // Setup help, shown only while no admin account exists yet (nothing to protect then).
    if (!admin && count === 0 && envWarnings().some((w) => w.startsWith("ADMIN_"))) {
      return { error: "The admin email or password in the settings is invalid (password needs 12+ characters). Fix it, restart, and sign in again.", email };
    }
  }
  if (!admin || !(await verifyPassword(password, admin.passwordHash))) return { error: "Email or password is incorrect.", email };

  await db.update(admins).set({ lastLoginAt: new Date() }).where(eq(admins.id, admin.id));
  const token = await signSession({ sub: admin.id, email: admin.email, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_S }, sessionSecret());
  (await cookies()).set(ADMIN_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_TTL_S });
  redirect("/admin");
}

export async function signOut() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin/login");
}
