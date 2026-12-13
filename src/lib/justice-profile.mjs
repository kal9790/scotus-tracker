// One justice's page, from the same syllabus lineups as Stats.
// Nothing here is read from an outside score file.

import { alignmentScores } from "./lean.mjs";
import { JUSTICES, justiceByLastName } from "./justices.mjs";
import { agreement, authorship, casesForTerm, lineupCases, majorityRates, termsIn } from "./stats.mjs";

const CONCUR_ROLES = new Set(["joined_and_concurred", "concurred", "concur_judgment"]);

function opinionCard(item, vote) {
  return {
    id: item.id,
    name: item.name,
    docket: item.docket,
    term: item.term,
    decided: item.decided,
    split: item.split,
    unanimous: item.unanimous,
    role: vote.role,
  };
}

export function justiceProfile(cases, lastName) {
  const justice = justiceByLastName(lastName);
  if (!justice) return null;
  const authored = authorship(cases).find((row) => row.lastName === lastName);
  const rate = majorityRates(cases).find((row) => row.lastName === lastName);
  const matrix = agreement(cases);
  const peers = JUSTICES.filter((peer) => peer.lastName !== lastName).map((peer) => {
    const cell = matrix.cells[lastName][peer.lastName];
    return {
      lastName: peer.lastName,
      fullName: peer.fullName,
      slug: peer.slug,
      same: cell.same,
      shared: cell.shared,
      rate: cell.shared ? cell.same / cell.shared : null,
    };
  });
  const opinions = { majority: [], concurrences: [], dissents: [], both: [] };
  for (const item of lineupCases(cases)) {
    const vote = item.justices.find((entry) => entry.lastName === lastName);
    if (!vote) continue;
    const card = opinionCard(item, vote);
    if (vote.role === "majority_author" || vote.role === "judgment_author") opinions.majority.push(card);
    if (vote.wrote && CONCUR_ROLES.has(vote.role)) opinions.concurrences.push(card);
    if (vote.role === "dissent_author") opinions.dissents.push(card);
    if (vote.role === "mixed" && vote.wrote) opinions.both.push(card);
  }
  const terms = [...termsIn(cases)].sort((a, b) => a - b);
  const trend = terms.map((term) => {
    const scores = alignmentScores(casesForTerm(cases, term));
    const row = scores.rows.find((entry) => entry.lastName === lastName);
    return {
      term,
      score: row?.score ?? null,
      n: row?.n ?? 0,
      lowN: Boolean(row?.lowN),
      ready: scores.ready,
    };
  });
  return { justice, authored, rate, peers, opinions, trend };
}
