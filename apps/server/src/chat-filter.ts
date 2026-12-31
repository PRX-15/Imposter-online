/**
 * Chat rules (server side):
 *  - 1–200 characters
 *  - links, e-mail addresses and phone numbers are rejected
 *  - profanity (English, Hinglish, Devanagari) is masked with "•"; there are no strikes or mutes
 *
 * The word lists are a starter list: extend them in one place as new words show up.
 */

export const CHAT_MAX_LENGTH = 200;

const ENGLISH = [
  "fuck", "fucker", "motherfucker", "shit", "bullshit", "bitch", "bastard", "asshole", "dumbass", "jackass",
  "dick", "dickhead", "cunt", "pussy", "slut", "whore", "damn", "hell", "ass", "nigger", "nigga", "faggot",
  "fag", "retard", "wanker", "twat", "prick"
];

const HINGLISH = [
  "madarchod", "maderchod", "madrchod", "behenchod", "behnchod", "bhenchod", "bahenchod", "bsdk", "bkl",
  "mkc", "bhosdike", "bhosdika", "bhosdi", "bhosda", "chutiya", "chutiye", "chutia", "chut", "chutad",
  "gandu", "gaandu", "gand", "gaand", "lund", "lauda", "laude", "lawda", "lawde", "lode", "randi", "randwa",
  "harami", "haramzada", "haramzade", "haramkhor", "kamina", "kamine", "bakchod", "bakchodi", "jhant",
  "jhatu", "jhaatu", "chodu", "chudai", "bhadwa", "bhadwe", "bhadve"
];

const DEVANAGARI = [
  "मादरचोद", "बहनचोद", "भोसड़ीके", "भोसड़ी", "चूतिया", "चुतिया", "चूत", "गांडू", "गाँडू", "गांड", "गाँड", "लंड",
  "लौड़ा", "लौडा", "लोड़ा", "रंडी", "हरामी", "हरामज़ादा", "हरामजादा", "कमीना", "कमीने", "भड़वा", "झाँट", "चोदू",
  "चुदाई", "बकचोद"
];

const SUFFIXES = new Set(["s", "es", "ed", "er", "ers", "ing", "in", "y", "ie", "ies", "ish", "head", "hole"]);
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "+": "t" };

const collapseAll = (value: string) => value.replace(/(.)\1+/gu, "$1");
const collapseLong = (value: string) => value.replace(/(.)\1{2,}/gu, "$1$1");
const nfc = (value: string) => value.normalize("NFC");

interface Entry { exact: string; collapsed: string | null }
const buildEntries = (words: string[]): Entry[] =>
  words.map((word) => {
    const exact = nfc(word.toLowerCase());
    const collapsed = collapseAll(exact);
    return { exact, collapsed: collapsed.length >= 4 ? collapsed : null };
  });
const LATIN_ENTRIES = buildEntries([...ENGLISH, ...HINGLISH]);
const DEVANAGARI_ENTRIES = buildEntries(DEVANAGARI);

const isDevanagari = (value: string) => /[\u0900-\u097F]/u.test(value);
const leet = (value: string) => value.replace(/[0134578@$!+]/gu, (c) => LEET[c] ?? c);

function matchesEntries(rawToken: string, entries: Entry[], allowWildcard: boolean): boolean {
  const token = nfc(rawToken.toLowerCase());
  const mapped = isDevanagari(token) ? token : leet(token);
  const longCollapsed = collapseLong(mapped);
  const fullyCollapsed = collapseAll(mapped);
  for (const entry of entries) {
    if (longCollapsed === entry.exact) return true;
    if (entry.collapsed !== null && fullyCollapsed === entry.collapsed) return true;
    if (longCollapsed.startsWith(entry.exact) && SUFFIXES.has(longCollapsed.slice(entry.exact.length))) return true;
    if (allowWildcard && mapped.includes("*") && mapped.length === entry.exact.length) {
      let same = true;
      for (let i = 0; i < mapped.length; i++) if (mapped[i] !== "*" && mapped[i] !== entry.exact[i]) { same = false; break; }
      if (same) return true;
    }
  }
  return false;
}

const isProfane = (token: string): boolean =>
  matchesEntries(token, isDevanagari(token) ? DEVANAGARI_ENTRIES : LATIN_ENTRIES, true);

/** Replaces profane words with "•" (same length). Handles leetspeak, repeated letters, f*ck and f u c k. */
export function maskProfanity(text: string): string {
  const tokens = [...text.matchAll(/[\p{L}\p{M}\p{N}@$!*+]+/gu)].map((m) => ({ text: m[0], start: m.index ?? 0 }));
  const masked = new Array<boolean>(tokens.length).fill(false);
  tokens.forEach((token, i) => { if (isProfane(token.text)) masked[i] = true; });
  // Spaced or dotted letters: "f u c k", "s.h.i.t"
  let i = 0;
  while (i < tokens.length) {
    if (tokens[i].text.length !== 1) { i++; continue; }
    let j = i;
    while (j + 1 < tokens.length && tokens[j + 1].text.length === 1) j++;
    const runLength = j - i + 1;
    if (runLength >= 3 && runLength <= 12 && isProfane(tokens.slice(i, j + 1).map((t) => t.text).join(""))) {
      for (let k = i; k <= j; k++) masked[k] = true;
    }
    i = j + 1;
  }
  let out = "";
  let cursor = 0;
  tokens.forEach((token, index) => {
    if (!masked[index]) return;
    out += text.slice(cursor, token.start) + "•".repeat(token.text.length);
    cursor = token.start + token.text.length;
  });
  return out + text.slice(cursor);
}

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const toAsciiDigits = (value: string) => value.replace(/[०-९]/gu, (c) => String(DEVANAGARI_DIGITS.indexOf(c)));

const LINK_PATTERNS: RegExp[] = [
  /(?:https?:\/\/|ftp:\/\/|www\.)\S+/iu,
  /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/iu,
  /\b[a-z0-9-]{2,}(?:\.[a-z0-9-]{2,})*\.(?:com|net|org|in|io|co|me|app|gg|ly|xyz|info|dev|link|tv|ai|uk|ru|club|site|online|store|shop|live|chat|page|bio|gl)\b(?:\/\S*)?/iu,
  /\b(?:dot|d0t)\s*(?:com|net|org|in|io|me)\b/iu
];

export function containsLink(text: string): boolean {
  return LINK_PATTERNS.some((pattern) => pattern.test(text));
}

/** Seven or more digits in a row, ignoring spaces, dots, dashes and brackets between them. */
export function containsPhoneNumber(text: string): boolean {
  return /(?:\+?\d[\s().-]{0,2}){7,}/u.test(toAsciiDigits(text));
}

export type ChatCheck = { ok: true; text: string } | { ok: false; error: string };

export function checkChatMessage(raw: string): ChatCheck {
  const text = typeof raw === "string" ? raw.trim() : "";
  const length = Array.from(text).length;
  if (length === 0 || length > CHAT_MAX_LENGTH) {
    return { ok: false, error: `Messages must contain 1–${CHAT_MAX_LENGTH} characters.` };
  }
  if (containsLink(text) || containsPhoneNumber(text)) {
    return { ok: false, error: "Links and phone numbers are not allowed in chat." };
  }
  return { ok: true, text: maskProfanity(text) };
}
