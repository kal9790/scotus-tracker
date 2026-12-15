// Pure Decisions-page filtering. The page renders every card once.
// filters.js only hides cards and keeps the address bar in step.

import { opinionAuthorName } from "./format.mjs";
import { JUSTICES, justiceByLastName } from "./justices.mjs";
import { sideOf } from "./stats.mjs";

const CONCUR_ROLES = new Set(["concurred", "joined_and_concurred", "concur_judgment"]);

export const ROLE_OPTIONS = [
  { id: "author", label: "Wrote opinion" },
  { id: "dissent", label: "Dissented" },
  { id: "concur", label: "Concurred" },
  { id: "majority", label: "In majority" },
  { id: "any", label: "All votes" },
];

export const AGREE_OPTIONS = [
  { id: "all", label: "All shared" },
  { id: "agreed", label: "Agreed" },
  { id: "disagreed", label: "Disagreed" },
];

const DISPOSITION_ORDER = [
  "Affirmed",
  "Affirmed and remanded",
  "Reversed",
  "Reversed and remanded",
  "Vacated",
  "Vacated and remanded",
  "Dismissed",
  "Mixed result",
  "Stay or application",
  "Other",
];

const ROLE_IDS = new Set(ROLE_OPTIONS.map((option) => option.id));
const AGREE_IDS = new Set(AGREE_OPTIONS.map((option) => option.id));
const SENIORITY = new Map(JUSTICES.map((justice, index) => [justice.lastName, index]));

export function dispositionGroup(disposition) {
  if (!disposition) return "";
  const text = String(disposition).toLowerCase();
  const affirmed = /\baffirmed\b/.test(text);
  const reversed = /\breversed\b/.test(text);
  const vacated = /\bvacated\b/.test(text);
  const remanded = /\bremanded\b/.test(text);
  const dismissed = /\bdismissed\b/.test(text);
  const judgmentWords = [affirmed, reversed, vacated].filter(Boolean).length;
  if (judgmentWords > 1) return "Mixed result";
  if (dismissed && judgmentWords === 0) return "Dismissed";
  if (reversed && remanded) return "Reversed and remanded";
  if (vacated && remanded) return "Vacated and remanded";
  if (affirmed && remanded) return "Affirmed and remanded";
  if (reversed) return "Reversed";
  if (vacated) return "Vacated";
  if (affirmed) return "Affirmed";
  if (dismissed) return "Dismissed";
  if (/\b(stay|stays|injunction|application|applications)\b/.test(text)) return "Stay or application";
  return "Other";
}

export function dispositionChoices(cases) {
  const present = new Set(cases.map((item) => dispositionGroup(item.disposition)).filter(Boolean));
  return DISPOSITION_ORDER.filter((label) => present.has(label));
}

function compareSplits(a, b) {
  const [aWith, aAgainst] = a.split("-").map(Number);
  const [bWith, bAgainst] = b.split("-").map(Number);
  if (bWith !== aWith) return bWith - aWith;
  return aAgainst - bAgainst;
}

export function splitChoices(cases) {
  return [...new Set(cases.map((item) => item.split).filter(Boolean))].sort(compareSplits);
}

export function orderedPair(a, b) {
  if (!justiceByLastName(a) || !justiceByLastName(b) || a === b) return null;
  const names = [a, b].sort((left, right) => (SENIORITY.get(left) ?? 0) - (SENIORITY.get(right) ?? 0));
  return names;
}

export function decisionFacets(item, lowerCourt = "") {
  const votes = {};
  const sides = {};
  for (const vote of item.justices ?? []) {
    if (!vote?.lastName || !vote.role) continue;
    votes[vote.lastName] = vote.role;
    sides[vote.lastName] = sideOf(vote.role);
  }
  const search = [
    item.name,
    item.docket,
    item.holding,
    item.holdingLead,
    item.lineupSentence,
    item.disposition,
    lowerCourt,
    opinionAuthorName(item),
  ].filter(Boolean).join(" ").toLowerCase();
  return {
    id: item.id,
    term: String(item.term),
    split: item.split || "",
    status: item.voteStatus || "",
    unanimous: item.unanimous === true ? "yes" : item.unanimous === false ? "no" : "",
    disposition: dispositionGroup(item.disposition),
    author: opinionAuthorName(item),
    search,
    votes,
    sides,
  };
}

function normalizeJustice(value) {
  if (!value) return "";
  if (value === "Per curiam") return "Per curiam";
  return justiceByLastName(value) ? value : "";
}

function normalizeRole(justice, role) {
  if (!justice || justice === "Per curiam") return "";
  if (ROLE_IDS.has(role)) return role;
  return "author";
}

export function emptyFilters() {
  return {
    query: "",
    term: "",
    disposition: "",
    justice: "",
    role: "",
    split: "",
    pair: null,
    agree: "all",
  };
}

export function filtersFromSearch(search) {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const justice = normalizeJustice(params.get("justice") || "");
  const pair = parsePair(params.get("pair"));
  const agreeRaw = params.get("agree") || "all";
  return {
    query: (params.get("q") || "").trim(),
    term: (params.get("term") || "").trim() === "all" ? "" : (params.get("term") || "").trim(),
    disposition: params.get("disposition") || "",
    justice,
    role: normalizeRole(justice, params.get("role") || ""),
    split: params.get("split") || "",
    pair,
    agree: pair && AGREE_IDS.has(agreeRaw) ? agreeRaw : "all",
  };
}

function parsePair(value) {
  if (!value) return null;
  const [a, b] = value.split(",").map((part) => part.trim());
  return orderedPair(a, b);
}

export function searchFromFilters(filters) {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.term && filters.term !== "all") params.set("term", filters.term);
  if (filters.disposition) params.set("disposition", filters.disposition);
  if (filters.justice) params.set("justice", filters.justice);
  if (filters.justice && filters.justice !== "Per curiam" && filters.role && filters.role !== "author") {
    params.set("role", filters.role);
  }
  if (filters.split) params.set("split", filters.split);
  if (filters.pair) params.set("pair", filters.pair.join(","));
  if (filters.pair && filters.agree && filters.agree !== "all") params.set("agree", filters.agree);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function decisionsHref(filters = {}) {
  const pair = Array.isArray(filters.pair)
    ? orderedPair(filters.pair[0], filters.pair[1])
    : parsePair(filters.pair);
  return `/${searchFromFilters({ ...emptyFilters(), ...filters, pair })}`;
}

export function hasActiveFilters(filters) {
  return Boolean(
    filters.query
    || filters.term
    || filters.disposition
    || filters.justice
    || filters.split
    || filters.pair,
  );
}

function justiceMatches(facets, filters) {
  const { justice, role } = filters;
  if (!justice) return true;
  if (justice === "Per curiam") return facets.author === "Per curiam";
  if (role === "author") return facets.author === justice;
  const vote = facets.votes[justice];
  if (!vote || vote === "recused") return false;
  if (role === "any") return true;
  if (role === "dissent") return sideOf(vote) === "against";
  if (role === "concur") return CONCUR_ROLES.has(vote);
  if (role === "majority") return sideOf(vote) === "with";
  return false;
}

function splitMatches(facets, split) {
  if (!split) return true;
  if (split === "unanimous") return facets.unanimous === "yes";
  if (split === "divided") return facets.status === "complete" && facets.unanimous === "no";
  if (split === "none") return facets.status === "complete" && !facets.split;
  if (split === "unlisted") return facets.status !== "complete";
  return facets.split === split;
}

function pairMatches(facets, filters) {
  if (!filters.pair) return true;
  const [a, b] = filters.pair;
  const left = facets.sides[a];
  const right = facets.sides[b];
  if ((left !== "with" && left !== "against") || (right !== "with" && right !== "against")) return false;
  if (filters.agree === "agreed") return left === right;
  if (filters.agree === "disagreed") return left !== right;
  return true;
}

export function matchesDecision(facets, filters) {
  const tokens = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.some((token) => !facets.search.includes(token))) return false;
  if (filters.term && facets.term !== filters.term) return false;
  if (filters.disposition && facets.disposition !== filters.disposition) return false;
  if (!justiceMatches(facets, filters)) return false;
  if (!splitMatches(facets, filters.split)) return false;
  if (!pairMatches(facets, filters)) return false;
  return true;
}

export function resultLine(shown, total, filters) {
  const noun = shown === 1 ? "opinion" : "opinions";
  let line;
  if (filters.justice === "Per curiam") line = `Showing ${shown} per curiam ${noun}.`;
  else if (filters.justice && filters.role) {
    const phrase = {
      author: `written by ${filters.justice}`,
      dissent: `in which ${filters.justice} dissented`,
      concur: `in which ${filters.justice} concurred`,
      majority: `in which ${filters.justice} was in the majority`,
      any: `in which ${filters.justice} voted`,
    }[filters.role];
    line = `Showing ${shown} ${noun} ${phrase}.`;
  } else if (shown === total) line = `Showing all ${total} ${noun}.`;
  else line = `Showing ${shown} of ${total} ${noun}.`;
  if (shown === 0) return `${line} No opinions match. Try fewer words or clear the filters.`;
  return line;
}

export function roleLabel(role) {
  return ROLE_OPTIONS.find((option) => option.id === role)?.label ?? "";
}

export function bannerText(filters, termName = (term) => `October Term ${term}`) {
  const parts = [];
  if (filters.pair) {
    const mode = filters.agree === "agreed"
      ? "Agreed"
      : filters.agree === "disagreed"
        ? "Disagreed"
        : "All shared cases";
    parts.push(`${filters.pair[0]} and ${filters.pair[1]} · ${mode}`);
  }
  if (filters.term) parts.push(termName(filters.term));
  if (filters.disposition) parts.push(filters.disposition);
  if (filters.justice === "Per curiam") parts.push("Per curiam");
  else if (filters.justice) parts.push(`${filters.justice} · ${roleLabel(filters.role)}`);
  if (filters.split === "unanimous") parts.push("Unanimous");
  else if (filters.split === "divided") parts.push("Divided");
  else if (filters.split === "none") parts.push("No single split");
  else if (filters.split === "unlisted") parts.push("Votes not listed");
  else if (filters.split) parts.push(filters.split.replace("-", "–"));
  if (filters.query) parts.push(`“${filters.query}”`);
  return parts.join(" · ");
}
