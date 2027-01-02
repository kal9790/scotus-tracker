// Quality checks for a refresh of saved opinions. A later PDF read
// must not scatter the page-proof watermark through a holding, leak
// counsel into the vote passage, drop a ligature, or rewrite a saved
// lineup.

import { holdingDefects } from "./holding-quality.mjs";

export const PAGE_PROOF_TOKENS = ["Page", "Proof", "Pending", "Publication"];

const COUNSEL_IN_LINEUP = /\b(?:Solici\s*tor\s+General|argued the cause|on the briefs)\b/i;
const DROPPED_LIGATURES = [
  /\bflesharing\b/,
  /\bfle-sharing\b/,
  /\bfleatures\b/i,
];

export function standaloneTokenCount(text, token) {
  if (!text) return 0;
  return (String(text).match(new RegExp(`\\b${token}\\b`, "g")) || []).length;
}

export function newPageProofTokens(previous, next) {
  return PAGE_PROOF_TOKENS.filter((token) => (
    standaloneTokenCount(next, token) > standaloneTokenCount(previous, token)
  ));
}

export function counselInLineup(text) {
  return COUNSEL_IN_LINEUP.test(String(text || ""));
}

export function droppedLigatureTokens(text) {
  const value = String(text || "");
  return DROPPED_LIGATURES.filter((pattern) => pattern.test(value)).map((pattern) => String(pattern));
}

export function canonicalOpinionText(text) {
  return String(text || "")
    .replace(/§\s+(?=[\dA-Za-z])/g, "§")
    .replace(/\s+([”"])/g, "$1")
    .replace(/[“"]\s+/g, (match) => match.trim())
    .replace(/\s+/g, " ")
    .trim();
}

export function textsEquivalent(previous, next) {
  return canonicalOpinionText(previous) === canonicalOpinionText(next);
}

function wordsOf(text) {
  return canonicalOpinionText(text).split(" ").filter(Boolean);
}

export function unexplainedTextChurn(previous, next) {
  const before = canonicalOpinionText(previous);
  const after = canonicalOpinionText(next);
  if (before === after) return false;
  if (!before || !after) return Boolean(before) && !after;
  const left = wordsOf(before);
  const right = wordsOf(after);
  const rightSet = new Set(right);
  const leftSet = new Set(left);
  let changed = 0;
  for (const word of left) if (!rightSet.has(word)) changed += 1;
  for (const word of right) if (!leftSet.has(word)) changed += 1;
  const scale = Math.max(left.length, right.length, 1);
  return changed >= 12 || changed / scale >= 0.08;
}

export function justiceRolesChanged(previous, next) {
  const before = previous?.justices ?? null;
  const after = next?.justices ?? null;
  if (!before && !after) return false;
  if (!before || !after) return Boolean(before);
  if (before.length !== after.length) return true;
  for (const justice of before) {
    const match = after.find((item) => item.lastName === justice.lastName);
    if (!match) return true;
    if (match.role !== justice.role || match.wrote !== justice.wrote || match.disposition !== justice.disposition) {
      return true;
    }
  }
  return false;
}

export function extractionDefects(opinion) {
  const defects = [];
  for (const field of ["holding", "holdingLead", "lineupSentence"]) {
    const value = opinion?.[field];
    for (const defect of holdingDefects(value)) defects.push(`${field}:${defect}`);
    for (const token of newPageProofTokens("", value).filter((item) => item !== "Page")) {
      defects.push(`${field}:page-proof-token:${token}`);
    }
    for (const token of droppedLigatureTokens(value)) defects.push(`${field}:dropped-ligature`);
  }
  if (counselInLineup(opinion?.lineupSentence) && !counselInLineup("")) {
    defects.push("lineupSentence:counsel");
  }
  return defects;
}

export function extractionPassesQuality(opinion) {
  return extractionDefects(opinion).length === 0;
}

export function refreshOpinionDefects(previous, next) {
  const defects = [];
  if (!next) return ["missing-opinion"];
  for (const field of ["holding", "holdingLead", "lineupSentence"]) {
    const saved = previous?.[field] ?? "";
    const value = next[field] ?? "";
    for (const defect of holdingDefects(value)) defects.push(`${field}:${defect}`);
    const added = newPageProofTokens(saved, value);
    if (added.length) defects.push(`${field}:page-proof-token:${added.join("/")}`);
    if (droppedLigatureTokens(value).length && !droppedLigatureTokens(saved).length) {
      defects.push(`${field}:dropped-ligature`);
    }
    if (previous && unexplainedTextChurn(saved, value) && !textsEquivalent(saved, value)) {
      defects.push(`${field}:text-churn`);
    }
  }
  if (counselInLineup(next.lineupSentence) && !counselInLineup(previous?.lineupSentence)) {
    defects.push("lineupSentence:counsel");
  }
  if (previous && justiceRolesChanged(previous, next)) {
    defects.push("justices:roles-changed");
  }
  return defects;
}

export function compareRefreshToBaseline(previousCases, nextCases) {
  const failures = [];
  const previousById = new Map((previousCases ?? []).map((item) => [item.id, item]));
  const previousByKey = new Map(
    (previousCases ?? []).map((item) => [`${item.term}:${String(item.docket).toLowerCase()}`, item]),
  );
  for (const next of nextCases ?? []) {
    const previous = previousById.get(next.id)
      ?? previousByKey.get(`${next.term}:${String(next.docket).toLowerCase()}`)
      ?? null;
    const defects = refreshOpinionDefects(previous, next);
    if (!previous) {
      const fresh = extractionDefects(next);
      if (fresh.length) failures.push(`${next.docket} ${next.name}: ${fresh.join(", ")}`);
      continue;
    }
    if (defects.length) failures.push(`${next.docket} ${next.name}: ${defects.join(", ")}`);
  }
  for (const previous of previousCases ?? []) {
    const stillThere = (nextCases ?? []).some((item) => (
      item.id === previous.id
      || (item.term === previous.term && String(item.docket).toLowerCase() === String(previous.docket).toLowerCase())
    ));
    if (!stillThere) failures.push(`${previous.docket} ${previous.name}: saved opinion missing after refresh`);
  }
  return failures;
}
