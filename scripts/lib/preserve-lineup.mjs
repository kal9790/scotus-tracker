// A later slip-opinion list sometimes points a decided case at a different
// PDF: a preliminary print, a revised slip, or — for Texas v. New Mexico —
// the final decree instead of the opinion. When that PDF does not yield a
// confirmed lineup, the lineup already read from the opinion stays.
//
// A download or pdftotext failure is different from a PDF that parses but
// does not confirm a lineup. The failure leaves the case unread. Whatever
// was already saved — confirmed, unconfirmed, or unsigned — stays, including
// its PDF link, until a later run can actually read the new file.
//
// For an opinion that is already saved, the holding, lineup sentence, and
// justice roles stay unless the new extraction passes every quality check.
// A refresh never rewrites a saved vote lineup.

import { preferSavedHolding } from "./holding-quality.mjs";
import {
  extractionPassesQuality,
  justiceRolesChanged,
  textsEquivalent,
} from "./refresh-quality.mjs";

const LINEUP_FIELDS = [
  "pdfUrl",
  "voteStatus",
  "note",
  "lineupSentence",
  "holding",
  "holdingLead",
  "disposition",
  "split",
  "unanimous",
  "recusalCount",
  "justices",
];

const SAVED_VOTE_FIELDS = [
  "voteStatus",
  "note",
  "lineupSentence",
  "split",
  "unanimous",
  "recusalCount",
  "justices",
  "judgmentSplit",
];

function keepLineup(next, previous) {
  const opinion = { ...next };
  for (const field of LINEUP_FIELDS) opinion[field] = previous[field];
  return opinion;
}

function keepSavedVotes(next, previous) {
  const opinion = { ...next };
  for (const field of SAVED_VOTE_FIELDS) {
    if (previous[field] !== undefined) opinion[field] = previous[field];
  }
  return opinion;
}

function keepSavedHolding(next, previous) {
  const opinion = { ...next };
  opinion.holding = previous.holding;
  opinion.holdingLead = previous.holdingLead ?? null;
  return opinion;
}

export function readFailureWarning({ docket, name, detail, keptStatus }) {
  const reason = detail ? ` (${detail})` : "";
  const lead = `Warning: could not read the opinion PDF for ${docket} ${name}${reason}.`;
  if (keptStatus === "unread") return `${lead} The saved record was already unread.`;
  if (!keptStatus) return `${lead} No saved record, so this case is marked unread.`;
  const label = keptStatus === "complete" ? "confirmed" : keptStatus;
  return `${lead} Kept the saved ${label} record.`;
}

export function mergeRefreshedOpinion(previous, next, options = {}) {
  const nonOpinionDecree = options.nonOpinionDecree === true;
  if (previous && next.voteStatus === "unread" && previous.voteStatus !== "unread") {
    return {
      opinion: keepLineup(next, previous),
      preserved: true,
      reason: "unread",
    };
  }
  if (previous?.voteStatus === "complete" && (nonOpinionDecree || next.voteStatus !== "complete")) {
    return {
      opinion: keepLineup(next, previous),
      preserved: true,
      reason: nonOpinionDecree ? "decree" : "unconfirmed",
    };
  }
  if (!previous) return { opinion: next, preserved: false, reason: null };

  let opinion = { ...next };
  const qualityOk = extractionPassesQuality(opinion);
  const equivalentHolding = Boolean(previous.holding) && textsEquivalent(previous.holding, opinion.holding);
  const keptHolding = Boolean(previous.holding);
  const keptDisposition = Boolean(previous.disposition);
  if (keptHolding || equivalentHolding) opinion = keepSavedHolding(opinion, previous);
  if (keptDisposition) opinion.disposition = previous.disposition;

  const savedVotes = Boolean(previous.lineupSentence || previous.justices);
  const confirmedSaved = previous.voteStatus === "complete" && Boolean(previous.justices);
  const equivalentLineup = Boolean(previous.lineupSentence)
    && textsEquivalent(previous.lineupSentence, opinion.lineupSentence);
  if (savedVotes && (!qualityOk || confirmedSaved || equivalentLineup)) {
    const votesWouldChange = justiceRolesChanged(previous, opinion)
      || (previous.lineupSentence && opinion.lineupSentence !== previous.lineupSentence);
    opinion = keepSavedVotes(opinion, previous);
    if (!qualityOk || votesWouldChange) {
      return {
        opinion,
        preserved: true,
        reason: keptHolding || keptDisposition ? "syllabus" : "lineup",
      };
    }
  }

  const rejectedHolding = keptHolding && next.holding && next.holding !== previous.holding;
  const rejectedDisposition = keptDisposition && next.disposition && next.disposition !== previous.disposition;
  if (rejectedHolding || rejectedDisposition || (!next.holding && previous.holding) || (!next.disposition && previous.disposition)) {
    return { opinion, preserved: true, reason: "syllabus" };
  }
  return { opinion, preserved: false, reason: null };
}
