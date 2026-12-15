import assert from "node:assert/strict";
import test from "node:test";
import cases from "../data/cases.json" with { type: "json" };
import { cardAuthorNote, formatCitation, votePillClass } from "./format.mjs";

test("citations display as U.S. Reports and the stored text stays put", () => {
  const salazar = cases.find((item) => item.name === "Salazar v. Paramount Global");
  assert.equal(salazar.citation, "610/1");
  assert.equal(formatCitation(salazar.citation), "610 U.S. 1");

  const hamm = cases.find((item) => item.name === "Hamm v. Smith");
  assert.equal(hamm.citation, "608 U.S 278");
  assert.equal(formatCitation(hamm.citation), "608 U.S. 278");

  for (const item of cases) {
    assert.match(formatCitation(item.citation), /^\d+ U\.S\. \d+$/, item.name);
  }
  assert.equal(formatCitation("610 U.S. 7"), "610 U.S. 7");
});

test("decision cards repeat an author line only when the pill does not say it", () => {
  const notes = cases.map((item) => cardAuthorNote(item)).filter(Boolean);
  assert.deepEqual(notes.filter((note) => note.startsWith("Opinion list names ")).sort(), [
    "Opinion list names Jackson",
    "Opinion list names Roberts",
  ]);
  assert.equal(notes.filter((note) => note === "Entered as a decree").length, 1);
  assert.equal(notes.length, 3);
  const salazar = cases.find((item) => item.name === "Salazar v. Paramount Global");
  assert.equal(cardAuthorNote(salazar), "");
});

test("unanimous splits use the outlined pill and divided splits stay filled", () => {
  assert.equal(votePillClass({ unanimous: true, split: "9-0" }), "unanimous");
  assert.equal(votePillClass({ unanimous: true, split: "8-0" }), "unanimous");
  assert.equal(votePillClass({ unanimous: false, split: "6-3" }), "split");
  assert.equal(votePillClass({ unanimous: false, split: "5-4" }), "split");
  assert.equal(votePillClass({ voteStatus: "unsigned" }), "warn");
});
