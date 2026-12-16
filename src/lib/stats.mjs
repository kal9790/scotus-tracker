// Counts for the stats pages.
// Every number comes from cases whose syllabus lineup was fully read.
// Opinions with no per-justice lineup are not treated as unanimous.

import { JUSTICES } from "./justices.mjs";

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

export function sideOf(role) {
  if (WITH_ROLES.has(role)) return "with";
  if (AGAINST_ROLES.has(role)) return "against";
  if (role === "mixed") return "mixed";
  if (role === "recused") return "out";
  return "unknown";
}

// Agreement and majority rates use this, not the opinion-level role.
// A partial join can stay visible on the case page and still have its own
// disposition vote. Missing disposition falls back to the role so older
// records still count.
export function dispositionSide(vote) {
  if (!vote) return "unknown";
  if (vote.disposition === "majority") return "with";
  if (vote.disposition === "dissent") return "against";
  if (vote.disposition === "recused") return "out";
  if (vote.disposition === "no_disposition") return "unknown";
  return sideOf(vote.role);
}

export function lineupCases(cases) {
  return cases.filter((item) => item.kind === "merits" && item.voteStatus === "complete" && item.justices);
}

export function summarize(cases) {
  const merits = cases.filter((item) => item.kind === "merits");
  const lined = lineupCases(cases);
  const unanimous = lined.filter((item) => item.unanimous);
  const divided = lined.filter((item) => item.unanimous === false);
  const noSingleSplit = lined.filter((item) => !item.split);
  return {
    opinions: cases.length,
    merits: merits.length,
    applications: cases.filter((item) => item.kind === "application").length,
    other: cases.filter((item) => item.kind !== "merits" && item.kind !== "application").length,
    lined: lined.length,
    unsigned: merits.filter((item) => item.voteStatus === "unsigned").length,
    unconfirmed: merits.filter((item) => item.voteStatus === "unconfirmed").length,
    unread: merits.filter((item) => item.voteStatus === "unread").length,
    unanimous: unanimous.length,
    divided: divided.length,
    noSingleSplit: noSingleSplit.length,
  };
}

export function splitsByTerm(cases) {
  const lined = lineupCases(cases).filter((item) => item.split);
  const terms = [...new Set(cases.map((item) => item.term))].sort((a, b) => a - b);
  const splits = [...new Set(lined.map((item) => item.split))].sort(compareSplits);
  const rows = splits.map((split) => {
    const byTerm = {};
    for (const term of terms) byTerm[term] = 0;
    let total = 0;
    for (const item of lined) {
      if (item.split !== split) continue;
      byTerm[item.term] += 1;
      total += 1;
    }
    return { split, byTerm, total };
  });
  return { terms, rows };
}

function compareSplits(a, b) {
  const [aWith, aAgainst] = a.split("-").map(Number);
  const [bWith, bAgainst] = b.split("-").map(Number);
  if (bWith !== aWith) return bWith - aWith;
  return aAgainst - bAgainst;
}

export function majorityRates(cases) {
  const lined = lineupCases(cases);
  return JUSTICES.map((justice) => {
    let participated = 0;
    let withJudgment = 0;
    for (const item of lined) {
      const vote = item.justices.find((row) => row.lastName === justice.lastName);
      const side = dispositionSide(vote);
      if (side !== "with" && side !== "against") continue;
      participated += 1;
      if (side === "with") withJudgment += 1;
    }
    return {
      lastName: justice.lastName,
      fullName: justice.fullName,
      participated,
      withJudgment,
      rate: participated ? withJudgment / participated : null,
    };
  });
}

export function authorship(cases) {
  const lined = lineupCases(cases);
  return JUSTICES.map((justice) => {
    const row = {
      lastName: justice.lastName,
      fullName: justice.fullName,
      court: 0,
      judgment: 0,
      concurrences: 0,
      dissents: 0,
      mixed: 0,
    };
    for (const item of lined) {
      const vote = item.justices.find((entry) => entry.lastName === justice.lastName);
      if (!vote) continue;
      if (vote.role === "majority_author") row.court += 1;
      if (vote.role === "judgment_author") row.judgment += 1;
      if (vote.role === "dissent_author") row.dissents += 1;
      if (vote.wrote && (vote.role === "joined_and_concurred" || vote.role === "concurred" || vote.role === "concur_judgment")) {
        row.concurrences += 1;
      }
      if (vote.wrote && vote.role === "mixed") row.mixed += 1;
    }
    return row;
  });
}

export function agreement(cases) {
  const lined = lineupCases(cases);
  const names = JUSTICES.map((justice) => justice.lastName);
  const cells = {};
  for (const a of names) {
    cells[a] = {};
    for (const b of names) cells[a][b] = { same: 0, shared: 0 };
  }
  for (const item of lined) {
    const side = {};
    for (const vote of item.justices) side[vote.lastName] = dispositionSide(vote);
    for (const a of names) {
      if (side[a] !== "with" && side[a] !== "against") continue;
      for (const b of names) {
        if (side[b] !== "with" && side[b] !== "against") continue;
        cells[a][b].shared += 1;
        if (side[a] === side[b]) cells[a][b].same += 1;
      }
    }
  }
  return { names, cells };
}

export function termsIn(cases) {
  return [...new Set(cases.map((item) => item.term))].sort((a, b) => b - a);
}

// "all" keeps every opinion. A year keeps that October Term. Anything else is empty,
// so a bad filter cannot fall through and show the unfiltered counts.
export function casesForTerm(cases, termId) {
  if (termId == null || termId === "" || termId === "all") return cases;
  const term = Number(termId);
  if (!Number.isInteger(term)) return [];
  return cases.filter((item) => item.term === term);
}

function comparePairs(a, b, direction) {
  if (a.rate !== b.rate) return direction * (a.rate - b.rate);
  if (a.shared !== b.shared) return b.shared - a.shared;
  if (a.a !== b.a) return a.a < b.a ? -1 : 1;
  if (a.b !== b.b) return a.b < b.b ? -1 : 1;
  return 0;
}

// Each unordered pair once. Highest is the largest share of agreement.
// Pairs with no case in common are left out, so the rate is never 0/0.
export function agreementPairs(matrix, limit = 5) {
  const names = matrix?.names ?? [];
  const pairs = [];
  for (let i = 0; i < names.length; i += 1) {
    for (let j = i + 1; j < names.length; j += 1) {
      const cell = matrix.cells?.[names[i]]?.[names[j]];
      if (!cell?.shared) continue;
      const rate = cell.same / cell.shared;
      if (!Number.isFinite(rate)) continue;
      pairs.push({
        a: names[i],
        b: names[j],
        same: cell.same,
        shared: cell.shared,
        rate,
      });
    }
  }
  return {
    count: pairs.length,
    highest: [...pairs].sort((a, b) => comparePairs(a, b, -1)).slice(0, limit),
    lowest: [...pairs].sort((a, b) => comparePairs(a, b, 1)).slice(0, limit),
  };
}
