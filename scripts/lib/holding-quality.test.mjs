import assert from "node:assert/strict";
import test from "node:test";
import { holdingDefects, holdingLooksDegraded, preferSavedHolding } from "./holding-quality.mjs";
import { extractHolding } from "./parse-lineup.mjs";
import { mergeRefreshedOpinion } from "./preserve-lineup.mjs";

test("Page Proof Pending Publication is stripped from a holding", () => {
  const syllabus = `
Held: Still other features of the BSA suggest the law aims to provide a useful report.
Page Proof Pending Publication Still other features of the BSA and its regulatory scheme suggest the law aims to provide the government with a report.
Gorsuch, J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.doesNotMatch(holding.holding, /Page Proof Pending Publication/);
  assert.match(holding.holding, /Still other features of the BSA/);
});

test("a glued Page Proof header on the same line is stripped", () => {
  const syllabus = `
Held: The per-report reading is the better reading of the statute.
violations. Page Proof Pending Publication Still other features of the BSA and its regulatory scheme suggest the law aims to provide a report.
Gorsuch, J., announced the judgment of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.doesNotMatch(holding.holding, /Page Proof Pending Publication/);
});

test("saved holdings stay when a refresh introduces run-together words", () => {
  const previous = {
    voteStatus: "complete",
    holding: "The Court rejects the County's argument that it may avoid paying just compensation when the State does the taking.",
    holdingLead: "The Court rejects the County's argument that it may avoid paying just compensation when the State does the taking.",
    disposition: "Affirmed",
    pdfUrl: "https://www.supremecourt.gov/opinions/22pdf/598us2r27_aplc.pdf",
  };
  const next = {
    ...previous,
    holding: "The Court rejects the County's argument that it may avoid paying just compensation whentheStatedoesthetaking.",
    holdingLead: "The Court rejects the County's argument that it may avoid paying just compensation whentheStatedoesthetaking.",
  };
  assert.equal(preferSavedHolding(previous.holding, next.holding), true);
  const merged = mergeRefreshedOpinion(previous, next);
  assert.equal(merged.opinion.holding, previous.holding);
  assert.equal(holdingLooksDegraded(next.holding), true);
  assert.deepEqual(holdingDefects("Page Proof Pending Publication Still other features"), ["page-proof-header"]);
});

test("scattered page-proof tokens are a holding defect", () => {
  const westVirginia = "sex-based classification is Page generally permissible—but Proof Pending not as applied to those Publication biological males";
  const loper = "The Administrative Proof Procedure Pending Act requires Publication courts to exercise their independent judgment";
  assert.equal(holdingLooksDegraded(westVirginia), true);
  assert.equal(holdingLooksDegraded(loper), true);
  assert.ok(holdingDefects(westVirginia).includes("page-proof-header"));
  assert.ok(holdingDefects("where flesharing software companies promoted").some((defect) => defect.startsWith("ligature:")));
});

test("a saved holding stays when a refresh scatters the page-proof header", () => {
  const previous = {
    voteStatus: "complete",
    holding: "The Administrative Procedure Act requires courts to exercise their independent judgment in deciding whether an agency has acted within its statutory authority.",
    holdingLead: "The Administrative Procedure Act requires courts to exercise their independent judgment in deciding whether an agency has acted within its statutory authority.",
    lineupSentence: "Roberts, C. J., delivered the opinion of the Court.",
    justices: [{ lastName: "Roberts", role: "majority_author", wrote: true, disposition: "majority" }],
    disposition: "Reversed",
  };
  const next = {
    ...previous,
    holding: "The Administrative Proof Procedure Pending Act requires Publication courts to exercise their independent judgment in deciding whether an agency has acted within its statutory authority.",
    holdingLead: "The Administrative Proof Procedure Pending Act requires Publication courts to exercise their independent judgment in deciding whether an agency has acted within its statutory authority.",
  };
  const merged = mergeRefreshedOpinion(previous, next);
  assert.equal(merged.opinion.holding, previous.holding);
});
