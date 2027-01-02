import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { holdingDefects } from "./holding-quality.mjs";
import { countLowerCourtPdfs, countPopulatedLowerCourts } from "./preserve-lower-court.mjs";
import { counselInLineup, droppedLigatureTokens } from "./refresh-quality.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("saved holdings have no Page Proof headers, glued words, or missing-ligature typos", async () => {
  const cases = JSON.parse(await readFile(path.join(root, "src", "data", "cases.json"), "utf8"));
  const failures = [];
  for (const item of cases) {
    for (const field of ["holding", "holdingLead", "lineupSentence"]) {
      const defects = holdingDefects(item[field]);
      if (defects.length) failures.push(`${item.docket} ${field}: ${defects.join(", ")}`);
      if (droppedLigatureTokens(item[field]).length) {
        failures.push(`${item.docket} ${field}: dropped ligature`);
      }
    }
    if (counselInLineup(item.lineupSentence)) {
      failures.push(`${item.docket} lineupSentence: counsel text`);
    }
  }
  assert.deepEqual(failures, []);
});

test("saved lower-court data still has the official PDF links", async () => {
  const lower = JSON.parse(await readFile(path.join(root, "src", "data", "lower-courts.json"), "utf8"));
  assert.ok(countLowerCourtPdfs(lower) >= 250);
  assert.ok(countPopulatedLowerCourts(lower) >= 280);
});
