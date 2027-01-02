import assert from "node:assert/strict";
import test from "node:test";
import {
  argumentCalendarLinks,
  daysBetween,
  displayCaseName,
  normalizeDocket,
  octoberTermOf,
  parseArgumentCalendar,
  selectPending,
} from "./pending.mjs";

const OCTOBER = `
SUPREME COURT OF THE UNITED STATES
OCTOBER TERM 2026
For the Session Beginning October 5, 2026
Monday, October 5
(1)
25-170 SUNCOR ENERGY (U.S.A.)
INC. V. COMMISSIONERS
OF BOULDER COUNTY
(2)
25-735 JOHNSON V. UNITED STATES
CONGRESS
Monday, October 12
LEGAL HOLIDAY
Tuesday, October 6
(3)
25-498 ANDERSON V. INTEL CORP.
INVESTMENT POLICY
COMMITTEE
Tuesday, October 13
(1)
25-5343 BEAIRD V. UNITED STATES
Wednesday, October 7
(4)
25-579 DEPARTMENT OF AIR
FORCE V. PRUTEHI GUAHAN
Wednesday, October 14
(2)
25-459 SALAZAR V. PARAMOUNT
GLOBAL
Court convenes at 10 a.m. Amended – September 14, 2026
`;

const DECEMBER = `
SUPREME COURT OF THE UNITED STATES
OCTOBER TERM 2026
For the Session Beginning November 30, 2026
Monday, November 30
(1)
25-183 CROWTHER V. BOARD OF
REGENTS OF UNIV. SYSTEM
OF GEORGIA
Monday, December 7
(1)
25-840 INTERNATIONAL PARTNERS
FOR ETHICAL CARE, INC.
V. FERGUSON
Tuesday, December 1
(3)
25-246 JOUPPI V. ALASKA
Tuesday, December 8
(2)
25-1017 REPUBLICAN NATIONAL
COMMITTEE V. MI FAMILIA
VOTA
Wednesday, December 2
(4)
25-238) KHAYA V. COOK COUNTY
25-566) GRANT V. HIGGINS
(Consolidated – 1 hr. for argument)
Wednesday, December 9
(3)
26-426 DEPT. OF HOMELAND
SECURITY V. D. V. D.
Court convenes at 10 a.m. Revised – December 1, 2026
`;

const INDEX = `
<div id='ArgCal2026' class='collapse show'>
  <ul>
    <li><a href='argument_calendars/MonthlyArgumentCalOctober2026.pdf' target="_blank"> Session Beginning October 05, 2026</a> (PDF)</li>
    <li><a href='argument_calendars/MonthlyArgumentCalJanuary2027.pdf' target="_blank"> Session Beginning January 11, 2027</a> (PDF)</li>
  </ul>
</div>
<div id='ArgCal2025' class='collapse'>
  <ul>
    <li><a href='argument_calendars/MonthlyArgumentCalOctober2025.pdf'> Session Beginning October 06, 2025</a> (PDF)</li>
  </ul>
</div>
`;

test("argument calendar text keeps the date, docket, and sitting", () => {
  const rows = parseArgumentCalendar(OCTOBER);
  assert.equal(rows.length, 6);
  const suncor = rows.find((row) => row.docket === "25-170");
  assert.equal(suncor.name, "Suncor Energy (U.S.A.) Inc. v. Commissioners of Boulder County");
  assert.equal(suncor.argued, "2026-10-05");
  assert.equal(suncor.sitting, "Session beginning October 5, 2026");
  const beaird = rows.find((row) => row.docket === "25-5343");
  assert.equal(beaird.argued, "2026-10-13");
  assert.equal(rows.some((row) => /holiday/i.test(row.name)), false);
});

test("consolidated argument rows drop the docket parenthesis and share a note", () => {
  const rows = parseArgumentCalendar(DECEMBER);
  const khaya = rows.find((row) => row.docket === "25-238");
  const grant = rows.find((row) => row.docket === "25-566");
  assert.ok(khaya);
  assert.equal(khaya.argued, "2026-12-02");
  assert.equal(khaya.note, "Consolidated for argument");
  assert.equal(grant.note, "Consolidated for argument");
  assert.equal(grant.name, "Grant v. Higgins");
  const initials = rows.find((row) => row.docket === "26-426");
  assert.equal(initials.name, "Dept. of Homeland Security v. D. V. D.");
  assert.equal(initials.argued, "2026-12-09");
  const today = rows.find((row) => row.docket === "25-840");
  assert.equal(today.argued, "2026-12-07");
  assert.equal(today.sitting, "Session beginning November 30, 2026");
});

test("a January calendar in the next calendar year keeps that year", () => {
  const text = `
For the Session Beginning January 11, 2027
Monday, January 11
(1)
26-100 EXAMPLE V. UNITED STATES
`;
  const rows = parseArgumentCalendar(text);
  assert.equal(rows[0].argued, "2027-01-11");
  assert.equal(rows[0].name, "Example v. United States");
});

test("pending cases are argued, undecided, and sorted by days waiting", () => {
  const argued = [
    ...parseArgumentCalendar(OCTOBER).map((row) => ({ ...row, term: 2026 })),
    ...parseArgumentCalendar(DECEMBER).map((row) => ({ ...row, term: 2026 })),
  ];
  const decided = [
    {
      id: "ot2026-25-170",
      term: 2026,
      docket: "25-170",
      decided: "2026-12-01",
      name: "Suncor Energy (U.S.A.) Inc. v. Commissioners of Boulder County",
    },
  ];
  const result = selectPending({ argued, decided, asOf: "2026-12-07", term: 2026 });
  assert.equal(result.pending.some((row) => row.docket === "25-170"), false);
  assert.equal(result.decided[0].caseId, "ot2026-25-170");
  assert.equal(result.pending.some((row) => row.docket === "25-1017"), false);
  assert.equal(result.upcoming.some((row) => row.docket === "25-1017"), true);
  assert.equal(result.upcoming.some((row) => row.docket === "26-426"), true);
  const first = result.pending[0];
  assert.equal(first.docket, "25-735");
  assert.equal(first.daysPending, daysBetween("2026-10-05", "2026-12-07"));
  assert.equal(first.daysPending, 63);
  const arguedToday = result.pending.find((row) => row.docket === "25-840");
  assert.equal(arguedToday.daysPending, 0);
  const days = result.pending.map((row) => row.daysPending);
  assert.deepEqual(days, [...days].sort((a, b) => b - a));
});

test("the calendar index keeps only the requested term", () => {
  const links = argumentCalendarLinks(INDEX, 2026);
  assert.equal(links.length, 2);
  assert.equal(
    links[0].url,
    "https://www.supremecourt.gov/oral_arguments/argument_calendars/MonthlyArgumentCalOctober2026.pdf",
  );
  assert.equal(argumentCalendarLinks(INDEX, 2025)[0].url.endsWith("October2025.pdf"), true);
});

test("the February 2027 session keeps all seven calendar cases", () => {
  const text = `
SUPREME COURT OF THE UNITED STATES
OCTOBER TERM 2026
For the Session Beginning February 22, 2027
Monday, February 22
(1)
26-104 SUKMANOWSKI V. BARBOSA
DA CUNHA
(2)
25-7026 BERRY V. UNITED STATES
Monday, March 1
(1)
26-12 ASSOCIATION FOR
EDUCATION FAIRNESS V.
MONTGOMERY COUNTY BD.
OF EDUCATION
Tuesday, February 23
(3)
25-1408 GOLDMAN SACHS BANK
USA V. BROWN
Tuesday, March 2
(2)
25-1103 U.S. DOGE SERVICE V.
DISTRICT COURT FOR THE
DISTRICT OF COLUMBIA
Wednesday, February 24
(4)
25-1343 BLANCHE, ATT’Y GEN.
V. OZURUMBA
Wednesday, March 3
(3)
26-204 DEPARTMENT OF JUSTICE
V. MCNUTT
Court convenes at 10 a.m. December 28, 2026
`;
  const rows = parseArgumentCalendar(text);
  assert.equal(rows.length, 7);
  assert.equal(rows[0].sitting, "Session beginning February 22, 2027");
  assert.equal(rows.find((row) => row.docket === "26-104").argued, "2027-02-22");
  assert.equal(rows.find((row) => row.docket === "25-7026").name, "Berry v. United States");
  assert.equal(rows.find((row) => row.docket === "25-1408").argued, "2027-02-23");
  assert.equal(rows.find((row) => row.docket === "25-1343").argued, "2027-02-24");
  assert.equal(rows.find((row) => row.docket === "26-12").argued, "2027-03-01");
  assert.equal(rows.find((row) => row.docket === "25-1103").argued, "2027-03-02");
  assert.equal(rows.find((row) => row.docket === "26-204").name, "Department of Justice v. Mcnutt");
  const upcoming = selectPending({
    argued: rows.map((row) => ({ ...row, term: 2026 })),
    decided: [],
    asOf: "2027-01-02",
    term: 2026,
  });
  assert.equal(upcoming.upcoming.length, 7);
  assert.equal(upcoming.pending.length, 0);
});

test("docket and term helpers", () => {
  assert.equal(normalizeDocket("25-238)"), "25-238");
  assert.equal(normalizeDocket("25–238"), "25-238");
  assert.equal(octoberTermOf("2026-12-07"), 2026);
  assert.equal(octoberTermOf("2027-01-11"), 2026);
  assert.equal(octoberTermOf("2026-10-05"), 2026);
  assert.equal(displayCaseName("WASSILY V. BLANCHE, ATT’Y GEN."), "Wassily v. Blanche, Att’y Gen.");
  assert.equal(displayCaseName("DEPARTMENT OF LABOR V. SUN VALLEY ORCHARDS, LLC"), "Department of Labor v. Sun Valley Orchards, LLC");
  assert.equal(displayCaseName("HOFFMANN V. WBI ENERGY"), "Hoffmann v. WBI Energy");
});
