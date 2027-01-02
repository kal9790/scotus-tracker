// Fail a refresh that wiped saved lower-court data or degraded holdings.
// Used by CI and by the refresh-opinions workflow after npm run refresh.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { holdingDefects } from "./lib/holding-quality.mjs";
import { lowerCourtRefreshSafe } from "./lib/preserve-lower-court.mjs";
import {
  compareRefreshToBaseline,
  counselInLineup,
  extractionDefects,
} from "./lib/refresh-quality.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

async function readJsonIfPresent(file) {
  try {
    return await readJson(file);
  } catch {
    return null;
  }
}

function baselinePath(name) {
  return process.env[`BASELINE_${name}`] || null;
}

const cases = await readJson(path.join(root, "src", "data", "cases.json"));
const lower = await readJson(path.join(root, "src", "data", "lower-courts.json"));
const previousLower = baselinePath("LOWER_COURTS")
  ? await readJsonIfPresent(baselinePath("LOWER_COURTS"))
  : null;
const previousCases = baselinePath("CASES")
  ? await readJsonIfPresent(baselinePath("CASES"))
  : await readJsonIfPresent(path.join(root, "src", "data", "cases.json"));

const failures = [];

for (const item of cases) {
  for (const field of ["holding", "holdingLead", "lineupSentence"]) {
    const defects = holdingDefects(item[field]);
    if (defects.length) {
      failures.push(`${item.docket} ${field}: ${defects.join(", ")}`);
    }
  }
  if (counselInLineup(item.lineupSentence)) {
    failures.push(`${item.docket} lineupSentence: counsel text`);
  }
  const fresh = extractionDefects(item);
  for (const defect of fresh) {
    if (defect.includes("page-proof-token") || defect.includes("dropped-ligature") || defect.includes("counsel")) {
      failures.push(`${item.docket} ${defect}`);
    }
  }
}

if (baselinePath("CASES") && previousCases) {
  failures.push(...compareRefreshToBaseline(previousCases, cases));
}

if (previousLower) {
  const safety = lowerCourtRefreshSafe(previousLower, lower);
  if (!safety.ok) failures.push(safety.reason);
}

if (failures.length) {
  console.error("Refresh validation failed:");
  for (const failure of [...new Set(failures)]) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Refresh validation passed for ${cases.length} opinions and ${Object.keys(lower).length} lower-court records.`);
