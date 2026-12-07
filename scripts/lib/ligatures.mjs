// pdftotext and pdfminer both drop the Court's fi/fl ligature glyphs.
// The font names those glyphs "fi" and "fl", but the ToUnicode map does
// not point them at U+FB01/U+FB02, so the letters never reach the text.
// NFKC cannot restore a character that was omitted.
//
// What remains is repaired here, and only when it is safe. The extractor
// keeps the "f" and drops the i or l of fi/fl/ffi/ffl, so a token is
// changed only when it is not already an English word and exactly one
// insertion of i or l after an f is a dictionary word. Short capitalized
// names ("Fred", "Ames", "Sherman") are left alone. "fled" is a real word,
// so the dictionary step leaves it alone. A separate context rule turns
// that token into "filed" only when the surrounding words are a justice's
// designation or a document being filed. Every replacement and every
// ambiguous token is recorded.

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const DICTIONARY = new Set(require("wordlist-english").english);

export const ligatureLog = {
  replacements: [],
  ambiguous: [],
};

export function resetLigatureLog() {
  ligatureLog.replacements = [];
  ligatureLog.ambiguous = [];
}

function applyCase(original, lowerWord) {
  if (original === original.toUpperCase()) return lowerWord.toUpperCase();
  if (original[0] === original[0].toUpperCase()) {
    return lowerWord[0].toUpperCase() + lowerWord.slice(1);
  }
  return lowerWord;
}

function hasTripleConsonant(lower) {
  return /[bcdfghjklmnpqrstvwxz]{3,}/.test(lower);
}

// Short capitalized tokens are names ("Fred", "Ames") unless they contain
// the broken "ff" of a ligature ("Offce") or a consonant pile ("Frst").
function isProtectedName(core) {
  const title = core[0] === core[0].toUpperCase() && core.slice(1) === core.slice(1).toLowerCase();
  if (!title || core.length >= 6) return false;
  const lower = core.toLowerCase();
  if (lower.includes("ff") || hasTripleConsonant(lower)) return false;
  return true;
}

function candidatesFor(lower) {
  const found = new Set();
  // The text layer keeps the "f" and drops the rest of the ligature.
  for (let index = 0; index < lower.length; index += 1) {
    if (lower[index] !== "f") continue;
    for (const letter of ["i", "l"]) {
      const next = `${lower.slice(0, index + 1)}${letter}${lower.slice(index + 1)}`;
      if (DICTIONARY.has(next)) found.add(next);
    }
  }
  return [...found];
}

export function repairLigatureToken(core) {
  const lower = core.toLowerCase();
  if (DICTIONARY.has(lower)) return { text: core, status: "word" };
  if (core.length < 4) return { text: core, status: "short" };
  if (isProtectedName(core)) return { text: core, status: "name" };
  const candidates = candidatesFor(lower);
  if (candidates.length === 1) {
    return { text: applyCase(core, candidates[0]), status: "replaced", from: core, to: applyCase(core, candidates[0]) };
  }
  if (candidates.length > 1) {
    return { text: core, status: "ambiguous", candidates };
  }
  return { text: core, status: "unchanged" };
}

export function repairLigatures(text) {
  return String(text).replace(/[A-Za-z]{4,}/g, (token) => {
    const result = repairLigatureToken(token);
    if (result.status === "replaced") {
      const entry = { from: token, to: result.text };
      ligatureLog.replacements.push(entry);
      if (process.env.LIGATURE_LOG === "1") console.log(`ligature: ${token} -> ${result.text}`);
      return result.text;
    }
    if (result.status === "ambiguous") {
      const entry = { token, candidates: result.candidates };
      ligatureLog.ambiguous.push(entry);
      if (process.env.LIGATURE_LOG === "1") {
        console.log(`ligature ambiguous: ${token} (${result.candidates.join(", ")})`);
      }
    }
    return token;
  });
}

// "filed" loses its i and lands as the real word "fled". Change it when the
// surrounding words are a filing: a justice's designation, a paper being
// filed, a passive or participial "was fled" / "still fled", "the fled",
// a hyphenated "-fled", or a noun then "fled in/after/before/...".
// "fled the country" stays "fled".
const FILING = String.raw`opinions?|concurring|dissenting|statements?|briefs?|petitions?|motions?|complaints?|applications?|suits?|lawsuits?|charges?|appeals?`;
const FILED_AFTER = String.raw`\s+(?:(?:a|an|the|their|his|her|its|this)\s+)?(?:(?!(?:${FILING})\b)[\w-]+\s+){0,2}(?:${FILING})\b|\s+for\s+bankruptcy\b`;
const FILED_BEFORE = String.raw`(?:(?:shall|must)\s+be|be|is|was|were|been|being)(?:\s+(?:timely|already|originally|still))?\s+|timely\s+|already\s+|originally\s+|still\s+|when\s+`;
const NOT_A_FLEEING_SUBJECT = String.raw`he|she|they|we|i|it|who`;

function filedWord(word) {
  return word[0] === "F" ? "Filed" : "filed";
}

export function restoreFiledInContext(text) {
  let result = String(text);
  result = result.replace(/([A-Za-z]-)fled\b/gi, (match, prefix) => prefix + filedWord(match.slice(prefix.length)));
  result = result.replace(/\bthe fled\b/gi, (match) => match.replace(/fled/i, filedWord));
  const marked = new RegExp(
    `(?:C\\.\\s*J\\.|JJ\\.|J\\.),\\s*fled\\b|(?:${FILED_BEFORE})fled\\b|\\bfled(?=${FILED_AFTER})`,
    "gi",
  );
  result = result.replace(marked, (match) => match.replace(/fled/i, filedWord));
  const nounThenPrep = new RegExp(
    `(\\b(?!(?:${NOT_A_FLEEING_SUBJECT})\\b)[A-Za-z0-9][A-Za-z0-9()'’.-]*\\s+)fled(?=\\s+(?:in|after|before|within|under|by|not)\\b)`,
    "gi",
  );
  result = result.replace(nounThenPrep, (match, prefix) => prefix + filedWord(match.slice(prefix.length)));
  return result;
}
