import assert from "node:assert/strict";
import test from "node:test";
import {
  appellatePackageId,
  buildLowerCourtRecord,
  cadcAbsoluteUrl,
  cadcMonthUrl,
  classifyCourt,
  districtCode,
  districtPackageId,
  docketPageCandidates,
  govinfoModsUrl,
  govinfoPdfUrl,
  numberAppears,
  opinionLinkLabel,
  packageCandidates,
  parseCadcIndex,
  parseCaseNumbers,
  parseDecisionDate,
  parseDocketPage,
  publicationLabel,
  publicationStatus,
  selectCadcOpinions,
  statusNote,
  summarizeLowerCourts,
  verifyGovinfoPackage,
} from "./lower-court.mjs";

const DOCKET_HTML = `
<table id="docketinfo">
  <tr>
    <td width="200"><span>Lower Ct:</span></td>
    <td><span>United States Court of Appeals for the Tenth Circuit</span></td>
  </tr>
  <tr>
    <td width="200"><span>&nbsp;&nbsp;&nbsp;Case Numbers:</span></td>
    <td><span>(22-1445, 23-1002)</span></td>
  </tr>
  <tr>
    <td width="200"><span>&nbsp;&nbsp;&nbsp;Decision Date:</span></td>
    <td><span>September 12, 2024</span></td>
  </tr>
  <tr>
    <td width="200"><span>Discretionary Court Decision Date:</span></td>
    <td><span>January 2, 2025</span></td>
  </tr>
</table>
`;

const RULE_NOTE_HTML = `
<table>
  <tr><td><span>Lower Ct:</span></td><td><span>United States Court of Appeals for the Federal Circuit</span></td></tr>
  <tr><td><span>Case Numbers:</span></td><td><span>(2022-1089)</span></td></tr>
  <tr><td><span>Decision Date:</span></td><td><span>August 3, 2023 Rule 12.4</span></td></tr>
</table>
`;

test("parseDocketPage reads the lower court, numbers, and decision date", () => {
  const parsed = parseDocketPage(DOCKET_HTML);
  assert.equal(parsed.lowerCourt, "United States Court of Appeals for the Tenth Circuit");
  assert.deepEqual(parsed.caseNumbers, ["22-1445", "23-1002"]);
  assert.equal(parsed.decisionDate, "2024-09-12");
  assert.equal(parsed.decisionDateRaw, "September 12, 2024");
});

test("a discretionary-court date is not the lower-court decision date", () => {
  const parsed = parseDocketPage(DOCKET_HTML);
  assert.notEqual(parsed.decisionDate, "2025-01-02");
});

test("a Rule 12.4 note after the date is ignored", () => {
  const parsed = parseDocketPage(RULE_NOTE_HTML);
  assert.equal(parsed.decisionDate, "2023-08-03");
  assert.deepEqual(parsed.caseNumbers, ["2022-1089"]);
});

test("parseCaseNumbers keeps consolidated dockets and a single comma number", () => {
  assert.deepEqual(parseCaseNumbers("(23-1078, 23-1130)"), ["23-1078", "23-1130"]);
  assert.deepEqual(parseCaseNumbers("(22-349-cv)"), ["22-349-cv"]);
  assert.deepEqual(parseCaseNumbers("(S-18598, S-18637)"), ["S-18598", "S-18637"]);
  assert.deepEqual(parseCaseNumbers("(121,694)"), ["121,694"]);
  assert.deepEqual(parseCaseNumbers("(4 EAP 2024)"), ["4 EAP 2024"]);
  assert.deepEqual(parseCaseNumbers("(3:24-cv-00122-DCJ-CES-RRS)"), ["3:24-cv-00122-DCJ-CES-RRS"]);
  assert.deepEqual(parseCaseNumbers("(22-7157, 22-7158, 23-7028)"), ["22-7157", "22-7158", "23-7028"]);
});

test("parseDecisionDate reads a month name and rejects a bare number", () => {
  assert.equal(parseDecisionDate("September 5, 2024"), "2024-09-05");
  assert.equal(parseDecisionDate("August 3, 2023 Rule 12.4"), "2023-08-03");
  assert.equal(parseDecisionDate("not a date"), null);
  assert.equal(parseDecisionDate(""), null);
});

test("classifyCourt maps every numbered circuit, the Federal Circuit, and the D.C. Circuit", () => {
  const expected = [
    ["United States Court of Appeals for the First Circuit", "circuit", "ca1"],
    ["United States Court of Appeals for the Second Circuit", "circuit", "ca2"],
    ["United States Court of Appeals for the Third Circuit", "circuit", "ca3"],
    ["United States Court of Appeals for the Fourth Circuit", "circuit", "ca4"],
    ["United States Court of Appeals for the Fifth Circuit", "circuit", "ca5"],
    ["United States Court of Appeals for the Sixth Circuit", "circuit", "ca6"],
    ["United States Court of Appeals for the Seventh Circuit", "circuit", "ca7"],
    ["United States Court of Appeals for the Eighth Circuit", "circuit", "ca8"],
    ["United States Court of Appeals for the Ninth Circuit", "circuit", "ca9"],
    ["United States Court of Appeals for the Tenth Circuit", "circuit", "ca10"],
    ["United States Court of Appeals for the Eleventh Circuit", "circuit", "ca11"],
    ["United States Court of Appeals for the Federal Circuit", "federal-circuit", "ca13"],
    ["United States Court of Appeals for the District of Columbia Circuit", "dc-circuit", "cadc"],
  ];
  for (const [name, kind, code] of expected) {
    const court = classifyCourt(name);
    assert.equal(court.kind, kind, name);
    assert.equal(court.code, code, name);
    assert.equal(court.govinfo, kind !== "dc-circuit", name);
  }
});

test("classifyCourt separates state courts, the local D.C. court, and district courts", () => {
  assert.deepEqual(classifyCourt("Supreme Court of Alaska").kind, "state");
  assert.equal(classifyCourt("Court of Appeals of Colorado").kind, "state");
  assert.equal(classifyCourt("District Court of Appeal of Florida, Fourth District").kind, "state");
  assert.equal(classifyCourt("Court of Criminal Appeals of Texas").kind, "state");
  assert.equal(classifyCourt("District of Columbia Court of Appeals").kind, "local");
  assert.equal(classifyCourt("United States Court of Appeals for the Armed Forces").kind, "other-federal");
  assert.equal(classifyCourt("").kind, "unknown");
});

test("district codes cover circuits' districts, single-district states, and the District of Columbia", () => {
  const cases = [
    ["United States District Court for the Northern District of California", "cand"],
    ["United States District Court for the Southern District of New York", "nysd"],
    ["United States District Court for the Central District of California", "cacd"],
    ["United States District Court for the Eastern District of Pennsylvania", "paed"],
    ["United States District Court for the Middle District of Florida", "flmd"],
    ["United States District Court for the Western District of Texas", "txwd"],
    ["United States District Court for the Middle District of Alabama", "almd"],
    ["United States District Court for the Western District of Louisiana", "lawd"],
    ["United States District Court for the Northern District of Alabama", "alnd"],
    ["United States District Court for the District of South Carolina", "scd"],
    ["United States District Court for the District of Massachusetts", "mad"],
    ["United States District Court for the District of Columbia", "dcd"],
    ["United States District Court for the District of Guam", "gud"],
    ["United States District Court for the District of the Virgin Islands", "vid"],
    ["United States District Court for the District of the Northern Mariana Islands", "nmid"],
  ];
  for (const [name, code] of cases) {
    assert.equal(districtCode(name), code, name);
    assert.equal(classifyCourt(name).code, code, name);
  }
});

test("appellate package ids zero-pad circuit docket numbers to five digits", () => {
  assert.equal(appellatePackageId("ca10", "22-1445"), "USCOURTS-ca10-22-01445");
  assert.equal(appellatePackageId("ca6", "24-3051"), "USCOURTS-ca6-24-03051");
  assert.equal(appellatePackageId("ca5", "21-60743"), "USCOURTS-ca5-21-60743");
  assert.equal(appellatePackageId("ca2", "22-349-cv"), "USCOURTS-ca2-22-00349");
  assert.equal(appellatePackageId("ca2", "24-79"), "USCOURTS-ca2-24-00079");
  assert.equal(appellatePackageId("ca4", "23-1078"), "USCOURTS-ca4-23-01078");
  assert.equal(appellatePackageId("ca1", "9-12"), null);
  for (const code of ["ca1", "ca2", "ca3", "ca4", "ca5", "ca6", "ca7", "ca8", "ca9", "ca10", "ca11"]) {
    assert.equal(appellatePackageId(code, "22-1445"), `USCOURTS-${code}-22-01445`);
  }
});

test("the Federal Circuit uses ca13 and a two-digit year", () => {
  assert.equal(appellatePackageId("ca13", "2023-1169"), "USCOURTS-ca13-23-01169");
  assert.equal(appellatePackageId("ca13", "2020-1074"), "USCOURTS-ca13-20-01074");
  assert.equal(appellatePackageId("ca13", "23-1169"), "USCOURTS-ca13-23-01169");
});

test("the D.C. Circuit and state courts do not get a GovInfo package id", () => {
  const dc = classifyCourt("United States Court of Appeals for the District of Columbia Circuit");
  assert.deepEqual(packageCandidates(dc, ["23-3228"]), []);
  const state = classifyCourt("Supreme Court of Colorado");
  assert.deepEqual(packageCandidates(state, ["24SA206"]), []);
  assert.equal(appellatePackageId("cadc", "23-3228"), null);
  assert.equal(districtPackageId(null, "2:21-cv-1530"), null);
});

test("district package ids keep the office, pad the sequence, and drop judge initials", () => {
  assert.equal(
    districtPackageId("lawd", "3:24-cv-00122-DCJ-CES-RRS"),
    "USCOURTS-lawd-3_24-cv-00122",
  );
  assert.equal(districtPackageId("alnd", "2:21-cv-1530"), "USCOURTS-alnd-2_21-cv-01530");
  assert.equal(districtPackageId("scd", "3:21-cv-03302-MGL-TJH-RMG"), "USCOURTS-scd-3_21-cv-03302");
  assert.equal(districtPackageId("txwd", "26-cv-1099"), null);
});

test("consolidated circuit numbers become one package id each", () => {
  const court = classifyCourt("United States Court of Appeals for the Tenth Circuit");
  assert.deepEqual(packageCandidates(court, ["22-1445", "23-1002"]), [
    { caseNumber: "22-1445", packageId: "USCOURTS-ca10-22-01445" },
    { caseNumber: "23-1002", packageId: "USCOURTS-ca10-23-01002" },
  ]);
  assert.equal(
    govinfoPdfUrl("USCOURTS-ca10-22-01445"),
    "https://www.govinfo.gov/content/pkg/USCOURTS-ca10-22-01445/pdf/USCOURTS-ca10-22-01445-0.pdf",
  );
  assert.equal(
    govinfoModsUrl("USCOURTS-ca10-22-01445"),
    "https://www.govinfo.gov/metadata/pkg/USCOURTS-ca10-22-01445/mods.xml",
  );
  assert.equal(govinfoPdfUrl("not-a-package"), null);
});

test("publication status is labeled only from an explicit header", () => {
  assert.deepEqual(publicationStatus("RECOMMENDED FOR PUBLICATION\nPursuant to Sixth Circuit I.O.P. 32.1(b)"), {
    publication: "published",
    publicationTerm: "published",
  });
  assert.deepEqual(publicationStatus("NOT RECOMMENDED FOR PUBLICATION"), {
    publication: "unpublished",
    publicationTerm: "unpublished",
  });
  assert.equal(publicationStatus("                            NOT FOR PUBLICATION\n\nIn the").publication, "unpublished");
  assert.deepEqual(publicationStatus("PUBLISHED\n\nUNITED STATES COURT OF APPEALS"), {
    publication: "published",
    publicationTerm: "published",
  });
  assert.deepEqual(publicationStatus("UNPUBLISHED\n\nUNITED STATES COURT OF APPEALS"), {
    publication: "unpublished",
    publicationTerm: "unpublished",
  });
  assert.deepEqual(publicationStatus("                                 PUBLISH\n\nUNITED STATES COURT OF APPEALS"), {
    publication: "published",
    publicationTerm: "published",
  });
  assert.deepEqual(publicationStatus("PRECEDENTIAL\n\nUNITED STATES COURT OF APPEALS"), {
    publication: "published",
    publicationTerm: "precedential",
  });
  assert.deepEqual(publicationStatus("NOT PRECEDENTIAL"), {
    publication: "unpublished",
    publicationTerm: "nonprecedential",
  });
  assert.deepEqual(publicationStatus("NONPRECEDENTIAL"), {
    publication: "unpublished",
    publicationTerm: "nonprecedential",
  });
  assert.deepEqual(publicationStatus("NON-PRECEDENTIAL OPINION"), {
    publication: "unpublished",
    publicationTerm: "nonprecedential",
  });
  assert.deepEqual(publicationStatus("NOT FOR PUBLICATION\n\nPUBLISHED"), {
    publication: null,
    publicationTerm: null,
  });
  assert.deepEqual(publicationStatus("United States Court of Appeals\nfor the Fifth Circuit\nNo. 21-60743"), {
    publication: null,
    publicationTerm: null,
  });
  assert.equal(publicationLabel("precedential"), "Precedential");
  assert.equal(publicationLabel("nonprecedential"), "Nonprecedential");
  assert.equal(publicationLabel(null), null);
});

test("a citation later in the text does not supply a publication label", () => {
  const header = "United States Court of Appeals for the Fifth Circuit\nNo. 21-60743\n";
  const later = `${header}${" ".repeat(2000)}The panel cited an unpublished order.`;
  assert.equal(publicationStatus(later).publication, null);
});

const CADC_HTML = `
<a href="/opinions/docs/2024/02/23-3228-2039001.pdf">23-3228<i class="pl-2"></i></a>
<a href="/opinions/docs/2024/02/22-7157-2039559.pdf">22-7157</a>
<a href="/opinions/docs/2024/02/22-7157_23-7028.pdf">23-7028</a>
<a href="https://example.com/opinions/23-3228.pdf">23-3228</a>
<a href="/opinions/docs/2024/02/23-32-0001.pdf">23-32</a>
`;

test("D.C. Circuit index links match a docket and ignore a shorter number", () => {
  assert.equal(numberAppears("23-3228-2039001.pdf", "23-3228"), true);
  assert.equal(numberAppears("23-3228-2039001.pdf", "23-32"), false);
  assert.equal(numberAppears("/opinions/docs/2024/02/22-7157_23-7028.pdf", "23-7028"), true);
  const selected = selectCadcOpinions(CADC_HTML, ["23-3228", "22-7158", "23-7028"]);
  assert.deepEqual(selected.map((item) => item.pdfUrl), [
    "https://media.cadc.uscourts.gov/opinions/docs/2024/02/23-3228-2039001.pdf",
    "https://media.cadc.uscourts.gov/opinions/docs/2024/02/22-7157_23-7028.pdf",
  ]);
  assert.deepEqual(selected[1].caseNumbers, ["23-7028"]);
  assert.equal(cadcAbsoluteUrl("https://example.com/opinions/23-3228.pdf"), null);
  assert.equal(cadcAbsoluteUrl("/opinions/docs/2024/02/23-3228-2039001.pdf"), "https://media.cadc.uscourts.gov/opinions/docs/2024/02/23-3228-2039001.pdf");
  assert.equal(parseCadcIndex(CADC_HTML).length, 5);
  assert.equal(cadcMonthUrl("2024-02-06"), "https://media.cadc.uscourts.gov/opinions/bydate/2024/2");
  assert.equal(cadcMonthUrl(null), null);
});

test("docket page candidates cover merits, applications, and original jurisdiction", () => {
  assert.deepEqual(docketPageCandidates("24-621", 2025), [
    "https://www.supremecourt.gov/docket/docketfiles/html/public/24-621.html",
  ]);
  assert.deepEqual(docketPageCandidates("26A560", 2025), [
    "https://www.supremecourt.gov/docket/docketfiles/html/public/26A560.html",
    "https://www.supremecourt.gov/docket/docketfiles/html/public/26a560.html",
  ]);
  const original = docketPageCandidates("141, Orig.", 2022);
  assert.equal(original[0], "https://www.supremecourt.gov/docket/docketfiles/html/public/22o141.html");
  assert.ok(original.includes("https://www.supremecourt.gov/docket/docketfiles/html/public/21o141.html"));
});

test("records keep state courts and misses without inventing a PDF", () => {
  const retrieved = "2026-12-13";
  const state = buildLowerCourtRecord({
    docket: "25-246",
    parsed: parseDocketPage(`
      <table><tr><td>Lower Ct:</td><td>Supreme Court of Alaska</td></tr>
      <tr><td>Case Numbers:</td><td>(S-18598, S-18637)</td></tr>
      <tr><td>Decision Date:</td><td>April 18, 2025</td></tr></table>
    `),
    retrieved,
  });
  assert.equal(state.status, "state");
  assert.deepEqual(state.opinions, []);
  assert.match(statusNote(state), /state court/);
  assert.match(statusNote(state), /No federal public-domain opinion PDF is available on GovInfo/);

  const local = buildLowerCourtRecord({
    docket: "25-248",
    parsed: { lowerCourt: "District of Columbia Court of Appeals", caseNumbers: ["23-FS-0589"], decisionDate: "2025-05-01", decisionDateRaw: "May 1, 2025" },
    retrieved,
  });
  assert.equal(local.status, "local");
  assert.match(statusNote(local), /not the federal D\.C\. Circuit/);

  const missingOffice = buildLowerCourtRecord({
    docket: "26A560",
    parsed: { lowerCourt: "United States District Court for the Western District of Texas", caseNumbers: ["26-cv-1099"], decisionDate: null, decisionDateRaw: null },
    retrieved,
  });
  assert.equal(missingOffice.status, "unavailable");
  assert.equal(missingOffice.courtCode, "txwd");
  assert.match(statusNote(missingOffice), /without guessing/);

  const none = buildLowerCourtRecord({
    docket: "141, Orig.",
    parsed: { lowerCourt: null, caseNumbers: [], decisionDate: null, decisionDateRaw: null },
    retrieved,
  });
  assert.equal(none.status, "none");

  const unread = buildLowerCourtRecord({ docket: "24-1", readError: "404", retrieved });
  assert.equal(unread.status, "unread");

  const pdf = buildLowerCourtRecord({
    docket: "24-621",
    parsed: { lowerCourt: "United States Court of Appeals for the Sixth Circuit", caseNumbers: ["24-3051"], decisionDate: "2024-09-05", decisionDateRaw: "September 5, 2024" },
    opinions: [{
      caseNumbers: ["24-3051"],
      packageId: "USCOURTS-ca6-24-03051",
      pdfUrl: "https://www.govinfo.gov/content/pkg/USCOURTS-ca6-24-03051/pdf/USCOURTS-ca6-24-03051-0.pdf",
      source: "govinfo",
      publication: "published",
      publicationTerm: "published",
    }],
    retrieved,
  });
  assert.equal(pdf.status, "pdf");
  assert.match(statusNote(pdf), /USCOURTS/);
  assert.equal(opinionLinkLabel(pdf.opinions[0], pdf.caseNumbers), "Official opinion PDF");
});

test("a partial set of official PDFs says which gap remains", () => {
  const record = buildLowerCourtRecord({
    docket: "24-43",
    parsed: {
      lowerCourt: "United States Court of Appeals for the Fourth Circuit",
      caseNumbers: ["23-1078", "23-1130"],
      decisionDate: "2024-04-16",
      decisionDateRaw: "April 16, 2024",
    },
    opinions: [{
      caseNumbers: ["23-1078"],
      packageId: "USCOURTS-ca4-23-01078",
      pdfUrl: "https://www.govinfo.gov/content/pkg/USCOURTS-ca4-23-01078/pdf/USCOURTS-ca4-23-01078-0.pdf",
      source: "govinfo",
      publication: "published",
      publicationTerm: "published",
    }],
    unresolvedNumbers: ["23-1130"],
    retrieved: "2026-12-13",
  });
  assert.equal(record.noteCode, "partial-govinfo");
  assert.match(statusNote(record), /some of the lower-court docket numbers/);
  assert.equal(opinionLinkLabel(record.opinions[0], record.caseNumbers), "Official opinion PDF, No. 23-1078");
});

test("GovInfo verification accepts a PDF and rejects an error page", async () => {
  const packageId = "USCOURTS-ca10-22-01445";
  const pdfUrl = govinfoPdfUrl(packageId);
  const modsUrl = govinfoModsUrl(packageId);
  const fetchImpl = async (url) => {
    if (url === pdfUrl) return pdfResponse(pdfUrl);
    if (url === modsUrl) return xmlResponse(modsUrl);
    throw new Error(`unexpected ${url}`);
  };
  const verified = await verifyGovinfoPackage(packageId, { fetchImpl });
  assert.equal(verified.ok, true);
  assert.equal(verified.pdfUrl, pdfUrl);
  assert.equal(verified.modsUrl, modsUrl);
  assert.equal(JSON.stringify({ ...verified, bytes: undefined }).includes("api_key"), false);

  const missed = await verifyGovinfoPackage("USCOURTS-ca10-22-99999", {
    fetchImpl: async () => htmlResponse("https://www.govinfo.gov/error"),
  });
  assert.equal(missed.ok, false);
  assert.equal(missed.pdfUrl, null);
});

test("a GovInfo API key can confirm a package, and a miss does not fall through to a guessed URL", async () => {
  const packageId = "USCOURTS-ca6-24-03051";
  const secret = "super-secret-key";
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url).startsWith("https://api.govinfo.gov/")) {
      assert.ok(String(url).includes(encodeURIComponent(secret)));
      return {
        ok: false,
        status: 404,
        url,
        headers: { get: () => "application/json" },
        async json() { return { message: "not found" }; },
        async arrayBuffer() { return Buffer.from(""); },
      };
    }
    throw new Error("public URL should not be fetched after an API miss");
  };
  const missed = await verifyGovinfoPackage(packageId, { fetchImpl, apiKey: secret });
  assert.equal(missed.ok, false);
  assert.equal(missed.pdfUrl, null);
  assert.equal(calls.length, 1);
  assert.equal(JSON.stringify(missed).includes(secret), false);

  const listedCalls = [];
  const pdfUrl = govinfoPdfUrl(packageId);
  const listed = await verifyGovinfoPackage(packageId, {
    apiKey: secret,
    fetchImpl: async (url) => {
      listedCalls.push(String(url));
      if (String(url).includes("api.govinfo.gov")) {
        return {
          ok: true,
          status: 200,
          url,
          headers: { get: () => "application/json" },
          async json() {
            return {
              packageId,
              download: { pdfLink: `https://api.govinfo.gov/packages/${packageId}/pdf?api_key=${secret}` },
            };
          },
          async arrayBuffer() { return Buffer.from(""); },
        };
      }
      if (url === pdfUrl) return pdfResponse(pdfUrl);
      return xmlResponse(govinfoModsUrl(packageId));
    },
  });
  assert.equal(listed.ok, true);
  assert.equal(listed.pdfUrl, pdfUrl);
  assert.equal(listed.pdfUrl.includes(secret), false);
  assert.equal(listed.pdfUrl.includes("api.govinfo.gov"), false);
  assert.ok(listedCalls[0].includes("api.govinfo.gov"));
});

test("an API error falls back to the public package address", async () => {
  const packageId = "USCOURTS-ca5-21-60743";
  const urls = [];
  const verified = await verifyGovinfoPackage(packageId, {
    apiKey: "key-that-failed",
    fetchImpl: async (url) => {
      urls.push(String(url));
      if (String(url).includes("api.govinfo.gov")) {
        return {
          ok: false,
          status: 503,
          url,
          headers: { get: () => "text/html" },
          async json() { throw new Error("no json"); },
          async arrayBuffer() { return Buffer.from("down"); },
        };
      }
      if (String(url).endsWith(".pdf")) return pdfResponse(url);
      return xmlResponse(url);
    },
  });
  assert.equal(verified.ok, true);
  assert.equal(verified.pdfUrl, govinfoPdfUrl(packageId));
  assert.ok(urls.some((url) => url.startsWith("https://www.govinfo.gov/content/pkg/")));
});

test("coverage counts separate PDFs, state courts, and the D.C. Circuit", () => {
  const byDocket = {
    "24-621": { docket: "24-621", status: "pdf", courtKind: "circuit" },
    "25-246": { docket: "25-246", status: "state", courtKind: "state" },
    "23-939": { docket: "23-939", status: "pdf", courtKind: "dc-circuit" },
    "26A203": { docket: "26A203", status: "unavailable", courtKind: "dc-circuit" },
    "24-109": { docket: "24-109", status: "unavailable", courtKind: "district" },
  };
  const summary = summarizeLowerCourts(byDocket, [
    { docket: "24-621" },
    { docket: "25-246" },
    { docket: "23-939" },
    { docket: "26A203" },
    { docket: "24-109" },
    { docket: "missing" },
  ]);
  assert.equal(summary.total, 6);
  assert.equal(summary.pdf, 2);
  assert.equal(summary.state, 1);
  assert.equal(summary.dcCircuit, 2);
  assert.equal(summary.dcCircuitPdf, 1);
  assert.equal(summary.unavailable, 2);
  assert.equal(summary.missing, 1);
});

function pdfResponse(url) {
  return {
    ok: true,
    status: 200,
    url,
    headers: { get: (name) => (name.toLowerCase() === "content-type" ? "application/pdf" : null) },
    async arrayBuffer() { return Buffer.from("%PDF-1.7\n%fake"); },
  };
}

function xmlResponse(url) {
  return {
    ok: true,
    status: 200,
    url,
    headers: { get: (name) => (name.toLowerCase() === "content-type" ? "application/xml" : null) },
    async arrayBuffer() { return Buffer.from("<mods></mods>"); },
  };
}

function htmlResponse(url) {
  return {
    ok: true,
    status: 200,
    url,
    headers: { get: (name) => (name.toLowerCase() === "content-type" ? "text/html" : null) },
    async arrayBuffer() { return Buffer.from("<!DOCTYPE html><title>error</title>"); },
  };
}
