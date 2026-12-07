// Turn the syllabus lineup into structured votes.
//
// A Supreme Court slip opinion opens with a syllabus. Near the end of
// that syllabus the Reporter of Decisions prints one short passage like:
//
//   Kavanaugh, J., delivered the opinion of the Court, in which Roberts,
//   C. J., and Thomas, Alito, Gorsuch, and Barrett, JJ., joined.
//
// This file reads that passage and nothing else. It does not guess.
// If the passage is missing, mixed, or does not account for every justice,
// the case is marked so the site can say so.

import { JUSTICES, justiceByLastName } from "../../src/lib/justices.mjs";
import { repairLigatures, restoreFiledInContext } from "./ligatures.mjs";

const LAST_NAMES = JUSTICES.map((justice) => justice.lastName).join("|");
const NAME_RE = new RegExp(`\\b(${LAST_NAMES})\\b`, "g");

const WITH_ROLES = new Set([
  "majority_author",
  "joined_majority",
  "joined_and_concurred",
  "joined_in_part",
  "judgment_author",
  "joined_judgment",
  "concur_judgment",
  "concurred",
]);

const AGAINST_ROLES = new Set(["dissent_author", "joined_dissent", "dissent_in_part"]);

const CANONICAL = new Map(JUSTICES.map((justice) => [justice.lastName.toLowerCase(), justice.lastName]));

export function normalizeOpinionText(text) {
  let cleaned = String(text).replace(/\u00ad/g, "");
  cleaned = cleaned.replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl");
  // Slip PDFs often break a word with a hyphen at the end of a line.
  // Do this before the general join, or "applica-\nPer Curiam\ntion" becomes "applicPer".
  cleaned = cleaned.replace(/([A-Za-z]{2,})-\s*(?:\r?\n\s*)?Per Curiam\s*(?:\r?\n\s*)?([a-z]{2,})/g, "$1$2");
  cleaned = cleaned.replace(/([A-Za-z])-\r?\n\s*([A-Za-z])/g, "$1$2");
  cleaned = cleaned.replace(/Page\s+Proof\s+Pending\s+Publication/gi, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  // Running heads sit in the middle of the lineup once line breaks are gone:
  // "Cite as", "Syllabus", "Opinion of the Court", a page's case name.
  return stripRunningHeads(repairJusticeBreaks(cleaned));
}

// Slip opinions repeat a header and footer on every page. After the line
// breaks are flattened, that text lands inside the quoted syllabus.
// Only the running head is removed. "the opinion of the Court" stays.
const CITE_AS = String.raw`Cite as:\s*\d+\s+U\.\s*S\.\s+(?:_+\s*)?\d*\s*\(\d{4}\)(?:\s+\d+)?`;

// A running head sometimes lands in the middle of a word, with no space:
// "congresCite as: 609 U. S. 422 (2026) 425 sional".
function removeHead(text, pattern, flags = "g") {
  const glued = new RegExp(`([a-z]{2,})(?:${pattern})\\s*([a-z]{2,})`, flags);
  let result = text.replace(glued, "$1$2");
  const spaced = new RegExp(`(?:^|\\s)\\d{0,3}\\s*(?:${pattern})`, flags);
  result = result.replace(spaced, " ");
  return result;
}

function stripRunningHeads(text) {
  let result = text;
  result = result.replace(/_{2,}/g, " ");
  result = removeHead(result, CITE_AS, "gi");
  result = removeHead(result, String.raw`Opinion of the Court`);
  result = removeHead(result, String.raw`OCTOBER TERM,?\s*\d{4}`);
  result = removeHead(result, String.raw`Syllabus`);
  result = result.replace(/\bSUPREME COURT OF THE UNITED STATES\b/g, " ");
  result = result.replace(/\bNOTICE:\s*/g, " ");
  result = result.replace(/\s+Per Curiam\b/g, " ");
  result = result.replace(/\bON (?:APPLICATION|WRIT|PETITION|APPEAL)\b(?:\s+[A-Z][A-Z]+)*/g, " ");
  result = result.replace(/\bNo\.\s+\d+[A-Za-z]*\d*\b/g, " ");
  result = result.replace(
    /\[(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}\]/g,
    " ",
  );
  result = stripCaptions(result);
  result = result.replace(/\s+/g, " ").trim();
  return restoreFiledInContext(repairLigatures(result));
}

// Running captions look like "586 COX COMMUNICATIONS, INC. v. SONY MUSIC
// ENTERTAINMENT". This walks out from each "v." instead of using a regex
// that can choke on a long opinion.
function stripCaptions(text) {
  const isWord = (token) => /^(?:[A-Z]{2,}[A-Z0-9&'’./-]*|[A-Z]\.)$/.test(token);
  let out = "";
  let i = 0;
  while (i < text.length) {
    const v = text.indexOf(" v. ", i);
    if (v < 0) {
      out += text.slice(i);
      break;
    }
    let start = v;
    let left = 0;
    let p = v;
    while (left < 16 && v - p < 180) {
      let q = p - 1;
      while (q >= i && text[q] === " ") q -= 1;
      if (q < i) break;
      const tokenEnd = q + 1;
      while (q >= i && /[A-Z0-9&'’./,-]/.test(text[q])) q -= 1;
      const token = text.slice(q + 1, tokenEnd).replace(/,+$/, "");
      if (/^\d{1,4}$/.test(token)) {
        start = q + 1;
        p = q + 1;
        continue;
      }
      if (!isWord(token)) break;
      start = q + 1;
      p = q + 1;
      left += 1;
    }
    let end = v + 4;
    let right = 0;
    let r = v + 4;
    while (right < 14 && r - v < 160) {
      while (r < text.length && text[r] === " ") r += 1;
      const tokenStart = r;
      while (r < text.length && /[A-Z0-9&'’./,-]/.test(text[r])) r += 1;
      if (r === tokenStart) break;
      const token = text.slice(tokenStart, r).replace(/,+$/, "");
      if (!isWord(token)) break;
      end = r;
      right += 1;
    }
    if (left >= 1 && right >= 1) {
      out += `${text.slice(i, start)} `;
      i = end;
    } else {
      out += text.slice(i, v + 4);
      i = v + 4;
    }
  }
  return out;
}

// Drop a counsel name or a stray initial that survived after the vote sentences.
function trimLineupNoise(text) {
  let result = stripRunningHeads(text);
  result = result.replace(/,?\s+\d+\s+U\.\s*S\.\s+\d+,?\s*$/i, "");
  // "post, p. 165 Lisa S." — a counsel name stuck to the page pin, with no period between them.
  result = result.replace(/(\d)\s+(?:[A-Z](?:\.|[a-z]+(?:-[A-Z][a-z]+)?))(?:\s+[A-Z](?:\.|[a-z]+(?:-[A-Z][a-z]+)?)){0,5}\.?\s*$/, "$1.");
  for (let pass = 0; pass < 8; pass += 1) {
    const match = result.match(/^(.*\.)\s+(\S[\s\S]*)$/);
    if (!match || !isNoiseTail(match[2])) break;
    result = match[1].trim();
  }
  return result.replace(/\s+/g, " ").trim();
}

function isNoiseTail(tail) {
  const trimmed = tail.trim().replace(/[.,\s]+$/, "");
  if (!trimmed) return false;
  if (/\breargued\b|\bargued the cause\b|\bon the briefs\b/i.test(trimmed)) return true;
  if (/\b(delivered|announced|filed|joined|took|concurr|dissent)\b/i.test(trimmed)) return false;
  if (/^\d+$/.test(trimmed)) return false;
  if (/^[A-Z]$/.test(trimmed)) return true;
  if (/^v\.?$/i.test(trimmed)) return true;
  if (/^Counsel\b/i.test(trimmed)) return true;
  if (/\bby appointment of the Court\b/i.test(trimmed)) return true;
  // "Henry C. Whitaker, Solicitor General of Florida", "Tobias S. Loss-Eaton".
  const name = "(?:[A-Z][a-z]+(?:-[A-Z][a-z]+)?|[A-Z]\\.?|Solicitor|General|of|and|,)";
  return new RegExp(`^(?:${name}|\\s)+$`).test(trimmed);
}

// "JACK- SON" and "Jack- 179 Cite as: … Syllabus son" are the same name
// split by a line break or a running header. Rejoin only known last names.
function repairJusticeBreaks(text) {
  let result = text;
  for (const { lastName } of JUSTICES) {
    for (let index = 2; index < lastName.length - 1; index += 1) {
      const left = lastName.slice(0, index);
      const right = lastName.slice(index);
      const broken = new RegExp(
        `${left}-\\s+(?:\\d+\\s+Cite as:.{0,90}?Syllabus\\s+)?${right}\\b`,
        "gi",
      );
      result = result.replace(broken, lastName);
    }
  }
  return result;
}

function namesIn(fragment) {
  const found = [];
  const re = new RegExp(NAME_RE.source, "gi");
  let match = re.exec(fragment);
  while (match) {
    const name = CANONICAL.get(match[1].toLowerCase());
    if (name && !found.includes(name)) found.push(name);
    match = re.exec(fragment);
  }
  return found;
}

// "in which Thomas, J., joined as to all but Part III–B" is a partial join.
// The justice is counted on that opinion's side, and the role says "in part".
function joinClauses(sentence) {
  const clauses = [];
  // A second "and in which" is a separate join, often "as to all but Part …".
  const pieces = sentence.split(/,\s+(?:and\s+)?in which\b/i);
  pieces.forEach((piece, index) => {
    const source = index === 0 ? piece : `in which ${piece}`;
    const match = source.match(/\bin which\b(.+?)\bjoined\b([^.]*)/i);
    if (!match) return;
    const partial = /as to all but|except|as to parts?\b/i.test(match[2]);
    for (const name of namesIn(match[1])) clauses.push({ name, partial });
  });
  return clauses;
}

function attachJoins(sentence) {
  const combined = sentence.match(/^(.*?)\bjoined that opinion in full,\s+and\s+(.*?)\bjoined except\b/i);
  if (combined) return { full: namesIn(combined[1]), partial: namesIn(combined[2]) };
  const full = [];
  const partial = [];
  const pieces = sentence.split(/;\s*(?:and\s+)?/i);
  let found = false;
  for (const piece of pieces) {
    if (/joined that opinion in full|joined in full/i.test(piece)) {
      full.push(...namesIn(piece.split(/\bjoined\b/i)[0]));
      found = true;
    } else if (/joined (?:all but|except|only as to|as to all but|parts?\b)/i.test(piece)) {
      partial.push(...namesIn(piece.split(/\bjoined\b/i)[0]));
      found = true;
    }
  }
  if (!found && /joined except/i.test(sentence)) {
    return { full: [], partial: namesIn(sentence.split(/joined except/i)[0]) };
  }
  return found ? { full, partial } : null;
}

function dedupeJoins(joins) {
  const seen = new Set();
  const result = [];
  for (const join of joins) {
    const key = `${join.name}:${join.partial}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(join);
  }
  return result;
}

function explicitJoinLists(sentence) {
  const attachment = attachJoins(sentence);
  if (!attachment) return [];
  // "in which … joined" is already parsed. Don't read those names a second time.
  const already = new Set(joinClauses(sentence).map((join) => join.name));
  return [
    ...attachment.full.filter((name) => !already.has(name)).map((name) => ({ name, partial: false })),
    ...attachment.partial.filter((name) => !already.has(name)).map((name) => ({ name, partial: true })),
  ];
}

function leadsIn(sentence) {
  const match = sentence.match(/^(.+?)\b(delivered|announced|filed|took|would)\b/i);
  const fragment = match ? match[1] : sentence;
  return namesIn(fragment);
}

// The vote sentence is already passed through restoreFiledInContext. This
// only repeats that context rule, so a genuine "fled" inside the chunk stays.
function restoreFiled(chunk) {
  return restoreFiledInContext(chunk);
}

function extractLineupChunk(flat) {
  // Slip opinions print the lineup in capital letters. Bound volumes use
  // title case. Either one is the same sentence.
  const start = flat.search(/[A-Z][A-Za-z]+, (?:J\.|C\. J\.), (?:delivered|announced) /i);
  if (start < 0) return "";
  const rest = flat.slice(start);
  const stops = [
    rest.search(/\bargued the cause\b/i),
    rest.search(/(?<=\.)\s+[A-Z][a-z]+(?:\s+[A-Z]\.?[a-z]*){1,3}\s+argued\b/),
    rest.search(/\bthis opinion is subject to formal revision\b/i),
    rest.search(/\bJUSTICE\s+[A-Z]+\s+(?:delivered|announced)\b/),
    rest.search(/\bJustice\s+[A-Z][a-z]+\s+(?:delivered|announced)\b/),
  ].filter((index) => index > 40);
  const stopsAlso = [
    rest.search(/\bCounsel\b/),
    rest.search(/\bSolicitor General\b/),
    rest.search(/\b(?:re)?argued\b/i),
    rest.search(/\bSUPREME COURT OF THE UNITED STATES\b/),
    rest.search(/\bON APPLICATION\b/),
    rest.search(/\bNOTICE:\b/),
  ].filter((index) => index > 40);
  const end = [...stops, ...stopsAlso].length ? Math.min(...stops, ...stopsAlso) : 1600;
  return trimLineupNoise(restoreFiled(rest.slice(0, end)).trim());
}

function splitSentences(chunk) {
  const parts = chunk.split(
    /\.\s+(?=[A-Z][A-Za-z]+(?:,\s+(?:J\.|C\. J\.)| and [A-Z][A-Za-z]+, JJ\.))/,
  );
  return parts
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .map((part) => (part.endsWith(".") ? part : `${part}.`));
}

function classify(sentence) {
  const lower = sentence.toLowerCase();
  const joins = joinClauses(sentence);
  const leads = leadsIn(sentence);
  if (lower.includes("took no part") && !/delivered|announced/.test(lower)) {
    return { kind: "recused", leads, joins };
  }
  const attachment = attachJoins(sentence);
  if (attachment && !/\b(filed|delivered|announced)\b/i.test(sentence)) {
    return { kind: "attach", leads: [], joins, attachment };
  }
  if (/in which all other members joined/i.test(lower)) {
    const except = sentence.match(/\bexcept\b([^.]*)/i);
    const recusedNames = except ? namesIn(except[1]) : [];
    return { kind: "all_others", leads, joins, recusedNames };
  }
  if (lower.includes("announced the judgment") || /opinion of the court except/.test(lower)) {
    const extra = explicitJoinLists(sentence);
    return { kind: "judgment", leads, joins: dedupeJoins([...joins, ...extra]) };
  }
  if (/delivered the opinion for a unanimous court/.test(lower)) {
    return { kind: "unanimous", leads, joins };
  }
  if (/delivered (?:the|an) opinion of the court/.test(lower)) {
    const extra = explicitJoinLists(sentence);
    return { kind: "majority", leads, joins: dedupeJoins([...joins, ...extra]) };
  }
  if (lower.includes("concurr") && lower.includes("dissent")) {
    return { kind: "mixed", leads, joins, concursInJudgment: fullConcurrenceInJudgment(lower) };
  }
  if (/concurr(?:ing|ed) in (?:the )?judgment/.test(lower)) return { kind: "concur_judgment", leads, joins };
  if (lower.includes("dissent")) return { kind: "dissent", leads, joins };
  if (lower.includes("concurr")) return { kind: "concurred", leads, joins };
  return { kind: "unknown", leads: namesIn(sentence), joins };
}

// "concurring in the judgment and dissenting in part" agrees with the result.
// "concurring in the judgment in part" does not: only some of the judgment.
function fullConcurrenceInJudgment(lower) {
  if (/concurr(?:ing|ed) in the judgment in part\b/.test(lower)) return false;
  return /concurr(?:ing|ed) in the judgment\b/.test(lower);
}

export function dispositionOf(role, concursInJudgment = false) {
  if (role === "recused") return "recused";
  if (role === "mixed") return concursInJudgment ? "majority" : "no_disposition";
  // Joining only part of a dissent does not say whether that part
  // seeks a different judgment. The overrides file fills those in.
  if (role === "dissent_in_part") return "no_disposition";
  if (WITH_ROLES.has(role)) return "majority";
  if (role === "dissent_author" || role === "joined_dissent") return "dissent";
  return "no_disposition";
}

export function judgmentSplitFrom(justices) {
  if (!justices) return null;
  let majority = 0;
  let dissent = 0;
  for (const justice of justices) {
    if (justice.disposition === "majority") majority += 1;
    else if (justice.disposition === "dissent") dissent += 1;
    else if (justice.disposition === "recused") continue;
    else return null;
  }
  if (majority + dissent === 0) return null;
  return `${majority}-${dissent}`;
}

function sideOf(role) {
  if (WITH_ROLES.has(role)) return "with";
  if (AGAINST_ROLES.has(role)) return "against";
  if (role === "mixed") return "mixed";
  if (role === "recused") return "out";
  return "unknown";
}

function mergeRole(previous, next) {
  if (!previous) return next;
  if (previous === next) return previous;
  const pair = new Set([previous, next]);
  if (pair.has("joined_majority") && pair.has("recused")) return "recused";
  if (pair.has("joined_majority") && (pair.has("concurred") || pair.has("joined_and_concurred"))) {
    return "joined_and_concurred";
  }
  if (pair.has("joined_in_part") && (pair.has("concurred") || pair.has("joined_and_concurred"))) {
    return "joined_in_part";
  }
  if (pair.has("majority_author") && (pair.has("concurred") || pair.has("joined_and_concurred"))) {
    return "majority_author";
  }
  if (pair.has("joined_judgment") && pair.has("concur_judgment")) return "concur_judgment";
  if (pair.has("joined_majority") && pair.has("joined_in_part")) return "joined_in_part";
  if (pair.has("joined_judgment") && pair.has("joined_in_part")) return "joined_in_part";
  if (pair.has("dissent_author") && (pair.has("joined_dissent") || pair.has("dissent_in_part"))) {
    return "dissent_author";
  }
  // A full join of any dissent wins over a partial join of a different
  // dissent. Monsalvo Velazquez: Kavanaugh joined Thomas only in part
  // and joined Alito and Barrett in full. The partial join must not
  // erase the full one.
  if (pair.has("joined_dissent") && pair.has("dissent_in_part")) return "joined_dissent";
  if (sideOf(previous) !== "unknown" && sideOf(previous) === sideOf(next)) {
    const rank = {
      majority_author: 6,
      judgment_author: 6,
      dissent_author: 6,
      joined_and_concurred: 5,
      concur_judgment: 4,
      concurred: 4,
      joined_in_part: 4,
      dissent_in_part: 4,
      joined_majority: 3,
      joined_judgment: 3,
      joined_dissent: 3,
      mixed: 3,
      recused: 1,
    };
    return (rank[previous] ?? 0) >= (rank[next] ?? 0) ? previous : next;
  }
  return null;
}

function roleFor(kind, isLead, partial) {
  if (kind === "recused") return "recused";
  if (kind === "majority" || kind === "unanimous" || kind === "all_others") {
    if (isLead) return "majority_author";
    return partial ? "joined_in_part" : "joined_majority";
  }
  if (kind === "judgment") {
    if (isLead) return "judgment_author";
    return partial ? "joined_in_part" : "joined_judgment";
  }
  if (kind === "mixed") return "mixed";
  if (kind === "concur_judgment") return "concur_judgment";
  if (kind === "dissent") {
    if (isLead) return "dissent_author";
    return partial ? "dissent_in_part" : "joined_dissent";
  }
  if (kind === "concurred") return "concurred";
  return null;
}

function assign(roles, name, role) {
  const merged = mergeRole(roles.get(name), role);
  if (!merged) return `${name} is described in two ways that do not fit one vote. The lineup is left unconfirmed.`;
  roles.set(name, merged);
  return null;
}

function emptyResult(voteStatus, note, lineupSentence = null) {
  return {
    voteStatus,
    note,
    lineupSentence,
    split: null,
    unanimous: null,
    recusalCount: 0,
    justices: null,
  };
}

/**
 * @param {string} rawText  Text of the opinion PDF (pdftotext -raw).
 * @param {{ slipAuthorLastName?: string | null }} [options]
 *   slipAuthorLastName is the justice named in the Court's opinion list,
 *   or null when that list says PC (per curiam) or something we do not map.
 */
export function parseLineup(rawText, options = {}) {
  const slipAuthor = options.slipAuthorLastName ?? null;
  const flat = normalizeOpinionText(rawText);
  const chunk = extractLineupChunk(flat);

  if (!chunk) {
    if (slipAuthor) {
      return emptyResult(
        "unconfirmed",
        "The Court's opinion list names an author, but the syllabus passage that lists each justice's vote was not found. This site does not fill in the missing votes.",
      );
    }
    return emptyResult(
      "unsigned",
      "The syllabus does not list a vote for each justice. That is not the same thing as a unanimous Court. The PDF is the place to look for any noted disagreement.",
    );
  }

  const sentences = splitSentences(chunk);
  const roles = new Map();
  const wrote = new Set();
  const concursInJudgment = new Set();
  let unknown = false;
  let currentKind = null;

  function rememberJudgment(names, yes) {
    if (!yes) return;
    for (const name of names) concursInJudgment.add(name);
  }

  for (const sentence of sentences) {
    const classified = classify(sentence);
    if (classified.kind === "unknown") {
      const lower = sentence.toLowerCase();
      const voteish = /dissent|concurr|delivered|announced|joined|took no part/.test(lower);
      if (voteish && namesIn(sentence).length > 0) unknown = true;
      continue;
    }
    if (classified.kind === "majority" || classified.kind === "unanimous" || classified.kind === "judgment") {
      currentKind = classified.kind === "unanimous" ? "majority" : classified.kind;
    }
    if (classified.kind === "attach") {
      if (!currentKind) {
        unknown = true;
        continue;
      }
      for (const name of classified.attachment.full) {
        const problem = assign(roles, name, roleFor(currentKind, false, false));
        if (problem) return emptyResult("unconfirmed", problem, chunk);
      }
      for (const name of classified.attachment.partial) {
        const problem = assign(roles, name, roleFor(currentKind, false, true));
        if (problem) return emptyResult("unconfirmed", problem, chunk);
      }
      continue;
    }
    const leads = classified.leads.filter((name) => justiceByLastName(name));
    const joins = classified.joins.filter((join) => justiceByLastName(join.name) && !leads.includes(join.name));
    if (classified.kind === "mixed") {
      rememberJudgment(leads, classified.concursInJudgment);
      rememberJudgment(joins.map((join) => join.name), classified.concursInJudgment);
    }
    if (leads.length === 0 && joins.length === 0 && classified.kind !== "unanimous") {
      unknown = true;
      continue;
    }
    for (const name of leads) {
      const problem = assign(roles, name, roleFor(classified.kind, true, false));
      if (problem) return emptyResult("unconfirmed", problem, chunk);
      if (classified.kind !== "recused") wrote.add(name);
    }
    for (const join of joins) {
      const problem = assign(roles, join.name, roleFor(classified.kind, false, join.partial));
      if (problem) return emptyResult("unconfirmed", problem, chunk);
    }
    if (classified.kind === "unanimous" || classified.kind === "all_others") {
      const skip = new Set(leads);
      for (const name of classified.recusedNames ?? []) skip.add(name);
      for (const name of skip) {
        if (leads.includes(name)) continue;
        const problem = assign(roles, name, "recused");
        if (problem) return emptyResult("unconfirmed", problem, chunk);
      }
      for (const justice of JUSTICES) {
        if (roles.has(justice.lastName)) continue;
        const problem = assign(roles, justice.lastName, "joined_majority");
        if (problem) return emptyResult("unconfirmed", problem, chunk);
      }
    }
  }

  if (unknown || roles.size === 0) {
    return emptyResult(
      "unconfirmed",
      "A syllabus passage was found, but part of it did not match a vote this program knows how to read. Nothing was guessed.",
      chunk,
    );
  }

  const missing = JUSTICES.filter((justice) => !roles.has(justice.lastName)).map((justice) => justice.lastName);
  if (missing.length > 0) {
    return emptyResult(
      "unconfirmed",
      `The syllabus passage does not account for ${missing.join(", ")}. Those votes are left blank rather than guessed.`,
      chunk,
    );
  }

  const authors = [...roles.entries()]
    .filter(([, role]) => role === "majority_author" || role === "judgment_author")
    .map(([name]) => name);

  if (slipAuthor && (authors.length !== 1 || authors[0] !== slipAuthor)) {
    return emptyResult(
      "unconfirmed",
      `The syllabus author does not match the justice named on the Court's opinion list (${slipAuthor}). The lineup is left unconfirmed so the two sources are not silently mixed.`,
      chunk,
    );
  }

  if (!slipAuthor && authors.length === 0) {
    return emptyResult(
      "unconfirmed",
      "The syllabus passage does not say who delivered the opinion of the Court or announced the judgment. The lineup is left unconfirmed.",
      chunk,
    );
  }

  const justices = JUSTICES.map((justice) => {
    const role = roles.get(justice.lastName);
    return {
      lastName: justice.lastName,
      fullName: justice.fullName,
      role,
      wrote: wrote.has(justice.lastName) && role !== "joined_majority" && role !== "joined_dissent" && role !== "joined_judgment" && role !== "recused",
      disposition: dispositionOf(role, concursInJudgment.has(justice.lastName)),
    };
  });

  // A joiner who also wrote is already marked wrote. Leads of "joined" roles
  // should not count as authors. Recompute wrote from the sentences more carefully
  // below if needed. The set `wrote` includes every lead, which is what we want,
  // except a lead of a joined-only role doesn't happen.

  const recusalCount = justices.filter((justice) => justice.role === "recused").length;
  const mixed = justices.some((justice) => justice.role === "mixed");
  const withJudgment = justices.filter((justice) => sideOf(justice.role) === "with").length;
  const against = justices.filter((justice) => sideOf(justice.role) === "against").length;
  const accounted = withJudgment + against + justices.filter((justice) => justice.role === "mixed" || justice.role === "recused").length;

  if (accounted !== JUSTICES.length || mixed) {
    return {
      voteStatus: "complete",
      note: mixed
        ? "At least one justice concurred in part and dissented in part, so there is no single vote split such as 6–3."
        : null,
      lineupSentence: chunk,
      split: null,
      judgmentSplit: judgmentSplitFrom(justices),
      unanimous: false,
      recusalCount,
      justices,
    };
  }

  const split = `${withJudgment}-${against}`;
  const unanimous = against === 0 && withJudgment > 0;
  const partialJoin = justices.some((justice) => justice.role === "joined_in_part" || justice.role === "dissent_in_part");
  let note = null;
  if (recusalCount > 0 && unanimous) {
    note = recusalCount === 1
      ? "Every justice who participated agreed. One justice did not participate."
      : `Every justice who participated agreed. ${recusalCount} justices did not participate.`;
  } else if (partialJoin) {
    note = "The syllabus says at least one justice joined only in part. That justice is counted on the side of the opinion they joined.";
  }

  return {
    voteStatus: "complete",
    note,
    lineupSentence: chunk,
    split,
    judgmentSplit: null,
    unanimous,
    recusalCount,
    justices,
  };
}

const HOLDING_ABBREV = new Set([
  "pp", "id", "no", "jr", "mr", "ms", "mrs", "dr", "vs", "v",
  "art", "cl", "cf", "co", "inc", "corp", "dept", "ltd", "cir",
  "supp", "ct", "ed", "al", "viz", "stat", "app", "sess", "cong",
  "rev", "op", "gen", "fig", "vol", "nos", "ch", "pt", "par", "seq",
]);

// The first period that ends the opening holding sentence. "U. S." and
// "Pp." are not that period. A period after a real word, followed by a
// new sentence, is.
function coreHoldingEnd(text) {
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== ".") continue;
    let cursor = index - 1;
    while (cursor >= 0 && /[A-Za-z]/.test(text[cursor])) cursor -= 1;
    const word = text.slice(cursor + 1, index);
    if (word.length === 1) continue;
    if (HOLDING_ABBREV.has(word.toLowerCase())) continue;
    const after = text.slice(index + 1);
    if (after.trim() === "") return index + 1;
    if (!word) {
      const look = text.slice(Math.max(0, index - 28), index);
      if (/Pp?\.\s*[\d–-]+$/i.test(look) || /\d[–-]\d+$/.test(look)) continue;
      // "1. The Court ..." is a numbered point in the syllabus, not a sentence end.
      if (/(?:^|\s)\d{1,2}$/.test(look) && /^\s+[A-Z“"]/.test(after)) continue;
    }
    if (/^\s+(?:[A-Z“"‘(]|\([a-z0-9]+\))/.test(after)) return index + 1;
  }
  return text.length;
}

/**
 * The syllabus "Held:" passage, copied out. Null when the syllabus has
 * no Held section. Nothing is paraphrased.
 * @returns {{ holding: string, holdingLead: string } | null}
 */
export function extractHolding(rawText) {
  const flat = normalizeOpinionText(rawText);
  const marker = /(?:^|\s)Held:\s*/.exec(flat);
  if (!marker) return null;
  const rest = flat.slice(marker.index + marker[0].length).trim();
  if (!rest) return null;
  const stops = [
    rest.search(/[A-Z][A-Za-z]+,\s+(?:J\.|C\.\s*J\.),\s+(?:delivered|announced|filed)\b/),
    rest.search(/\bJUSTICE\s+[A-Z]{3,}\s+(?:delivered|announced)\b/),
    rest.search(/\bJustice\s+[A-Z][a-z]+\s+(?:delivered|announced)\b/),
    rest.search(/\bthe syllabus constitutes no part of the opinion\b/i),
    rest.search(/\bPer Curiam\.\s/),
    rest.search(/\b(?:re)?argued the cause\b/i),
  ].filter((index) => index > 40);
  const cut = stops.length ? Math.min(...stops) : Math.min(rest.length, 20000);
  const holding = rest.slice(0, cut).replace(/\s+/g, " ").trim();
  if (holding.length < 20) return null;
  const leadEnd = coreHoldingEnd(holding);
  const holdingLead = holding.slice(0, leadEnd).trim();
  if (!holdingLead) return null;
  return { holding, holdingLead };
}
