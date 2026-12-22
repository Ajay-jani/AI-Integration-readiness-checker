import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dir = mkdtempSync(path.join(tmpdir(), "admin-account-"));
process.env.DATABASE_URL = `pglite:${path.join(dir, "db")}`;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const PW = "test-only-password-1";
const PW2 = "test-only-password-2";
const settings: { ADMIN_USERNAME?: string; ADMIN_PASSWORD?: string } = {};
vi.mock("@/lib/config/env", async (load) => {
  const real = await load<typeof import("@/lib/config/env")>();
  return { ...real, env: () => ({ ...real.env(), ...settings }) };
});

describe("admin sign-in", () => {
  let m: typeof import("@/lib/auth/account");
  beforeAll(async () => {
    m = await import("@/lib/auth/account");
  });

  it("creates the account from the settings, and only with the right password", async () => {
    Object.assign(settings, { ADMIN_USERNAME: "old@example.com", ADMIN_PASSWORD: PW });
    expect(await m.checkSignIn("old@example.com", "wrong")).toBeNull();
    expect(await m.hasAdmin()).toBe(false);
    expect((await m.checkSignIn("Old@Example.com ", PW))?.username).toBe("old@example.com");
  });

  it("moves the account from an email to a username; the email stops working", async () => {
    const before = await m.checkSignIn("old@example.com", PW);
    Object.assign(settings, { ADMIN_USERNAME: "Encircle", ADMIN_PASSWORD: PW2 });
    expect(await m.checkSignIn("encircle", PW)).toBeNull(); // the old password does not rename anything
    expect((await m.checkSignIn("encircle", PW2))?.id).toBe(before?.id);
    expect(await m.checkSignIn("old@example.com", PW)).toBeNull();
    expect(await m.checkSignIn("old@example.com", PW2)).toBeNull();
  });

  it("leaves other people's accounts alone when there are several", async () => {
    const { getDb } = await import("@/lib/db/client");
    const { admins } = await import("@/lib/db/schema");
    const { hashPassword } = await import("@/lib/auth/password");
    await (await getDb()).insert(admins).values({ username: "asha", passwordHash: await hashPassword(PW) });
    Object.assign(settings, { ADMIN_USERNAME: "team-lead", ADMIN_PASSWORD: PW2 });
    expect((await m.checkSignIn("team-lead", PW2))?.username).toBe("team-lead");
    expect((await m.checkSignIn("asha", PW))?.username).toBe("asha");
    expect((await m.checkSignIn("encircle", PW2))?.username).toBe("encircle");
  });
});
