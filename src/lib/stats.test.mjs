import assert from "node:assert/strict";
import test from "node:test";
import { parseLineup } from "../../scripts/lib/parse-lineup.mjs";
import { agreement, authorship, lineupCases, majorityRates, sideOf, summarize } from "./stats.mjs";

// Build case records from real syllabus passages. The names and votes
// are the Court's, not invented examples.

function asCase(name, term, text, author) {
  const parsed = parseLineup(text, { slipAuthorLastName: author });
  return {
    name,
    term,
    kind: "merits",
    voteStatus: parsed.voteStatus,
    split: parsed.split,
    unanimous: parsed.unanimous,
    justices: parsed.justices,
  };
}

const creative = asCase(
  "303 Creative LLC v. Elenis",
  2022,
  `Gorsuch, J., delivered the opinion of the Court, in which Roberts, C. J., and Thomas, Alito, Kavanaugh, and Barrett, JJ., joined. Sotomayor, J., filed a dissenting opinion, in which Kagan and Jackson, JJ., joined. argued the cause`,
  "Gorsuch",
);

const glacier = asCase(
  "Glacier Northwest, Inc. v. Teamsters",
  2022,
  `Barrett, J., delivered the opinion of the Court, in which Roberts, C. J., and Sotomayor, Kagan, and Kavanaugh, JJ., joined. Thomas, J., filed an opinion concurring in the judgment, in which Gorsuch, J., joined. Alito, J., filed an opinion concurring in the judgment, in which Thomas and Gorsuch, JJ., joined. Jackson, J., filed a dissenting opinion. argued the cause`,
  "Barrett",
);

const unsigned = {
  name: "Pitts v. Mississippi",
  term: 2025,
  kind: "merits",
  voteStatus: "unsigned",
  split: null,
  unanimous: null,
  justices: null,
};

test("unsigned opinions are left out of the lineup counts", () => {
  const summary = summarize([creative, glacier, unsigned]);
  assert.equal(summary.merits, 3);
  assert.equal(summary.lined, 2);
  assert.equal(summary.unsigned, 1);
  assert.equal(summary.unanimous, 0);
  assert.equal(summary.divided, 2);
  assert.equal(lineupCases([creative, glacier, unsigned]).length, 2);
});

test("authorship and majority rate follow the syllabus roles", () => {
  const authors = authorship([creative, glacier]);
  const byName = Object.fromEntries(authors.map((row) => [row.lastName, row]));
  assert.equal(byName.Gorsuch.court, 1);
  assert.equal(byName.Barrett.court, 1);
  assert.equal(byName.Jackson.dissents, 1);
  assert.equal(byName.Sotomayor.dissents, 1);
  assert.equal(byName.Thomas.concurrences, 1);
  assert.equal(byName.Alito.concurrences, 1);
  assert.equal(byName.Gorsuch.concurrences, 0);

  const rates = majorityRates([creative, glacier]);
  const jackson = rates.find((row) => row.lastName === "Jackson");
  assert.equal(jackson.participated, 2);
  assert.equal(jackson.withJudgment, 0);
  const roberts = rates.find((row) => row.lastName === "Roberts");
  assert.equal(roberts.withJudgment, 2);
});

test("concurrences in the judgment count with the majority", () => {
  assert.equal(sideOf("concur_judgment"), "with");
  assert.equal(sideOf("concurred"), "with");
  assert.equal(sideOf("joined_and_concurred"), "with");
  assert.equal(sideOf("dissent_in_part"), "against");
  assert.equal(sideOf("dissent_author"), "against");

  assert.equal(glacier.split, "8-1");
  const glacierRates = Object.fromEntries(majorityRates([glacier]).map((row) => [row.lastName, row]));
  assert.equal(glacierRates.Thomas.withJudgment, 1);
  assert.equal(glacierRates.Gorsuch.withJudgment, 1);
  assert.equal(glacierRates.Alito.withJudgment, 1);
  assert.equal(glacierRates.Jackson.withJudgment, 0);
  const glacierAgreement = agreement([glacier]);
  assert.equal(glacierAgreement.cells.Thomas.Barrett.same, 1);
  assert.equal(glacierAgreement.cells.Thomas.Jackson.same, 0);
  assert.equal(glacierAgreement.cells.Gorsuch.Jackson.same, 0);

  const ames = asCase(
    "Ames v. Ohio Department of Youth Services",
    2024,
    "JACKSON, J., delivered the opinion for a unanimous Court. THOMAS, J., filed a concurring opinion, in which GORSUCH, J., joined.",
    "Jackson",
  );
  assert.equal(ames.split, "9-0");
  const amesRates = Object.fromEntries(majorityRates([ames]).map((row) => [row.lastName, row]));
  assert.equal(amesRates.Thomas.withJudgment, 1);
  assert.equal(amesRates.Gorsuch.withJudgment, 1);
  assert.equal(amesRates.Jackson.withJudgment, 1);
  const amesAgreement = agreement([ames]);
  assert.equal(amesAgreement.cells.Thomas.Jackson.same, 1);
  assert.equal(amesAgreement.cells.Thomas.Gorsuch.same, 1);
});

test("agreement counts only shared sides of the judgment", () => {
  const matrix = agreement([creative, glacier]);
  const robertsJackson = matrix.cells.Roberts.Jackson;
  assert.equal(robertsJackson.shared, 2);
  assert.equal(robertsJackson.same, 0);
  const robertsBarrett = matrix.cells.Roberts.Barrett;
  assert.equal(robertsBarrett.shared, 2);
  assert.equal(robertsBarrett.same, 2);
  // Gorsuch agreed with the judgment in Glacier and with the majority in 303 Creative.
  // Jackson dissented in both, so they agreed zero times.
  const gorsuchJackson = matrix.cells.Gorsuch.Jackson;
  assert.equal(gorsuchJackson.same, 0);
});
