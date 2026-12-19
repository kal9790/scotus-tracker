import assert from "node:assert/strict";
import test from "node:test";
import { cleanCaseName, indexPdfTerm, indexTermYear, parseIndex } from "./opinion-index.mjs";

const SALAZAR_ROW = `
<tr>
  <td style="text-align: center;">3</td>
  <td style="text-align: center;">12/09/26</td>
  <td style="text-align: center; white-space: nowrap;">25-459</td>
  <td><a href='/opinions/26pdf/25-459_new_o7jp.pdf' target='_blank' title="An individual qualifies as a consumer.">Salazar v. Paramount Global</a><br /><br />
<b>Revisions</b>: <a href='/opinions/26pdf/25-459diff_k5fm.pdf' target='_blank'>12/10/26</a><br />
</td>
  <td style="text-align: center;">NG</td>
  <td style="text-align: center;"><span style="white-space:nowrap;">610/1</span></td>
</tr>`;

test("the slip-opinion page title names its October Term", () => {
  assert.equal(indexTermYear("<title>\n\tOpinions of the Court - 2026\n</title>"), 2026);
  assert.equal(indexTermYear("<html><title>Opinions of the Court - 2025</title><table></table></html>"), 2025);
  assert.equal(indexTermYear("<title>Opinions of the Court</title>"), null);
});

test("opinion PDF folders name the October Term even when the page title does not", () => {
  assert.equal(
    indexPdfTerm([
      { pdfUrl: "https://www.supremecourt.gov/opinions/25pdf/26a388_q86b.pdf" },
      { pdfUrl: "https://www.supremecourt.gov/opinions/25pdf/24-1159_k536.pdf" },
    ]),
    2025,
  );
  assert.equal(
    indexPdfTerm([{ pdfUrl: "https://www.supremecourt.gov/opinions/26pdf/25-459_new_o7jp.pdf" }]),
    2026,
  );
  assert.equal(indexPdfTerm([]), null);
});

test("a Revisions note under the case name is not part of the name", () => {
  const [row] = parseIndex(SALAZAR_ROW, 2026);
  assert.equal(row.name, "Salazar v. Paramount Global");
  assert.equal(row.docket, "25-459");
  assert.equal(row.decided, "2026-12-09");
  assert.equal(row.pdfUrl, "https://www.supremecourt.gov/opinions/26pdf/25-459_new_o7jp.pdf");
  assert.equal(row.pdfUrl.includes("diff"), false);
});

test("a spaced Revisions label is stripped from a decoded name", () => {
  assert.equal(
    cleanCaseName("Salazar v. Paramount Global Revisions : 12/10/26"),
    "Salazar v. Paramount Global",
  );
  assert.equal(
    cleanCaseName("Salazar v. Paramount Global Revisions: 12/10/26"),
    "Salazar v. Paramount Global",
  );
  assert.equal(cleanCaseName("Moody v. NetChoice, LLC"), "Moody v. NetChoice, LLC");
});
