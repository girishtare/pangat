import { describe, expect, it } from "vitest";
import { backToApp, googleStart, isGoogleCode, isHash, isSecret } from "../src/lib/appGoogle";

describe("Google sign-in for the app", () => {
  it("sends Supabase the hash and our own return address", () => {
    const url = new URL(googleStart("https://x.supabase.co", "https://site.example", "a".repeat(43)));
    expect(url.origin + url.pathname).toBe("https://x.supabase.co/auth/v1/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      provider: "google",
      redirect_to: "https://site.example/api/app/back",
      code_challenge: "a".repeat(43),
      code_challenge_method: "s256",
      prompt: "select_account",
    });
  });

  it("opens only our app", () => {
    expect(backToApp("com.x.y", "abc-123")).toBe("intent://signed-in?code=abc-123#Intent;scheme=com.x.y;package=com.x.y;end");
    expect(backToApp("com.x.y", null)).toContain("?error=1#");
  });

  it("refuses anything that could break out of the link or the page", () => {
    for (const v of ["", null, 'abc"><script>', "abcdefgh#Intent;package=evil;end", "a b c d e f g h", "a".repeat(201)]) expect(isGoogleCode(v)).toBe(false);
    expect(isGoogleCode("1b2c3d4e-0000-4000-8000-1234567890ab")).toBe(true);
    expect(isHash("a".repeat(42))).toBe(false);
    expect(isSecret("a".repeat(129))).toBe(false);
  });
});
