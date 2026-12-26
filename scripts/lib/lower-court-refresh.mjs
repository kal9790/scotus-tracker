// Read Supreme Court dockets and attach official lower-court PDFs.
//
// Cached HTML, PDFs, and per-docket results live under data/cache/lower-courts/,
// which is not committed. The site reads src/data/lower-courts.json.

import { execFile } from "node:child_process";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import {
  USER_AGENT,
  buildLowerCourtRecord,
  cadcMonthUrl,
  classifyCourt,
  docketPageCandidates,
  packageCandidates,
  parseDocketPage,
  publicationStatus,
  selectCadcOpinions,
  summarizeLowerCourts,
  verifyCadcPdf,
  verifyGovinfoPackage,
} from "./lower-court.mjs";
import { lowerCourtRefreshSafe, preserveLowerCourtRecord } from "./preserve-lower-court.mjs";

const execFileAsync = promisify(execFile);

const CACHE_VERSION = 1;
const SCOTUS_GAP_MS = 400;
const GOVINFO_GAP_MS = 250;
const CADC_GAP_MS = 300;

function pacer(gap) {
  let last = 0;
  return async function pause() {
    const wait = Math.max(0, last + gap - Date.now());
    last = Date.now() + wait;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  };
}

function cacheKey(docket) {
  return String(docket).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "docket";
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

function earliestTerm(docket, cases, pendingTerm) {
  const terms = cases.filter((item) => item.docket === docket).map((item) => item.term).filter(Boolean);
  if (terms.length > 0) return Math.min(...terms);
  return pendingTerm ?? null;
}

async function fetchText(url, pause) {
  await pause();
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/pdf,application/xml" },
        redirect: "follow",
      });
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`${response.status} for ${url}`);
        await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
    }
  }
  throw lastError;
}

async function publicationOfFile(file) {
  async function page(flag) {
    const { stdout } = await execFileAsync("pdftotext", ["-f", "1", "-l", "1", flag, file, "-"], {
      maxBuffer: 4 * 1024 * 1024,
    });
    return stdout;
  }
  try {
    const laidOut = publicationStatus(await page("-layout"));
    if (laidOut.publication) return laidOut;
    return publicationStatus(await page("-raw"));
  } catch {
    return { publication: null, publicationTerm: null };
  }
}

function opinionFromVerified(caseNumbers, verified, publication) {
  return {
    caseNumbers,
    packageId: verified.packageId ?? null,
    pdfUrl: verified.pdfUrl,
    modsUrl: verified.modsUrl ?? null,
    source: verified.source,
    publication: publication.publication,
    publicationTerm: publication.publicationTerm,
  };
}

export async function refreshLowerCourts({ root, cases, pending = null, refresh = false, onProgress = null } = {}) {
  const outFile = path.join(root, "src", "data", "lower-courts.json");
  const cacheDir = path.join(root, "data", "cache", "lower-courts");
  const retrieved = new Date().toISOString().slice(0, 10);
  const apiKey = process.env.GOVINFO_API_KEY || "";
  const pauseScotus = pacer(SCOTUS_GAP_MS);
  const pauseGovinfo = pacer(GOVINFO_GAP_MS);
  const pauseCadc = pacer(CADC_GAP_MS);

  let pendingFile = pending;
  if (!pendingFile) {
    pendingFile = await readJson(path.join(root, "src", "data", "pending.json"));
  }
  const pendingItems = [
    ...(pendingFile?.pending ?? []),
    ...(pendingFile?.upcoming ?? []),
    ...(pendingFile?.decided ?? []),
  ];
  const jobs = new Map();
  for (const item of cases) {
    if (!jobs.has(item.docket)) jobs.set(item.docket, { docket: item.docket, term: item.term });
  }
  for (const item of pendingItems) {
    if (!jobs.has(item.docket)) jobs.set(item.docket, { docket: item.docket, term: pendingFile?.term ?? null });
  }
  for (const [docket, job] of jobs) {
    job.term = earliestTerm(docket, cases, job.term);
  }

  const previous = (await readJson(outFile)) ?? {};
  const records = {};
  const list = [...jobs.values()];
  let index = 0;
  for (const job of list) {
    index += 1;
    const key = cacheKey(job.docket);
    const recordFile = path.join(cacheDir, "records", `${key}.json`);
    if (!refresh) {
      const cached = await readJson(recordFile);
      if (cached?.version === CACHE_VERSION && cached.record?.docket === job.docket) {
        records[job.docket] = cached.record;
        if (onProgress) onProgress({ index, total: list.length, docket: job.docket, status: cached.record.status, cached: true });
        continue;
      }
    }
    let record;
    try {
      record = await buildOne({
        job,
        cacheDir,
        retrieved,
        apiKey,
        pauseScotus,
        pauseGovinfo,
        pauseCadc,
        refresh,
      });
    } catch (error) {
      record = buildLowerCourtRecord({
        docket: job.docket,
        readError: error.message,
        retrieved,
      });
    }
    record = preserveLowerCourtRecord(previous[job.docket], record);
    records[job.docket] = record;
    if (record.status !== "unread") {
      await writeJson(recordFile, { version: CACHE_VERSION, record });
    }
    if (onProgress) onProgress({ index, total: list.length, docket: job.docket, status: record.status, pdfs: record.opinions?.length ?? 0 });
  }

  for (const [docket, record] of Object.entries(previous)) {
    if (!records[docket] && record?.docket) records[docket] = record;
  }

  const ordered = Object.fromEntries(Object.entries(records).sort(([a], [b]) => a.localeCompare(b)));
  const safety = lowerCourtRefreshSafe(previous, ordered);
  if (!safety.ok) {
    console.error(`Lower-court refresh refused to write (${safety.reason}). The previous lower-court file was left in place.`);
    const decided = summarizeLowerCourts(previous, cases);
    const argued = summarizeLowerCourts(previous, pendingFile?.pending ?? []);
    return { retrieved, api: Boolean(apiKey), decided, argued, records: previous, refused: true };
  }
  const tmp = `${outFile}.tmp`;
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(tmp, `${JSON.stringify(ordered, null, 2)}\n`);
  await rename(tmp, outFile);

  const decided = summarizeLowerCourts(ordered, cases);
  const argued = summarizeLowerCourts(ordered, pendingFile?.pending ?? []);
  return { retrieved, api: Boolean(apiKey), decided, argued, records: ordered };
}

async function loadDocket(job, cacheDir, pauseScotus) {
  const key = cacheKey(job.docket);
  const htmlFile = path.join(cacheDir, "dockets", `${key}.html`);
  const urlFile = `${htmlFile}.url`;
  try {
    const html = await readFile(htmlFile, "utf8");
    if (/id=["']docketinfo["']/i.test(html)) {
      let url = null;
      try {
        url = (await readFile(urlFile, "utf8")).trim() || null;
      } catch {
        url = null;
      }
      return { html, url };
    }
  } catch {
    // Not cached yet.
  }
  const candidates = docketPageCandidates(job.docket, job.term);
  for (const url of candidates) {
    const response = await fetchText(url, pauseScotus);
    if (!response.ok) continue;
    const html = await response.text();
    if (!/id=["']docketinfo["']/i.test(html)) continue;
    await mkdir(path.dirname(htmlFile), { recursive: true });
    await writeFile(htmlFile, html);
    await writeFile(urlFile, url);
    return { html, url };
  }
  return { html: null, url: null };
}

async function cachedVerification(file, refresh) {
  if (refresh) return null;
  return readJson(file);
}

async function govinfoOpinions({ court, caseNumbers, cacheDir, apiKey, pauseGovinfo, refresh }) {
  const opinions = [];
  const covered = new Set();
  for (const candidate of packageCandidates(court, caseNumbers)) {
    const verifiedFile = path.join(cacheDir, "verified", `${candidate.packageId}.json`);
    let saved = await cachedVerification(verifiedFile, refresh);
    if (!saved) {
      await pauseGovinfo();
      const verified = await verifyGovinfoPackage(candidate.packageId, { apiKey });
      let publication = { publication: null, publicationTerm: null };
      if (verified.ok) {
        const pdfFile = path.join(cacheDir, "pdfs", `${candidate.packageId}.pdf`);
        await mkdir(path.dirname(pdfFile), { recursive: true });
        await writeFile(pdfFile, verified.bytes);
        publication = await publicationOfFile(pdfFile);
      }
      saved = {
        ok: verified.ok,
        packageId: candidate.packageId,
        pdfUrl: verified.ok ? verified.pdfUrl : null,
        modsUrl: verified.ok ? verified.modsUrl : null,
        source: "govinfo",
        publication: publication.publication,
        publicationTerm: publication.publicationTerm,
      };
      await writeJson(verifiedFile, saved);
    }
    if (!saved.ok || !saved.pdfUrl) continue;
    covered.add(candidate.caseNumber);
    const existing = opinions.find((item) => item.packageId === saved.packageId);
    if (existing) {
      if (!existing.caseNumbers.includes(candidate.caseNumber)) existing.caseNumbers.push(candidate.caseNumber);
    } else {
      opinions.push(opinionFromVerified([candidate.caseNumber], saved, saved));
    }
  }
  const unresolvedNumbers = caseNumbers.filter((number) => !covered.has(number));
  return { opinions, unresolvedNumbers };
}

async function cadcOpinions({ caseNumbers, decisionDate, cacheDir, pauseCadc, refresh }) {
  const monthUrl = cadcMonthUrl(decisionDate);
  if (!monthUrl) return { opinions: [], unresolvedNumbers: caseNumbers };
  const monthKey = monthUrl.split("/bydate/")[1].replace("/", "-");
  const htmlFile = path.join(cacheDir, "cadc", `${monthKey}.html`);
  let html = null;
  try {
    html = await readFile(htmlFile, "utf8");
  } catch {
    html = null;
  }
  if (!html) {
    const response = await fetchText(monthUrl, pauseCadc);
    if (!response.ok) return { opinions: [], unresolvedNumbers: caseNumbers };
    html = await response.text();
    await mkdir(path.dirname(htmlFile), { recursive: true });
    await writeFile(htmlFile, html);
  }
  const selected = selectCadcOpinions(html, caseNumbers);
  const opinions = [];
  const covered = new Set();
  for (const item of selected) {
    const safeName = path.basename(new URL(item.pdfUrl).pathname).replace(/[^a-zA-Z0-9._-]/g, "_");
    const verifiedFile = path.join(cacheDir, "verified", `cadc-${safeName}.json`);
    let saved = await cachedVerification(verifiedFile, refresh);
    if (!saved) {
      await pauseCadc();
      const verified = await verifyCadcPdf(item.pdfUrl);
      let publication = { publication: null, publicationTerm: null };
      if (verified.ok) {
        const pdfFile = path.join(cacheDir, "cadc-pdfs", safeName);
        await mkdir(path.dirname(pdfFile), { recursive: true });
        await writeFile(pdfFile, verified.bytes);
        publication = await publicationOfFile(pdfFile);
      }
      saved = {
        ok: verified.ok,
        pdfUrl: verified.ok ? verified.pdfUrl : null,
        source: "cadc",
        packageId: null,
        modsUrl: null,
        publication: publication.publication,
        publicationTerm: publication.publicationTerm,
      };
      await writeJson(verifiedFile, saved);
    }
    if (!saved.ok || !saved.pdfUrl) continue;
    for (const number of item.caseNumbers) covered.add(number);
    opinions.push(opinionFromVerified(item.caseNumbers, saved, saved));
  }
  return {
    opinions,
    unresolvedNumbers: caseNumbers.filter((number) => !covered.has(number)),
  };
}

async function buildOne({ job, cacheDir, retrieved, apiKey, pauseScotus, pauseGovinfo, pauseCadc, refresh }) {
  const loaded = await loadDocket(job, cacheDir, pauseScotus);
  if (!loaded.html) {
    return buildLowerCourtRecord({ docket: job.docket, readError: "The public docket page was not found.", retrieved });
  }
  const parsed = parseDocketPage(loaded.html);
  const court = classifyCourt(parsed.lowerCourt);
  let opinions = [];
  let unresolvedNumbers = [];
  if (parsed.lowerCourt && court.govinfo) {
    const found = await govinfoOpinions({
      court,
      caseNumbers: parsed.caseNumbers,
      cacheDir,
      apiKey,
      pauseGovinfo,
      refresh,
    });
    opinions = found.opinions;
    unresolvedNumbers = found.unresolvedNumbers;
  } else if (parsed.lowerCourt && court.kind === "dc-circuit") {
    const found = await cadcOpinions({
      caseNumbers: parsed.caseNumbers,
      decisionDate: parsed.decisionDate,
      cacheDir,
      pauseCadc,
      refresh,
    });
    opinions = found.opinions;
    unresolvedNumbers = found.unresolvedNumbers;
  }
  return buildLowerCourtRecord({
    docket: job.docket,
    docketPageUrl: loaded.url,
    parsed,
    opinions,
    unresolvedNumbers,
    retrieved,
  });
}

export function formatReport(report, cases, pending) {
  const lines = [];
  lines.push(`Lower-court refresh ${report.retrieved}. GovInfo API key ${report.api ? "was set" : "was not set"}.`);
  lines.push(formatBucket("Decided", report.decided));
  lines.push(formatBucket("Pending argued", report.argued));
  const names = new Map();
  for (const item of cases) names.set(item.docket, item.name);
  for (const item of [...(pending?.pending ?? []), ...(pending?.upcoming ?? []), ...(pending?.decided ?? [])]) {
    if (!names.has(item.docket)) names.set(item.docket, item.name);
  }
  const misses = Object.values(report.records)
    .filter((record) => record.status === "unavailable" || record.status === "unread")
    .map((record) => `${record.docket}  ${names.get(record.docket) || ""}  ${record.courtKind || "unread"}  ${record.noteCode}`);
  lines.push(`Remaining misses (${misses.length}):`);
  lines.push(...misses);
  return lines.join("\n");
}

function formatBucket(label, bucket) {
  return [
    `${label}: ${bucket.total} cases.`,
    `${bucket.pdf} with a verified official PDF.`,
    `${bucket.state} state courts.`,
    `${bucket.local} local D.C. courts.`,
    `${bucket.dcCircuit} D.C. Circuit (${bucket.dcCircuitPdf} with a verified PDF).`,
    `${bucket.unavailable} federal misses without a PDF.`,
    `${bucket.none} with no lower court listed.`,
    `${bucket.unread} docket pages unread.`,
    `${bucket.missing} not in the lower-court file.`,
  ].join(" ");
}
