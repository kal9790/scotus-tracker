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

// wordlist-english omits several Court spellings that the official PDFs
// print with fi/fl ligatures. These were checked against the printed
// slip or preliminary-print opinions, not guessed from the text layer.
const SUPPLEMENTAL_WORDS = new Set([
  "affirmance",
  "antitrafficking",
  "chaffin",
  "chafin",
  "conflate",
  "conflated",
  "conflates",
  "conflating",
  "dataflux",
  "factfinder",
  "factfinders",
  "factfinding",
  "feature",
  "features",
  "file-sharing",
  "filing",
  "filings",
  "fit",
  "fits",
  "fitting",
  "floodgate",
  "floodgates",
  "fulfill",
  "fulfilled",
  "fulfilling",
  "fulfills",
  "granfinanciera",
  "hilfiger",
  "inefficacious",
  "nonsuperfluous",
  "postconfinement",
  "recodified",
  "rifle",
  "rifles",
  "superfluous",
  "traffic",
  "trafficking",
]);

const NAME_LIGATURES = new Map([
  ["chafn", "Chafin"],
  ["chaffn", "Chaffin"],
  ["datafux", "Dataflux"],
  ["granfnanciera", "Granfinanciera"],
  ["hilfger", "Hilfiger"],
]);

// Printed opinions checked on supremecourt.gov. The text layer dropped a
// ligature or a hyphen; the page itself still shows the ordinary spelling.
const VERIFIED_TOKENS = new Map([
  ["fleatures", "features"],
  ["flesharing", "file-sharing"],
  ["ineffcatious", "inefficacious"],
  ["americancontrolled", "American-controlled"],
  ["blockburgersurmounting", "Blockburger-surmounting"],
  ["constructiverealization", "constructive-realization"],
  ["individualizedexplanation", "individualized-explanation"],
]);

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
      if (isDictionaryWord(next)) found.add(next);
    }
  }
  return [...found];
}

// "fle" is the leftover of the fi ligature in "file". Three-letter
// tokens are normally left alone, but a hyphenated compound such as
// "fle-sharing" has to restore that letter before the hyphen is judged.
export function repairShortLigature(core) {
  const lower = String(core || "").toLowerCase();
  if (lower.length < 3 || lower.length > 3) return core;
  if (isDictionaryWord(lower) || !lower.includes("f")) return core;
  const found = candidatesFor(lower);
  if (found.length !== 1) return core;
  return applyCase(core, found[0]);
}

export function repairLigatureToken(core) {
  const lower = core.toLowerCase();
  const named = NAME_LIGATURES.get(lower);
  if (named) return { text: applyCase(core, named.toLowerCase()), status: "replaced", from: core, to: applyCase(core, named.toLowerCase()) };
  const verified = VERIFIED_TOKENS.get(lower);
  if (verified) {
    const text = verified.includes("-") || verified[0] === verified[0].toUpperCase()
      ? verified
      : applyCase(core, verified);
    return { text, status: "replaced", from: core, to: text };
  }
  if (isDictionaryWord(lower)) return { text: core, status: "word" };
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

// “fn[e]” is the syllabus word “fin[e]” after pdftotext drops the fi
// ligature. Editorial brackets the Reporter printed (“camp[ing]”) stay
// when the letters are already a dictionary word.
export function repairBracketLigatures(text) {
  return String(text).replace(/[A-Za-z]+(?:\[[A-Za-z]{1,12}\])+/g, (token) => {
    const letters = token.replace(/\[|\]/g, "");
    const repaired = insertLigatureLetter(letters);
    if (!repaired) return token;
    return spliceLigatureLetter(token, letters, repaired);
  });
}

function insertLigatureLetter(letters) {
  if (letters.length < 3 || letters.length > 28) return null;
  const lower = letters.toLowerCase();
  if (isDictionaryWord(lower)) return null;
  const found = new Set();
  for (let index = 0; index < lower.length; index += 1) {
    if (lower[index] !== "f") continue;
    for (const letter of ["i", "l"]) {
      const next = `${lower.slice(0, index + 1)}${letter}${lower.slice(index + 1)}`;
      if (isDictionaryWord(next)) found.add(next);
    }
  }
  if (found.size !== 1) return null;
  return applyCase(letters, [...found][0]);
}

function spliceLigatureLetter(token, letters, repaired) {
  let letterIndex = 0;
  let repairedIndex = 0;
  let insertAt = -1;
  let inserted = "";
  while (letterIndex < letters.length && repairedIndex < repaired.length) {
    if (letters[letterIndex].toLowerCase() === repaired[repairedIndex].toLowerCase()) {
      letterIndex += 1;
      repairedIndex += 1;
      continue;
    }
    insertAt = letterIndex;
    inserted = repaired[repairedIndex];
    break;
  }
  if (insertAt < 0) return token;
  let seen = 0;
  let out = "";
  for (const char of token) {
    if (char === "[" || char === "]") {
      out += char;
      continue;
    }
    if (seen === insertAt) out += inserted;
    out += char;
    seen += 1;
  }
  if (seen === insertAt) out += inserted;
  return out;
}

// Holding text also contains two- and three-letter leftovers ("fx", "fll")
// from the same dropped ligature. Lineup sentences do not use this pass.
export function repairHoldingLigatures(text) {
  const withLong = repairLigatures(text);
  return withLong.replace(/\b[A-Za-z]{2,3}\b/g, (token) => {
    const lower = token.toLowerCase();
    if (lower === "fx") return applyCase(token, "fix");
    if (token.length === 2) return token;
    if (isDictionaryWord(lower) || !lower.includes("f")) return token;
    const found = new Set();
    for (let index = 0; index < lower.length; index += 1) {
      if (lower[index] !== "f") continue;
      for (const letter of ["i", "l"]) {
        const next = `${lower.slice(0, index + 1)}${letter}${lower.slice(index + 1)}`;
        if (isDictionaryWord(next)) found.add(next);
      }
    }
    if (found.size !== 1) return token;
    return applyCase(token, [...found][0]);
  });
}

const DICTIONARY_WORDS = DICTIONARY;

export function isDictionaryWord(word) {
  const lower = String(word).toLowerCase();
  return DICTIONARY_WORDS.has(lower) || SUPPLEMENTAL_WORDS.has(lower);
}

// A line-break hyphen is usually a split word ("jurisdic-" / "tion").
// When both sides are already words, the hyphen belongs to a compound
// that happened to wrap ("aggregate-" / "benefits").
// "con-fates" is the wrap of "conflates" after the fl ligature dropped.
export function joinHyphenatedWords(leftWord, rightWord) {
  const left = repairShortLigature(repairLigatureToken(leftWord).text);
  const right = repairShortLigature(repairLigatureToken(rightWord).text);
  const combined = `${left}${right}`;
  if (isDictionaryWord(combined)) return combined;
  const repaired = repairLigatureToken(combined);
  if (repaired.status === "replaced") return repaired.text;
  if ((isDictionaryWord(left) || left.includes("-")) && isDictionaryWord(right)) {
    return `${left}-${right}`;
  }
  if (isDictionaryWord(leftWord) && isDictionaryWord(rightWord)) {
    return `${leftWord}-${rightWord}`;
  }
  return combined;
}

export function repairHyphenatedLigatures(text) {
  return String(text).replace(/\b([A-Za-z]+)-([A-Za-z]+)\b/g, (token, left, right) => {
    const joined = joinHyphenatedWords(left, right);
    return joined;
  });
}

export function repairLigatures(text) {
  const named = String(text).replace(/[A-Za-z]{4,}/g, (token) => {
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
  return repairHyphenatedLigatures(named);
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

// "filing" loses its i and lands as the real word "fling". Change it
// only in filing contexts, so the verb "fling" stays.
export function restoreFilingLigature(text) {
  let result = String(text).replace(/\b([Ff])lings?\b/g, (match, first, offset, whole) => {
    const before = whole.slice(Math.max(0, offset - 28), offset);
    const after = whole.slice(offset + match.length, offset + match.length + 28);
    const plural = /s$/i.test(match);
    const filing = `${first}iling${plural ? "s" : ""}`;
    if (/^\s+(?:deadline|suit|notice|notices|cabinet|cabinets)\b/i.test(after)) return filing;
    if (/\d+-day\s+$/i.test(before)) return filing;
    if (/\b(?:the|a|an|this|that|each|any|of|for|before|from|by|after|successive|premature|habeas|second|required|new|single|time)\s+$/i.test(before)) {
      return filing;
    }
    if (/['’]s\s+$/i.test(before)) return filing;
    if (/,\s+$/.test(before)) return filing;
    if (/^\s+(?:of|cannot|qualifies|does|periodic)\b/i.test(after)) return filing;
    if (/\bsuch as\s+$/i.test(before)) return filing;
    return match;
  });
  return result;
}

// "flatly" loses its l and lands as the real word "fatly". The printed
// opinions use "flatly" as a sentence adverb. "fatly" stays only if it
// is not in that adverbial position.
export function restoreFlatlyLigature(text) {
  return String(text).replace(/\b([Ff])atly\b(?=\s+(?:[“"‘']|overrule|prevent|contradict|reject|inconsistent|wrong|incorrect))/g, (_, first) => `${first}latly`);
}

// "fit" loses its i and lands as "ft". A measurement such as "10 ft"
// stays. Every saved syllabus use of bare "ft" is the verb or noun "fit".
export function restoreFitLigature(text) {
  return String(text).replace(/(^|[^0-9])\bft\b/g, "$1fit");
}

// "rifle" loses its l. "rife" is a real word, so change it only in the
// firearm phrases the syllabi actually print.
export function restoreRifleLigature(text) {
  return String(text)
    .replace(/\brifes\b/gi, (match) => (match[0] === "R" ? "Rifles" : "rifles"))
    .replace(/\bNew York State Rife\b/g, "New York State Rifle")
    .replace(/\brife(?='s\b|\b)/gi, (match, offset, whole) => {
      const window = whole.slice(Math.max(0, offset - 40), offset + match.length + 40);
      if (/\brife with\b/i.test(window)) return match;
      if (/\b(?:automatic|semiautomatic|bump|shooter|trigger|stock|grip|firearm|machinegun)\b/i.test(window)) {
        return match[0] === "R" ? "Rifle" : "rifle";
      }
      return match;
    });
}

export function restoreFlurryLigature(text) {
  return String(text).replace(/\bfurry of\b/gi, (match) => match.replace(/furry/i, "flurry"));
}

export function repairSavedOpinionText(text) {
  if (text == null) return text;
  return restoreFlurryLigature(
    restoreRifleLigature(
      restoreFitLigature(
        restoreFlatlyLigature(
          restoreFilingLigature(
            restoreFiledInContext(repairBracketLigatures(repairHoldingLigatures(String(text)))),
          ),
        ),
      ),
    ),
  );
}
