// Fail a refresh that wiped saved lower-court data or degraded holdings.
// Used by CI and by the refresh-opinions workflow after npm run refresh.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { holdingDefects } from "./lib/holding-quality.mjs";
import { lowerCourtRefreshSafe } from "./lib/preserve-lower-court.mjs";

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

const failures = [];

for (const item of cases) {
  for (const field of ["holding", "holdingLead", "lineupSentence"]) {
    const defects = holdingDefects(item[field]);
    if (defects.length) {
      failures.push(`${item.docket} ${field}: ${defects.join(", ")}`);
    }
  }
}

if (previousLower) {
  const safety = lowerCourtRefreshSafe(previousLower, lower);
  if (!safety.ok) failures.push(safety.reason);
}

if (failures.length) {
  console.error("Refresh validation failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Refresh validation passed for ${cases.length} opinions and ${Object.keys(lower).length} lower-court records.`);
