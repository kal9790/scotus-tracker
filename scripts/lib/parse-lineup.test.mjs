import assert from "node:assert/strict";
import test from "node:test";
import { parseLineup } from "./parse-lineup.mjs";

// These strings are the syllabus lineup passages from the official PDFs,
// including the line breaks and the "fi" ligature that pdftotext drops
// ("filed" comes through as "fled"). They are not paraphrases.

const CREATIVE = `
Gorsuch, J., delivered the opinion of the Court, in which Roberts,
C. J., and Thomas, Alito, Kavanaugh, and Barrett, JJ., joined. Soto-
mayor, J., fled a dissenting opinion, in which Kagan and Jackson, JJ.,
joined, post, p. 603.
Kristen K. Waggoner argued the cause for petitioners.
`;

const GLACIER = `
Barrett, J., delivered the opinion of the Court, in which Roberts,
C. J., and Sotomayor, Kagan, and Kavanaugh, JJ., joined. Thomas, J.,
fled an opinion concurring in the judgment, in which Gorsuch, J., joined,
post, p. 785. Alito, J., fled an opinion concurring in the judgment, in
which Thomas and Gorsuch, JJ., joined, post, p. 788. Jackson, J., fled
a dissenting opinion, post, p. 789.
Noel J. Francisco argued the cause for petitioner.
`;

const WEST_VIRGINIA = `
Kavanaugh, J., delivered the opinion of the Court, in which Roberts,
C. J., and Thomas, Alito, Gorsuch, and Barrett, JJ., joined. Thomas,
J., post, p. 993, and Gorsuch, J., post, p. 994, fled concurring opinions.
Sotomayor, J., fled an opinion concurring in the judgment in part and
dissenting in part, in which Kagan and Jackson, JJ., joined, post, p. 998.
Jackson, J., fled an opinion concurring in the judgment in part and dis-
senting in part, post, p. 1029.
Michael R. Williams, Solicitor General of West Virginia,
argued the cause for petitioners.
`;

const PER_CURIAM = `
Certiorari granted; 405 So. 3d 1238, reversed and remanded.
Per Curiam.
Ordinarily, the Sixth Amendment's Confrontation Clause guarantees a face-to-face meeting.
That stay remains in effect without any noted dissent.
`;

test("303 Creative is 6-3, Gorsuch writing for the Court", () => {
  const result = parseLineup(CREATIVE, { slipAuthorLastName: "Gorsuch" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "6-3");
  assert.equal(result.unanimous, false);
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  assert.equal(role.Gorsuch, "majority_author");
  assert.equal(role.Roberts, "joined_majority");
  assert.equal(role.Thomas, "joined_majority");
  assert.equal(role.Alito, "joined_majority");
  assert.equal(role.Kavanaugh, "joined_majority");
  assert.equal(role.Barrett, "joined_majority");
  assert.equal(role.Sotomayor, "dissent_author");
  assert.equal(role.Kagan, "joined_dissent");
  assert.equal(role.Jackson, "joined_dissent");
});

test("Glacier Northwest is 8-1, with three justices concurring in the judgment", () => {
  const result = parseLineup(GLACIER, { slipAuthorLastName: "Barrett" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "8-1");
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  const wrote = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.wrote]));
  assert.equal(role.Barrett, "majority_author");
  assert.equal(role.Thomas, "concur_judgment");
  assert.equal(wrote.Thomas, true);
  assert.equal(role.Alito, "concur_judgment");
  assert.equal(wrote.Alito, true);
  assert.equal(role.Gorsuch, "concur_judgment");
  assert.equal(wrote.Gorsuch, false);
  assert.equal(role.Jackson, "dissent_author");
});

test("West Virginia v. B. P. J. has no single split", () => {
  const result = parseLineup(WEST_VIRGINIA, { slipAuthorLastName: "Kavanaugh" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, null);
  assert.equal(result.unanimous, false);
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  assert.equal(role.Kavanaugh, "majority_author");
  assert.equal(role.Thomas, "joined_and_concurred");
  assert.equal(role.Gorsuch, "joined_and_concurred");
  assert.equal(role.Roberts, "joined_majority");
  assert.equal(role.Sotomayor, "mixed");
  assert.equal(role.Kagan, "mixed");
  assert.equal(role.Jackson, "mixed");
});

test("a per curiam with no justice list is not called unanimous", () => {
  const result = parseLineup(PER_CURIAM, { slipAuthorLastName: null });
  assert.equal(result.voteStatus, "unsigned");
  assert.equal(result.split, null);
  assert.equal(result.unanimous, null);
  assert.equal(result.justices, null);
});

test("a capital-letter unanimous syllabus is 9-0", () => {
  const text = `
13 F. 4th 158, reversed and remanded.
THOMAS, J., delivered the opinion for a unanimous Court. ALITO, J.,
filed a concurring opinion.
This opinion is subject to formal revision before publication.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Thomas" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "9-0");
  assert.equal(result.unanimous, true);
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  assert.equal(role.Thomas, "majority_author");
  assert.equal(role.Alito, "joined_and_concurred");
  assert.equal(role.Jackson, "joined_majority");
});

test("joined except as to one part stays on that opinion's side", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Alito, Gorsuch, Kavanaugh, and Barrett, JJ., joined, and in which Thomas, J., joined as to all but Part III–B. Gorsuch, J., filed a concurring opinion. Sotomayor, J., filed a dissenting opinion, in which Kagan and Jackson, JJ., joined.
argued the cause
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "6-3");
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  assert.equal(role.Thomas, "joined_in_part");
  assert.equal(role.Gorsuch, "joined_and_concurred");
  assert.equal(role.Sotomayor, "dissent_author");
});

test("Bittner-style judgment opinion is 5-4", () => {
  const text = `
GORSUCH, J., announced the judgment of the Court, and delivered the opinion of the Court except as to Part II–C. JACKSON, J., joined that opinion in full, and ROBERTS, C. J., and ALITO and KAVANAUGH, JJ., joined except for Part II–C. BARRETT, J., filed a dissenting opinion, in which THOMAS, SOTOMAYOR, and KAGAN, JJ., joined.
This opinion is subject to formal revision before publication.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Gorsuch" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "5-4");
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  assert.equal(role.Gorsuch, "judgment_author");
  assert.equal(role.Jackson, "joined_judgment");
  assert.equal(role.Roberts, "joined_in_part");
  assert.equal(role.Barrett, "dissent_author");
  assert.equal(role.Kagan, "joined_dissent");
});

test("a line-broken justice name is still read", () => {
  const text = `
JACKSON, J., delivered the opinion of the Court, in which ROBERTS, C. J., and SOTOMAYOR, KAGAN, and GOR- SUCH, JJ., joined. ALITO, J., filed a dissenting opinion, in which THOMAS, KAVANAUGH, and BARRETT, JJ., joined.
This opinion is subject to formal revision before publication.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Jackson" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "5-4");
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  assert.equal(role.Gorsuch, "joined_majority");
  assert.equal(role.Alito, "dissent_author");
});

test("all other members joined, with one justice out, is 8-0", () => {
  const text = `
Sotomayor, J., delivered the opinion of the Court, in which all other Members joined, except Alito, J., who took no part in the consideration or decision of the case.
Allyson N. Ho argued the cause
`;
  const result = parseLineup(text, { slipAuthorLastName: "Sotomayor" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "8-0");
  assert.equal(result.unanimous, true);
  assert.equal(result.recusalCount, 1);
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  assert.equal(role.Alito, "recused");
  assert.equal(role.Roberts, "joined_majority");
});

test("two justices can file one dissent together", () => {
  const text = `
Thomas, J., delivered the opinion of the Court, in which Roberts, C. J., and Alito, Gorsuch, Kavanaugh, and Barrett, JJ., joined. Sotomayor and Kagan, JJ., filed a dissenting opinion. Jackson, J., filed a dissenting opinion.
Daniel R. Ortiz argued the cause
`;
  const result = parseLineup(text, { slipAuthorLastName: "Thomas" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "6-3");
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  assert.equal(role.Sotomayor, "dissent_author");
  assert.equal(role.Kagan, "dissent_author");
  assert.equal(role.Jackson, "dissent_author");
});

test("running heads are stripped from the quoted syllabus", () => {
  const ames = `
JACKSON, J., delivered the opinion for a unanimous Court. THOMAS, J., filed a concurring opinion, in which GORSUCH, J., joined.
_________________
_________________
1 Cite as: 605 U. S. ____ (2025)
Opinion of the Court
NOTICE: This opinion is subject to formal revision before publication in the United States Reports.
`;
  const amesResult = parseLineup(ames, { slipAuthorLastName: "Jackson" });
  assert.equal(amesResult.voteStatus, "complete");
  assert.equal(amesResult.split, "9-0");
  assert.match(amesResult.lineupSentence, /JACKSON, J\., delivered the opinion for a unanimous Court/);
  assert.match(amesResult.lineupSentence, /THOMAS, J\., filed a concurring opinion/);
  assert.doesNotMatch(amesResult.lineupSentence, /Cite as|Syllabus|OCTOBER TERM|Opinion of the Court|_{2,}|NOTICE:/);

  const midSentence = `
Kagan, J., delivered the opinion of the Court, in which Roberts, C. J., and Alito, Sotomayor, Gorsuch, Kavanaugh, Barrett, and Jackson,
OCTOBER TERM 2025
Cite as: 608 U. S. 713 (2026) 717
Opinion of the Court
JJ., joined. Thomas, J., filed a dissenting opinion.
`;
  const midResult = parseLineup(midSentence, { slipAuthorLastName: "Kagan" });
  assert.equal(midResult.voteStatus, "complete");
  assert.equal(midResult.split, "8-1");
  assert.match(midResult.lineupSentence, /the opinion of the Court/);
  assert.match(midResult.lineupSentence, /Jackson, JJ\., joined/);
  assert.doesNotMatch(midResult.lineupSentence, /Cite as|Syllabus|OCTOBER TERM|Opinion of the Court/);

  const caption = `
Thomas, J., delivered the opinion of the Court, in which Roberts, C. J., and Alito, Kagan, Gorsuch, Kavanaugh, and Barrett, JJ., joined. Sotomayor, J., filed an opinion concurring in the judgment, in which Jackson, J., joined, post, p. 596.
586 COX COMMUNICATIONS, INC. v. SONY MUSIC ENTERTAINMENT Syllabus
E. Joshua Rosenkranz argued the cause for petitioner.
`;
  const captionResult = parseLineup(caption, { slipAuthorLastName: "Thomas" });
  assert.equal(captionResult.voteStatus, "complete");
  assert.equal(captionResult.split, "9-0");
  assert.match(captionResult.lineupSentence, /post, p\. 596\./);
  assert.doesNotMatch(captionResult.lineupSentence, /COX|Syllabus|Rosenkranz|Cite as/);
});

test("a syllabus author who disagrees with the opinion list is not confirmed", () => {
  const result = parseLineup(CREATIVE, { slipAuthorLastName: "Roberts" });
  assert.equal(result.voteStatus, "unconfirmed");
  assert.equal(result.justices, null);
  assert.match(result.lineupSentence, /Gorsuch, J\., delivered/);
});
