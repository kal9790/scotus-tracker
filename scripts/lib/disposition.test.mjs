import assert from "node:assert/strict";
import test from "node:test";
import { extractDisposition } from "./disposition.mjs";

// Fragments shaped like `pdftotext -raw` output from the Court's slip
// opinions. The judgment line is copied, not paraphrased. "affrmed" is
// how the text layer prints "affirmed" after the fi ligature is dropped.

test("a syllabus citation line keeps the disposition and drops the reporter", () => {
  const text = `
Syllabus
Held: The statute does not reach the conduct. Pp. 932–936.
117 F. 4th 389, reversed and remanded.
Kavanaugh, J., delivered the opinion of the Court, in which Roberts,
C. J., and Thomas, Alito, Gorsuch, and Barrett, JJ., joined.
`;
  assert.deepEqual(extractDisposition(text), {
    disposition: "Reversed and remanded",
    source: "syllabus",
  });
});

test("a bare affirmed line is read, including the dropped fi ligature", () => {
  const text = `
Syllabus
Pp. 741–750. Affrmed.
Roberts, C. J., delivered the opinion of the Court.
`;
  assert.equal(extractDisposition(text).disposition, "Affirmed");
});

test("a multi-part syllabus disposition stays intact", () => {
  const text = `
Syllabus
Pp. 294–296. 994 F. 3d 249, affirmed in part, reversed in part, vacated and remanded in part.
Gorsuch, J., announced the judgment of the Court.
`;
  assert.equal(
    extractDisposition(text).disposition,
    "Affirmed in part, reversed in part, vacated and remanded in part",
  );
});

test("different results in one syllabus keep each docket and drop the reporters", () => {
  const text = `
Syllabus
Pp. 546–548. No. 25–406, 149 F. 4th 491, reversed and remanded; No. 25–567, 156 F. 4th 86, affirmed.
Roberts, C. J., delivered the opinion of the Court.
`;
  assert.equal(
    extractDisposition(text).disposition,
    "No. 25-406, reversed and remanded; No. 25-567, affirmed",
  );
});

test("an ampersand between two slip-opinion reporter lines is still one result", () => {
  const text = `
Syllabus
No. 22–451, 45 F. 4th 359 & No. 22–1219, 62 F. 4th 621, vacated and
remanded.
Roberts, C. J., delivered the opinion of the Court, in which Thomas,
Alito, Gorsuch, Kavanaugh, and Barrett, JJ., joined.
`;
  assert.equal(extractDisposition(text).disposition, "Vacated and remanded");
});

test("two reporter citations with one result collapse to that result", () => {
  const text = `
Syllabus
Pp. 740–743. No. 22–277, 34 F. 4th 1196; No. 22–555, 49 F. 4th 439, vacated and remanded.
Kagan, J., delivered the opinion of the Court.
`;
  assert.equal(extractDisposition(text).disposition, "Vacated and remanded");
});

test("a parenthetical judgment citation is not part of the label", () => {
  const text = `
Syllabus
Pp. 23–25. 82 F. 4th 64 (second judgment) and 74 (first judgment), reversed and remanded.
Roberts, C. J., delivered the opinion of the Court.
`;
  assert.equal(extractDisposition(text).disposition, "Reversed and remanded");
});

test("a state reporter citation is dropped", () => {
  const text = `
Syllabus
Pp. 117–119. 417 Mont. 354, 553 P. 3d 985, affirmed.
Roberts, C. J., delivered the opinion of the Court.
`;
  assert.equal(extractDisposition(text).disposition, "Affirmed");
});

test("a running head glued to the judgment line is not part of the label", () => {
  const text = `
Syllabus
Pp. 638–640. 428 TRUMP v. SLAUGHTER Syllabus 136 F. 4th 100, vacated and remanded.
Roberts, C. J., delivered the opinion of the Court.
`;
  assert.equal(extractDisposition(text).disposition, "Vacated and remanded");
});

test("a summary disposition keeps the certiorari grant and the judgment", () => {
  const text = `
Syllabus
Certiorari granted; 2024–0723 (La. App. 1 Cir. 12/27/24), 404 So. 3d 1008, reversed and remanded.
Per Curiam.
The petition for certiorari is granted, the judgment is reversed, and the case is remanded.
It is so ordered.
`;
  assert.deepEqual(extractDisposition(text), {
    disposition: "Certiorari granted; reversed and remanded",
    source: "syllabus",
  });
});

test("an application syllabus line is the disposition", () => {
  const text = `
Syllabus
Held: The equities favor a stay.
Application for stay granted.
Per Curiam.
The application for stay presented to Justice Alito and by him referred to the Court is granted.
It is so ordered.
`;
  assert.equal(extractDisposition(text).disposition, "Application for stay granted");
  assert.equal(extractDisposition(text).source, "syllabus");
});

test("a per curiam dismissal as improvidently granted is read from the order", () => {
  const text = `
PER CURIAM.
The writ of certiorari is dismissed as improvidently granted.
It is so ordered.
`;
  assert.deepEqual(extractDisposition(text), {
    disposition: "Dismissed as improvidently granted",
    source: "opinion",
  });
});

test("an equally divided Court is affirmed only when the order says so", () => {
  const text = `
PER CURIAM.
The judgment is affirmed by an equally divided Court.
JUSTICE BARRETT took no part in the consideration or decision of these cases.
`;
  assert.equal(extractDisposition(text).disposition, "Affirmed by an equally divided Court");
});

test("a final decree is entered only when the Court says the decree is entered", () => {
  const text = `
No. 141, Orig. Final Decree Entered May 26, 2026
The proposed final decree, Appendix A to the Fourth Interim Report of the Special Master, is entered.
`;
  assert.equal(extractDisposition(text).disposition, "Decree entered");
});

test("an original-case exception is the disposition", () => {
  const text = `
Syllabus
Pp. 964–965. Exception sustained.
Jackson, J., delivered the opinion of the Court.
`;
  assert.equal(extractDisposition(text).disposition, "Exception sustained");
});

test("a narrative that mentions reversal is not treated as the disposition", () => {
  const text = `
Syllabus
The court of appeals reversed the district court, and the petitioners asked this Court to undo that ruling.
Kavanaugh, J., delivered the opinion of the Court.
The parties debate whether the statute reaches this conduct.
`;
  assert.deepEqual(extractDisposition(text), { disposition: null, source: null });
});

test("it is so ordered, with no judgment sentence, is not a disposition", () => {
  const text = `
PER CURIAM.
The Court has considered the papers.
It is so ordered.
`;
  assert.equal(extractDisposition(text).disposition, null);
});

test("a grant, vacate, and remand order is vacated and remanded", () => {
  const text = `
PER CURIAM.
We grant the petition for a writ of certiorari, vacate the judgment of the Court of Appeals, and remand the case for further proceedings consistent with this opinion.
It is so ordered.
`;
  assert.equal(extractDisposition(text).disposition, "Vacated and remanded");
});
