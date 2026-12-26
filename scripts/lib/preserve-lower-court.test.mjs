import assert from "node:assert/strict";
import test from "node:test";
import {
  lowerCourtRefreshSafe,
  preserveLowerCourtRecord,
} from "./preserve-lower-court.mjs";

const saved = {
  docket: "23-939",
  docketPageUrl: "https://www.supremecourt.gov/docket/docketfiles/html/public/23-939.html",
  lowerCourt: "United States Court of Appeals for the District of Columbia Circuit",
  caseNumbers: ["23-3001"],
  decisionDate: "2024-01-01",
  courtKind: "dc-circuit",
  opinions: [{ pdfUrl: "https://media.cadc.uscourts.gov/opinions/docs/2024/01/23-3001.pdf", source: "cadc" }],
  status: "pdf",
  noteCode: "pdf-cadc",
};

test("a failed docket fetch keeps the saved lower-court record and PDF links", () => {
  const unread = {
    docket: "23-939",
    docketPageUrl: null,
    lowerCourt: null,
    caseNumbers: [],
    opinions: [],
    status: "unread",
    noteCode: "unread",
  };
  const kept = preserveLowerCourtRecord(saved, unread);
  assert.equal(kept.status, "pdf");
  assert.equal(kept.lowerCourt, saved.lowerCourt);
  assert.equal(kept.opinions[0].pdfUrl, saved.opinions[0].pdfUrl);
});

test("an empty parse does not wipe saved lower-court metadata", () => {
  const empty = {
    docket: "23-939",
    lowerCourt: null,
    caseNumbers: [],
    opinions: [],
    status: "none",
    noteCode: "none",
  };
  const kept = preserveLowerCourtRecord(saved, empty);
  assert.equal(kept.lowerCourt, saved.lowerCourt);
  assert.equal(kept.opinions.length, 1);
});

test("a refresh that drops most PDF links is refused", () => {
  const previous = {};
  const next = {};
  for (let index = 0; index < 20; index += 1) {
    previous[`d${index}`] = {
      docket: `d${index}`,
      lowerCourt: "Court",
      opinions: [{ pdfUrl: `https://www.govinfo.gov/${index}.pdf` }],
      status: "pdf",
    };
    next[`d${index}`] = {
      docket: `d${index}`,
      lowerCourt: null,
      opinions: [],
      status: "unread",
    };
  }
  const safety = lowerCourtRefreshSafe(previous, next);
  assert.equal(safety.ok, false);
  assert.match(safety.reason, /PDF links dropped/);
});
