// Cases the Court has argued and not yet decided.
//
// The list comes from the Court's own argument-calendar PDFs, linked from
// https://www.supremecourt.gov/oral_arguments/calendarsandlists.aspx
// Those PDFs are U.S. government works. This file does not read Oyez,
// SCOTUSblog, or any other third-party calendar.

import { execFile } from "node:child_process";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const CALENDAR_INDEX = "https://www.supremecourt.gov/oral_arguments/calendarsandlists.aspx";

const USER_AGENT = "OctoberTermRefresh/0.1 (public record of Court argument calendars; educational)";

const MONTHS = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

const SMALL_WORDS = new Set(["of", "the", "and", "for", "a", "an"]);
const ACRONYMS = new Set([
  "llc", "llp", "lp", "pc", "wbi", "naacp", "fbi", "doj", "epa", "fcc", "sec",
  "irs", "dhs", "hhs", "fda", "atf", "cia", "nsa", "dod", "dot", "usa", "us",
]);

function pad(value) {
  return String(value).padStart(2, "0");
}

export function octoberTermOf(isoDate) {
  const [year, month] = String(isoDate).split("-").map(Number);
  if (!year || !month) return null;
  return month >= 10 ? year : year - 1;
}

export function daysBetween(startIso, endIso) {
  const [y1, m1, d1] = startIso.split("-").map(Number);
  const [y2, m2, d2] = endIso.split("-").map(Number);
  const ms = Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1);
  return Math.round(ms / 86400000);
}

export function normalizeDocket(docket) {
  return String(docket)
    .replace(/[–—]/g, "-")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/\)+$/g, "");
}

function decodeHtml(value) {
  return String(value)
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function monthNumber(name) {
  return MONTHS[String(name).toLowerCase()] ?? null;
}

export function sessionLabel(text) {
  const match = String(text).match(/Session Beginning\s+([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})/i);
  if (!match) return null;
  const month = match[1].slice(0, 1).toUpperCase() + match[1].slice(1).toLowerCase();
  return `Session beginning ${month} ${Number(match[2])}, ${match[3]}`;
}

function arguedIso(monthName, day, sessionIso) {
  const month = monthNumber(monthName);
  if (!month || !sessionIso) return null;
  const [sessionYear, sessionMonth] = sessionIso.split("-").map(Number);
  let year = sessionYear;
  if (month < sessionMonth && month <= 7) year += 1;
  return `${year}-${pad(month)}-${pad(Number(day))}`;
}

function sessionIso(text) {
  const match = String(text).match(/Session Beginning\s+([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})/i);
  if (!match) return null;
  const month = monthNumber(match[1]);
  if (!month) return null;
  return `${match[3]}-${pad(month)}-${pad(Number(match[2]))}`;
}

// The calendars print party names in capitals. Title case is only for reading.
// "v." stays lowercase unless it is an initial in a name such as "D. V. D."
export function displayCaseName(raw) {
  const tokens = String(raw).replace(/\s+/g, " ").trim().split(" ");
  return tokens.map((token, index) => {
    const lower = token.toLowerCase();
    const acronym = lower.replace(/[^a-z]/g, "");
    if (!lower.includes(".") && ACRONYMS.has(acronym)) {
      return lower.replace(acronym, acronym.toUpperCase());
    }
    if (lower === "v." || lower === "v" || lower === "vs.") {
      const previous = tokens[index - 1]?.toLowerCase() ?? "";
      return /^[a-z]\.$/.test(previous) ? "V." : "v.";
    }
    if (/^\(?[a-z]\.(?:[a-z]\.)*\)?$/.test(lower)) return lower.toUpperCase();
    const bare = lower.replace(/[^a-z]/g, "");
    if (index > 0 && SMALL_WORDS.has(bare) && SMALL_WORDS.has(lower)) return lower;
    let result = "";
    let capitalize = true;
    for (let i = 0; i < lower.length; i += 1) {
      const character = lower[i];
      if (capitalize && /[a-z]/.test(character)) {
        result += character.toUpperCase();
        capitalize = false;
        continue;
      }
      result += character;
      const afterApostrophe = (character === "'" || character === "’" || character === "-")
        && /^[a-z]{2}/.test(lower.slice(i + 1));
      capitalize = character === "(" || character === "[" || afterApostrophe;
    }
    return result;
  }).join(" ");
}

export function argumentCalendarLinks(html, term) {
  const startMatch = new RegExp(`id=['"]ArgCal${term}['"]`, "i").exec(html);
  if (!startMatch) return [];
  const start = startMatch.index;
  const rest = html.slice(start + 12);
  const next = rest.search(/id=['"]ArgCal\d+['"]/i);
  const block = next === -1 ? html.slice(start) : html.slice(start, start + 12 + next);
  const links = [];
  const re = /href=['"]([^'"]+\.pdf)['"][^>]*>([^<]+)/gi;
  let match = re.exec(block);
  while (match) {
    const href = match[1];
    const url = href.startsWith("http") ? href : new URL(href, CALENDAR_INDEX).href;
    links.push({ url, label: decodeHtml(match[2]) });
    match = re.exec(block);
  }
  return links;
}

export function parseArgumentCalendar(text, sittingOverride = null) {
  const sitting = sittingOverride || sessionLabel(text);
  const session = sessionIso(text);
  const cases = [];
  let currentDate = null;
  let current = null;

  function flush() {
    if (!current) return;
    const name = displayCaseName(current.parts.join(" "));
    if (current.docket && name && current.argued) {
      const row = {
        docket: current.docket,
        name,
        argued: current.argued,
        sitting,
      };
      if (current.note) row.note = current.note;
      cases.push(row);
    }
    current = null;
  }

  const lines = String(text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    if (/^(SUPREME COURT|OCTOBER TERM|For the Session|Court convenes|Amended\b|Revised\b)/i.test(line)) continue;
    if (/^\(\d+\)$/.test(line)) continue;
    if (/^LEGAL HOLIDAY$/i.test(line)) continue;

    const date = line.match(/^(?:Monday|Tuesday|Wednesday|Thursday|Friday),\s+([A-Za-z]+)\s+(\d{1,2})$/);
    if (date) {
      flush();
      currentDate = arguedIso(date[1], date[2], session);
      continue;
    }

    if (/^\(Consolidated\b/i.test(line)) {
      if (current) current.note = "Consolidated for argument";
      const previous = cases[cases.length - 1];
      if (previous && current && previous.argued === current.argued) previous.note = "Consolidated for argument";
      continue;
    }

    const docket = line.match(/^(\d{2}-\d+)\)?\s+(.+)$/);
    if (docket) {
      flush();
      current = {
        docket: docket[1],
        parts: [docket[2]],
        argued: currentDate,
        note: null,
      };
      continue;
    }

    if (current) current.parts.push(line);
  }
  flush();
  return cases;
}

export function selectPending({ argued, decided, asOf, term }) {
  const decidedByDocket = new Map();
  for (const item of decided) {
    if (term != null && item.term !== term) continue;
    const key = normalizeDocket(item.docket);
    if (!decidedByDocket.has(key)) decidedByDocket.set(key, item);
  }

  const pending = [];
  const upcoming = [];
  const alreadyDecided = [];
  for (const item of argued) {
    const match = decidedByDocket.get(normalizeDocket(item.docket));
    if (match) {
      alreadyDecided.push({
        docket: item.docket,
        name: item.name,
        argued: item.argued,
        sitting: item.sitting,
        caseId: match.id,
        decided: match.decided,
        ...(item.note ? { note: item.note } : {}),
      });
      continue;
    }
    if (item.argued > asOf) {
      upcoming.push({
        docket: item.docket,
        name: item.name,
        argued: item.argued,
        sitting: item.sitting,
        ...(item.note ? { note: item.note } : {}),
      });
      continue;
    }
    pending.push({
      docket: item.docket,
      name: item.name,
      argued: item.argued,
      sitting: item.sitting,
      daysPending: daysBetween(item.argued, asOf),
      ...(item.note ? { note: item.note } : {}),
    });
  }

  pending.sort((a, b) => b.daysPending - a.daysPending || a.name.localeCompare(b.name));
  upcoming.sort((a, b) => a.argued.localeCompare(b.argued) || a.name.localeCompare(b.name));
  alreadyDecided.sort((a, b) => String(b.decided).localeCompare(String(a.decided)) || a.name.localeCompare(b.name));
  return { pending, upcoming, decided: alreadyDecided };
}

async function fetchBuffer(url) {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function pdfText(file) {
  const { stdout } = await execFileAsync("pdftotext", ["-raw", file, "-"], {
    maxBuffer: 8 * 1024 * 1024,
  });
  return stdout;
}

export async function refreshPending({ cases, asOf, root }) {
  const term = octoberTermOf(asOf);
  const html = (await fetchBuffer(CALENDAR_INDEX)).toString("utf8");
  const links = argumentCalendarLinks(html, term);
  if (links.length === 0) {
    throw new Error(`No argument calendars found for October Term ${term}`);
  }

  const cacheDir = path.join(root, "data", "cache", "calendars");
  await mkdir(cacheDir, { recursive: true });
  const argued = [];
  for (const link of links) {
    const file = path.join(cacheDir, path.basename(new URL(link.url).pathname));
    const bytes = await fetchBuffer(link.url);
    await writeFile(file, bytes);
    const text = await pdfText(file);
    const sitting = sessionLabel(text) || sessionLabel(link.label);
    for (const row of parseArgumentCalendar(text, sitting)) {
      argued.push({ ...row, term });
    }
  }

  const selected = selectPending({
    argued,
    decided: cases,
    asOf,
    term,
  });
  const payload = {
    retrieved: asOf,
    term,
    source: CALENDAR_INDEX,
    calendars: links.map((link) => link.url),
    ...selected,
  };

  const outFile = path.join(root, "src", "data", "pending.json");
  const tmp = `${outFile}.tmp`;
  await writeFile(tmp, `${JSON.stringify(payload, null, 2)}\n`);
  await rename(tmp, outFile);
  return payload;
}
