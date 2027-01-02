import assert from "node:assert/strict";
import test from "node:test";
import {
  looksPoorlySpaced,
  spacingScore,
  stripPageProofArtifacts,
  textFromBbox,
} from "./pdf-text.mjs";
import { extractHolding, parseLineup } from "./parse-lineup.mjs";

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

test("a footnote marker is not treated as a glued citation", () => {
  const text = "abandoned,15 as have other countries whose legal systems share that view";
  assert.equal(looksPoorlySpaced(text), false);
});

test("word boxes drop the page-proof watermark before reading order mixes it in", () => {
  const xml = `
    <page width="612" height="792">
      <word xMin="70" yMin="382.3" xMax="100" yMax="392">Alito,</word>
      <word xMin="104" yMin="382.3" xMax="118" yMax="392">J.,</word>
      <word xMin="122" yMin="382.3" xMax="150" yMax="392">post,</word>
      <word xMin="154" yMin="382.3" xMax="166" yMax="392">p.</word>
      <word xMin="170" yMin="382.3" xMax="190" yMax="392">867,</word>
      <word xMin="194" yMin="382.3" xMax="214" yMax="392">and</word>
      <word xMin="218" yMin="382.3" xMax="268" yMax="392">Gorsuch,</word>
      <word xMin="272" yMin="382.3" xMax="286" yMax="392">J.,</word>
      <word xMin="290" yMin="382.3" xMax="318" yMax="392">post,</word>
      <word xMin="322" yMin="382.3" xMax="334" yMax="392">p.</word>
      <word xMin="338" yMin="382.3" xMax="358" yMax="392">904,</word>
      <word xMin="362" yMin="382.3" xMax="390" yMax="392">filed</word>
      <word xMin="394" yMin="382.3" xMax="450" yMax="392">dissenting</word>
      <word xMin="454" yMin="382.3" xMax="500" yMax="392">opinions.</word>
      <word xMin="153" yMin="380.8" xMax="203" yMax="410">Page</word>
      <word xMin="209" yMin="380.8" xMax="261" yMax="410">Proof</word>
      <word xMin="267" yMin="380.8" xMax="346" yMax="410">Pending</word>
      <word xMin="352" yMin="380.8" xMax="458" yMax="410">Publication</word>
    </page>
  `;
  const text = textFromBbox(xml);
  assert.match(text, /Alito, J\., post, p\. 867, and Gorsuch, J\., post, p\. 904, filed dissenting opinions\./);
  assert.doesNotMatch(text, /\bPage\b|\bProof\b|\bPending\b|\bPublication\b/);
});

test("interleaved page-proof tokens are stripped from extracted text", () => {
  const damaged = "Alito, J., post, p. Page 867, and Proof J., post, p. Pending 904, filed dissenting Publication opinions.";
  const cleaned = stripPageProofArtifacts(damaged).replace(/\s+/g, " ").trim();
  assert.doesNotMatch(cleaned, /\bPage\b|\bProof\b|\bPending\b|\bPublication\b/);
  assert.match(cleaned, /post, p\. 867/);
  assert.match(cleaned, /post, p\. 904/);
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
