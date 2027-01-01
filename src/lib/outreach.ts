/**
 * Getting the link to each household: printed slips (QR + short code) and
 * WhatsApp messages sent from a family member's own phone via wa.me links.
 * Pure helpers; no database.
 */

import type { SecondCode } from "./languages";
import type { InviteFor } from "./types";
import { COUNTRIES, splitPhone } from "./phone";

export type MessageKind = "invite" | "reminder";

/**
 * Placeholders hosts can use in the message texts. Every language has its own
 * suffix (_en, _mr) so more languages can be added later. The old unsuffixed
 * {name}, {event} and {date} still work in texts saved before (same as _en).
 */
export const PLACEHOLDERS = ["{name_en}", "{name_mr}", "{event_en}", "{event_mr}", "{date_en}", "{date_mr}", "{phone}", "{link}", "{card_mr}", "{card_en}"] as const;

/**
 * Direct invitation card links (owner, 19 Nov), optional: the standard text no longer uses them, since the
 * reply page shows the cards (20 Nov). A line holding one is left out when that card isn't there.
 */
export const CARD_PLACEHOLDERS = { mr: "{card_mr}", en: "{card_en}" } as const;

// Marathi first-draft wording: have a native reader check it, like src/lib/i18n.ts.
export const DEFAULT_TEXT: Record<MessageKind, string> = {
  // One link (owner, 20 Nov): it opens the reply page, which has the card buttons. Both languages share it.
  invite:
    "नमस्कार {name_mr}!\n" +
    "{event_mr} साठी आपणांस सस्नेह निमंत्रण. निमंत्रण पत्रिका पाहण्यासाठी आणि {date_mr} पर्यंत कोण कोण येणार ते कळवण्यासाठी ही लिंक उघडा:\n\n" +
    "Namaskar {name_en}!\n" +
    "You are warmly invited to {event_en}. Open this link to see the invitation card and tell us who's coming by {date_en}:\n\n" +
    "{link}",
  reminder:
    "नमस्कार {name_mr}!\n" +
    "{event_mr} साठी आपले उत्तर अजून आलेले नाही. कृपया {date_mr} पर्यंत या लिंकवर कळवा.\n\n" +
    "Namaskar {name_en}!\n" +
    "A gentle reminder: please tell us who's coming to {event_en} by {date_en}. It takes a minute:\n\n" +
    "{link}",
};

// Hindi, a first draft too; the English paragraphs are the same.
const HINDI_TEXT: Record<MessageKind, string> = {
  invite: DEFAULT_TEXT.invite.replace(
    /^[\s\S]*?\n\n/,
    "नमस्कार {name_mr}!\n{event_mr} के लिए आपको सादर निमंत्रण। निमंत्रण पत्रिका देखने और {date_mr} तक यह बताने के लिए कि कौन-कौन आएगा, यह लिंक खोलें:\n\n",
  ),
  reminder: DEFAULT_TEXT.reminder.replace(
    /^[\s\S]*?\n\n/,
    "नमस्कार {name_mr}!\n{event_mr} के लिए आपका जवाब अभी नहीं मिला है। कृपया {date_mr} तक इस लिंक पर बताएँ।\n\n",
  ),
};

type Words = Record<"day" | "trip", { en: string } & Record<SecondCode, string>>;
// Once the host has chosen who each invitation is for (owner, 1 Jan 2027). The Marathi and Hindi are drafts.
const FOR_TEXT: Record<InviteFor, Words> = {
  family: {
    day: {
      en: "You and your family are warmly invited to {event_en}. Open this link to see the details and tell us how many of you are coming by {date_en}:",
      mr: "{event_mr} साठी आपणांस सहकुटुंब सस्नेह निमंत्रण. आपण किती जण येणार ते {date_mr}पर्यंत कळवण्यासाठी ही लिंक उघडा:",
      hi: "{event_mr} के लिए आपको सपरिवार सादर निमंत्रण। {date_mr} तक यह बताने के लिए कि आप में से कितने आएँगे, यह लिंक खोलें:",
    },
    trip: {
      en: "You and your family are warmly invited to {event_en}, {days_en}. Open this link to tell us how many of you are coming and on which days, by {date_en}:",
      mr: "{event_mr} ({days_mr}) साठी आपणांस सहकुटुंब सस्नेह निमंत्रण. आपण किती जण आणि कोणत्या दिवशी येणार ते {date_mr}पर्यंत कळवण्यासाठी ही लिंक उघडा:",
      hi: "{event_mr} ({days_mr}) के लिए आपको सपरिवार सादर निमंत्रण। {date_mr} तक यह बताने के लिए कि आप में से कितने और किन दिनों आएँगे, यह लिंक खोलें:",
    },
  },
  person: {
    day: {
      en: "You are warmly invited to {event_en}. This invitation is for you alone. Open this link to see the details and tell us if you're coming by {date_en}:",
      mr: "{event_mr} साठी आपणांस सस्नेह निमंत्रण. हे निमंत्रण फक्त आपल्यासाठी आहे. आपण येणार का ते {date_mr}पर्यंत कळवण्यासाठी ही लिंक उघडा:",
      hi: "{event_mr} के लिए आपको सादर निमंत्रण। यह निमंत्रण सिर्फ़ आपके लिए है। {date_mr} तक यह बताने के लिए कि आप आ रहे हैं या नहीं, यह लिंक खोलें:",
    },
    trip: {
      en: "You are warmly invited to {event_en}, {days_en}. This invitation is for you alone. Open this link to tell us if you're coming and on which days, by {date_en}:",
      mr: "{event_mr} ({days_mr}) साठी आपणांस सस्नेह निमंत्रण. हे निमंत्रण फक्त आपल्यासाठी आहे. आपण येणार का आणि कोणत्या दिवशी ते {date_mr}पर्यंत कळवण्यासाठी ही लिंक उघडा:",
      hi: "{event_mr} ({days_mr}) के लिए आपको सादर निमंत्रण। यह निमंत्रण सिर्फ़ आपके लिए है। {date_mr} तक यह बताने के लिए कि आप आ रहे हैं या नहीं और किन दिनों, यह लिंक खोलें:",
    },
  },
};
const REMINDER_ONE = {
  en: "A gentle reminder: please tell us if you're coming to {event_en} by {date_en}. It takes a minute:",
  mr: "{event_mr} साठी आपले उत्तर अजून आलेले नाही. कृपया {date_mr}पर्यंत या लिंकवर कळवा.",
  hi: "{event_mr} के लिए आपका जवाब अभी नहीं मिला है। कृपया {date_mr} तक इस लिंक पर बताएँ।",
};
const PERSON_REMINDER: Words = { day: REMINDER_ONE, trip: REMINDER_ONE };

/** The built-in text for an event's kind: only a wedding has an invitation card to see (the Marathi is a draft). */
export function defaultText(kind: MessageKind, eventKind: string, second: SecondCode | null = "mr", inviteFor: InviteFor | null = null): string {
  if (inviteFor && (kind === "invite" || inviteFor === "person")) {
    const words = (kind === "invite" ? FOR_TEXT[inviteFor] : PERSON_REMINDER)[eventKind === "trip" ? "trip" : "day"];
    return [...(second ? [`नमस्कार {name_mr}!\n${words[second]}`] : []), `Namaskar {name_en}!\n${words.en}`, "{link}"].join("\n\n");
  }
  const base = second === "hi" ? HINDI_TEXT[kind] : DEFAULT_TEXT[kind];
  const text = second ? base : textForLanguage(base, "en");
  if (eventKind === "wedding" || kind !== "invite") return text;
  if (eventKind === "trip") {
    return text
      .replace("{event_mr} के लिए आपको सादर निमंत्रण। निमंत्रण पत्रिका देखने और {date_mr} तक यह बताने के लिए कि कौन-कौन आएगा", "{event_mr} ({days_mr}) के लिए आपको सादर निमंत्रण। {date_mr} तक यह बताने के लिए कि आप में से कितने और किन दिनों आएँगे")
      .replace("{event_mr} साठी आपणांस सस्नेह निमंत्रण. निमंत्रण पत्रिका पाहण्यासाठी आणि {date_mr} पर्यंत कोण कोण येणार ते कळवण्यासाठी", "{event_mr} ({days_mr}) साठी आपणांस सस्नेह निमंत्रण. आपण किती जण आणि कोणत्या दिवशी येणार ते {date_mr} पर्यंत कळवण्यासाठी")
      .replace("You are warmly invited to {event_en}. Open this link to see the invitation card and tell us who's coming by {date_en}:", "You are warmly invited to {event_en}, {days_en}. Open this link to tell us how many of you are coming and on which days, by {date_en}:");
  }
  return text
    .replace("निमंत्रण पत्रिका देखने", "कार्यक्रम की जानकारी देखने")
    .replace("निमंत्रण पत्रिका पाहण्यासाठी", "कार्यक्रमाची माहिती पाहण्यासाठी")
    .replace("to see the invitation card", "to see the details");
}

export interface MessageVars {
  name: string;
  nameMr: string | null;
  event: string;
  eventMr: string | null;
  date: string;
  dateMr: string;
  /** A trip's first to last day, for its invitation. */
  days?: string | null;
  daysMr?: string | null;
  phone: string | null;
  link: string;
  /** The invitation card links; null or missing when that card isn't uploaded (or not for this household). */
  cardMr?: string | null;
  cardEn?: string | null;
}

/** Fills {placeholders}; Marathi ones fall back to English when missing. Unknown braces are left alone. */
export function fillMessage(template: string, v: MessageVars): string {
  // A line with a card link that isn't there goes, label and all ("Invitation card: ").
  const lines = template.split("\n").filter((l) => !(l.includes(CARD_PLACEHOLDERS.mr) && !v.cardMr) && !(l.includes(CARD_PLACEHOLDERS.en) && !v.cardEn));
  template = lines.join("\n");
  const map: Record<string, string> = {
    "{name_en}": v.name,
    "{name_mr}": v.nameMr || v.name,
    "{event_en}": v.event,
    "{event_mr}": v.eventMr || v.event,
    "{date_en}": v.date,
    "{date_mr}": v.dateMr,
    "{days_en}": v.days ?? "",
    "{days_mr}": v.daysMr ?? v.days ?? "",
    // Older names, kept so texts saved before still fill in.
    "{name}": v.name,
    "{event}": v.event,
    "{date}": v.date,
    "{phone}": v.phone ?? "",
    "{link}": v.link,
    "{card_mr}": v.cardMr ?? "",
    "{card_en}": v.cardEn ?? "",
  };
  return template.replace(/\{[a-z_]+\}/g, (m) => map[m] ?? m);
}

/**
 * A household's message in its language (owner, 14 Nov): the texts are written
 * Marathi paragraph(s), then English. Paragraphs (split at blank lines) with
 * Devanagari are Marathi; those with other words (placeholders aside) are
 * English; the rest (the {link} line) always stays. English households get the
 * English paragraphs, Marathi ones the Marathi; Both, or a text that isn't
 * split that way, gets everything.
 */
export function textForLanguage(template: string, lang: "both" | "en" | "mr"): string {
  if (lang === "both") return template;
  const paras = template.split(/\n[ \t]*\n/);
  const kind = (p: string) => (/[\u0900-\u097F]/.test(p) ? "mr" : /[A-Za-z]/.test(p.replace(/\{[a-z_]+\}/g, "")) ? "en" : "any");
  const kept = paras.filter((p) => {
    const k = kind(p);
    return k === "any" || k === lang;
  });
  // Nothing in that language (e.g. a custom text in one language only): send it as written.
  if (!kept.some((p) => kind(p) === lang)) return template;
  return kept.join("\n\n");
}

/** https://wa.me/<digits>?text=… for an E.164 mobile; null without a usable number. */
export function whatsappLink(mobile: string | null, text: string): string | null {
  const digits = (mobile ?? "").replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** A guest's personal link. QR codes on slips carry ?s=q so the reply records the channel. */
export function guestLink(base: string, token: string, channel: "qr" | "link", lang?: "en" | "mr"): string {
  const q = new URLSearchParams();
  if (channel === "qr") q.set("s", "q");
  if (lang) q.set("l", lang); // a one-language slip opens the reply page in that language
  const qs = q.toString();
  return `${base.replace(/\/+$/, "")}/r/${token}${qs ? `?${qs}` : ""}`;
}

/**
 * The short links in WhatsApp messages (owner, 19 Nov; migration 0032): /i/<code> opens the reply page,
 * /i/<code>/mr or /en the invitation card. Ten letters and digits instead of the 22-character token.
 */
export function shortLink(base: string, linkCode: string, card?: "en" | "mr"): string {
  return `${base.replace(/\/+$/, "")}/i/${linkCode}${card ? `/${card}` : ""}`;
}

export function isLinkCode(value: string): boolean {
  return /^[A-Za-z0-9]{10}$/.test(value);
}

/**
 * A stored number the way people write it, always with its country code
 * (owner, 31 Dec): +91 98765 43210, +971 52 711 6808. A code that isn't in
 * the list, or a number stored without one, shows as stored.
 */
export function displayPhone(mobile: string | null): string | null {
  if (!mobile) return null;
  const { iso, local } = splitPhone(mobile);
  const digits = local.replace(/\D/g, "");
  const code = COUNTRIES.find((c) => c.iso === iso)!.code;
  if (!digits || mobile.replace(/\D/g, "") !== code + digits) return mobile;
  const cut = code === "91" ? [5] : code === "44" && digits.length === 10 ? [4] : ({ 7: [3], 8: [4], 9: [2, 5], 10: [3, 6] } as Record<number, number[]>)[digits.length] ?? [3, 6, 9];
  const parts = [0, ...cut].map((from, k) => digits.slice(from, cut[k])).filter(Boolean);
  return `+${code} ${parts.join(" ")}`;
}

/** Splits a list into pages of n (8 slips per A4 sheet). */
export function chunk<T>(items: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}
