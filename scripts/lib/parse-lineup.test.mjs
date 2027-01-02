import assert from "node:assert/strict";
import test from "node:test";
import { repairBracketLigatures, repairLigatureToken, restoreFiledInContext } from "./ligatures.mjs";
import { applyDispositionOverrides } from "./vote-disposition.mjs";
import { extractHolding, parseLineup } from "./parse-lineup.mjs";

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

test("the Held section is copied out, and a per curiam without one is left blank", () => {
  const trump = `
A federal grand jury indicted former President Donald J. Trump on four
counts. Trump moved to dismiss the indictment based on Presidential immunity.
Held: Under our constitutional structure of separated powers, the nature
of Presidential power entitles a former President to absolute immunity
from criminal prosecution for actions within his conclusive and preclu-
sive constitutional authority. And he is entitled to at least presumptive
immunity from prosecution for all his official acts. There is no immu-
nity for unofficial acts. Pp. 605–642.
(a) This case is the first criminal prosecution in our Nation's history
of a former President. Pp. 605–616.
Cite as: 603 U. S. 593 (2024)
Syllabus
Roberts, C. J., delivered the opinion of the Court, in which Thomas, Alito, Gorsuch, and Kavanaugh, JJ., joined.
`;
  const trumpHolding = extractHolding(trump);
  assert.ok(trumpHolding);
  assert.equal(
    trumpHolding.holdingLead,
    "Under our constitutional structure of separated powers, the nature of Presidential power entitles a former President to absolute immunity from criminal prosecution for actions within his conclusive and preclusive constitutional authority.",
  );
  assert.match(trumpHolding.holding, /There is no immunity for unofficial acts/);
  assert.match(trumpHolding.holding, /\(a\) This case is the first criminal prosecution/);
  assert.doesNotMatch(trumpHolding.holding, /Roberts, C\. J\., delivered|Cite as|Syllabus/);

  const ames = `
Held: The Sixth Circuit's “background circumstances” rule—which re-
quires members of a majority group to satisfy a heightened evidentiary
standard—cannot be squared with the
OCTOBER TERM 2024
Cite as: 605 U. S. ____ (2025)
Opinion of the Court
text of Title VII or the Court's precedents. Pp. 308–313.
(a) Title VII's disparate-treatment provision bars employers from intentionally discriminating. Pp. 308–311.
Jackson, J., delivered the opinion for a unanimous Court.
`;
  const amesHolding = extractHolding(ames);
  assert.ok(amesHolding);
  assert.match(amesHolding.holdingLead, /cannot be squared with the text of Title VII or the Court's precedents\./);
  assert.doesNotMatch(amesHolding.holdingLead, /Cite as|OCTOBER TERM|Opinion of the Court/);
  assert.match(amesHolding.holding, /\(a\) Title VII/);
  assert.doesNotMatch(amesHolding.holding, /Jackson, J\., delivered/);

  const withAbbreviation = `
Held: The statute, 18 U. S. C. §3231, grants jurisdiction over offenses against the laws of the United States. The courts below may consider the rest.
Roberts, C. J., delivered the opinion of the Court.
`;
  const abbreviated = extractHolding(withAbbreviation);
  assert.equal(
    abbreviated.holdingLead,
    "The statute, 18 U. S. C. §3231, grants jurisdiction over offenses against the laws of the United States.",
  );

  const perCuriam = `
PER CURIAM.
The President has invoked the Alien Enemies Act, Rev. Stat. §4067, 50 U. S. C. §21, to remove Venezuelan nationals.
Applicants seek injunctive relief against summary removal.
`;
  assert.equal(extractHolding(perCuriam), null);

  const numbered = `
Held: 1. The District Court has jurisdiction under §3231 over this criminal prosecution. Section 3231 grants original jurisdiction.
Roberts, C. J., delivered the opinion of the Court.
`;
  const numberedHolding = extractHolding(numbered);
  assert.match(numberedHolding.holdingLead, /^1\. The District Court has jurisdiction/);
  assert.match(numberedHolding.holdingLead, /criminal prosecution\.$/);

  const splitWord = `
Held: Congress had sought to limit an agency whose commissioners were congres-
Cite as: 609 U. S. 422 (2026) 425
Syllabus
sional appointees. The statute violates the separation of powers.
Roberts, C. J., delivered the opinion of the Court.
`;
  const splitHolding = extractHolding(splitWord);
  assert.match(splitHolding.holdingLead, /congressional appointees/);
  assert.doesNotMatch(splitHolding.holding, /Cite as|Syllabus/);

  const perCuriamHead = `
Held: The panel's decision neither was contrary to nor involved an unreasonable applica-
Per Curiam
tion of clearly established federal law. The court of appeals is reversed.
`;
  const headHolding = extractHolding(perCuriamHead);
  assert.match(headHolding.holdingLead, /unreasonable application of clearly established federal law/);
  assert.doesNotMatch(headHolding.holding, /Per Curiam/);
  assert.match(headHolding.holding, /The court of appeals is reversed/);
});

test("Held keeps sub-points and drops the facts, the judgment line, and the lineup", () => {
  const syllabus = `
The Pung family owed $2,241.93 in real-property taxes. The Sixth Circuit affrmed.
Held:
1. The proper baseline for measuring just compensation is the auction sale price. Pp. 35–43.
(a) For hundreds of years, English and American law have allowed the seizure and sale of property. Pp. 35–37.
(b) Neither history nor precedent supports the contrary argument.
Page Proof Pending Publication
Cite as: 609 U. S. 30 (2026) 31
Syllabus
The fair-market-value theory would make tax sales impractical. Pp. 38–42.
(c) The Court will not resolve the new procedural contentions. Pp. 42–43.
2. The Excessive Fines Clause claim fails as well. Forfeiture can be a “fn[e]” when it punishes. Pp. 43–44.
Vacated and remanded.
Alito, J., delivered the opinion of the Court, in which Roberts, C. J., and Sotomayor, JJ., joined.
Philip L. Ellison argued the cause for petitioner.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.doesNotMatch(holding.holding, /Pung family owed|Vacated and remanded|Alito, J\., delivered|Ellison argued/);
  assert.match(holding.holding, /auction sale price/);
  assert.match(holding.holding, /\(a\) For hundreds of years/);
  assert.match(holding.holding, /\(b\) Neither history/);
  assert.match(holding.holding, /fair-market-value theory/);
  assert.match(holding.holding, /\(c\) The Court will not resolve/);
  assert.match(holding.holding, /“fin\[e\]”/);
  assert.equal(holding.holding.split("\n\n").length >= 5, true);
  const parts = holding.holding.split("\n\n");
  assert.match(parts[0], /^1\. The proper baseline/);
  assert.match(parts.find((part) => part.startsWith("(b)")), /tax sales impractical/);
});

test("a split opinion keeps the concluding points and drops the terminal lineup", () => {
  const syllabus = `
Karyn Stanley worked as a firefighter. The Eleventh Circuit affirmed.
Held: The judgment is affirmed.
83 F. 4th 1333, affirmed.
Justice Gorsuch delivered the opinion of the Court with respect to
Parts I and II, concluding that a plaintiff must hold or desire a job
at the time of the alleged discrimination. Pp. 51–59.
(a) Section 12112(a) protects people who can do the job they hold or
seek. Pp. 51–55.
(b) The Court rejects the conditional-mandate reading. Pp. 55–59.
Gorsuch, J., delivered the opinion of the Court with respect to Parts I
and II, in which Roberts, C. J., and Thomas, Alito, Kagan, Kavanaugh,
and Barrett, JJ., joined.
Deepak Gupta argued the cause for petitioner.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /Justice Gorsuch delivered the opinion of the Court with respect to Parts I and II, concluding that/);
  assert.match(holding.holding, /\(a\) Section 12112/);
  assert.match(holding.holding, /\(b\) The Court rejects/);
  assert.doesNotMatch(holding.holding, /Karyn Stanley worked|83 F\. 4th|Gorsuch, J\., delivered|Deepak Gupta|The judgment is affirmed/);
});

test("a per curiam syllabus stops before the opinion and a per curiam with no Held stays blank", () => {
  const order = `
Held: The application for a stay is granted. The government is likely to
succeed in showing that the plaintiff lacks standing, and the other stay
factors favor relief.
Cite as: 609 U. S. 1068 (2026) 1069
Per Curiam
The district court's injunction is stayed pending the petition for a
writ of certiorari.
Application for stay granted.
Per Curiam.
In October 2025, the federal government started a construction project.
It is so ordered.
`;
  const holding = extractHolding(order);
  assert.ok(holding);
  assert.match(holding.holdingLead, /The application for a stay is granted\./);
  assert.match(holding.holding, /injunction is stayed/);
  assert.doesNotMatch(holding.holding, /Application for stay granted|In October 2025|It is so ordered|Per Curiam/);

  const opinionOnly = `
PER CURIAM.
As of January 19, the Act will make it unlawful to provide services to
distribute the platform. We hold that the Act does not violate the First
Amendment.
`;
  assert.equal(extractHolding(opinionOnly), null);
});

test("a lower-court citation and a filed-ligature lineup are left off the holding", () => {
  const syllabus = `
Held: FIFRA expressly preempts the state-law failure-to-warn claim because the claim would require a label the agency rejected. Pp. 389–393.
707 S. W. 3d 828, reversed and remanded.
Kavanaugh, J., delivered the opinion of the Court, in which Roberts, C. J., joined.
`;
  const holding = extractHolding(syllabus);
  assert.match(holding.holding, /FIFRA expressly preempts/);
  assert.match(holding.holding, /Pp\. 389–393\./);
  assert.doesNotMatch(holding.holding, /707 S\. W\.|reversed and remanded|Kavanaugh, J\./);

  const summary = `
Held: Extending Bivens to this claim would have negative consequences for prison operations, and other remedies already exist.
Certiorari granted; 109 F. 4th 264, reversed and remanded.
Per Curiam.
In Bivens v. Six Unknown Fed. Narcotics Agents, 403 U. S. 388 (1971), this Court recognized an implied cause of action.
`;
  const order = extractHolding(summary);
  assert.match(order.holding, /negative consequences for prison operations/);
  assert.doesNotMatch(order.holding, /Certiorari granted|In Bivens/);

  const unanimous = `
Held: Section 523(a)(2)(A) bars discharge of a debt obtained by fraud, even when the debtor did not know of the fraud. Pp. 81–83.
860 Fed. Appx. 544, affrmed.
Barrett, J., fled an opinion for a unanimous Court. Sotomayor, J., fled a concurring opinion.
`;
  const quiet = extractHolding(unanimous);
  assert.match(quiet.holding, /bars discharge/);
  assert.doesNotMatch(quiet.holding, /Fed\. Appx|Barrett, J\./);
});

test("a split syllabus that names the author inside Held is not cut off there", () => {
  const syllabus = `
Held: The judgment of the Ninth Circuit is affirmed.
6 F. 4th 1021, affirmed.
Justice Gorsuch delivered the opinion of the Court, except as to Parts IV–B and IV–C, rejecting the dormant Commerce Clause theories. Pp. 368–380.
(a) Congress has not displaced the state law. Pp. 368–372.
Gorsuch, J., delivered the opinion of the Court, except as to Parts IV–B and IV–C, in which Thomas, Sotomayor, and Kagan, JJ., joined.
`;
  const holding = extractHolding(syllabus);
  assert.match(holding.holding, /Justice Gorsuch delivered the opinion of the Court, except as to Parts IV–B and IV–C, rejecting/);
  assert.match(holding.holding, /\(a\) Congress has not displaced/);
  assert.doesNotMatch(holding.holding, /The judgment of the Ninth Circuit|6 F\. 4th|Gorsuch, J\., delivered/);

  const parts = `
Held: Texas does not have standing to bring the equal protection claim. Pp. 294–296.
994 F. 3d 249, affirmed in part, reversed in part, vacated and remanded in part.
Barrett, J., delivered the opinion of the Court.
`;
  const partial = extractHolding(parts);
  assert.match(partial.holding, /does not have standing/);
  assert.doesNotMatch(partial.holding, /994 F\.|affirmed in part|Barrett, J\./);
});

test("a hyphenated word split by a running head is joined", () => {
  const syllabus = `
The family history is set out in the opinion below.
Held: The Court has “refused to designate mar-
Page Proof Pending Publication
Cite as: 609 U. S. 30 (2026) 31
Syllabus
ket value as the sole measure of just compensation” in this setting.
Roberts, C. J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /designate market value/);
  assert.doesNotMatch(holding.holding, /mar ket|Cite as|Syllabus|Roberts, C\. J\./);
});

test("a bracketed ligature keeps the Reporter's brackets", () => {
  assert.equal(repairBracketLigatures("a “fn[e]” for purposes"), "a “fin[e]” for purposes");
  assert.equal(repairBracketLigatures("abandon “fsh[ing], camp[ing], and swim[ming]”"), "abandon “fish[ing], camp[ing], and swim[ming]”");
  assert.equal(repairBracketLigatures("Offcial[s]"), "Official[s]");
});

test("dropped ligature letters are restored only when one dictionary word fits", () => {
  assert.equal(repairLigatureToken("offcial").text, "official");
  assert.equal(repairLigatureToken("fnding").text, "finding");
  assert.equal(repairLigatureToken("affrmed").text, "affirmed");
  assert.equal(repairLigatureToken("affrmance").text, "affirmance");
  assert.equal(repairLigatureToken("Chafn").text, "Chafin");
  assert.equal(repairLigatureToken("Chaffn").text, "Chaffin");
  assert.equal(repairLigatureToken("factfnder").text, "factfinder");
  assert.equal(repairLigatureToken("Offcial").text, "Official");
  assert.equal(repairLigatureToken("fled").text, "fled");
  assert.equal(repairLigatureToken("fling").text, "fling");
  assert.equal(repairLigatureToken("Jackson").text, "Jackson");
  assert.equal(repairLigatureToken("court").text, "court");
  assert.equal(repairLigatureToken("Ames").text, "Ames");
  assert.equal(repairLigatureToken("Fred").text, "Fred");
  assert.equal(repairLigatureToken("Sherman").text, "Sherman");
  assert.equal(repairLigatureToken("Strang").text, "Strang");
  assert.equal(repairLigatureToken("Conner").text, "Conner");
});

test("fled becomes filed only in a filing context", () => {
  assert.equal(
    restoreFiledInContext("Sotomayor, J., fled a dissenting opinion."),
    "Sotomayor, J., filed a dissenting opinion.",
  );
  assert.equal(
    restoreFiledInContext("Thomas and Gorsuch, JJ., fled a concurring opinion."),
    "Thomas and Gorsuch, JJ., filed a concurring opinion.",
  );
  assert.equal(
    restoreFiledInContext("Roberts, C. J., fled an opinion of the Court."),
    "Roberts, C. J., filed an opinion of the Court.",
  );
  assert.equal(
    restoreFiledInContext("The candidates fled a petition and later fled suit."),
    "The candidates filed a petition and later filed suit.",
  );
  assert.equal(
    restoreFiledInContext("Prosecutors fled charges the next day."),
    "Prosecutors filed charges the next day.",
  );
  assert.equal(
    restoreFiledInContext("The family fled the country before dawn."),
    "The family fled the country before dawn.",
  );
  assert.equal(
    restoreFiledInContext("The defendant fled the country."),
    "The defendant fled the country.",
  );
  assert.equal(
    restoreFiledInContext("He fled after the officers arrived."),
    "He fled after the officers arrived.",
  );
  assert.equal(
    restoreFiledInContext("The complaint is fled within six years, and a notice fled after the deadline is late."),
    "The complaint is filed within six years, and a notice filed after the deadline is late.",
  );
  assert.equal(
    restoreFiledInContext("A case originally fled in federal court, the fled action, and a first-fled petition."),
    "A case originally filed in federal court, the filed action, and a first-filed petition.",
  );
  assert.equal(
    restoreFiledInContext("Alabama then fled its second appeal."),
    "Alabama then filed its second appeal.",
  );
});

test("Monsalvo: a full dissent join is not erased by a partial join of another dissent", () => {
  const text = `
GORSUCH, J., delivered the opinion of the Court, in which ROBERTS, C. J., and SOTOMAYOR, KAGAN, and JACKSON, JJ., joined. THOMAS, J., filed a dissenting opinion, in which ALITO, J., joined, and in which KAVANAUGH and BARRETT, JJ., joined as to Parts I and II. ALITO, J., and BARRETT, J., filed dissenting opinions, in which KAVANAUGH, J., joined.
argued the cause
`;
  const result = parseLineup(text, { slipAuthorLastName: "Gorsuch" });
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "5-4");
  assert.equal(result.judgmentSplit, null);
  const role = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
  const disposition = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.disposition]));
  assert.equal(role.Kavanaugh, "joined_dissent");
  assert.equal(disposition.Kavanaugh, "dissent");
  assert.equal(role.Barrett, "dissent_author");
  assert.equal(role.Alito, "dissent_author");
  assert.equal(role.Thomas, "dissent_author");
});

test("a partial join of the Court opinion is a majority disposition", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Alito, Gorsuch, Kavanaugh, and Barrett, JJ., joined, and in which Thomas, J., joined as to all but Part III–B. Sotomayor, J., filed a dissenting opinion, in which Kagan and Jackson, JJ., joined.
argued the cause
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts" });
  const thomas = result.justices.find((justice) => justice.lastName === "Thomas");
  assert.equal(thomas.role, "joined_in_part");
  assert.equal(thomas.disposition, "majority");
  assert.equal(result.split, "6-3");
});

test("concurring in the judgment and dissenting in part has no opinion split, and a judgment split", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Sotomayor, Kagan, Barrett, and Jackson, JJ., joined. Kavanaugh, J., filed an opinion concurring in the judgment and dissenting in part. Thomas, J., filed a dissenting opinion, in which Gorsuch, J., joined. Alito, J., and Gorsuch, J., filed dissenting opinions.
argued the cause
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts" });
  assert.equal(result.split, null);
  assert.equal(result.judgmentSplit, "6-3");
  const kavanaugh = result.justices.find((justice) => justice.lastName === "Kavanaugh");
  assert.equal(kavanaugh.role, "mixed");
  assert.equal(kavanaugh.disposition, "majority");
});

test("a partial dissent join has no disposition until an override cites the PDF", () => {
  const text = `
Kagan, J., delivered the opinion of the Court, in which Roberts, C. J., and Sotomayor, Kavanaugh, and Jackson, JJ., joined. Gorsuch, J., filed an opinion concurring in the judgment. Alito, J., filed a dissenting opinion, in which Thomas, J., joined as to Part I. Barrett, J., filed a dissenting opinion.
argued the cause
`;
  const parsed = parseLineup(text, { slipAuthorLastName: "Kagan" });
  const thomas = parsed.justices.find((justice) => justice.lastName === "Thomas");
  assert.equal(thomas.role, "dissent_in_part");
  assert.equal(thomas.disposition, "no_disposition");
  assert.equal(parsed.split, "6-3");
  const applied = applyDispositionOverrides({
    term: 2025,
    docket: "25-112",
    split: parsed.split,
    judgmentSplit: parsed.judgmentSplit,
    justices: parsed.justices,
  });
  const corrected = applied.justices.find((justice) => justice.lastName === "Thomas");
  assert.equal(corrected.role, "dissent_in_part");
  assert.equal(corrected.disposition, "dissent");
});

test("a syllabus author who disagrees with the opinion list is not confirmed", () => {
  const result = parseLineup(CREATIVE, { slipAuthorLastName: "Roberts" });
  assert.equal(result.voteStatus, "unconfirmed");
  assert.equal(result.justices, null);
  assert.match(result.lineupSentence, /Gorsuch, J\., delivered/);
});

function rolesOf(result) {
  assert.equal(result.voteStatus, "complete");
  assert.ok(result.justices);
  return Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.role]));
}

// The passages below are the syllabus lineups from the official slip or
// preliminary-print PDFs, including line breaks, running captions, and the
// "fled" ligature. They are not paraphrases.

test("Cisco v. Doe keeps a both-sides vote when that justice also joins part of a dissent", () => {
  const text = `
Barrett, J., delivered the opinion of the Court, in which Roberts,
C. J., and Thomas, Alito, Gorsuch, and Kavanaugh, JJ., joined. Jack-
son, J., fled an opinion concurring in judgment in part and dissenting
in part, in which Kagan, J., joined, post, p. 158. Sotomayor, J., fled a dis-
senting opinion, in which Kagan and Jackson, JJ., joined as to Parts I–
III and V, post, p. 159.
Kannon K. Shanmugam argued the cause for petitioners.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Barrett", docket: "24-856" });
  const role = rolesOf(result);
  assert.equal(result.split, null);
  assert.equal(role.Barrett, "majority_author");
  assert.equal(role.Roberts, "joined_majority");
  assert.equal(role.Kavanaugh, "joined_majority");
  assert.equal(role.Jackson, "mixed");
  assert.equal(role.Kagan, "mixed");
  assert.equal(role.Sotomayor, "dissent_author");
});

test("Riley v. Bondi keeps the part letter that a running caption used to swallow", () => {
  const text = `
Alito, J., delivered the opinion of the Court, in which Roberts, C. J., and
Thomas, Kavanaugh, and Barrett, JJ., joined in full, and in which Soto-
mayor, Kagan, Gorsuch, and Jackson, JJ., joined only as to Part II–B.
262 RILEY v. BONDI
Syllabus
Thomas, J., fled a concurring opinion, post, p. 277. Sotomayor, J., fled
an opinion dissenting in part, in which Kagan and Jackson, JJ., joined in
full, and in which Gorsuch, J., joined except as to Part IV, post, p. 281.
Keith Bradley argued the cause for petitioner.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Alito", docket: "23-1270" });
  const role = rolesOf(result);
  assert.match(result.lineupSentence, /Part II–B/);
  assert.equal(result.split, null);
  assert.equal(role.Alito, "majority_author");
  assert.equal(role.Roberts, "joined_majority");
  assert.equal(role.Thomas, "joined_and_concurred");
  assert.equal(role.Kavanaugh, "joined_majority");
  assert.equal(role.Barrett, "joined_majority");
  assert.equal(role.Sotomayor, "mixed");
  assert.equal(role.Kagan, "mixed");
  assert.equal(role.Jackson, "mixed");
  assert.equal(role.Gorsuch, "mixed");
});

test("Stanley v. City of Sanford does not treat a separate Part III join as joining the Court", () => {
  const text = `
Gorsuch, J., delivered the opinion of the Court with respect to Parts I and II,
in which Roberts, C. J., and Thomas, Alito, Kagan, Kavanaugh, and Barrett, JJ.,
joined, and an opinion with respect to Part III, in which Alito, Sotomayor, and
Kagan, JJ., joined. Thomas, J., fled an opinion concurring in part and concurring
in the judgment, in which Barrett, J., joined, post, p. 66. Sotomayor, J., fled an
opinion concurring in part and dissenting in part, post, p. 74. Jackson, J., fled a
dissenting opinion, in which Sotomayor, J., joined as to Parts III and IV, except
for n. 12, post, p. 75.
Deepak Gupta argued the cause for petitioner.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Gorsuch", docket: "23-997" });
  const role = rolesOf(result);
  assert.equal(result.split, null);
  assert.equal(role.Gorsuch, "majority_author");
  assert.equal(role.Roberts, "joined_majority");
  assert.equal(role.Alito, "joined_majority");
  assert.equal(role.Kagan, "joined_majority");
  assert.equal(role.Kavanaugh, "joined_majority");
  assert.equal(role.Thomas, "concur_judgment");
  assert.equal(role.Barrett, "concur_judgment");
  assert.equal(role.Sotomayor, "mixed");
  assert.equal(role.Jackson, "dissent_author");
});

test("San Francisco v. EPA records a partial join plus a dissent in part as both sides", () => {
  const text = `
ALITO, J., delivered the opinion of the Court, in which ROBERTS, C. J.,
and THOMAS and KAVANAUGH, JJ., joined, in which GORSUCH, J., joined
as to all but Part II, and in which SOTOMAYOR, KAGAN, BARRETT, and
JACKSON, JJ., joined as to Part II. BARRETT, J., filed an opinion dissent-
ing in part, in which SOTOMAYOR, KAGAN, and JACKSON, JJ., joined.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Alito", docket: "23-753" });
  const role = rolesOf(result);
  assert.equal(result.split, null);
  assert.equal(role.Alito, "majority_author");
  assert.equal(role.Roberts, "joined_majority");
  assert.equal(role.Thomas, "joined_majority");
  assert.equal(role.Kavanaugh, "joined_majority");
  assert.equal(role.Gorsuch, "joined_in_part");
  assert.equal(role.Barrett, "mixed");
  assert.equal(role.Sotomayor, "mixed");
  assert.equal(role.Kagan, "mixed");
  assert.equal(role.Jackson, "mixed");
});

test("Glossip v. Oklahoma accounts for Barrett's partial votes and Gorsuch's recusal", () => {
  const text = `
SOTOMAYOR, J., delivered the opinion of the Court, in which ROBERTS,
C. J., and KAGAN, KAVANAUGH, and JACKSON, JJ., joined, and in which
BARRETT, J., joined as to Part II. BARRETT, J., filed an opinion concurring
in part and dissenting in part. THOMAS, J., filed a dissenting opinion, in
which ALITO, J., joined, and in which BARRETT, J., joined as to Parts IV–
A–1, IV–A–2, and IV–A–3. GORSUCH, J., took no part in the considera-
tion or decision of the case.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Sotomayor", docket: "22-7466" });
  const role = rolesOf(result);
  assert.equal(result.split, null);
  assert.equal(result.recusalCount, 1);
  assert.equal(role.Sotomayor, "majority_author");
  assert.equal(role.Roberts, "joined_majority");
  assert.equal(role.Kagan, "joined_majority");
  assert.equal(role.Kavanaugh, "joined_majority");
  assert.equal(role.Jackson, "joined_majority");
  assert.equal(role.Barrett, "mixed");
  assert.equal(role.Thomas, "dissent_author");
  assert.equal(role.Alito, "joined_dissent");
  assert.equal(role.Gorsuch, "recused");
});

test("Loper Bright recuses Jackson from No. 22-451 and does not borrow the companion-case dissent", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Thomas, Alito,
Gorsuch, Kavanaugh, and Barrett, JJ., joined. Thomas, J., post, p. 413, and
Gorsuch, J., post, p. 416, fled concurring opinions. Kagan, J., fled a dissenting
opinion, in which Sotomayor, J., joined, and in which Jackson, J., joined as it
applies to No. 22–1219, post, p. 448. Jackson, J., took no part in the consideration
or decision of the case in No. 22–451.
Paul D. Clement argued the cause for petitioners.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts", docket: "22-451" });
  const role = rolesOf(result);
  assert.equal(result.split, "6-2");
  assert.equal(result.recusalCount, 1);
  assert.equal(role.Roberts, "majority_author");
  assert.equal(role.Thomas, "joined_and_concurred");
  assert.equal(role.Gorsuch, "joined_and_concurred");
  assert.equal(role.Alito, "joined_majority");
  assert.equal(role.Kavanaugh, "joined_majority");
  assert.equal(role.Barrett, "joined_majority");
  assert.equal(role.Kagan, "dissent_author");
  assert.equal(role.Sotomayor, "joined_dissent");
  assert.equal(role.Jackson, "recused");
});

test("Students for Fair Admissions recuses Jackson from the Harvard docket only", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Thomas, Alito,
Gorsuch, Kavanaugh, and Barrett, JJ., joined. Thomas, J., fled a concurring
opinion, post, p. 231. Gorsuch, J., fled a concurring opinion, in which Thomas, J.,
joined, post, p. 287. Kavanaugh, J., fled a concurring opinion, post, p. 311.
Sotomayor, J., fled a dissenting opinion, in which Kagan, J., joined, and in which
Jackson, J., joined as it applies to No. 21–707, post, p. 318. Jackson, J., fled a
dissenting opinion in No. 21–707, in which Sotomayor and Kagan, JJ., joined,
post, p. 384. Jackson, J., took no part in the consideration or decision of the
case in No. 20–1199.
Cameron T. Norris argued the cause for petitioner.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts", docket: "20-1199" });
  const role = rolesOf(result);
  assert.equal(result.split, "6-2");
  assert.equal(result.recusalCount, 1);
  assert.equal(role.Roberts, "majority_author");
  assert.equal(role.Jackson, "recused");
  assert.equal(role.Sotomayor, "dissent_author");
  assert.equal(role.Kagan, "joined_dissent");
  assert.equal(role.Thomas, "joined_and_concurred");
  assert.equal(role.Gorsuch, "joined_and_concurred");
  assert.equal(role.Kavanaugh, "joined_and_concurred");
});

test("Bartenwerfer reads an opinion filed for a unanimous Court", () => {
  const text = `
Barrett, J., fled an opinion for a unanimous Court. Sotomayor, J.,
fled a concurring opinion, in which Jackson, J., joined, post, p. 83.
Sarah M. Harris argued the cause for petitioner.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Barrett", docket: "21-908" });
  const role = rolesOf(result);
  assert.equal(result.split, "9-0");
  assert.equal(result.unanimous, true);
  assert.equal(role.Barrett, "majority_author");
  assert.equal(role.Sotomayor, "joined_and_concurred");
  assert.equal(role.Jackson, "joined_and_concurred");
  assert.equal(role.Roberts, "joined_majority");
  assert.equal(role.Thomas, "joined_majority");
});

test("Fuld does not invent Gorsuch's vote from a partial join of a concurrence", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Alito, Sotomayor,
Kagan, Kavanaugh, Barrett, and Jackson, JJ., joined. Thomas, J., fled an
opinion concurring in the judgment, which Gorsuch, J., joined as to Part II,
post, p. 25.
Kent A. Yalowitz argued the cause for petitioners.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts", docket: "24-20" });
  assert.equal(result.voteStatus, "unconfirmed");
  assert.equal(result.justices, null);
  assert.match(result.note, /Gorsuch/);
});

test("Barrett v. United States stays unconfirmed when the syllabus omits four justices", () => {
  const text = `
Jackson, J., delivered the opinion of the Court with respect to Parts I,
II, III, IV–A, and IV–B, and an opinion with respect to Part IV–C, in
which Roberts, C. J., and Sotomayor and Kagan, JJ., joined. Gorsuch,
J., fled an opinion concurring in part, post, p. 149.
Matthew B. Larsen argued the cause for petitioner.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Jackson", docket: "24-5774" });
  assert.equal(result.voteStatus, "unconfirmed");
  assert.equal(result.justices, null);
  assert.match(result.note, /Thomas/);
  assert.match(result.note, /Alito/);
  assert.match(result.note, /Kavanaugh/);
  assert.match(result.note, /Barrett/);
});

// Slip opinions print the lineup in capitals. The running caption sits
// against that lineup once the "Syllabus" header is removed. These passages
// are the Court's text, including the line break in "SOTOMAYOR" and the
// "MUÑOZ" caption that used to swallow "GORSUCH, J."

test("a capital-letter slip lineup survives the running caption glued in front of it", () => {
  const text = `
4 A. J. T. v. OSSEO AREA SCHOOLS, INDEPENDENT
SCHOOL DIST. NO. 279
Syllabus
ROBERTS, C. J., delivered the opinion for a unanimous Court. THOMAS,
J., filed a concurring opinion, in which KAVANAUGH, J., joined. SO-
TOMAYOR, J., filed a concurring opinion, in which JACKSON, J., joined.
CHIEF JUSTICE ROBERTS delivered the opinion of the Court.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts", docket: "24-249" });
  const role = rolesOf(result);
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "9-0");
  assert.equal(result.unanimous, true);
  assert.equal(role.Roberts, "majority_author");
  assert.equal(role.Thomas, "joined_and_concurred");
  assert.equal(role.Kavanaugh, "joined_and_concurred");
  assert.equal(role.Sotomayor, "joined_and_concurred");
  assert.equal(role.Jackson, "joined_and_concurred");
  assert.equal(role.Alito, "joined_majority");
  assert.equal(role.Barrett, "joined_majority");
});

test("a caption between a justice's name and the verb does not drop that justice", () => {
  const text = `
BARRETT, J., delivered the opinion of the Court, in which ROBERTS,
C. J., and THOMAS, ALITO, and KAVANAUGH, JJ., joined. GORSUCH, J.,
4 DEPARTMENT OF STATE v. MUÑOZ
Syllabus
filed an opinion concurring in the judgment. SOTOMAYOR, J., filed a dis-
senting opinion, in which KAGAN and JACKSON, JJ., joined.
JUSTICE BARRETT delivered the opinion of the Court.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Barrett", docket: "23-334" });
  const role = rolesOf(result);
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "6-3");
  assert.equal(role.Barrett, "majority_author");
  assert.equal(role.Gorsuch, "concur_judgment");
  assert.equal(role.Sotomayor, "dissent_author");
  assert.equal(role.Kagan, "joined_dissent");
  assert.equal(role.Jackson, "joined_dissent");
  assert.equal(role.Roberts, "joined_majority");
});

test("a slip opinion that says delivered the opinion for the Court is a full lineup", () => {
  const text = `
6 UNITED STATES v. RAHIMI
Syllabus
ROBERTS, C. J., delivered the opinion for the Court, in which ALITO,
SOTOMAYOR, KAGAN, GORSUCH, KAVANAUGH, BARRETT, and JACKSON, JJ.,
joined. SOTOMAYOR, J., filed a concurring opinion, in which KAGAN, J.,
joined. GORSUCH, J., KAVANAUGH, J., BARRETT, J., and JACKSON, J.,
filed concurring opinions. THOMAS, J., filed a dissenting opinion.
CHIEF JUSTICE ROBERTS delivered the opinion of the Court.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts", docket: "22-915" });
  const role = rolesOf(result);
  const wrote = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.wrote]));
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "8-1");
  assert.equal(result.unanimous, false);
  assert.equal(role.Roberts, "majority_author");
  assert.equal(role.Thomas, "dissent_author");
  assert.equal(role.Alito, "joined_majority");
  assert.equal(role.Sotomayor, "joined_and_concurred");
  assert.equal(role.Kagan, "joined_and_concurred");
  assert.equal(wrote.Kagan, false);
  assert.equal(role.Gorsuch, "joined_and_concurred");
  assert.equal(wrote.Gorsuch, true);
  assert.equal(role.Kavanaugh, "joined_and_concurred");
  assert.equal(role.Barrett, "joined_and_concurred");
  assert.equal(role.Jackson, "joined_and_concurred");
});

test("U.S. Reports print-production text is stripped from the holding", () => {
  const syllabus = `
Held: The Third Circuit erred in holding that it lacked jurisdiction to re-
view the IJ's determination in this case. Pp. 217–226.
(a) The Third Circuit held that it lacked jurisdiction on the basis of
§1252(a)(2)(B)(i), which makes unreviewable any “judgment[s] regarding
210
Page Proof Pending Publication
601US1 Unit: $U10 [04-23-24 11:29:10]PAGESPGT: OPINBX\uF06E
WILKINSON v. GARLAND
Syllabus
the granting of [discretionary] relief” under §1229b's cancellation of re-
moval provision. Section 1252(a)(2)(D), however, restores jurisdiction
to review “questions of law.” Pp. 218–221.
Job: 601US1 Take: LG10 Date/Time: 04-23-24 09:46:22
Sotomayor, J., delivered the opinion of the Court, in which Kagan,
Gorsuch, Kavanaugh, and Barrett, JJ., joined.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /judgment\[s\] regarding the granting of \[discretionary\] relief/);
  assert.doesNotMatch(holding.holding, /PAGESPGT|Unit:|OPINBX|Take:|Date\/Time|601US1|\uF06E/);
  assert.doesNotMatch(holding.holding, /Cite as:|Syllabus|WILKINSON/);
});

test("a slip-opinion Cite as header glued into the holding is removed", () => {
  const syllabus = `
Held: Acceptance of the Government's position would in effect 3 Cite as: 609 U. S. ___ (2026) transform the Federal Reserve's for-cause protection into at-will employment.
Roberts, C. J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /in effect transform the Federal Reserve/);
  assert.doesNotMatch(holding.holding, /Cite as:/);
});

test("Trump v. Cook keeps concurrences named with post, p. citations", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Sotomayor,
Kagan, Kavanaugh, and Jackson, JJ., joined. Kavanaugh, post, p. 559
and Jackson, JJ., post, p. 562, filed concurring opinions. Thomas, J., filed
a dissenting opinion, post, p. 565. Alito, J., filed a dissenting opinion, in
which Gorsuch, J., joined, post, p. 596. Barrett, J., filed a dissenting opin-
ion, post, p. 601.
Solicitor General Sauer argued the cause for applicant.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts", docket: "25A312" });
  const role = rolesOf(result);
  const wrote = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.wrote]));
  assert.equal(result.split, "5-4");
  assert.equal(role.Roberts, "majority_author");
  assert.equal(role.Kavanaugh, "joined_and_concurred");
  assert.equal(role.Jackson, "joined_and_concurred");
  assert.equal(wrote.Kavanaugh, true);
  assert.equal(wrote.Jackson, true);
  assert.equal(role.Thomas, "dissent_author");
  assert.equal(role.Alito, "dissent_author");
  assert.equal(role.Gorsuch, "joined_dissent");
  assert.equal(role.Barrett, "dissent_author");
});

test("Acheson Hotels reads concurrences named with post, p. citations", () => {
  const text = `
Barrett, J., delivered the opinion of the Court, in which Roberts,
C. J., and Alito, Sotomayor, Kagan, Gorsuch, and Kavanaugh, JJ.,
1
Page Proof Pending Publication
2 ACHESON HOTELS, LLC v. LAUFER
Syllabus
joined. Thomas, J., post, p. 6, and Jackson, J., post, p. 14, filed opinions
concurring in the judgment.
Adam G. Unikowsky argued the cause for petitioner.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Barrett", docket: "22-429" });
  const role = rolesOf(result);
  const wrote = Object.fromEntries(result.justices.map((justice) => [justice.lastName, justice.wrote]));
  assert.equal(result.voteStatus, "complete");
  assert.equal(result.split, "9-0");
  assert.match(result.lineupSentence, /Kavanaugh, JJ\., joined/);
  assert.equal(role.Barrett, "majority_author");
  assert.equal(role.Thomas, "concur_judgment");
  assert.equal(role.Jackson, "concur_judgment");
  assert.equal(wrote.Thomas, true);
  assert.equal(wrote.Jackson, true);
  assert.equal(role.Kavanaugh, "joined_majority");
});

test("Monsalvo Velazquez keeps the partial-join note after a later full dissent join", () => {
  const text = `
Gorsuch, J., delivered the opinion of the Court, in which Roberts,
C. J., and Sotomayor, Kagan, and Jackson, JJ., joined. Thomas, J., filed
a dissenting opinion, in which Alito, J., joined, and in which Kavanaugh
and Barrett, JJ., joined as to Parts I and II, post, p. 731. Alito, J., post,
p. 748, and Barrett, J., post, p. 758, filed dissenting opinions, in which
Kavanaugh, J., joined.
Gerard J. Cedrone argued the cause for petitioner.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Gorsuch", docket: "23-929" });
  const role = rolesOf(result);
  assert.equal(result.split, "5-4");
  assert.equal(
    result.note,
    "The syllabus says at least one justice joined only in part. That justice is counted on the side of the opinion they joined.",
  );
  assert.equal(role.Kavanaugh, "joined_dissent");
  assert.equal(role.Barrett, "dissent_author");
  assert.equal(role.Thomas, "dissent_author");
});

test("a running caption glued into the holding is removed", () => {
  const syllabus = `
Held: The remaining stay considerations also warrant a grant. 1088 DEPARTMENT OF HOMELAND SECURITY v.
The Court has often granted certiorari where a lower court has set aside an important federal program.
Per Curiam.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /warrant a grant/);
  assert.match(holding.holding, /The Court has often granted certiorari/);
  assert.doesNotMatch(holding.holding, /DEPARTMENT OF HOMELAND SECURITY/);
});

test("scattered page-proof tokens stay out of the Barbara lineup and holding", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Sotomayor, Kagan, Barrett, and Jackson, JJ., joined. Jackson, J., filed a concurring opinion, in which Sotomayor, J., joined as to the introduction and Part I, post, p. 751. Kavanaugh, J., filed an opinion concurring in the judgment and dissenting in part, post, p. 770. Thomas, J., filed a dissenting opinion, in which Gorsuch, J., joined, post, p. 778. Alito, J., post, p. Page 867, and Proof J., post, p. Pending 904, filed dissenting Publication opinions.
Solicitor General Sauer argued the cause for petitioners.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts", docket: "25-365" });
  assert.doesNotMatch(result.lineupSentence ?? "", /\bPage\b|\bProof\b|\bPending\b|\bPublication\b/);
  assert.doesNotMatch(result.lineupSentence ?? "", /Solicitor General|Solici tor/);
});

test("counsel text after a split Solicitor ligature is cut from the lineup", () => {
  const text = `
Roberts, C. J., delivered the opinion of the Court, in which Thomas, Gorsuch, Kavanaugh, and Barrett, JJ., joined, and in which Alito, J., joined as to Parts I and II–B. Thomas, J., filed a concurring opinion, post, p. 526. Barrett, J., filed a concurring opinion, in which Thomas, J., joined, post, p. 547. Alito, J., filed an opinion concurring in part and concurring in the judgment, post, p. 557. Sotomayor, J., filed a dissenting opinion, in which Jackson, J., joined in full, and in which Kagan, J., joined as to Parts I–IV, post, p. 578. Kagan, J., filed a dissenting opinion, post, p. 607. Solici tor General Prelogar argued the cause for the United States.
`;
  const result = parseLineup(text, { slipAuthorLastName: "Roberts", docket: "23-477" });
  assert.equal(result.voteStatus, "complete");
  assert.match(result.lineupSentence, /post, p\. 607\./);
  assert.doesNotMatch(result.lineupSentence, /Solici|Solicitor General|Prelogar/);
});

test("a holding that mentions the Solicitor General is not cut off there", () => {
  const syllabus = `
Held: Universal injunctions likely exceed the equitable authority that Congress has given to federal courts.
(a) The Solicitor General has asked the Court to consider the propriety of this expansive remedy.
Roberts, C. J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /Solicitor General has asked the Court/);
});

test("Cox restores the file-sharing ligature and hyphen", () => {
  const syllabus = `
Held: In Grokster, where fle-sharing software companies promoted and marketed their software as a tool to infringe copyrights, the provider was liable.
Thomas, J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /file-sharing software/);
  assert.doesNotMatch(holding.holding, /flesharing|fle-sharing/);
});

test("section signs and closing quotes keep the saved spacing", () => {
  const syllabus = `
Held: The statute, 18 U. S. C. § 102, asks whether the firing was “because of ” the protected trait.
Roberts, C. J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /§102/);
  assert.match(holding.holding, /“because of”/);
  assert.doesNotMatch(holding.holding, /§ 102|because of ”/);
});

test("West Virginia holding drops interleaved page-proof tokens", () => {
  const syllabus = `
Held: Title IX allows a sex-based classification is Page generally permissible—but Proof Pending not as applied to those Publication biological males who identify as female.
Kavanaugh, J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.doesNotMatch(holding.holding, /\bPage\b|\bProof\b|\bPending\b|\bPublication\b/);
  assert.match(holding.holding, /sex-based classification is generally permissible/);
});

test("a wrapped compound keeps its hyphen, and a filing ligature is restored", () => {
  const syllabus = `
Held: Servicemembers may use either GI Bill, in any order, up to §3695(a)'s 48-month aggregate-
benefts cap. The 60-day fling deadline is not jurisdictional.
Jackson, J., delivered the opinion of the Court.
`;
  const holding = extractHolding(syllabus);
  assert.ok(holding);
  assert.match(holding.holding, /aggregate-benefits cap/);
  assert.match(holding.holding, /60-day filing deadline/);
  assert.doesNotMatch(holding.holding, /aggregatebenefts|fling deadline/);
});
