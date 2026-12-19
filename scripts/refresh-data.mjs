// Rebuild src/data/cases.json from the Supreme Court's slip-opinion lists.
//
// What it downloads:
//   1. The opinion index for each October Term (a page on supremecourt.gov).
//   2. Each opinion PDF linked from that page.
//   3. The current term's argument-calendar PDFs, for cases argued and not yet decided.
//
// What it saves:
//   Case name, docket, date, citation, and the PDF link, copied from the
//   Court's list. When the syllabus prints a vote lineup, that lineup too.
//   When the syllabus or the order states a disposition, that result too.
//
// What it refuses to do:
//   It does not call Oyez, Justia, CourtListener, or the Supreme Court
//   Database. See DATA_LICENSES.md for why.
//
// Usage:
//   npm run refresh
//
// Needs the `pdftotext` program (from Poppler):
//   Debian/Ubuntu:  sudo apt install poppler-utils
//   macOS:          brew install poppler

import { execFile } from "node:child_process";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { listAuthorLastName } from "../src/lib/justices.mjs";
import { extractDisposition } from "./lib/disposition.mjs";
import { indexPdfTerm, indexTermYear, parseIndex } from "./lib/opinion-index.mjs";
import { ensureVoteDispositions } from "./lib/vote-disposition.mjs";
import { extractHolding, parseLineup } from "./lib/parse-lineup.mjs";
import { mergeRefreshedOpinion, readFailureWarning } from "./lib/preserve-lineup.mjs";
import { formatReport, refreshLowerCourts } from "./lib/lower-court-refresh.mjs";
import { refreshPending } from "./lib/pending.mjs";

const execFileAsync = promisify(execFile);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cacheDir = path.join(root, "data", "cache", "pdfs");
const outCases = path.join(root, "src", "data", "cases.json");
const outMeta = path.join(root, "src", "data", "meta.json");

// Add a new term here when the Court posts that term's slip opinions.
// The number is the October Term, not the calendar year the term ends.
const TERMS = [2022, 2023, 2024, 2025, 2026];

const COURT = "https://www.supremecourt.gov";
const USER_AGENT = "OctoberTermRefresh/0.1 (public record of Court opinions; educational)";
const WORKERS = 4;

function kindOf(docket, authorCode) {
  if (authorCode === "D") return "decree";
  if (/orig/i.test(docket)) return "original";
  if (/\d+\s*A\d+/i.test(docket)) return "application";
  return "merits";
}

function slugDocket(docket) {
  return docket.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function fetchText(url) {
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      // The Court's CDN sometimes serves another term's slip-opinion table.
      // A cache-busting query keeps this run from reusing that stale page.
      const bust = `${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}-${attempt}`;
      const response = await fetch(bust, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html",
          "Cache-Control": "no-cache",
        },
      });
      if (!response.ok) throw new Error(`${response.status} for ${url}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

async function downloadPdf(url, file) {
  try {
    const existing = await readFile(file);
    if (existing.length > 1000 && existing.subarray(0, 5).toString() === "%PDF-") return file;
  } catch {
    // Not cached yet.
  }
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
      if (!response.ok) throw new Error(`${response.status} for ${url}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 1000 || bytes.subarray(0, 5).toString() !== "%PDF-") {
        throw new Error(`Not a PDF (${bytes.length} bytes) for ${url}`);
      }
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, bytes);
      return file;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

async function pdfText(file) {
  const { stdout } = await execFileAsync("pdftotext", ["-raw", file, "-"], {
    maxBuffer: 20 * 1024 * 1024,
  });
  return stdout;
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

function docketKey(docket) {
  return docket.toLowerCase().replace(/\s+/g, "");
}

function boundVolumeCount(items) {
  return items.filter((item) => /\/\d{3}us\d/i.test(item.pdfUrl ?? "")).length;
}

function readFailureDetail(error) {
  const parts = [error?.message || String(error)];
  const cause = error?.cause;
  if (cause?.code) parts.push(cause.code);
  else if (cause?.message && cause.message !== error.message) parts.push(cause.message);
  if (error?.stderr) {
    const stderr = String(error.stderr).trim().split("\n")[0];
    if (stderr) parts.push(stderr);
  }
  return parts.filter(Boolean).join(": ");
}

function priorOpinions(previous) {
  const byKey = new Map();
  for (const item of previous) {
    const key = `${item.term}:${docketKey(item.docket)}`;
    const list = byKey.get(key) ?? [];
    list.push(item);
    byKey.set(key, list);
  }
  return byKey;
}

function priorOpinion(byKey, row) {
  const matches = byKey.get(`${row.term}:${docketKey(row.docket)}`) ?? [];
  if (matches.length === 1) return matches[0];
  return matches.find((item) => item.decided === row.decided) ?? null;
}

async function main() {
  try {
    await execFileAsync("pdftotext", ["-v"]);
  } catch (error) {
    const message = String(error.stderr || error.message || error);
    if (message.includes("not found") || error.code === "ENOENT") {
      console.error("pdftotext is not installed. Install Poppler, then run this again.");
      console.error("  Debian/Ubuntu: sudo apt install poppler-utils");
      console.error("  macOS: brew install poppler");
      process.exit(1);
    }
  }

  let previous = [];
  try {
    previous = JSON.parse(await readFile(outCases, "utf8"));
  } catch {
    previous = [];
  }

  const indexed = [];
  const refreshedTerms = new Set();
  for (const term of TERMS) {
    const url = `${COURT}/opinions/slipopinion/${String(term).slice(-2)}`;
    process.stdout.write(`Index for October Term ${term}... `);
    try {
      let html = "";
      let rows = [];
      let pageTerm = null;
      let pdfTerm = null;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        html = await fetchText(url);
        pageTerm = indexTermYear(html);
        rows = parseIndex(html, term);
        pdfTerm = indexPdfTerm(rows);
        const titleOk = pageTerm === null || pageTerm === term;
        const pdfOk = pdfTerm === null || pdfTerm === term;
        const previousTerm = previous.filter((item) => item.term === term);
        // Bound volumes replace slip opinions. A CDN copy that rewinds
        // dozens of those links is a stale page, not a new Court list.
        const staleRewind = previousTerm.length > 0
          && boundVolumeCount(rows) + 5 < boundVolumeCount(previousTerm);
        if (titleOk && pdfOk && rows.length > 0 && !staleRewind) break;
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
      }
      if (pageTerm !== null && pageTerm !== term) {
        console.log(`kept the previous file (the page is titled for October Term ${pageTerm})`);
        continue;
      }
      if (pdfTerm !== null && pdfTerm !== term) {
        console.log(`kept the previous file (the opinion PDFs are from October Term ${pdfTerm})`);
        continue;
      }
      const previousTerm = previous.filter((item) => item.term === term);
      if (previousTerm.length > 0 && boundVolumeCount(rows) + 5 < boundVolumeCount(previousTerm)) {
        console.log("kept the previous file (the list rewound bound-volume PDFs to slip opinions)");
        continue;
      }
      console.log(`${rows.length} opinions`);
      indexed.push(...rows);
      refreshedTerms.add(term);
    } catch (error) {
      console.log(`kept the previous file (${error.message})`);
    }
  }

  if (indexed.length === 0) {
    console.error("No opinions were read. The existing data file was left unchanged.");
    process.exit(1);
  }

  console.log(`Reading ${indexed.length} PDFs (${WORKERS} at a time). Cached files are reused.`);
  const saved = priorOpinions(previous);
  const preserved = [];
  const failedReads = [];
  let done = 0;
  const cases = await mapPool(indexed, WORKERS, async (row) => {
    const idBase = `ot${row.term}-${slugDocket(row.docket)}`;
    const pdfName = path.basename(new URL(row.pdfUrl).pathname);
    const cacheFile = path.join(cacheDir, String(row.term), pdfName);
    let parsed = null;
    let readError = null;
    try {
      await downloadPdf(row.pdfUrl, cacheFile);
      const text = await pdfText(cacheFile);
      const slipAuthorLastName = listAuthorLastName(row.listAuthorCode);
      parsed = parseLineup(text, { slipAuthorLastName, docket: row.docket });
      parsed.holding = extractHolding(text);
      parsed.disposition = extractDisposition(text);
    } catch (error) {
      readError = readFailureDetail(error);
    }
    done += 1;
    if (done % 25 === 0 || done === indexed.length) {
      console.log(`  ${done} / ${indexed.length}`);
    }
    const refreshed = {
      id: idBase,
      term: row.term,
      docket: row.docket,
      name: row.name,
      decided: row.decided,
      citation: row.citation,
      kind: kindOf(row.docket, row.listAuthorCode),
      pdfUrl: row.pdfUrl,
      listUrl: row.listUrl,
      listAuthorCode: row.listAuthorCode,
      listAuthorLastName: listAuthorLastName(row.listAuthorCode),
      voteStatus: readError ? "unread" : parsed.voteStatus,
      note: readError
        ? "The opinion PDF could not be read on this run, so no votes were filled in."
        : parsed.note,
      lineupSentence: parsed?.lineupSentence ?? null,
      holding: parsed?.holding?.holding ?? null,
      holdingLead: parsed?.holding?.holdingLead ?? null,
      disposition: parsed?.disposition?.disposition ?? null,
      split: parsed?.split ?? null,
      unanimous: parsed?.unanimous ?? null,
      recusalCount: parsed?.recusalCount ?? 0,
      justices: parsed?.justices ?? null,
      judgmentSplit: parsed?.judgmentSplit ?? null,
    };
    const prior = priorOpinion(saved, row);
    const merged = mergeRefreshedOpinion(prior, refreshed, {
      nonOpinionDecree: parsed?.disposition?.disposition === "Decree entered",
    });
    if (merged.preserved && merged.reason !== "unread") {
      preserved.push({ docket: refreshed.docket, name: refreshed.name, reason: merged.reason });
    }
    if (readError) {
      const keptStatus = merged.reason === "unread"
        ? merged.opinion.voteStatus
        : prior?.voteStatus === "unread"
          ? "unread"
          : null;
      failedReads.push({
        docket: refreshed.docket,
        name: refreshed.name,
        detail: readError,
        keptStatus,
      });
    }
    return ensureVoteDispositions(merged.opinion);
  });

  for (const item of failedReads) {
    console.warn(readFailureWarning(item));
  }

  for (const item of preserved) {
    const why = item.reason === "decree"
      ? "the linked PDF is a decree, not the opinion, so the opinion PDF stays"
      : item.reason === "syllabus"
        ? "the linked PDF has no syllabus holding, so the saved holding stays"
        : "the linked PDF did not yield a confirmed lineup, so the saved lineup stays";
    const kept = item.reason === "syllabus" ? "syllabus text" : "confirmed lineup";
    console.log(`Kept the ${kept} for ${item.docket} ${item.name}; ${why}.`);
  }

  const seen = new Map();
  for (const item of cases) {
    const key = `${item.term}:${docketKey(item.docket)}`;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count > 0) item.id = `${item.id}-${count + 1}`;
  }

  const carried = previous.filter((item) => !refreshedTerms.has(item.term));
  if (carried.length > 0) {
    console.log(`Kept ${carried.length} opinions from terms that could not be refreshed.`);
    cases.push(...carried);
  }

  for (let index = 0; index < cases.length; index += 1) {
    cases[index] = ensureVoteDispositions(cases[index]);
  }

  cases.sort((a, b) => b.decided.localeCompare(a.decided) || a.name.localeCompare(b.name));

  const counts = {
    opinions: cases.length,
    complete: cases.filter((item) => item.voteStatus === "complete").length,
    completeMerits: cases.filter((item) => item.kind === "merits" && item.voteStatus === "complete").length,
    unsigned: cases.filter((item) => item.voteStatus === "unsigned").length,
    unconfirmed: cases.filter((item) => item.voteStatus === "unconfirmed").length,
    unread: cases.filter((item) => item.voteStatus === "unread").length,
  };

  const meta = {
    retrieved: new Date().toISOString().slice(0, 10),
    terms: TERMS,
    source: `${COURT}/opinions/slipopinion/`,
    counts,
  };

  await mkdir(path.dirname(outCases), { recursive: true });
  const casesTmp = `${outCases}.tmp`;
  const metaTmp = `${outMeta}.tmp`;
  await writeFile(casesTmp, `${JSON.stringify(cases, null, 2)}\n`);
  await writeFile(metaTmp, `${JSON.stringify(meta, null, 2)}\n`);
  await rename(casesTmp, outCases);
  await rename(metaTmp, outMeta);

  console.log("Wrote src/data/cases.json");
  console.log(JSON.stringify(counts, null, 2));

  let pending = null;
  try {
    pending = await refreshPending({ cases, asOf: meta.retrieved, root });
    console.log(
      `Pending cases for October Term ${pending.term}: ${pending.pending.length} argued, ${pending.upcoming.length} not yet argued, ${pending.decided.length} already decided.`,
    );
  } catch (error) {
    console.error(`Argument calendars were not updated (${error.message}). The previous pending file was left in place.`);
  }

  try {
    const lower = await refreshLowerCourts({ root, cases, pending });
    console.log(formatReport(lower, cases, pending));
  } catch (error) {
    console.error(`Lower-court records were not updated (${error.message}). The previous lower-court file was left in place.`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
