// Refresh src/data/lower-courts.json from dockets already in cases.json and pending.json.
//
//   node scripts/refresh-lower-courts.mjs
//   node scripts/refresh-lower-courts.mjs --refresh
//
// --refresh ignores saved per-docket results and asks the official sites again.
// PDF and docket HTML caches are still reused. No API key is required.
// If GOVINFO_API_KEY is set, package checks go to api.govinfo.gov first.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { formatReport, refreshLowerCourts } from "./lib/lower-court-refresh.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const refresh = process.argv.includes("--refresh");

const cases = JSON.parse(await readFile(path.join(root, "src", "data", "cases.json"), "utf8"));
const pending = JSON.parse(await readFile(path.join(root, "src", "data", "pending.json"), "utf8"));

if (process.env.GOVINFO_API_KEY) {
  console.log("GOVINFO_API_KEY is set. Package checks use api.govinfo.gov, then the public package URL.");
} else {
  console.log("No GOVINFO_API_KEY. Package checks use public govinfo.gov PDF and MODS addresses.");
}

const report = await refreshLowerCourts({
  root,
  cases,
  pending,
  refresh,
  onProgress(event) {
    const pdfs = event.pdfs ?? "";
    const cached = event.cached ? " cached" : "";
    console.log(`${event.index}/${event.total} ${event.docket} ${event.status}${pdfs === "" ? "" : ` ${pdfs} pdf`}${cached}`);
  },
});

console.log(formatReport(report, cases, pending));
