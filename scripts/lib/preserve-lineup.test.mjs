import assert from "node:assert/strict";
import test from "node:test";
import { mergeRefreshedOpinion } from "./preserve-lineup.mjs";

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

test("a confirmed reading of the new PDF replaces the saved lineup", () => {
  const next = {
    ...confirmed,
    pdfUrl: "https://www.supremecourt.gov/opinions/23pdf/22-915new_ihdk.pdf",
    voteStatus: "complete",
    split: "8-1",
    lineupSentence: "Roberts, C. J., delivered the opinion for the Court.",
    justices: [{ lastName: "Roberts", role: "majority_author" }],
  };
  const merged = mergeRefreshedOpinion(confirmed, next);
  assert.equal(merged.preserved, false);
  assert.equal(merged.opinion.pdfUrl, next.pdfUrl);
  assert.equal(merged.opinion.split, "8-1");
  assert.equal(merged.opinion.justices[0].lastName, "Roberts");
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

test("a case that was not confirmed takes the new PDF", () => {
  const previous = { ...confirmed, voteStatus: "unconfirmed", justices: null };
  const next = { ...previous, pdfUrl: "https://www.supremecourt.gov/opinions/26pdf/25-459_new_o7jp.pdf", name: "Salazar v. Paramount Global" };
  const merged = mergeRefreshedOpinion(previous, next);
  assert.equal(merged.preserved, false);
  assert.equal(merged.opinion.pdfUrl, next.pdfUrl);
  assert.equal(merged.opinion.name, "Salazar v. Paramount Global");
});
