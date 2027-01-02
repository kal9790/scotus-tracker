import assert from "node:assert/strict";
import test from "node:test";
import { mergeRefreshedOpinion, readFailureWarning } from "./preserve-lineup.mjs";
import { ensureVoteDispositions } from "./vote-disposition.mjs";

const confirmed = {
  id: "ot2023-141-orig",
  term: 2023,
  docket: "141, Orig.",
  name: "Texas v. New Mexico",
  decided: "2024-06-21",
  citation: "602 U.S. 943",
  pdfUrl: "https://www.supremecourt.gov/opinions/23pdf/602us1r47_c07d.pdf",
  voteStatus: "complete",
  note: null,
  lineupSentence: "Jackson, J., delivered the opinion of the Court.",
  holding: "Because the proposed consent decree would dispose of the United States' Compact claims without its consent, the States' motion to enter the consent decree is denied.",
  holdingLead: "Because the proposed consent decree would dispose of the United States' Compact claims without its consent, the States' motion to enter the consent decree is denied.",
  disposition: "Exception sustained",
  split: "5-4",
  unanimous: false,
  recusalCount: 0,
  justices: [{ lastName: "Jackson", role: "majority_author" }],
};

test("a decree PDF does not replace a confirmed opinion lineup or its PDF", () => {
  const next = {
    ...confirmed,
    pdfUrl: "https://www.supremecourt.gov/opinions/25pdf/608us1r36d_21o3.pdf",
    voteStatus: "unconfirmed",
    note: "The syllabus passage was not found.",
    lineupSentence: null,
    holding: "The proposed final decree is entered.",
    holdingLead: "The proposed final decree is entered.",
    disposition: "Decree entered",
    split: null,
    unanimous: null,
    justices: null,
  };
  const merged = mergeRefreshedOpinion(confirmed, next, { nonOpinionDecree: true });
  assert.equal(merged.preserved, true);
  assert.equal(merged.reason, "decree");
  assert.equal(merged.opinion.pdfUrl, confirmed.pdfUrl);
  assert.equal(merged.opinion.voteStatus, "complete");
  assert.equal(merged.opinion.split, "5-4");
  assert.equal(merged.opinion.disposition, "Exception sustained");
  assert.equal(merged.opinion.justices[0].lastName, "Jackson");
  assert.equal(merged.opinion.holding, confirmed.holding);
});

test("a newly linked PDF that does not confirm a lineup keeps the saved one", () => {
  const next = {
    ...confirmed,
    docket: "24-249",
    name: "A. J. T. v. Osseo Area Schools, Independent School Dist. No. 279",
    pdfUrl: "https://www.supremecourt.gov/opinions/24pdf/24-249_a86c.pdf",
    voteStatus: "unconfirmed",
    justices: null,
    split: null,
    lineupSentence: null,
  };
  const merged = mergeRefreshedOpinion(confirmed, next);
  assert.equal(merged.preserved, true);
  assert.equal(merged.reason, "unconfirmed");
  assert.equal(merged.opinion.pdfUrl, confirmed.pdfUrl);
  assert.equal(merged.opinion.voteStatus, "complete");
  assert.equal(merged.opinion.name, next.name);
});

test("a confirmed reading of the new PDF does not rewrite a saved lineup", () => {
  const next = {
    ...confirmed,
    pdfUrl: "https://www.supremecourt.gov/opinions/23pdf/22-915new_ihdk.pdf",
    voteStatus: "complete",
    split: "8-1",
    lineupSentence: "Roberts, C. J., delivered the opinion for the Court.",
    justices: [{ lastName: "Roberts", role: "majority_author" }],
  };
  const merged = mergeRefreshedOpinion(confirmed, next);
  assert.equal(merged.preserved, true);
  assert.equal(merged.opinion.split, "5-4");
  assert.equal(merged.opinion.justices[0].lastName, "Jackson");
  assert.equal(merged.opinion.lineupSentence, confirmed.lineupSentence);
});

test("a decree link does not overwrite a confirmed lineup even if the decree text parses", () => {
  const next = {
    ...confirmed,
    pdfUrl: "https://www.supremecourt.gov/opinions/25pdf/608us1r36d_21o3.pdf",
    voteStatus: "complete",
    split: "9-0",
    disposition: "Decree entered",
    justices: [{ lastName: "Roberts", role: "majority_author" }],
  };
  const merged = mergeRefreshedOpinion(confirmed, next, { nonOpinionDecree: true });
  assert.equal(merged.preserved, true);
  assert.equal(merged.opinion.pdfUrl, confirmed.pdfUrl);
  assert.equal(merged.opinion.split, "5-4");
});

test("a slip opinion with no syllabus holding keeps the saved holding", () => {
  const previous = {
    ...confirmed,
    voteStatus: "unsigned",
    justices: null,
    split: null,
    unanimous: null,
    pdfUrl: "https://www.supremecourt.gov/opinions/23pdf/602us1r42_l5gm.pdf",
    holding: "In requiring petitioner Gonzalez to provide specific comparator evidence, the Fifth Circuit took an overly narrow view of Nieves.",
    holdingLead: "In requiring petitioner Gonzalez to provide specific comparator evidence, the Fifth Circuit took an overly narrow view of Nieves.",
    disposition: "Vacated and remanded",
  };
  const next = {
    ...previous,
    pdfUrl: "https://www.supremecourt.gov/opinions/23pdf/22-1025_1a72.pdf",
    holding: null,
    holdingLead: null,
    disposition: "Vacated and remanded",
  };
  const merged = mergeRefreshedOpinion(previous, next);
  assert.equal(merged.preserved, true);
  assert.equal(merged.reason, "syllabus");
  assert.equal(merged.opinion.pdfUrl, next.pdfUrl);
  assert.equal(merged.opinion.holding, previous.holding);
  assert.equal(merged.opinion.disposition, "Vacated and remanded");
});

test("a failed PDF read keeps an unconfirmed lineup instead of marking it unread", () => {
  const previous = {
    ...confirmed,
    docket: "24-20",
    name: "Fuld v. Palestine Liberation Organization",
    pdfUrl: "https://www.supremecourt.gov/opinions/24pdf/24-20_f2bh.pdf",
    voteStatus: "unconfirmed",
    note: "The syllabus passage does not account for Gorsuch. Those votes are left blank rather than guessed.",
    lineupSentence: "ROBERTS, C. J., delivered the opinion of the Court, in which ALITO, SOTOMAYOR, KAGAN, KAVANAUGH, BARRETT, and JACKSON, JJ., joined.",
    split: null,
    unanimous: null,
    justices: null,
  };
  const next = {
    ...previous,
    pdfUrl: "https://www.supremecourt.gov/opinions/24pdf/606us1r52_3eah.pdf",
    voteStatus: "unread",
    note: "The opinion PDF could not be read on this run, so no votes were filled in.",
    lineupSentence: null,
    holding: null,
    holdingLead: null,
    disposition: null,
    justices: null,
    citation: "606 U.S. 1",
  };
  const merged = mergeRefreshedOpinion(previous, next);
  assert.equal(merged.preserved, true);
  assert.equal(merged.reason, "unread");
  assert.equal(merged.opinion.voteStatus, "unconfirmed");
  assert.equal(merged.opinion.note, previous.note);
  assert.equal(merged.opinion.lineupSentence, previous.lineupSentence);
  assert.equal(merged.opinion.pdfUrl, previous.pdfUrl);
  assert.equal(merged.opinion.holding, previous.holding);
  assert.equal(merged.opinion.disposition, previous.disposition);
  assert.equal(merged.opinion.citation, "606 U.S. 1");
  assert.equal(merged.opinion.name, previous.name);
  const warning = readFailureWarning({
    docket: next.docket,
    name: next.name,
    detail: "Not a PDF (42 bytes) for https://www.supremecourt.gov/opinions/24pdf/606us1r52_3eah.pdf",
    keptStatus: merged.opinion.voteStatus,
  });
  assert.match(warning, /24-20/);
  assert.match(warning, /Fuld v\. Palestine Liberation Organization/);
  assert.match(warning, /Kept the saved unconfirmed record/);
  assert.match(warning, /Not a PDF/);
});

test("a failed PDF read keeps an unsigned opinion and a confirmed lineup", () => {
  const unsigned = {
    ...confirmed,
    docket: "24-656",
    name: "TikTok Inc. v. Garland",
    voteStatus: "unsigned",
    justices: null,
    split: null,
    unanimous: null,
  };
  const failed = {
    ...unsigned,
    voteStatus: "unread",
    note: "The opinion PDF could not be read on this run, so no votes were filled in.",
    holding: null,
    justices: null,
  };
  const keptUnsigned = mergeRefreshedOpinion(unsigned, failed);
  assert.equal(keptUnsigned.reason, "unread");
  assert.equal(keptUnsigned.opinion.voteStatus, "unsigned");
  assert.equal(keptUnsigned.opinion.holding, unsigned.holding);
  assert.equal(keptUnsigned.opinion.pdfUrl, unsigned.pdfUrl);

  const keptConfirmed = mergeRefreshedOpinion(confirmed, {
    ...confirmed,
    pdfUrl: "https://www.supremecourt.gov/opinions/25pdf/new-file.pdf",
    voteStatus: "unread",
    note: "The opinion PDF could not be read on this run, so no votes were filled in.",
    justices: null,
    split: null,
  });
  assert.equal(keptConfirmed.reason, "unread");
  assert.equal(keptConfirmed.opinion.voteStatus, "complete");
  assert.equal(keptConfirmed.opinion.pdfUrl, confirmed.pdfUrl);
  assert.equal(keptConfirmed.opinion.split, "5-4");
  assert.equal(keptConfirmed.opinion.justices[0].lastName, "Jackson");
});

test("a failed PDF read with no saved case stays unread", () => {
  const next = {
    ...confirmed,
    voteStatus: "unread",
    justices: null,
    note: "The opinion PDF could not be read on this run, so no votes were filled in.",
  };
  const merged = mergeRefreshedOpinion(null, next);
  assert.equal(merged.preserved, false);
  assert.equal(merged.opinion.voteStatus, "unread");
  assert.match(
    readFailureWarning({ docket: next.docket, name: next.name, detail: "fetch failed", keptStatus: null }),
    /No saved record/,
  );
});

test("a saved lineup that has no vote disposition gets one without losing the judgment line", () => {
  const previous = {
    ...confirmed,
    disposition: "Reversed and remanded",
    split: null,
    justices: [
      { lastName: "Roberts", role: "majority_author" },
      { lastName: "Kavanaugh", role: "mixed" },
      { lastName: "Thomas", role: "dissent_author" },
    ],
    lineupSentence: "Roberts, C. J., delivered the opinion of the Court. Kavanaugh, J., filed an opinion concurring in the judgment and dissenting in part. Thomas, J., filed a dissenting opinion.",
  };
  const next = {
    ...previous,
    voteStatus: "unread",
    justices: null,
    disposition: null,
    lineupSentence: null,
  };
  const merged = mergeRefreshedOpinion(previous, next);
  const opinion = ensureVoteDispositions(merged.opinion);
  assert.equal(opinion.disposition, "Reversed and remanded");
  assert.equal(opinion.voteStatus, "complete");
  const byName = Object.fromEntries(opinion.justices.map((justice) => [justice.lastName, justice.disposition]));
  assert.equal(byName.Roberts, "majority");
  assert.equal(byName.Kavanaugh, "majority");
  assert.equal(byName.Thomas, "dissent");
  assert.equal(opinion.judgmentSplit, "2-1");
});

test("a degraded holding does not replace a saved readable holding", () => {
  const previous = {
    ...confirmed,
    holding: "The Court rejects the County's argument that it may avoid paying just compensation when the State does the taking.",
    holdingLead: "The Court rejects the County's argument that it may avoid paying just compensation when the State does the taking.",
  };
  const next = {
    ...previous,
    holding: "The Court rejects the County's argument that it may avoid paying just compensation whentheStatedoesthetaking.",
    holdingLead: "The Court rejects the County's argument that it may avoid paying just compensation whentheStatedoesthetaking.",
  };
  const merged = mergeRefreshedOpinion(previous, next);
  assert.equal(merged.preserved, true);
  assert.equal(merged.opinion.holding, previous.holding);
});

test("a case that was not confirmed takes the new PDF", () => {
  const previous = { ...confirmed, voteStatus: "unconfirmed", justices: null };
  const next = { ...previous, pdfUrl: "https://www.supremecourt.gov/opinions/26pdf/25-459_new_o7jp.pdf", name: "Salazar v. Paramount Global" };
  const merged = mergeRefreshedOpinion(previous, next);
  assert.equal(merged.preserved, false);
  assert.equal(merged.opinion.pdfUrl, next.pdfUrl);
  assert.equal(merged.opinion.name, "Salazar v. Paramount Global");
});
