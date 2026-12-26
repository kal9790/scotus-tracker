import assert from "node:assert/strict";
import test from "node:test";
import { looksPoorlySpaced, spacingScore, textFromBbox } from "./pdf-text.mjs";
import { extractHolding } from "./parse-lineup.mjs";

test("glued syllabus words are treated as poorly spaced", () => {
  const glued = "needed to be changed toelectoral votes for Trump. After Trumpfailed to convince";
  const spaced = "needed to be changed to electoral votes for Trump. After Trump failed to convince";
  assert.equal(looksPoorlySpaced(glued), true);
  assert.equal(looksPoorlySpaced(spaced), false);
  assert.ok(spacingScore(spaced) > spacingScore(glued));
});

test("word boxes rebuild a line with spaces between words", () => {
  const xml = `
    <page>
      <word xMin="10" yMin="20" xMax="20" yMax="30">when</word>
      <word xMin="22" yMin="20" xMax="32" yMax="30">the</word>
      <word xMin="34" yMin="20" xMax="50" yMax="30">State</word>
    </page>
  `;
  assert.equal(textFromBbox(xml).trim(), "when the State");
});

test("Held extraction keeps spaces between words", () => {
  const syllabus = `
Held: The Court rejects the County's argument that it may avoid paying just compensation when the State does the taking. Phillips, 524 U. S., at 167.
Roberts, C. J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /when the State does the taking/);
  assert.match(holding.holding, /Phillips, 524 U\. S\., at 167/);
  assert.doesNotMatch(holding.holding, /whentheState|Phillips,524/);
});
