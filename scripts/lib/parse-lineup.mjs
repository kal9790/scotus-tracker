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
  cleaned = cleaned.replace(/([A-Za-z])-\n\s*([A-Za-z])/g, "$1$2");
  cleaned = cleaned.replace(/Page\s+Proof\s+Pending\s+Publication/gi, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  return repairJusticeBreaks(cleaned);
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

// pdftotext sometimes drops the "fi" ligature, so "filed" arrives as "fled".
function restoreFiled(chunk) {
  return chunk.replace(/\bfled\b/g, "filed");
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
  const cut = stops.length ? Math.min(...stops) : 1600;
  return restoreFiled(rest.slice(0, cut)).trim();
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
  if (lower.includes("concurr") && lower.includes("dissent")) return { kind: "mixed", leads, joins };
  if (/concurr(?:ing|ed) in (?:the )?judgment/.test(lower)) return { kind: "concur_judgment", leads, joins };
  if (lower.includes("dissent")) return { kind: "dissent", leads, joins };
  if (lower.includes("concurr")) return { kind: "concurred", leads, joins };
  return { kind: "unknown", leads: namesIn(sentence), joins };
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
  if (pair.has("joined_dissent") && pair.has("dissent_in_part")) return "dissent_in_part";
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
  let unknown = false;
  let currentKind = null;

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

  const justices = JUSTICES.map((justice) => ({
    lastName: justice.lastName,
    fullName: justice.fullName,
    role: roles.get(justice.lastName),
    wrote: wrote.has(justice.lastName) && roles.get(justice.lastName) !== "joined_majority" && roles.get(justice.lastName) !== "joined_dissent" && roles.get(justice.lastName) !== "joined_judgment" && roles.get(justice.lastName) !== "recused",
  }));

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
    unanimous,
    recusalCount,
    justices,
  };
}
