// Apply the committed disposition overrides after the syllabus parser.
// The parser decides a disposition when the lineup sentence is enough.
// This file fills in the ones that take a reading of the opinion itself.

import overridesFile from "../../src/data/disposition-overrides.json" with { type: "json" };
import { judgmentSplitFrom } from "./parse-lineup.mjs";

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

export function applyDispositionOverrides(item, index = INDEX) {
  if (!item?.justices) return item;
  let touched = false;
  const justices = item.justices.map((justice) => {
    const entry = index.get(overrideKey(item.term, item.docket, justice.lastName));
    if (!entry || entry.disposition === justice.disposition) return justice;
    touched = true;
    return { ...justice, disposition: entry.disposition };
  });
  const next = touched ? { ...item, justices } : item;
  const judgmentSplit = next.split ? null : judgmentSplitFrom(next.justices);
  if (next.judgmentSplit === judgmentSplit && !touched) return next;
  return { ...next, judgmentSplit };
}
