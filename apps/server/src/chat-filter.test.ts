import { describe, expect, it } from "vitest";
import { checkChatMessage, containsLink, containsPhoneNumber, maskProfanity } from "./chat-filter.js";

describe("profanity masking", () => {
  it("masks English words, keeping the length", () => {
    expect(maskProfanity("what the fuck")).toBe("what the ••••");
    expect(maskProfanity("Damn it")).toBe("•••• it");
  });
  it("handles repeated letters, leetspeak and wildcards", () => {
    expect(maskProfanity("fuuuuck")).toBe("•••••••");
    expect(maskProfanity("sh1t")).toBe("••••");
    expect(maskProfanity("f*ck")).toBe("••••");
    expect(maskProfanity("b!tch")).toBe("•••••");
  });
  it("handles spaced and dotted letters", () => {
    expect(maskProfanity("f u c k you")).toBe("• • • • you");
    expect(maskProfanity("s.h.i.t")).toBe("•.•.•.•");
  });
  it("handles common suffixes", () => {
    expect(maskProfanity("fucking idiot")).toBe("••••••• idiot");
    expect(maskProfanity("bastards")).toBe("••••••••");
  });
  it("masks Hinglish and Devanagari", () => {
    expect(maskProfanity("tu chutiya hai")).toBe("tu ••••••• hai");
    expect(maskProfanity("madarchod")).toBe("•••••••••");
    expect(maskProfanity("तू चूतिया है")).toBe("तू •••••• है");
  });
  it("leaves innocent words alone", () => {
    for (const text of ["class assignment", "hello there", "shell", "Scunthorpe", "assassin", "the dog", "helicopter", "kutta bhaunk raha hai", "चाय पियो"]) {
      expect(maskProfanity(text)).toBe(text);
    }
  });
});

describe("link and phone detection", () => {
  it("detects links and e-mails", () => {
    for (const text of ["https://example.com", "www.site.in", "join discord.gg/abc", "mail me a@b.com", "visit foo.io", "example dot com"]) {
      expect(containsLink(text)).toBe(true);
    }
  });
  it("lets normal sentences through", () => {
    for (const text of ["it is red.", "ok. fine", "I think it is a fruit...", "e.g. an apple", "3 or 4 players"]) {
      expect(containsLink(text)).toBe(false);
      expect(containsPhoneNumber(text)).toBe(false);
    }
  });
  it("detects phone numbers in common formats, including Devanagari digits", () => {
    for (const text of ["9876543210", "+91 98765 43210", "98765-43210", "(022) 2345 6789", "९८७६५४३२१०"]) {
      expect(containsPhoneNumber(text)).toBe(true);
    }
  });
});

describe("checkChatMessage", () => {
  it("enforces the 200 character limit by characters, not bytes", () => {
    expect(checkChatMessage("अ".repeat(200)).ok).toBe(true);
    expect(checkChatMessage("अ".repeat(201)).ok).toBe(false);
  });
  it("rejects blocked content with a clear error", () => {
    expect(checkChatMessage("call 9876543210")).toEqual({ ok: false, error: "Links and phone numbers are not allowed in chat." });
  });
});
