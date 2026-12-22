/**
 * Create or reset an admin account for the /admin panel.
 *   npm run admin:create -- <username>
 * The password is asked for interactively (not echoed, never passed on the command line).
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { eq } from "drizzle-orm";
import { getDb } from "../src/lib/db/client";
import { admins } from "../src/lib/db/schema";
import { cleanUsername } from "../src/lib/auth/account";
import { hashPassword } from "../src/lib/auth/password";

async function askHidden(question: string): Promise<string> {
  let muted = false;
  const out = new Writable({
    write(chunk, _enc, cb) {
      if (!muted) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output: out, terminal: true });
  process.stdout.write(question);
  muted = true;
  const answer = await new Promise<string>((resolve) => rl.question("", resolve));
  rl.close();
  process.stdout.write("\n");
  return answer;
}

async function main() {
  const username = cleanUsername(process.argv[2] ?? "");
  if (!/^\S{3,}$/.test(username)) {
    console.error("Usage: npm run admin:create -- <username>");
    process.exit(1);
  }
  const password = await askHidden("Password (min 12 characters): ");
  if (password.length < 12) {
    console.error("Password must be at least 12 characters.");
    process.exit(1);
  }
  const confirm = await askHidden("Repeat password: ");
  if (confirm !== password) {
    console.error("Passwords do not match.");
    process.exit(1);
  }
  const db = await getDb();
  const passwordHash = await hashPassword(password);
  const [existing] = await db.select({ id: admins.id }).from(admins).where(eq(admins.username, username));
  if (existing) await db.update(admins).set({ passwordHash }).where(eq(admins.id, existing.id));
  else await db.insert(admins).values({ username, passwordHash });
  console.log(existing ? `Password updated for ${username}.` : `Admin ${username} created.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
