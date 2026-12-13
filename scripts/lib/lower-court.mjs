// Lower-court records for October Term.
//
// Sources, and only these sources:
//   - Supreme Court public docket pages on supremecourt.gov
//   - GovInfo USCOURTS packages (api.govinfo.gov when GOVINFO_API_KEY is set,
//     otherwise the public govinfo.gov package, PDF, and MODS addresses)
//   - The D.C. Circuit's own opinion pages on media.cadc.uscourts.gov
//
// A PDF address is returned only after the response is a real PDF.
// An API key is read from the environment and is never written into a result.

export const USER_AGENT = "OctoberTermRefresh/0.1 (public record of Court opinions; educational)";
export const COURT_ORIGIN = "https://www.supremecourt.gov";
export const GOVINFO_ORIGIN = "https://www.govinfo.gov";
export const GOVINFO_API_ORIGIN = "https://api.govinfo.gov";
export const CADC_ORIGIN = "https://media.cadc.uscourts.gov";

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

const CIRCUITS = [
  ["First Circuit", "ca1"],
  ["Second Circuit", "ca2"],
  ["Third Circuit", "ca3"],
  ["Fourth Circuit", "ca4"],
  ["Fifth Circuit", "ca5"],
  ["Sixth Circuit", "ca6"],
  ["Seventh Circuit", "ca7"],
  ["Eighth Circuit", "ca8"],
  ["Ninth Circuit", "ca9"],
  ["Tenth Circuit", "ca10"],
  ["Eleventh Circuit", "ca11"],
];

const APPELLATE_CODES = new Set([...CIRCUITS.map(([, code]) => code), "ca13"]);

const DIRECTION = {
  northern: "n",
  southern: "s",
  eastern: "e",
  western: "w",
  middle: "m",
  central: "c",
};

const STATE_CODES = {
  alabama: "al",
  alaska: "ak",
  arizona: "az",
  arkansas: "ar",
  california: "ca",
  colorado: "co",
  connecticut: "ct",
  columbia: "dc",
  delaware: "de",
  "district of columbia": "dc",
  florida: "fl",
  georgia: "ga",
  guam: "gu",
  hawaii: "hi",
  idaho: "id",
  illinois: "il",
  indiana: "in",
  iowa: "ia",
  kansas: "ks",
  kentucky: "ky",
  louisiana: "la",
  maine: "me",
  maryland: "md",
  massachusetts: "ma",
  michigan: "mi",
  minnesota: "mn",
  mississippi: "ms",
  missouri: "mo",
  montana: "mt",
  nebraska: "ne",
  nevada: "nv",
  "new hampshire": "nh",
  "new jersey": "nj",
  "new mexico": "nm",
  "new york": "ny",
  "north carolina": "nc",
  "north dakota": "nd",
  "northern mariana islands": "nmi",
  ohio: "oh",
  oklahoma: "ok",
  oregon: "or",
  pennsylvania: "pa",
  "puerto rico": "pr",
  "rhode island": "ri",
  "south carolina": "sc",
  "south dakota": "sd",
  tennessee: "tn",
  texas: "tx",
  utah: "ut",
  vermont: "vt",
  "virgin islands": "vi",
  virginia: "va",
  washington: "wa",
  "west virginia": "wv",
  wisconsin: "wi",
  wyoming: "wy",
};

const NOTES = {
  unread: "The Supreme Court’s public docket page could not be read on the last refresh, so lower-court information is not shown.",
  none: "The Supreme Court’s public docket does not list a lower court for this case.",
  state: "This appeal came from a state court. The court, docket number, and decision date are copied from the Supreme Court’s docket. No federal public-domain opinion PDF is available on GovInfo.",
  local: "This appeal came from the District of Columbia Court of Appeals, the local court of the District, not the federal D.C. Circuit. The court, docket number, and decision date are copied from the Supreme Court’s docket. No federal public-domain opinion PDF is available on GovInfo.",
  "pdf-govinfo": "The lower court, docket number, and decision date are copied from the Supreme Court’s docket. The opinion PDF is the Government Publishing Office’s copy in the USCOURTS collection on GovInfo.",
  "pdf-cadc": "The lower court, docket number, and decision date are copied from the Supreme Court’s docket. The opinion PDF is from the U.S. Court of Appeals for the D.C. Circuit. That court does not deposit its opinions in GovInfo.",
  "partial-govinfo": "The lower court, docket number, and decision date are copied from the Supreme Court’s docket. Official PDFs were found on GovInfo for some of the lower-court docket numbers. The others were not found, so they are not linked.",
  "partial-cadc": "The lower court, docket number, and decision date are copied from the Supreme Court’s docket. Some opinions were found on the D.C. Circuit’s public opinion list. The other docket numbers were not, so they are not linked. The D.C. Circuit does not deposit its opinions in GovInfo.",
  "district-unformed": "The Supreme Court’s docket names this district court, but the case number does not include an office number. A GovInfo package id cannot be built without guessing, so no PDF is linked.",
  "dc-no-date": "The Supreme Court’s docket names the U.S. Court of Appeals for the D.C. Circuit but does not list a decision date, so the court’s monthly opinion list was not searched and no PDF is linked.",
  "dc-missing": "The Supreme Court’s docket names the U.S. Court of Appeals for the D.C. Circuit. No matching opinion was listed on the court’s public opinion page for that decision month, so no PDF is linked.",
  "govinfo-missing": "The Supreme Court’s docket names this lower court. No matching opinion PDF was found on GovInfo, so none is linked.",
};

function decodeHtml(value) {
  return String(value)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

export function parseDecisionDate(raw) {
  if (!raw) return null;
  const match = String(raw).match(/\b([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\b/);
  if (!match) return null;
  const month = MONTHS[match[1].toLowerCase()];
  const day = Number(match[2]);
  const year = Number(match[3]);
  if (!month || day < 1 || day > 31 || year < 1900) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseCaseNumbers(raw) {
  if (!raw) return [];
  let text = String(raw).trim().replace(/^\(+|\)+$/g, "").trim();
  text = text.replace(/^nos?\.\s+/i, "");
  if (!text || text === "—" || text === "-") return [];
  const parts = text.split(/\s*(?:,|;|&|\band\b)\s*/i).map((part) => part.trim()).filter(Boolean);
  const merged = [];
  for (const part of parts) {
    const previous = merged[merged.length - 1];
    if (previous && /^\d+$/.test(previous) && /^\d+$/.test(part)) {
      merged[merged.length - 1] = `${previous},${part}`;
      continue;
    }
    merged.push(part);
  }
  return merged;
}

export function parseDocketPage(html) {
  const rows = [...String(html).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((match) => decodeHtml(match[1]));
  const field = (label) => {
    const wanted = label.toLowerCase();
    const row = rows.find((item) => item.toLowerCase().startsWith(wanted));
    if (!row) return null;
    const value = row.slice(label.length).replace(/^[:\s]+/, "").trim();
    return value || null;
  };
  const decisionDateRaw = field("Decision Date:");
  return {
    lowerCourt: field("Lower Ct:"),
    caseNumbers: parseCaseNumbers(field("Case Numbers:")),
    decisionDateRaw,
    decisionDate: parseDecisionDate(decisionDateRaw),
  };
}

export function districtCode(name) {
  const match = String(name).match(/United States District Court for the (?:(Northern|Southern|Eastern|Western|Middle|Central) District of |District of )(?:the )?(.+?)\.?$/i);
  if (!match) return null;
  const direction = match[1] ? DIRECTION[match[1].toLowerCase()] : "";
  const stateName = match[2].replace(/\.$/, "").trim().toLowerCase();
  const state = STATE_CODES[stateName];
  if (!state) return null;
  if (state === "nmi") return direction ? null : "nmid";
  if (state === "dc") return direction ? null : "dcd";
  return `${state}${direction}d`;
}

export function classifyCourt(name) {
  const text = String(name || "").replace(/\s+/g, " ").trim();
  if (!text) return { kind: "unknown", code: null, govinfo: false };
  if (/United States Court of Appeals for the District of Columbia Circuit/i.test(text)) {
    return { kind: "dc-circuit", code: "cadc", govinfo: false };
  }
  if (/United States Court of Appeals for the Federal Circuit/i.test(text)) {
    return { kind: "federal-circuit", code: "ca13", govinfo: true };
  }
  if (/United States Court of Appeals/i.test(text)) {
    for (const [label, code] of CIRCUITS) {
      if (new RegExp(label, "i").test(text)) return { kind: "circuit", code, govinfo: true };
    }
    return { kind: "other-federal", code: null, govinfo: false };
  }
  if (/^United States District Court\b/i.test(text)) {
    const code = districtCode(text);
    return { kind: "district", code, govinfo: Boolean(code) };
  }
  if (/^District of Columbia Court of Appeals$/i.test(text)) {
    return { kind: "local", code: null, govinfo: false };
  }
  return { kind: "state", code: null, govinfo: false };
}

export function parseAppellateDocket(caseNumber) {
  const text = String(caseNumber || "").trim().replace(/^nos?\.\s+/i, "");
  let match = text.match(/^(20\d{2})-(\d{1,6})$/);
  if (match) return { year: match[1].slice(2), sequence: match[2] };
  match = text.match(/^(\d{2})-(\d{1,6})(?:-[a-z]+)?$/i);
  if (match) return { year: match[1], sequence: match[2] };
  return null;
}

export function appellatePackageId(courtCode, caseNumber) {
  if (!APPELLATE_CODES.has(courtCode)) return null;
  const parsed = parseAppellateDocket(caseNumber);
  if (!parsed) return null;
  const sequence = parsed.sequence.padStart(5, "0");
  return `USCOURTS-${courtCode}-${parsed.year}-${sequence}`;
}

export function parseDistrictDocket(caseNumber) {
  const text = String(caseNumber || "").trim();
  const match = text.match(/^(\d+):(\d{2})-([A-Za-z]{2,4})-(\d+)(?:-[A-Za-z0-9-]+)?$/);
  if (!match) return null;
  return {
    office: match[1],
    year: match[2],
    type: match[3].toLowerCase(),
    sequence: match[4].padStart(5, "0"),
  };
}

export function districtPackageId(courtCode, caseNumber) {
  if (!courtCode || !/^[a-z]{3,5}$/.test(courtCode)) return null;
  const parsed = parseDistrictDocket(caseNumber);
  if (!parsed) return null;
  return `USCOURTS-${courtCode}-${parsed.office}_${parsed.year}-${parsed.type}-${parsed.sequence}`;
}

export function packageCandidates(court, caseNumbers) {
  if (!court?.govinfo) return [];
  const candidates = [];
  for (const caseNumber of caseNumbers || []) {
    const packageId = court.kind === "district"
      ? districtPackageId(court.code, caseNumber)
      : appellatePackageId(court.code, caseNumber);
    if (packageId) candidates.push({ caseNumber, packageId });
  }
  return candidates;
}

export function isPackageId(packageId) {
  return /^USCOURTS-[a-z0-9]+-[a-z0-9_]+(?:-[a-z0-9]+)+$/i.test(String(packageId || ""));
}

export function govinfoPdfUrl(packageId) {
  if (!isPackageId(packageId)) return null;
  return `${GOVINFO_ORIGIN}/content/pkg/${packageId}/pdf/${packageId}-0.pdf`;
}

export function govinfoModsUrl(packageId) {
  if (!isPackageId(packageId)) return null;
  return `${GOVINFO_ORIGIN}/metadata/pkg/${packageId}/mods.xml`;
}

export function docketPageCandidates(docket, term) {
  const compact = String(docket || "").replace(/\s+/g, "");
  const base = `${COURT_ORIGIN}/docket/docketfiles/html/public`;
  if (/^\d+-\d+$/.test(compact)) return [`${base}/${compact}.html`];
  if (/^\d+[Aa]\d+$/.test(compact)) {
    const lower = compact.toLowerCase();
    return lower === compact ? [`${base}/${compact}.html`] : [`${base}/${compact}.html`, `${base}/${lower}.html`];
  }
  const original = String(docket || "").match(/^(\d+)\s*,\s*orig\.?$/i);
  if (original) {
    const num = original[1];
    const start = Number(term) || new Date().getUTCFullYear();
    const urls = [];
    for (let year = start; year >= start - 12 && year >= 1990; year -= 1) {
      urls.push(`${base}/${String(year).slice(-2)}o${num}.html`);
    }
    return urls;
  }
  return [];
}

export function cadcMonthUrl(decisionDate) {
  const match = String(decisionDate || "").match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!match) return null;
  return `${CADC_ORIGIN}/opinions/bydate/${match[1]}/${Number(match[2])}`;
}

export function parseCadcIndex(html) {
  const entries = [];
  const pattern = /<a\b[^>]*href=["']([^"']+\.pdf)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match = pattern.exec(String(html));
  while (match) {
    entries.push({
      href: match[1],
      text: decodeHtml(match[2]),
    });
    match = pattern.exec(String(html));
  }
  return entries;
}

export function numberAppears(haystack, caseNumber) {
  const needle = String(caseNumber || "").trim();
  if (!needle || !/^\d{2}-\d{1,6}$/.test(needle)) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^0-9])${escaped}(?:[^0-9]|$)`).test(String(haystack || ""));
}

export function cadcAbsoluteUrl(href) {
  if (!href) return null;
  let url;
  try {
    url = href.startsWith("http") ? new URL(href) : new URL(href, CADC_ORIGIN);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.hostname !== "media.cadc.uscourts.gov" && url.hostname !== "www.cadc.uscourts.gov" && url.hostname !== "cadc.uscourts.gov") {
    return null;
  }
  if (!url.pathname.toLowerCase().endsWith(".pdf")) return null;
  return url.toString();
}

export function selectCadcOpinions(html, caseNumbers) {
  const entries = parseCadcIndex(html);
  const byUrl = new Map();
  for (const caseNumber of caseNumbers || []) {
    for (const entry of entries) {
      if (!numberAppears(entry.text, caseNumber) && !numberAppears(entry.href, caseNumber)) continue;
      const pdfUrl = cadcAbsoluteUrl(entry.href);
      if (!pdfUrl) continue;
      const existing = byUrl.get(pdfUrl);
      if (existing) {
        if (!existing.caseNumbers.includes(caseNumber)) existing.caseNumbers.push(caseNumber);
      } else {
        byUrl.set(pdfUrl, { caseNumbers: [caseNumber], pdfUrl, source: "cadc", packageId: null, modsUrl: null });
      }
    }
  }
  return [...byUrl.values()];
}

function lineIsPublish(text) {
  return text.split(/\n/).some((line) => line.trim() === "PUBLISH");
}

export function publicationStatus(text) {
  const opening = String(text || "").slice(0, 1800).toUpperCase();
  const negativeRules = [
    [/NOT\s+RECOMMENDED\s+FOR\s+PUBLICATION/, "unpublished"],
    [/NOT\s+FOR\s+PUBLICATION/, "unpublished"],
    [/NON[-\s]?PRECEDENTIAL/, "nonprecedential"],
    [/NOT\s+PRECEDENTIAL/, "nonprecedential"],
    [/\bUNPUBLISHED\b/, "unpublished"],
  ];
  let negative = null;
  for (const [pattern, term] of negativeRules) {
    if (pattern.test(opening)) {
      negative = term;
      break;
    }
  }
  const stripped = opening
    .replace(/NOT\s+RECOMMENDED\s+FOR\s+PUBLICATION/g, " ")
    .replace(/NOT\s+FOR\s+PUBLICATION/g, " ")
    .replace(/NON[-\s]?PRECEDENTIAL/g, " ")
    .replace(/NOT\s+PRECEDENTIAL/g, " ")
    .replace(/\bUNPUBLISHED\b/g, " ");
  const positiveRules = [
    [/RECOMMENDED\s+FOR\s+PUBLICATION/, "published"],
    [/\bFOR\s+PUBLICATION\b/, "published"],
    [/\bPRECEDENTIAL\b/, "precedential"],
    [/\bPUBLISHED\b/, "published"],
  ];
  let positive = null;
  for (const [pattern, term] of positiveRules) {
    if (pattern.test(stripped)) {
      positive = term;
      break;
    }
  }
  if (!positive && lineIsPublish(stripped)) positive = "published";
  if (negative && positive) return { publication: null, publicationTerm: null };
  const term = negative || positive;
  if (!term) return { publication: null, publicationTerm: null };
  const publication = term === "published" || term === "precedential" ? "published" : "unpublished";
  return { publication, publicationTerm: term };
}

export function publicationLabel(term) {
  if (term === "published") return "Published";
  if (term === "precedential") return "Precedential";
  if (term === "unpublished") return "Unpublished";
  if (term === "nonprecedential") return "Nonprecedential";
  return null;
}

export function buildLowerCourtRecord({
  docket,
  docketPageUrl = null,
  parsed = null,
  readError = null,
  opinions = [],
  unresolvedNumbers = [],
  retrieved,
}) {
  const base = {
    docket,
    docketPageUrl,
    lowerCourt: parsed?.lowerCourt ?? null,
    caseNumbers: parsed?.caseNumbers ?? [],
    decisionDate: parsed?.decisionDate ?? null,
    decisionDateRaw: parsed?.decisionDateRaw ?? null,
    courtKind: null,
    courtCode: null,
    opinions,
    unresolvedNumbers,
    retrieved,
  };
  if (readError || !parsed) {
    return { ...base, status: "unread", noteCode: "unread", opinions: [], unresolvedNumbers: [] };
  }
  if (!parsed.lowerCourt) {
    return { ...base, status: "none", noteCode: "none", opinions: [], unresolvedNumbers: [] };
  }
  const court = classifyCourt(parsed.lowerCourt);
  const record = { ...base, courtKind: court.kind, courtCode: court.code };
  if (court.kind === "state") {
    return { ...record, status: "state", noteCode: "state", opinions: [], unresolvedNumbers: [] };
  }
  if (court.kind === "local") {
    return { ...record, status: "local", noteCode: "local", opinions: [], unresolvedNumbers: [] };
  }
  if (opinions.length > 0) {
    const partial = unresolvedNumbers.length > 0;
    let noteCode = court.kind === "dc-circuit" ? "pdf-cadc" : "pdf-govinfo";
    if (partial) noteCode = court.kind === "dc-circuit" ? "partial-cadc" : "partial-govinfo";
    return { ...record, status: "pdf", noteCode };
  }
  if (court.kind === "district" && packageCandidates(court, parsed.caseNumbers).length === 0) {
    return { ...record, status: "unavailable", noteCode: "district-unformed" };
  }
  if (court.kind === "dc-circuit" && !parsed.decisionDate) {
    return { ...record, status: "unavailable", noteCode: "dc-no-date" };
  }
  if (court.kind === "dc-circuit") {
    return { ...record, status: "unavailable", noteCode: "dc-missing" };
  }
  return { ...record, status: "unavailable", noteCode: "govinfo-missing" };
}

export function statusNote(record) {
  if (!record?.noteCode) return null;
  return NOTES[record.noteCode] ?? null;
}

function headerValue(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return headers.get(name) || "";
  return headers[name] || headers[name.toLowerCase()] || "";
}

function startsWithPdf(bytes) {
  return Buffer.from(bytes).subarray(0, 5).toString("latin1") === "%PDF-";
}

async function readBody(response) {
  if (typeof response.arrayBuffer === "function") return Buffer.from(await response.arrayBuffer());
  if (typeof response.text === "function") return Buffer.from(await response.text());
  return Buffer.alloc(0);
}

export async function govinfoPackageListed(packageId, apiKey, fetchImpl = fetch) {
  const url = `${GOVINFO_API_ORIGIN}/packages/${encodeURIComponent(packageId)}/summary?api_key=${encodeURIComponent(apiKey)}`;
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      redirect: "follow",
    });
  } catch {
    return "error";
  }
  if (response.status === 404) return "missing";
  if (!response.ok) return "error";
  try {
    const data = typeof response.json === "function" ? await response.json() : null;
    if (data && (data.packageId === packageId || data.download)) return "listed";
  } catch {
    return "error";
  }
  return "error";
}

export async function verifyGovinfoPackage(packageId, { fetchImpl = fetch, apiKey = "" } = {}) {
  const pdfUrl = govinfoPdfUrl(packageId);
  const modsUrl = govinfoModsUrl(packageId);
  if (!pdfUrl) return { ok: false, reason: "bad-id", pdfUrl: null, modsUrl: null };
  if (apiKey) {
    const listed = await govinfoPackageListed(packageId, apiKey, fetchImpl);
    if (listed === "missing") return { ok: false, reason: "api-missing", pdfUrl: null, modsUrl: null };
  }
  let response;
  try {
    response = await fetchImpl(pdfUrl, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/pdf" },
      redirect: "follow",
    });
  } catch {
    return { ok: false, reason: "network", pdfUrl: null, modsUrl: null };
  }
  const bytes = await readBody(response);
  const type = headerValue(response.headers, "content-type");
  const finalUrl = response.url || pdfUrl;
  const pdf = response.ok && !String(finalUrl).includes("/error") && startsWithPdf(bytes) && !/text\/html/i.test(type);
  if (!pdf) return { ok: false, reason: "not-pdf", pdfUrl: null, modsUrl: null };

  let modsOk = false;
  try {
    const modsResponse = await fetchImpl(modsUrl, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/xml" },
      redirect: "follow",
    });
    const modsBytes = await readBody(modsResponse);
    const modsType = headerValue(modsResponse.headers, "content-type");
    const modsFinal = modsResponse.url || modsUrl;
    const modsText = modsBytes.subarray(0, 200).toString("utf8");
    modsOk = modsResponse.ok
      && !String(modsFinal).includes("/error")
      && (/xml/i.test(modsType) || modsText.includes("<mods"));
  } catch {
    modsOk = false;
  }
  return {
    ok: true,
    reason: "pdf",
    packageId,
    pdfUrl,
    modsUrl: modsOk ? modsUrl : null,
    source: "govinfo",
    bytes,
  };
}

export async function verifyCadcPdf(pdfUrl, fetchImpl = fetch) {
  const clean = cadcAbsoluteUrl(pdfUrl);
  if (!clean) return { ok: false, reason: "bad-url", pdfUrl: null };
  let response;
  try {
    response = await fetchImpl(clean, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/pdf" },
      redirect: "follow",
    });
  } catch {
    return { ok: false, reason: "network", pdfUrl: null };
  }
  const bytes = await readBody(response);
  const type = headerValue(response.headers, "content-type");
  const finalUrl = cadcAbsoluteUrl(response.url || clean);
  if (!response.ok || !finalUrl || !startsWithPdf(bytes) || /text\/html/i.test(type)) {
    return { ok: false, reason: "not-pdf", pdfUrl: null };
  }
  return { ok: true, pdfUrl: finalUrl, source: "cadc", bytes };
}

export function summarizeLowerCourts(byDocket, items) {
  const rows = items.map((item) => byDocket[item.docket] || null);
  const present = rows.filter(Boolean);
  const count = (predicate) => present.filter(predicate).length;
  return {
    total: items.length,
    pdf: count((row) => row.status === "pdf"),
    state: count((row) => row.status === "state"),
    local: count((row) => row.status === "local"),
    dcCircuit: count((row) => row.courtKind === "dc-circuit"),
    dcCircuitPdf: count((row) => row.courtKind === "dc-circuit" && row.status === "pdf"),
    unavailable: count((row) => row.status === "unavailable"),
    none: count((row) => row.status === "none"),
    unread: count((row) => row.status === "unread"),
    missing: items.length - present.length,
  };
}

export function opinionLinkLabel(opinion, caseNumbers) {
  const covered = opinion.caseNumbers?.length ? opinion.caseNumbers : [];
  if (covered.length > 1) return `Official opinion PDF, Nos. ${covered.join(", ")}`;
  if (covered.length === 1 && (caseNumbers?.length || 0) > 1) return `Official opinion PDF, No. ${covered[0]}`;
  return "Official opinion PDF";
}
