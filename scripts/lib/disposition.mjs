// Read the Court's disposition from a slip opinion.
//
// The Reporter prints it as a short judgment line in the syllabus, for
// example "117 F. 4th 389, reversed and remanded." or "Affirmed."
// A per curiam, a dismissal as improvidently granted, a decree, or an
// application often has no such line. Those state the result at the end
// of the order ("The writ of certiorari is dismissed as improvidently
// granted.", "The application for stay is granted.").
//
// This file copies that result and drops the lower-court citation.
// It does not guess. If neither the syllabus line nor the order states
// a disposition this program knows how to read, the case is left blank.

import { repairLigatures, restoreFiledInContext } from "./ligatures.mjs";

const VERB = String.raw`(?:affirmed|reversed|vacated|remanded|dismissed)(?:\s+in\s+part)?(?:\s*\([^)]{1,80}\))?`;
const MERITS = new RegExp(
  String.raw`^${VERB}(?:\s*,\s*${VERB})*(?:\s*,?\s+and\s+${VERB})?(?:\s+and\s+${VERB})*$`,
  "i",
);

const CLAUSE_PATTERNS = [
  MERITS,
  /^dismissed\s+as\s+improvidently\s+granted$/i,
  /^certiorari\s+dismissed(?:\s+as\s+improvidently\s+granted)?(?:\s+and\s+stays\s+vacated)?$/i,
  /^applications?\s+for\s+(?:an?\s+|partial\s+)?(?:stays?|injunction)(?:\s+pending\s+further\s+proceedings)?\s+(?:granted|denied)(?:\s+in\s+part)?(?:\s+and\s+(?:granted|denied)\s+in\s+part)?(?:\s+as\s+moot)?$/i,
  /^applications?\s+(?:granted|denied)\s+in\s+part(?:\s+and\s+(?:granted|denied)\s+in\s+part)?$/i,
  /^stay\s+(?:granted|denied)(?:\s+as\s+moot)?$/i,
  /^certiorari\s+granted$/i,
  /^exceptions?\s+(?:sustained|overruled)$/i,
  /^(?:[A-Z][A-Za-z'’]+\s+){0,4}(?:cross-)?motion\s+for\s+judgment\s+on\s+the\s+pleadings\s+(?:granted|denied)$/,
  /^(?:both\s+)?cases\s+remanded$/i,
  /^first\s+interim\s+report\s+and\s+order\s+adopted\s+to\s+the\s+extent\s+consistent\s+with\s+this\s+opinion$/i,
  /^exceptions\s+to\s+(?:the\s+)?special\s+master(?:'s)?\s+first\s+interim\s+report\s+overruled$/i,
];

// A reporter citation the syllabus glues onto the judgment line.
// "117 F. 4th 389,", "553 P. 3d 985,", "860 Fed. Appx. 544,", "251 Ariz. 203,".
const REPORTER = String.raw`(?:F\.\s*(?:2d|3d|4th|Supp\.(?:\s*(?:2d|3d))?)|Fed\.\s*Appx\.|U\.\s*S\.|S\.\s*Ct\.|L\.\s*Ed\.\s*2d|P\.\s*(?:2d|3d)|A\.\s*(?:2d|3d)|S\.\s*E\.\s*(?:2d|3d)|N\.\s*E\.\s*(?:2d|3d)|N\.\s*W\.\s*(?:2d|3d)|S\.\s*W\.\s*(?:2d|3d)|So\.\s*(?:2d|3d)|Cal\.\s*App\.\s*\d+[a-z]+|Cal\.\s*Rptr\.\s*3d|Wis\.\s*2d|N\.\s*Y\.\s*(?:2d|3d)|Wash\.\s*2d)`;

const REPORTER_CITE = new RegExp(
  String.raw`^(?:and\s+)?(?:\d[\d,]*\s+)?(?:[A-Z][a-z]+\.\s+)?${REPORTER}\s+\d+[a-z]*(?:\s*\([^)]{0,80}\))?(?:\s+and\s+\d+[a-z]*(?:\s*\([^)]{0,80}\))?)*\s*(?:,\s*)?$`,
  "i",
);
const REPORTER_CITE_PREFIX = new RegExp(
  String.raw`^(?:and\s+)?(?:\d[\d,]*\s+)?(?:[A-Z][a-z]+\.\s+)?${REPORTER}\s+\d+[a-z]*(?:\s*\([^)]{0,80}\))?(?:\s+and\s+\d+[a-z]*(?:\s*\([^)]{0,80}\))?)*\s*,\s*`,
  "i",
);

const LINEUP = /\b[A-Z][A-Za-z'’.-]{1,24},\s+(?:J\.|C\.\s*J\.),\s+(?:delivered|announced|filed an opinion)\b/;

const ABBREV = new Set([
  "pp", "p", "no", "nos", "id", "jr", "sr", "mr", "ms", "mrs", "dr",
  "inc", "co", "corp", "ltd", "art", "cl", "ed", "supp", "app", "appx",
  "fed", "cal", "rptr", "wis", "wash", "so", "ct", "rev", "stat", "dept",
  "gen", "op", "vol", "ch", "pt", "seq", "cir", "cf", "al", "etc", "st",
  "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sept", "oct", "nov", "dec",
  "assoc", "assn", "univ", "nat", "am", "tr",
  "ala", "ariz", "ark", "colo", "conn", "del", "fla", "ga", "haw", "ill",
  "ind", "kan", "ky", "la", "me", "md", "mass", "mich", "minn", "miss",
  "mo", "mont", "neb", "nev", "okla", "ore", "pa", "tenn", "tex", "utah",
  "vt", "va", "wyo", "iowa", "ohio", "nm", "ida",
]);

function sentenceCase(value) {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function flattenForDisposition(text) {
  let cleaned = String(text).replace(/\u00ad/g, "");
  cleaned = cleaned.replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl");
  cleaned = cleaned.replace(/([A-Za-z]{2,})-\s*(?:\r?\n\s*)?Per Curiam\s*(?:\r?\n\s*)?([a-z]{2,})/g, "$1$2");
  cleaned = cleaned.replace(/([A-Za-z])-\r?\n\s*([A-Za-z])/g, "$1$2");
  cleaned = cleaned.replace(/Page\s+Proof\s+Pending\s+Publication/gi, " ");
  cleaned = cleaned.replace(/Cite as:\s*\d+\s+U\.\s*S\.\s+(?:_+\s*)?(?:\d+|\d*\s*_*)\s*\(\d{4}\)(?:\s+\d+)?/gi, " ");
  cleaned = cleaned.replace(/\bOCTOBER TERM,?\s*\d{4}\b/g, " ");
  cleaned = cleaned.replace(/\f/g, " ");
  // The bound-volume note at the end of a preliminary print. A syllabus
  // citation to a Restatement "Reporter's Note" is a different sentence
  // and has to stay, or the judgment line after it is cut off.
  cleaned = cleaned.replace(/\bReporter['’]s Note\s+The attached\b[\s\S]*$/i, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  return restoreFiledInContext(repairLigatures(cleaned));
}

function splitSentences(text) {
  const sentences = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== ".") continue;
    let depth = 0;
    for (let paren = 0; paren < index; paren += 1) {
      if (text[paren] === "(") depth += 1;
      else if (text[paren] === ")") depth -= 1;
    }
    if (depth > 0) continue;
    let cursor = index - 1;
    while (cursor >= start && /[A-Za-z]/.test(text[cursor])) cursor -= 1;
    const word = text.slice(cursor + 1, index);
    // "U. S." and "F." are abbreviations. A period after a page number
    // ("Pp. 932–936.") is the end of that sentence, so the judgment line
    // that follows can be read on its own.
    if (word.length === 1) continue;
    if (word.length > 1 && ABBREV.has(word.toLowerCase())) continue;
    const after = text.slice(index + 1);
    if (after.trim() === "" || /^\s+(?:[A-Z0-9“"'(–—-]|No\.)/.test(after)) {
      const sentence = text.slice(start, index + 1).trim();
      if (sentence) sentences.push(sentence);
      start = index + 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences;
}

function lastSentence(text) {
  const sentences = splitSentences(text);
  return sentences.length ? sentences[sentences.length - 1] : "";
}

function takeDocket(token) {
  return token.replace(/–/g, "-").replace(/\s+/g, " ").replace(/\s*,\s*$/, "").trim();
}

function stripCitations(clause) {
  let rest = clause.trim();
  const docket = [];
  for (let guard = 0; guard < 10; guard += 1) {
    const fullNo = rest.match(/^(?:and\s+)?(Nos?\.\s+[\dA-Za-z–\-]+)\s*,\s*/i);
    if (fullNo) {
      docket.push(takeDocket(fullNo[1]));
      rest = rest.slice(fullNo[0].length).trim();
      continue;
    }
    const shortNo = rest.match(/^(?:and\s+)?([–\-]\d+)\s*,\s*/);
    if (shortNo) {
      docket.push(takeDocket(shortNo[1]));
      rest = rest.slice(shortNo[0].length).trim();
      continue;
    }
    const stateDocket = rest.match(/^\d{4}[–\-]\d+\s*\([^)]{0,80}\)\s*,\s*/);
    if (stateDocket) {
      rest = rest.slice(stateDocket[0].length).trim();
      continue;
    }
    if (REPORTER_CITE.test(rest)) {
      rest = "";
      break;
    }
    const prefixed = rest.replace(REPORTER_CITE_PREFIX, "").trim();
    if (prefixed !== rest) {
      rest = prefixed;
      continue;
    }
    const stateVol = rest.replace(/^(?:and\s+)?\d[\d,]*\s+[A-Z][a-z]+\.\s+\d+[a-z]*\s*,\s*/, "").trim();
    if (stateVol !== rest) {
      rest = stateVol;
      continue;
    }
    const initialReport = rest.replace(/^(?:and\s+)?\d[\d,]*\s+(?:[A-Z]\.\s+){1,3}\d+[a-z]*\s*,\s*/, "").trim();
    if (initialReport !== rest) {
      rest = initialReport;
      continue;
    }
    const wl = rest.replace(/^(?:and\s+)?\d{3,4}\s+[A-Z]{2,}\s+\d+\s*,\s*/, "").trim();
    if (wl !== rest) {
      rest = wl;
      continue;
    }
    const parenPage = rest.replace(/^(?:and\s+)?\d+[a-z]*\s*\([^)]{0,60}\)\s*,\s*/, "").trim();
    if (parenPage !== rest) {
      rest = parenPage;
      continue;
    }
    const andNumber = rest.replace(/^and\s+[\d\u2013\u2014-]+\s*,\s*/, "").trim();
    if (andNumber !== rest) {
      rest = andNumber;
      continue;
    }
    break;
  }
  return { text: rest.replace(/^and\s+/i, "").trim(), docket };
}

function isDispositionClause(text) {
  return CLAUSE_PATTERNS.some((pattern) => pattern.test(text));
}

function scrubRunningHead(text) {
  let result = text.replace(/\bOpinion of the Court\b/g, " ");
  result = result.replace(/\bSyllabus\b/g, " ");
  result = result.replace(/(?:^|\s)\d{1,4}\s+(?:[A-Z][A-Z0-9'’,.&-]{1,24}\s+){0,10}v\.\s+(?:[A-Z][A-Z0-9'’,.&-]{1,24}\s+){0,10}/g, " ");
  result = result.replace(/^\d{1,3}\s+(?=\d)/, "");
  return result.replace(/\s+/g, " ").trim();
}

function parseDispositionSentence(sentence, { keepDockets = false } = {}) {
  if (!sentence) return null;
  let text = scrubRunningHead(sentence.replace(/\s+/g, " ").trim());
  text = text.replace(/^\*+\s*/, "").replace(/\s*\*+$/, "").trim();
  // Slip syllabi join two reporter lines with "&" rather than a semicolon:
  // "45 F. 4th 359 & No. 22–1219, 62 F. 4th 621, vacated and remanded."
  text = text.replace(/\s+&\s+(?=No\.)/gi, ", ");
  if (!text || text.length > 500) return null;
  if (/^(?:Held|Because|The|This|These|That|Under|We |But |Although|However|Petitioners|Respondents|Plaintiffs|In |To )\b/.test(text)) {
    return null;
  }
  if (/\b(?:because|however|although|we hold|the Court holds|Pp?\.\s*\d)\b/i.test(text)) return null;
  text = text.replace(/\s*Reported below:.*$/i, "").trim();
  text = text.replace(/\.$/, "").trim();
  if (!text) return null;

  const pieces = text.split(/\s*;\s*/).map((piece) => piece.trim()).filter(Boolean);
  const cleaned = [];
  const dockets = [];
  for (const piece of pieces) {
    const stripped = stripCitations(piece);
    // "No. 22–277, 34 F. 4th 1196; No. 22–555, 49 F. 4th 439, vacated"
    // puts a citation alone before the semicolon. That piece is not a
    // second disposition.
    if (!stripped.text) continue;
    if (!isDispositionClause(stripped.text)) return null;
    cleaned.push(stripped.text);
    dockets.push(stripped.docket);
  }
  if (cleaned.length === 0) return null;
  const same = cleaned.every((clause) => clause.toLowerCase() === cleaned[0].toLowerCase());
  if (same) return sentenceCase(cleaned[0]);
  const lead = /^(?:affirmed|reversed|vacated|remanded|dismissed|both|cases|application|stay|certiorari|and)\b/i;
  return cleaned.map((clause, index) => {
    const prefix = keepDockets && dockets[index].length ? `${dockets[index].join(", ")}, ` : "";
    let body = clause;
    if (index === 0 && !prefix) body = sentenceCase(clause);
    else if (lead.test(clause)) body = `${clause.charAt(0).toLowerCase()}${clause.slice(1)}`;
    else body = sentenceCase(clause);
    return `${prefix}${body}`;
  }).join("; ");
}

function syllabusRegion(flat) {
  const syllabusAt = flat.search(/\bSyllabus\b/);
  const lineup = LINEUP.exec(flat);
  let perCuriamAt = -1;
  const perCuriam = /\bPer Curiam\./g;
  let match = perCuriam.exec(flat);
  while (match) {
    const before = flat.slice(Math.max(0, match.index - 700), match.index);
    if (parseDispositionSentence(lastSentence(before))) {
      perCuriamAt = match.index;
      break;
    }
    match = perCuriam.exec(flat);
  }
  // A per curiam syllabus ends at "Per Curiam." even when the line above
  // is the Held paragraph rather than the judgment line. Use the first
  // "Per Curiam." that follows the syllabus header.
  if (perCuriamAt < 0 && syllabusAt >= 0) {
    const after = flat.slice(syllabusAt);
    const found = after.search(/\bPer Curiam\./);
    if (found >= 0) perCuriamAt = syllabusAt + found;
  }

  const arguedAt = flat.search(/\bargued the cause\b/i);
  const cuts = [lineup?.index ?? -1, perCuriamAt, arguedAt].filter((index) => index >= 0);
  if (syllabusAt < 0 && perCuriamAt < 0 && !lineup && arguedAt < 0) return "";
  if (cuts.length === 0) return "";
  const cut = Math.min(...cuts);
  const start = syllabusAt >= 0 && syllabusAt < cut ? syllabusAt : 0;
  return flat.slice(start, cut);
}

function syllabusDisposition(flat) {
  const region = syllabusRegion(flat);
  if (!region) return null;
  const sentences = splitSentences(region);
  const terminal = parseDispositionSentence(sentences[sentences.length - 1] ?? "", { keepDockets: true });
  if (terminal) return terminal;
  const found = [];
  for (const sentence of sentences) {
    const parsed = parseDispositionSentence(sentence, { keepDockets: true });
    if (parsed) found.push(parsed);
  }
  if (found.length > 0) return found[found.length - 1];
  // "Decided June 27, 2024* Certiorari dismissed and stays vacated."
  // has no period before the judgment line, so it is not its own sentence.
  const embedded = region.match(/Certiorari dismissed(?:\s+as\s+improvidently\s+granted)?(?:\s+and\s+stays\s+vacated)?|Certiorari granted;\s*[^.]{0,240}/i);
  if (!embedded) return null;
  return parseDispositionSentence(embedded[0].endsWith(".") ? embedded[0] : `${embedded[0]}.`, { keepDockets: true });
}

function enrichFromOrder(label, flat) {
  if (!label || !/certiorari dismissed/i.test(label)) return label;
  if (!/dismissed as improvidently granted/i.test(flat)) return label;
  const stays = /stays vacated/i.test(label)
    || /dismissed as improvidently granted,\s+and the stays\b[^.]{0,100}\bare vacated/i.test(flat);
  if (stays) return "Dismissed as improvidently granted, and stays vacated";
  return "Dismissed as improvidently granted";
}

function decretalWindow(flat) {
  const ordered = flat.search(/\bIt is so ordered\b/);
  if (ordered < 0) return "";
  const window = flat.slice(Math.max(0, ordered - 2800), ordered);
  const star = window.lastIndexOf("* * *");
  return (star >= 0 ? window.slice(star + 5) : window).replace(/\s+/g, " ").trim();
}

function opinionDisposition(flat) {
  const opening = flat.slice(0, 5000);
  if (/Final Decree Entered/i.test(opening) || /proposed final decree\b[^.]{0,280}\bis entered\b/i.test(opening)) {
    return "Decree entered";
  }
  if (/the judgment is affirmed by an equally divided Court/i.test(flat)) {
    return "Affirmed by an equally divided Court";
  }

  const body = decretalWindow(flat);
  if (!body) return null;

  if (/dismissed as improvidently granted/i.test(body)) {
    const stays = /stays\b[^.]{0,120}\bare vacated/i.test(body);
    return stays
      ? "Dismissed as improvidently granted, and stays vacated"
      : "Dismissed as improvidently granted";
  }

  if (/application for an injunction\b[^.]{0,100}\bis granted/i.test(body)) {
    const vacated = /\bjudgment\b[^.]{0,100}\bis vacated\b[^.]{0,60}\bremand/i.test(body);
    return vacated
      ? "Application for injunction granted; vacated and remanded"
      : "Application for injunction granted";
  }
  if (/application to vacate\b[^.]{0,220}\bis granted/i.test(body)) {
    return "Application to vacate granted";
  }
  if (/denies the [^.]{0,100}applications for partial stays/i.test(body)) {
    return "Applications for partial stays denied";
  }
  if (/applications for stays\b[^.]{0,80}\b(?:is|are) denied/i.test(body)) {
    return "Applications for stays denied";
  }
  if (/application for (?:a )?stay\b[^.]{0,220}\bis denied|application for stay\b[^.]{0,80}\bis denied/i.test(body)) {
    return "Application for stay denied";
  }
  if (/applications for (?:partial )?stays?\b[^.]{0,240}\bare granted/i.test(body)) {
    return "Applications for stay granted";
  }
  if (/application for (?:a |partial )?stay\b[^.]{0,240}\bis granted/i.test(body)
    || (/grant the application\b/i.test(body) && /stay/i.test(body))) {
    return "Application for stay granted";
  }
  if (/\bapplication\b/i.test(body) && /\b(?:is|are) stayed\b/i.test(body) && !/\b(?:is|are) denied\b/i.test(body)) {
    return "Application for stay granted";
  }

  // The judgment and the remand have to be in the same sentence. A later
  // "remand" in the decretal paragraph is not part of that judgment.
  const sentences = body.split(/(?<=\.)\s+/);
  const says = (sentence, pattern) => pattern.test(sentence);
  const reverse = /\b(?:is|was) reversed\b|\brevers(?:e|es|ed) (?:the\b[^.]{0,60})?\bjudgment\b/i;
  const vacate = /\b(?:is|was) vacated\b|\bvacat(?:e|es|ed) (?:the\b[^.]{0,60})?\bjudgment\b/i;
  const affirm = /\b(?:is|was) affirmed\b|\bwe affirm (?:the judgment|it)\b/i;
  const remand = /\bremand/i;
  for (let index = sentences.length - 1; index >= 0; index -= 1) {
    const sentence = sentences[index];
    if (says(sentence, reverse) && says(sentence, remand)) return "Reversed and remanded";
    if (says(sentence, vacate) && says(sentence, remand)) return "Vacated and remanded";
    if (says(sentence, affirm) && says(sentence, remand)) return "Affirmed and remanded";
  }
  for (let index = sentences.length - 1; index >= 0; index -= 1) {
    const sentence = sentences[index];
    if (says(sentence, reverse)) return "Reversed";
    if (says(sentence, vacate)) return "Vacated";
    if (says(sentence, affirm)) return "Affirmed";
  }
  return null;
}

/**
 * The Court's disposition, with the lower-court reporter citation removed.
 * Null when the opinion does not state one in a form this program can read.
 * @returns {{ disposition: string | null, source: "syllabus" | "opinion" | null }}
 */
export function extractDisposition(rawText) {
  const flat = flattenForDisposition(rawText);
  const fromSyllabus = syllabusDisposition(flat);
  if (fromSyllabus) {
    return { disposition: enrichFromOrder(fromSyllabus, flat), source: "syllabus" };
  }
  const fromOpinion = opinionDisposition(flat);
  if (fromOpinion) return { disposition: fromOpinion, source: "opinion" };
  return { disposition: null, source: null };
}
