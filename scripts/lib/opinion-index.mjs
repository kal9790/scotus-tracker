// Read one October Term's slip-opinion table on supremecourt.gov.
// The table cells are the Court's own labels. A "Revisions:" note under a
// case name is a link to a diff, not part of the name, and its PDF is not
// the opinion.

const COURT = "https://www.supremecourt.gov";

export function decodeHtml(value) {
  return value
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&rsquo;|&#8217;/g, "'")
    .replace(/&ldquo;|&#8220;/g, '"')
    .replace(/&rdquo;|&#8221;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

// "Salazar v. Paramount Global Revisions : 12/10/26" is the case name plus
// the revision note the table prints in the same cell.
export function cleanCaseName(value) {
  return String(value ?? "")
    .replace(/\s+Revisions?\s*:\s*.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stripRevisionNotes(html) {
  return html.replace(/<b>\s*Revisions?\s*:?\s*<\/b>\s*:?[\s\S]*?(?=<\/td>)/gi, " ");
}

function parseDate(raw) {
  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = 2000 + Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// The slip-opinion URL for one term has, once, come back as another term's
// page (same table, title still naming that other term). The title is how
// the caller tells those apart.
export function indexTermYear(html) {
  const title = String(html ?? "").match(/<title>([^<]*)<\/title>/i)?.[1] ?? "";
  const year = title.match(/\b(20\d{2})\b/);
  return year ? Number(year[1]) : null;
}

// The slip-opinion URL for one term can also come back titled for that
// term while the table is still another term's opinions. The PDF folder
// (`/opinions/25pdf/`) is the Court's own label for the October Term.
export function indexPdfTerm(rows) {
  const counts = new Map();
  for (const row of rows ?? []) {
    const match = String(row.pdfUrl ?? "").match(/\/opinions\/(\d{2})pdf\//i);
    if (!match) continue;
    counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  }
  let best = null;
  let bestCount = 0;
  for (const [yy, count] of counts) {
    if (count > bestCount) {
      best = yy;
      bestCount = count;
    }
  }
  return best ? 2000 + Number(best) : null;
}

export function parseIndex(html, term) {
  const rows = [];
  const rowRe = /<tr>([\s\S]*?)<\/tr>/gi;
  let rowMatch = rowRe.exec(html);
  while (rowMatch) {
    const row = stripRevisionNotes(rowMatch[1]);
    const link = row.match(/href=['"]([^'"]+\.pdf)['"]/i);
    if (link && link[1].includes("/opinions/")) {
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => decodeHtml(cell[1]));
      if (cells.length >= 6) {
        const docket = cells[2];
        const name = cleanCaseName(cells[3]);
        const authorCode = cells[4];
        const citation = cells[5];
        const decided = parseDate(cells[1]);
        if (docket && name && decided) {
          const href = link[1].startsWith("http") ? link[1] : `${COURT}${link[1]}`;
          rows.push({
            term,
            docket,
            name,
            decided,
            citation,
            listAuthorCode: authorCode,
            pdfUrl: href,
            listUrl: `${COURT}/opinions/slipopinion/${String(term).slice(-2)}`,
          });
        }
      }
    }
    rowMatch = rowRe.exec(html);
  }
  return rows;
}
