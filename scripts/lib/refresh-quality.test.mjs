import assert from "node:assert/strict";
import test from "node:test";
import {
  compareRefreshToBaseline,
  counselInLineup,
  justiceRolesChanged,
  newPageProofTokens,
  refreshOpinionDefects,
  textsEquivalent,
  unexplainedTextChurn,
} from "./refresh-quality.mjs";

const barbaraSaved = {
  id: "ot2025-25-365",
  term: 2025,
  docket: "25-365",
  name: "Trump v. Barbara",
  holding: "Children born in the United States to parents unlawfully or temporarily present are citizens at birth.",
  holdingLead: "Children born in the United States to parents unlawfully or temporarily present are citizens at birth.",
  lineupSentence: "Roberts, C. J., delivered the opinion of the Court, in which Sotomayor, Kagan, Barrett, and Jackson, JJ., joined. Jackson, J., filed a concurring opinion, in which Sotomayor, J., joined as to the introduction and Part I, post, p. 751. Kavanaugh, J., filed an opinion concurring in the judgment and dissenting in part, post, p. 770. Thomas, J., filed a dissenting opinion, in which Gorsuch, J., joined, post, p. 778. Alito, J., post, p. 867, and Gorsuch, J., post, p. 904, filed dissenting opinions.",
  justices: [
    { lastName: "Gorsuch", role: "dissent_author", wrote: true, disposition: "dissent" },
  ],
};

test("refresh validation catches the PR 19 defect strings", () => {
  const barbaraNext = {
    ...barbaraSaved,
    lineupSentence: "Roberts, C. J., delivered the opinion of the Court, in which Sotomayor, Kagan, Barrett, and Jackson, JJ., joined. Jackson, J., filed a concurring opinion, in which Sotomayor, J., joined as to the introduction and Part I, post, p. 751. Kavanaugh, J., filed an opinion concurring in the judgment and dissenting in part, post, p. 770. Thomas, J., filed a dissenting opinion, in which Gorsuch, J., joined, post, p. 778. Alito, J., post, p. Page 867, and Proof J., post, p. Pending 904, filed dissenting Publication opinions.",
    justices: [
      { lastName: "Gorsuch", role: "joined_dissent", wrote: false, disposition: "dissent" },
    ],
  };
  assert.deepEqual(
    newPageProofTokens(barbaraSaved.lineupSentence, barbaraNext.lineupSentence),
    ["Page", "Proof", "Pending", "Publication"],
  );
  assert.equal(justiceRolesChanged(barbaraSaved, barbaraNext), true);
  const defects = refreshOpinionDefects(barbaraSaved, barbaraNext);
  assert.ok(defects.some((defect) => defect.includes("page-proof-token")));
  assert.ok(defects.includes("justices:roles-changed"));

  const skrmetti = {
    ...barbaraSaved,
    docket: "23-477",
    name: "United States v. Skrmetti",
    lineupSentence: "Kagan, J., filed a dissenting opinion, post, p. 607. Solici tor General Prelogar",
  };
  assert.equal(counselInLineup(skrmetti.lineupSentence), true);
  assert.ok(refreshOpinionDefects({ ...skrmetti, lineupSentence: "Kagan, J., filed a dissenting opinion, post, p. 607." }, skrmetti).includes("lineupSentence:counsel"));

  const coxSaved = {
    ...barbaraSaved,
    docket: "24-171",
    holding: "In Grokster, file-sharing software companies promoted the service.",
    holdingLead: "In Grokster, file-sharing software companies promoted the service.",
  };
  const coxNext = {
    ...coxSaved,
    holding: "In Grokster, flesharing software companies promoted the service.",
    holdingLead: "In Grokster, flesharing software companies promoted the service.",
  };
  assert.ok(refreshOpinionDefects(coxSaved, coxNext).some((defect) => defect.includes("dropped-ligature") || defect.includes("ligature")));
});

test("section-sign and quote spacing alone is not unexplained churn", () => {
  const saved = "The statute, 18 U. S. C. §102, asks whether the firing was “because of” the protected trait.";
  const noisy = "The statute, 18 U. S. C. § 102, asks whether the firing was “because of ” the protected trait.";
  assert.equal(textsEquivalent(saved, noisy), true);
  assert.equal(unexplainedTextChurn(saved, noisy), false);
});

test("baseline comparison fails when a saved opinion is rewritten", () => {
  const failures = compareRefreshToBaseline(
    [barbaraSaved],
    [{
      ...barbaraSaved,
      holding: "sex-based classification is Page generally permissible—but Proof Pending not as applied to those Publication biological males",
    }],
  );
  assert.ok(failures.length > 0);
  assert.match(failures[0], /25-365/);
});
