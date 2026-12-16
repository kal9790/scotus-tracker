// Per-justice disposition votes, separate from the case's judgment line
// (the "Reversed and remanded" text in scripts/lib/disposition.mjs).
//
// The syllabus parser fills a vote when the lineup sentence is enough.
// This file fills a missing vote from the saved role, then applies the
// committed overrides. A saved lineup that predates the field does not
// lose its vote.

import overridesFile from "../../src/data/disposition-overrides.json" with { type: "json" };
import { dispositionOf, judgmentSplitFrom } from "./parse-lineup.mjs";

const ALLOWED = new Set(["majority", "dissent", "no_disposition", "recused"]);

export function docketKey(docket) {
  return String(docket).toLowerCase().replace(/\s+/g, "");
}

function overrideKey(term, docket, justice) {
  return `${term}:${docketKey(docket)}:${justice}`;
}

export function overrideIndex(file = overridesFile) {
  const index = new Map();
  for (const entry of file.overrides ?? []) {
    if (!ALLOWED.has(entry.disposition)) {
      throw new Error(`Bad disposition override for ${entry.justice} in ${entry.docket}`);
    }
    index.set(overrideKey(entry.term, entry.docket, entry.justice), entry);
  }
  return index;
}

const INDEX = overrideIndex();

function sentenceConcursInJudgment(sentence) {
  const lower = String(sentence).toLowerCase();
  if (/concurr(?:ing|ed) in the judgment in part\b/.test(lower)) return false;
  return /concurr(?:ing|ed) in the judgment\b/.test(lower);
}

function savedMixedConcurs(item, lastName) {
  const text = item.lineupSentence ?? "";
  const sentences = text.split(/(?<=\.)\s+/);
  return sentences.some((sentence) => sentence.includes(lastName) && sentenceConcursInJudgment(sentence));
}

function derivedDisposition(item, justice) {
  if (ALLOWED.has(justice.disposition)) return justice.disposition;
  const concurs = justice.role === "mixed" && savedMixedConcurs(item, justice.lastName);
  return dispositionOf(justice.role, concurs);
}

export function ensureVoteDispositions(item, index = INDEX) {
  if (!item?.justices) return item;
  let touched = false;
  const justices = item.justices.map((justice) => {
    let disposition = derivedDisposition(item, justice);
    const entry = index.get(overrideKey(item.term, item.docket, justice.lastName));
    if (entry) disposition = entry.disposition;
    if (disposition === justice.disposition) return justice;
    touched = true;
    return { ...justice, disposition };
  });
  const next = touched ? { ...item, justices } : item;
  const judgmentSplit = next.split ? null : judgmentSplitFrom(next.justices);
  if (!touched && next.judgmentSplit === judgmentSplit) return next;
  return { ...next, judgmentSplit };
}

export function applyDispositionOverrides(item, index = INDEX) {
  return ensureVoteDispositions(item, index);
}
