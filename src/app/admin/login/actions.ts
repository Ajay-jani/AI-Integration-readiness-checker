"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { envWarnings } from "@/lib/config/env";
import { getDb } from "@/lib/db/client";
import { admins } from "@/lib/db/schema";
import { checkSignIn, hasAdmin } from "@/lib/auth/account";
import { ADMIN_COOKIE, SESSION_TTL_S, sessionSecret, signSession } from "@/lib/auth/session";

export interface LoginState {
  error?: string;
  username?: string;
}

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get("username") ?? "").trim().slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 200);
  // Constant delay blunts password guessing and timing differences between "no account" and "wrong password".
  await new Promise((r) => setTimeout(r, 400));
  if (!username || !password) return { error: "Enter your username and password.", username };

  const admin = await checkSignIn(username, password);
  if (!admin) {
    // Setup help, shown only while no admin account exists yet (nothing to protect then).
    if (envWarnings().some((w) => w.startsWith("ADMIN_")) && !(await hasAdmin())) {
      return { error: "The admin username or password in the settings is invalid (username 3+ characters, password 12+). Fix it, restart, and sign in again.", username };
    }
    return { error: "Username or password is incorrect.", username };
  }

  await (await getDb()).update(admins).set({ lastLoginAt: new Date() }).where(eq(admins.id, admin.id));
  const token = await signSession({ sub: admin.id, username: admin.username, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_S }, sessionSecret());
  (await cookies()).set(ADMIN_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_TTL_S });
  redirect("/admin");
}

export async function signOut() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin/login");
}
