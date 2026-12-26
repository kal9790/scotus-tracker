// A later slip-opinion list sometimes points a decided case at a different
// PDF: a preliminary print, a revised slip, or — for Texas v. New Mexico —
// the final decree instead of the opinion. When that PDF does not yield a
// confirmed lineup, the lineup already read from the opinion stays.
//
// A download or pdftotext failure is different from a PDF that parses but
// does not confirm a lineup. The failure leaves the case unread. Whatever
// was already saved — confirmed, unconfirmed, or unsigned — stays, including
// its PDF link, until a later run can actually read the new file.

import { preferSavedHolding } from "./holding-quality.mjs";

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

function keepLineup(next, previous) {
  const opinion = { ...next };
  for (const field of LINEUP_FIELDS) opinion[field] = previous[field];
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
  const opinion = { ...next };
  const keptHolding = (!opinion.holding && previous.holding)
    || preferSavedHolding(previous.holding, opinion.holding);
  const keptDisposition = !opinion.disposition && previous.disposition;
  if (keptHolding) {
    opinion.holding = previous.holding;
    opinion.holdingLead = previous.holdingLead ?? null;
  }
  if (keptDisposition) opinion.disposition = previous.disposition;
  if (keptHolding || keptDisposition) {
    return { opinion, preserved: true, reason: "syllabus" };
  }
  return { opinion, preserved: false, reason: null };
}
