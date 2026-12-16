import assert from "node:assert/strict";
import test from "node:test";
import cases from "../data/cases.json" with { type: "json" };
import { formatPercent } from "./format.mjs";
import { alignmentScores, formatLeanScore, largestEigenvector, leanDomain } from "./lean.mjs";
import {
  agreement,
  agreementPairs,
  authorship,
  casesForTerm,
  lineupCases,
  majorityRates,
  splitsByTerm,
  summarize,
  termsIn,
} from "./stats.mjs";

function vote(lastName, role) {
  return { lastName, role };
}

function merits(term, justices, extra = {}) {
  return {
    term,
    kind: "merits",
    voteStatus: "complete",
    unanimous: extra.unanimous ?? false,
    split: extra.split ?? "6-3",
    justices,
  };
}

const majority = ["Roberts", "Thomas", "Alito", "Gorsuch", "Kavanaugh", "Barrett"].map((lastName, index) =>
  vote(lastName, index === 0 ? "majority_author" : "joined_majority"),
);
const dissent = ["Sotomayor", "Kagan", "Jackson"].map((lastName, index) =>
  vote(lastName, index === 0 ? "dissent_author" : "joined_dissent"),
);
const creative = merits(2022, [...majority, ...dissent], { split: "6-3" });

function assertNoNan(value, label) {
  if (typeof value === "number") assert.ok(Number.isFinite(value), label);
  else assert.notEqual(value, "NaN", label);
  if (typeof value === "string") assert.equal(value.includes("NaN"), false, label);
}

test("the term filter keeps one October Term and rejects a bad id", () => {
  assert.equal(casesForTerm(cases, "all").length, cases.length);
  assert.equal(casesForTerm(cases, "").length, cases.length);
  assert.equal(casesForTerm(cases, null).length, cases.length);

  const term = termsIn(cases)[0];
  const subset = casesForTerm(cases, String(term));
  assert.ok(subset.length > 0);
  assert.ok(subset.every((item) => item.term === term));
  assert.equal(casesForTerm(cases, "nope").length, 0);
  assert.equal(casesForTerm(cases, 1999).length, 0);
});

test("every term's stats, agreement, and lean stay finite", () => {
  const allAgreement = agreement(cases);
  const allLean = alignmentScores(cases);
  assert.equal(allLean.ready, true);
  assert.ok(allLean.divided > 0);

  const selections = ["all", ...termsIn(cases).map(String)];
  let sawSmallerTerm = false;

  for (const termId of selections) {
    const subset = casesForTerm(cases, termId);
    const summary = summarize(subset);
    assert.equal(summary.opinions, subset.length);
    for (const key of ["opinions", "merits", "lined", "unanimous", "divided", "unsigned", "unconfirmed"]) {
      assert.ok(Number.isInteger(summary[key]) && summary[key] >= 0, key);
    }

    const splits = splitsByTerm(subset);
    for (const row of splits.rows) {
      assert.ok(row.total > 0);
      assert.ok(Number.isFinite(row.total));
      const width = (100 * row.total) / Math.max(1, ...splits.rows.map((item) => item.total));
      assert.ok(Number.isFinite(width) && width >= 0 && width <= 100);
    }

    for (const row of majorityRates(subset)) {
      assert.ok(row.participated >= row.withJudgment);
      if (row.participated === 0) assert.equal(row.rate, null);
      else assert.ok(row.rate >= 0 && row.rate <= 1);
      assertNoNan(formatPercent(row.rate), row.lastName);
    }

    for (const row of authorship(subset)) {
      for (const key of ["court", "judgment", "concurrences", "dissents", "mixed"]) {
        assert.ok(Number.isInteger(row[key]) && row[key] >= 0);
      }
    }

    const matrix = agreement(subset);
    const pairs = agreementPairs(matrix);
    assert.ok(pairs.highest.length <= 5);
    assert.ok(pairs.lowest.length <= 5);
    for (const pair of [...pairs.highest, ...pairs.lowest]) {
      assert.ok(pair.shared > 0);
      assert.ok(pair.same <= pair.shared);
      assert.ok(pair.rate >= 0 && pair.rate <= 1);
      assertNoNan(formatPercent(pair.rate), `${pair.a}-${pair.b}`);
    }

    for (const a of matrix.names) {
      for (const b of matrix.names) {
        const cell = matrix.cells[a][b];
        assert.ok(cell.same <= cell.shared);
        assert.ok(cell.shared <= allAgreement.cells[a][b].shared);
        assert.ok(cell.same <= allAgreement.cells[a][b].same);
      }
    }

    const lean = alignmentScores(subset);
    assert.ok(lean.divided <= allLean.divided);
    if (termId !== "all" && lean.divided < allLean.divided) sawSmallerTerm = true;
    if (lineupCases(subset).length === 0) {
      assert.equal(lean.ready, false);
      assert.equal(pairs.count, 0);
      assert.equal(leanDomain(lean.rows), null);
    }
    for (const row of lean.rows) {
      assert.ok(Number.isInteger(row.n) && row.n >= 0);
      assert.equal(row.lowN, row.n < 5);
      assertNoNan(formatLeanScore(row.score), row.lastName);
      if (row.n === 0) assert.equal(row.score, null);
      if (row.score == null) {
        assert.equal(row.ci, null);
        continue;
      }
      assert.ok(Number.isFinite(row.score));
      if (row.ci) {
        assert.ok(row.ci[0] <= row.score && row.score <= row.ci[1]);
        assert.ok(row.ci.every((value) => Number.isFinite(value)));
      }
    }
    if (lean.ready) {
      const domain = leanDomain(lean.rows);
      assert.ok(domain.high > domain.low);
      assert.ok(Number.isFinite(domain.low) && Number.isFinite(domain.high));
    }
  }

  assert.equal(sawSmallerTerm, true);
});

test("a 6–3 places the dissent on the low side and a recusal off the chart", () => {
  const scores = alignmentScores([creative]);
  assert.equal(scores.ready, true);
  assert.equal(scores.divided, 1);
  const byName = Object.fromEntries(scores.rows.map((row) => [row.lastName, row]));
  assert.ok(byName.Thomas.score > 0);
  assert.ok(byName.Jackson.score < 0);
  assert.ok(byName.Thomas.score > byName.Jackson.score);
  assert.equal(byName.Roberts.score, byName.Barrett.score);
  assert.equal(byName.Sotomayor.score, byName.Jackson.score);
  assert.equal(byName.Thomas.ci, null);

  const recused = merits(2024, [
    vote("Roberts", "majority_author"),
    vote("Thomas", "joined_majority"),
    vote("Sotomayor", "joined_majority"),
    vote("Kagan", "joined_majority"),
    vote("Gorsuch", "joined_majority"),
    vote("Kavanaugh", "dissent_author"),
    vote("Barrett", "joined_dissent"),
    vote("Jackson", "joined_dissent"),
    vote("Alito", "recused"),
  ], { split: "5-3" });
  const thin = alignmentScores([recused]);
  const alito = thin.rows.find((row) => row.lastName === "Alito");
  assert.equal(alito.n, 0);
  assert.equal(alito.score, null);
  assert.equal(formatLeanScore(alito.score), "—");
  assert.equal(thin.ready, true);
});

test("too little disagreement does not invent a score", () => {
  const unsigned = { term: 2026, kind: "merits", voteStatus: "unsigned", justices: null, unanimous: null, split: null };
  const blank = alignmentScores([unsigned]);
  assert.equal(blank.ready, false);
  assert.equal(blank.divided, 0);
  assert.ok(blank.rows.every((row) => row.score === null && row.ci === null && row.n === 0));
  assert.equal(agreementPairs(agreement([unsigned])).count, 0);
  assert.equal(summarize([unsigned]).lined, 0);
  assert.ok(majorityRates([unsigned]).every((row) => row.rate === null && row.participated === 0));

  const unanimous = merits(2023, JUSTICES_ALL_WITH(), { unanimous: true, split: "9-0" });
  assert.equal(alignmentScores([unanimous]).ready, false);

  const matrix = agreement([creative, glacierLike()]);
  assert.equal(matrix.cells.Roberts.Barrett.same, 2);
  assert.equal(matrix.cells.Roberts.Barrett.shared, 2);
  assert.equal(matrix.cells.Roberts.Jackson.same, 0);
  assert.equal(matrix.cells.Roberts.Jackson.shared, 2);
  const pairs = agreementPairs(matrix);
  assert.equal(pairs.highest[0].rate, 1);
  assert.equal(pairs.lowest[0].rate, 0);
  assert.ok(pairs.highest.every((pair) => pair.rate === 1));
  assert.ok(pairs.lowest.every((pair) => pair.rate === 0));
  assert.equal(pairs.highest.length, 5);
  assert.equal(pairs.lowest.length, 5);
});

test("three identical splits still keep the score inside its interval", () => {
  const lean = alignmentScores([creative, { ...creative, term: 2023 }, { ...creative, term: 2024 }]);
  assert.equal(lean.ready, true);
  for (const row of lean.rows) {
    assert.ok(row.ci);
    assert.ok(row.ci[0] <= row.score && row.score <= row.ci[1]);
  }
});

test("percent and score labels are never NaN", () => {
  assert.equal(formatPercent(null), "—");
  assert.equal(formatPercent(Number.NaN), "—");
  assert.equal(formatPercent(1), "100%");
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatLeanScore(null), "—");
  assert.equal(formatLeanScore(Number.NaN), "—");
  assert.equal(formatLeanScore(0), "0.00");
  assert.equal(formatLeanScore(1.2), "+1.20");
  assert.equal(formatLeanScore(-0.5), "−0.50");
  assert.equal(formatLeanScore(-0.5).includes("NaN"), false);
});

test("the leading eigenvector of a symmetric matrix is the largest one", () => {
  const same = largestEigenvector([
    [2, 1],
    [1, 2],
  ]);
  assert.ok(Math.abs(Math.abs(same[0]) - Math.abs(same[1])) < 1e-8);
  assert.ok(same[0] * same[1] > 0);
  assert.ok(Math.abs(rayleigh([[2, 1], [1, 2]], same) - 3) < 1e-8);

  const axis = largestEigenvector([
    [5, 0],
    [0, 1],
  ]);
  assert.ok(Math.abs(axis[0]) > 0.99);
  assert.ok(Math.abs(axis[1]) < 1e-8);
});

test("an empty score list has no chart domain", () => {
  assert.equal(leanDomain([]), null);
  assert.equal(leanDomain([{ score: null, ci: null }]), null);
  const domain = leanDomain([{ score: 1, ci: [0.5, 1.5] }]);
  assert.ok(domain.low < 0.5);
  assert.ok(domain.high > 1.5);
});

function JUSTICES_ALL_WITH() {
  return ["Roberts", "Thomas", "Alito", "Sotomayor", "Kagan", "Gorsuch", "Kavanaugh", "Barrett", "Jackson"].map(
    (lastName, index) => vote(lastName, index === 0 ? "majority_author" : "joined_majority"),
  );
}

function glacierLike() {
  return merits(2022, [
    vote("Barrett", "majority_author"),
    vote("Roberts", "joined_majority"),
    vote("Sotomayor", "joined_majority"),
    vote("Kagan", "joined_majority"),
    vote("Kavanaugh", "joined_majority"),
    vote("Thomas", "concur_judgment"),
    vote("Gorsuch", "concur_judgment"),
    vote("Alito", "concur_judgment"),
    vote("Jackson", "dissent_author"),
  ], { split: "8-1" });
}

function rayleigh(matrix, vector) {
  let numerator = 0;
  for (let i = 0; i < vector.length; i += 1) {
    for (let j = 0; j < vector.length; j += 1) numerator += vector[i] * matrix[i][j] * vector[j];
  }
  const denominator = vector.reduce((sum, value) => sum + value * value, 0);
  return numerator / denominator;
}
