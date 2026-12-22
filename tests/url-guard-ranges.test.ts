import { afterEach, describe, expect, it, vi } from "vitest";
import { isPublicIp, validateOutboundUrl } from "@/lib/security/url-guard";

afterEach(() => vi.useRealTimers());

describe("address check", () => {
  it("allows public hosting in 192.0.x.x and still refuses its two reserved blocks", () => {
    for (const ip of ["192.0.66.239", "192.0.78.24", "192.0.1.1"]) expect(isPublicIp(ip), ip).toBe(true);
    for (const ip of ["192.0.0.1", "192.0.0.170", "192.0.2.5", "192.168.0.1", "::ffff:192.0.2.5"]) expect(isPublicIp(ip), ip).toBe(false);
  });
  it("gives up on an address lookup that never answers", async () => {
    vi.useFakeTimers();
    const check = expect(validateOutboundUrl(new URL("https://slow.example"), () => new Promise(() => {}))).rejects.toThrow(/could not find slow\.example/);
    await vi.advanceTimersByTimeAsync(8_000);
    await check;
  });
});
