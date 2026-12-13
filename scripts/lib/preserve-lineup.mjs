// A later slip-opinion list sometimes points a decided case at a different
// PDF: a preliminary print, a revised slip, or — for Texas v. New Mexico —
// the final decree instead of the opinion. When that PDF does not yield a
// confirmed lineup, the lineup already read from the opinion stays.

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

export function mergeRefreshedOpinion(previous, next, options = {}) {
  const nonOpinionDecree = options.nonOpinionDecree === true;
  if (previous?.voteStatus === "complete" && (nonOpinionDecree || next.voteStatus !== "complete")) {
    const opinion = { ...next };
    for (const field of LINEUP_FIELDS) opinion[field] = previous[field];
    return {
      opinion,
      preserved: true,
      reason: nonOpinionDecree ? "decree" : "unconfirmed",
    };
  }
  if (!previous) return { opinion: next, preserved: false, reason: null };
  const opinion = { ...next };
  const keptHolding = !opinion.holding && previous.holding;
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
