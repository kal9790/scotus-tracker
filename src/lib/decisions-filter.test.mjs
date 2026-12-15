import assert from "node:assert/strict";
import test from "node:test";
import cases from "../data/cases.json" with { type: "json" };
import lowerCourts from "../data/lower-courts.json" with { type: "json" };
import {
  bannerText,
  decisionFacets,
  decisionsHref,
  dispositionGroup,
  filtersFromSearch,
  matchesDecision,
  resultLine,
  searchFromFilters,
} from "./decisions-filter.mjs";
import { opinionAuthorName } from "./format.mjs";
import { isOfficialCourtUrl } from "./links.mjs";

const facets = cases.map((item) => decisionFacets(item, lowerCourts[item.docket]?.lowerCourt || ""));

function shown(filters) {
  return facets.filter((row) => matchesDecision(row, filtersFromSearch(searchFromFilters({
    query: "",
    term: "",
    disposition: "",
    justice: "",
    role: "",
    split: "",
    pair: null,
    agree: "all",
    ...filters,
  }))));
}

test("picking a justice defaults to opinions that justice wrote", () => {
  const kavanaugh = shown({ justice: "Kavanaugh" });
  const roberts = shown({ justice: "Roberts" });
  const jackson = shown({ justice: "Jackson" });
  const anyVote = shown({ justice: "Kavanaugh", role: "any" });
  assert.ok(kavanaugh.length > 0);
  assert.ok(kavanaugh.length < anyVote.length - 20);
  assert.notEqual(kavanaugh.length, roberts.length);
  assert.notEqual(roberts.length, jackson.length);
  assert.ok(kavanaugh.every((row) => row.author === "Kavanaugh"));
  assert.equal(
    kavanaugh.length,
    cases.filter((item) => opinionAuthorName(item) === "Kavanaugh").length,
  );
  assert.equal(resultLine(kavanaugh.length, cases.length, { justice: "Kavanaugh", role: "author" }),
    `Showing ${kavanaugh.length} opinions written by Kavanaugh.`);
});

test("per curiam is its own author, and the other roles use the syllabus", () => {
  const perCuriam = shown({ justice: "Per curiam" });
  assert.ok(perCuriam.length > 10);
  assert.ok(perCuriam.every((row) => row.author === "Per curiam"));
  const dissents = shown({ justice: "Jackson", role: "dissent" });
  const majority = shown({ justice: "Jackson", role: "majority" });
  assert.ok(dissents.length > 0);
  assert.ok(majority.length > dissents.length);
  assert.ok(dissents.every((row) => row.author !== "Jackson" || row.votes.Jackson));
  assert.equal(resultLine(perCuriam.length, cases.length, { justice: "Per curiam", role: "" }),
    `Showing ${perCuriam.length} per curiam opinions.`);
});

test("term, disposition, split, and keyword search narrow the same list", () => {
  const remanded = shown({ disposition: "Reversed and remanded" });
  assert.ok(remanded.length > 0);
  assert.ok(remanded.every((row) => row.disposition === "Reversed and remanded"));
  assert.equal(dispositionGroup("Certiorari granted; reversed and remanded."), "Reversed and remanded");
  assert.equal(dispositionGroup("Affirmed."), "Affirmed");
  assert.equal(dispositionGroup("Dismissed as improvidently granted."), "Dismissed");

  const unanimous = shown({ split: "unanimous" });
  const divided = shown({ split: "divided" });
  const sixThree = shown({ split: "6-3" });
  assert.ok(unanimous.length > 0);
  assert.ok(divided.length > sixThree.length);
  assert.ok(sixThree.every((row) => row.split === "6-3"));
  assert.ok(unanimous.every((row) => row.unanimous === "yes"));

  const term = shown({ term: "2024" });
  assert.ok(term.length > 0);
  assert.ok(term.every((row) => row.term === "2024"));

  const byHolding = shown({ query: "Chevron" });
  assert.ok(byHolding.some((row) => row.id.includes("22-451")));
  const byCourt = facets.filter((row) => row.search.includes("circuit"));
  assert.ok(byCourt.length > 0);
});

test("a justice pair keeps the term and can show agreement or disagreement", () => {
  const filters = filtersFromSearch("?pair=Jackson,Roberts&term=2024&agree=disagreed");
  assert.deepEqual(filters.pair, ["Roberts", "Jackson"]);
  assert.equal(filters.term, "2024");
  assert.equal(filters.agree, "disagreed");
  const all = facets.filter((row) => matchesDecision(row, { ...filters, agree: "all" }));
  const agreed = facets.filter((row) => matchesDecision(row, { ...filters, agree: "agreed" }));
  const disagreed = facets.filter((row) => matchesDecision(row, filters));
  assert.ok(all.length > 0);
  assert.equal(agreed.length + disagreed.length, all.length);
  assert.ok(disagreed.length > 0);
  assert.equal(decisionsHref({ pair: ["Jackson", "Roberts"], term: "2025", split: "6-3" }),
    "/?term=2025&split=6-3&pair=Roberts%2CJackson");
  assert.match(bannerText(filters), /Roberts and Jackson/);
  assert.match(bannerText(filters), /Disagreed/);
  assert.match(bannerText(filters), /October Term 2024/);
});

test("eight of the ten syllabus edge cases are full lineups", () => {
  const byDocket = new Map(cases.map((item) => [item.docket, item]));
  const full = ["24-856", "23-1270", "23-997", "23-753", "22-7466", "22-451", "20-1199", "21-908"];
  const open = ["24-20", "24-5774"];
  // A refresh that cannot fetch one PDF leaves that case unread. That is a
  // missed download, not a syllabus parse, so it does not fail the cases that
  // were read. Every case that was read still has to match. Two misses fail.
  const missed = [];
  for (const docket of full) {
    const item = byDocket.get(docket);
    assert.ok(item, docket);
    if (item.voteStatus === "unread") {
      assert.match(item.note, /could not be read/, docket);
      missed.push(docket);
      continue;
    }
    assert.equal(item.voteStatus, "complete", docket);
    assert.equal(item.justices.length, 9, docket);
  }
  for (const docket of open) {
    const item = byDocket.get(docket);
    assert.ok(item, docket);
    if (item.voteStatus === "unread") {
      assert.match(item.note, /could not be read/, docket);
      missed.push(docket);
      continue;
    }
    assert.equal(item.voteStatus, "unconfirmed", docket);
  }
  assert.ok(missed.length <= 1, `syllabus edge cases whose PDFs were not read: ${missed.join(", ")}`);
  assert.ok(full.length + open.length - missed.length >= 9, "syllabus edge cases read");
  // New opinions raise these counts. A refresh must not drop a confirmed lineup.
  const complete = cases.filter((item) => item.voteStatus === "complete");
  assert.ok(complete.length >= 220, `complete lineups ${complete.length}`);
  assert.ok(
    complete.filter((item) => item.kind === "merits").length >= 214,
    "confirmed merits lineups",
  );
  assert.ok(cases.filter((item) => item.voteStatus === "unconfirmed").length <= 2);
});

test("an empty filter says so, and still counts what is showing", () => {
  assert.equal(
    resultLine(0, cases.length, { justice: "", role: "" }),
    `Showing 0 of ${cases.length} opinions. No opinions match. Try fewer words or clear the filters.`,
  );
});

test("official court links are the ones that open in a new tab", () => {
  assert.equal(isOfficialCourtUrl("https://www.supremecourt.gov/opinions/slipopinion/25"), true);
  assert.equal(isOfficialCourtUrl("https://www.govinfo.gov/app/collection/uscourts"), true);
  assert.equal(isOfficialCourtUrl("https://media.cadc.uscourts.gov/opinions/docs/2024/01/22-1000.pdf"), true);
  assert.equal(isOfficialCourtUrl("https://www.oyez.org/cases/2024"), false);
  assert.equal(isOfficialCourtUrl("/cases/ot2024-24-20"), false);
});
