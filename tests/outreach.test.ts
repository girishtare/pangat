import { encode } from "uqr";
import { describe, expect, it } from "vitest";
import { chunk, DEFAULT_TEXT, displayPhone, defaultText, fillMessage, guestLink, isLinkCode, shortLink, textForLanguage, whatsappLink } from "@/lib/outreach";
import { qrPath } from "@/lib/qr";

const vars = {
  name: "Shri. A. Joshi & family",
  nameMr: "श्री. अ. जोशी सहपरिवार",
  event: "Riya & Arjun's Wedding",
  eventMr: null,
  date: "13 December",
  dateMr: "१३ डिसेंबर",
  phone: "98765 43210",
  link: "https://pangat.example/r/abcDEF123_-xyz",
};

describe("messages", () => {
  it("fills every placeholder, falling back to English for missing Marathi", () => {
    const text = fillMessage(DEFAULT_TEXT.invite, vars);
    expect(text).toContain("नमस्कार श्री. अ. जोशी सहपरिवार!");
    expect(text).toContain("Riya & Arjun's Wedding साठी"); // event_mr missing → English name
    expect(text).toContain("by 13 December");
    expect(text).toContain("१३ डिसेंबर पर्यंत");
    expect(text.endsWith(vars.link)).toBe(true);
    expect(text).not.toMatch(/\{[a-z_]+\}/);
    expect(fillMessage(DEFAULT_TEXT.reminder, vars)).not.toMatch(/\{[a-z_]+\}/);
  });

  it("sends one link in the standard invitation, even with both languages", () => {
    const text = fillMessage(DEFAULT_TEXT.invite, { ...vars, cardMr: "https://c/mr", cardEn: "https://c/en" });
    expect(text.split("https://").length - 1).toBe(1);
    expect(text).not.toContain("https://c/");
  });

  it("puts card links where a custom text says, and drops a card line with no card", () => {
    const tpl = "नमस्कार!\nनिमंत्रण पत्रिका: {card_mr}\nकृपया कळवा: {link}\n\nHello!\nInvitation card: {card_en}\nReply: {link}";
    const both = fillMessage(tpl, { ...vars, cardMr: "https://c/mr", cardEn: "https://c/en" });
    expect(both).toContain("निमंत्रण पत्रिका: https://c/mr\nकृपया");
    expect(both).toContain("Invitation card: https://c/en\nReply");
    const none = fillMessage(tpl, vars);
    expect(none).not.toContain("निमंत्रण पत्रिका");
    expect(none).not.toContain("Invitation card");
    expect(none).toContain("नमस्कार!\nकृपया");
    const enOnly = fillMessage(tpl, { ...vars, cardEn: "https://c/en" });
    expect(enOnly).not.toContain("निमंत्रण पत्रिका");
    expect(enOnly).toContain("Invitation card: https://c/en");
  });

  it("makes short links for the reply page and the cards", () => {
    expect(shortLink("https://pangat.example/", "k3Xp9Qa2Lm")).toBe("https://pangat.example/i/k3Xp9Qa2Lm");
    expect(shortLink("https://pangat.example", "k3Xp9Qa2Lm", "mr")).toBe("https://pangat.example/i/k3Xp9Qa2Lm/mr");
    expect(isLinkCode("k3Xp9Qa2Lm")).toBe(true);
    expect(isLinkCode("k3Xp9Qa2L")).toBe(false);
    expect(isLinkCode("k3Xp9Qa2L-")).toBe(false);
  });

  it("leaves unknown braces alone and handles a missing phone", () => {
    expect(fillMessage("{phone}|{nope}|{name}", { ...vars, phone: null })).toBe("|{nope}|Shri. A. Joshi & family");
    // New _en names and the old unsuffixed ones fill the same.
    expect(fillMessage("{name_en}|{name}|{event_en}|{event}", vars)).toBe(`${vars.name}|${vars.name}|${vars.event}|${vars.event}`);
  });

  it("builds wa.me links from stored mobiles", () => {
    const link = whatsappLink("+919876543210", "Hello & नमस्कार\nline two");
    expect(link).toBe(`https://wa.me/919876543210?text=${encodeURIComponent("Hello & नमस्कार\nline two")}`);
    expect(decodeURIComponent(new URL(link!).searchParams.get("text")!)).toBe("Hello & नमस्कार\nline two");
    expect(whatsappLink(null, "x")).toBeNull();
    expect(whatsappLink("+12", "x")).toBeNull();
  });

  it("marks QR links so replies record the channel", () => {
    expect(guestLink("https://pangat.example/", "tok123", "qr")).toBe("https://pangat.example/r/tok123?s=q");
    expect(guestLink("https://pangat.example", "tok123", "link")).toBe("https://pangat.example/r/tok123");
    expect(guestLink("https://pangat.example", "tok123", "qr", "en")).toBe("https://pangat.example/r/tok123?s=q&l=en");
  });

  it("shows mobiles with their country code, as people write them", () => {
    expect(displayPhone("+919876543210")).toBe("+91 98765 43210");
    expect(displayPhone("+971527116808")).toBe("+971 52 711 6808");
    expect(displayPhone("+358504810188")).toBe("+358 50 481 0188");
    expect(displayPhone("+14155550123")).toBe("+1 415 555 0123");
    expect(displayPhone("+447700900123")).toBe("+44 7700 900123");
    expect(displayPhone("+6591234567")).toBe("+65 9123 4567");
    expect(displayPhone("+4915112345678")).toBe("+49 151 123 456 78");
    expect(displayPhone("+998901234567")).toBe("+998901234567");
    expect(displayPhone("98765")).toBe("98765");
    expect(displayPhone(null)).toBeNull();
  });

  it("pages slips eight to a sheet", () => {
    expect(chunk([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 8)).toEqual([[1, 2, 3, 4, 5, 6, 7, 8], [9, 10]]);
    expect(chunk([], 8)).toEqual([]);
  });
});

describe("QR codes", () => {
  it("draws exactly the dark modules of the encoded link", () => {
    const text = "https://pangat-tau.vercel.app/r/AbCdEfGhIjKlMnOpQrStUv?s=q";
    const { size, d } = qrPath(text);
    const { data } = encode(text, { ecc: "M", border: 0 });
    expect(size).toBe(data.length);
    const dark = data.flat().filter(Boolean).length;
    const painted = [...d.matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0);
    expect(painted).toBe(dark);
    expect(size).toBeLessThanOrEqual(41); // version 6 or smaller: prints sharply at 30 mm
  });
});

describe("textForLanguage", () => {
  const t = DEFAULT_TEXT.invite;
  it("keeps everything for Both", () => {
    expect(textForLanguage(t, "both")).toBe(t);
  });
  it("keeps the English paragraph and the link for English", () => {
    const en = textForLanguage(t, "en");
    expect(en).not.toMatch(/[ऀ-ॿ]/);
    expect(en).toContain("{name_en}");
    expect(en.trim().endsWith("{link}")).toBe(true);
  });
  it("keeps the Marathi paragraph and the link for Marathi", () => {
    const mr = textForLanguage(t, "mr");
    expect(mr).toContain("{name_mr}");
    expect(mr).not.toContain("Namaskar");
    expect(mr.trim().endsWith("{link}")).toBe(true);
  });
  it("sends a one-language custom text as written", () => {
    expect(textForLanguage("Hello {name_en}, reply here: {link}", "mr")).toBe("Hello {name_en}, reply here: {link}");
  });
});

describe("defaultText for an English-only event", () => {
  it("has no Marathi and keeps the link", () => {
    for (const kind of ["invite", "reminder"] as const) {
      const text = defaultText(kind, "birthday", null);
      expect(text).not.toMatch(/[\u0900-\u097F]/);
      expect(text).toContain("{link}");
    }
  });
});

describe("defaultText for a Hindi event", () => {
  it("is in Hindi and English, with the party wording", () => {
    const text = defaultText("invite", "birthday", "hi");
    expect(text).toContain("सादर निमंत्रण");
    expect(text).toContain("कार्यक्रम की जानकारी देखने");
    expect(text).not.toContain("पाहण्यासाठी");
    expect(text).toContain("You are warmly invited");
    expect(defaultText("reminder", "birthday", "hi")).toContain("आपका जवाब");
  });
});

describe("defaultText for a trip", () => {
  const vars = { name: "Rohit", nameMr: null, event: "Lonavala", eventMr: null, link: "https://p/i/x", date: "5 February", dateMr: "५", phone: null, days: "19 to 21 February", daysMr: "19 ते 21 फेब्रुवारी" };
  it("gives the days and asks which ones they'll join, in every language", () => {
    for (const lang of [null, "mr", "hi"] as const) {
      const text = fillMessage(defaultText("invite", "trip", lang), vars as Parameters<typeof fillMessage>[1]);
      expect(text).toContain("Lonavala, 19 to 21 February. Open this link to tell us how many of you are coming and on which days, by 5 February:");
      expect(text).not.toMatch(/invitation card|पत्रिका|\{/);
      if (lang) expect(text).toContain("(19 ते 21 फेब्रुवारी)");
    }
  });
});
