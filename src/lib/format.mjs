const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatDate(iso) {
  if (!iso) return "Date not listed";
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export function termLabel(term) {
  return `October Term ${term}`;
}

// A missing or non-numeric rate is an em dash, never "NaN%".
export function formatPercent(rate) {
  if (typeof rate !== "number" || !Number.isFinite(rate)) return "—";
  return `${Math.round(rate * 100)}%`;
}

export function formatSplit(split) {
  if (!split) return null;
  const [withJudgment, against] = split.split("-");
  return `${withJudgment}–${against}`;
}

export const ROLE_LABELS = {
  majority_author: "Wrote the opinion of the Court",
  joined_majority: "Joined the opinion of the Court",
  joined_and_concurred: "Joined the opinion and filed a concurrence",
  judgment_author: "Announced the judgment of the Court",
  joined_judgment: "Joined the opinion announcing the judgment",
  concur_judgment: "Concurred in the judgment only",
  concurred: "Filed a concurrence",
  joined_in_part: "Joined the opinion except as the syllabus notes",
  dissent_author: "Wrote a dissent",
  joined_dissent: "Joined a dissent",
  dissent_in_part: "Joined the dissent except as the syllabus notes",
  mixed: "Concurred in part and dissented in part",
  recused: "Did not participate",
};

export function roleLabel(role) {
  return ROLE_LABELS[role] ?? role;
}

export function voteSummary(item) {
  if (item.voteStatus === "complete" && item.split) {
    const label = formatSplit(item.split);
    if (item.unanimous && item.recusalCount > 0) {
      const noun = item.recusalCount === 1 ? "justice did not participate" : "justices did not participate";
      return `${label} (${item.recusalCount} ${noun})`;
    }
    return label;
  }
  if (item.voteStatus === "complete") return "No single split";
  if (item.voteStatus === "unsigned") return "Votes not listed";
  if (item.voteStatus === "unread") return "PDF not read";
  return "Lineup not confirmed";
}

export function kindLabel(kind) {
  if (kind === "merits") return "Argued case";
  if (kind === "application") return "Application";
  if (kind === "original") return "Original case";
  if (kind === "decree") return "Decree";
  return "Opinion";
}

// The name on the decision card. A lineup author wins. Otherwise the
// Court's opinion list. Unsigned opinions, including per curiams, say so.
export function opinionAuthorName(item) {
  if (item?.justices) {
    const writer = item.justices.find((justice) =>
      justice.role === "majority_author" || justice.role === "judgment_author");
    if (writer?.lastName) return writer.lastName;
  }
  if (item?.listAuthorLastName) return item.listAuthorLastName;
  return "Per curiam";
}

export function authorBlurb(item) {
  if (item.voteStatus === "complete" && item.justices) {
    const writer = item.justices.find((justice) =>
      justice.role === "majority_author" || justice.role === "judgment_author"
    );
    if (writer?.role === "majority_author") return `${writer.lastName} wrote the opinion of the Court`;
    if (writer?.role === "judgment_author") return `${writer.lastName} announced the judgment of the Court`;
  }
  if (item.listAuthorCode === "PC") return "Per curiam (unsigned)";
  if (item.listAuthorLastName) return `Opinion list names ${item.listAuthorLastName}`;
  if (item.listAuthorCode === "D") return "Entered as a decree";
  if (item.listAuthorCode) return `Opinion list mark: ${item.listAuthorCode}`;
  return "Author not listed";
}

// The decision card already names the author in a pill. Repeat a line only
// when it says something the pill does not: who the opinion list names, or
// that the entry was a decree.
export function cardAuthorNote(item) {
  const blurb = authorBlurb(item);
  if (blurb.startsWith("Opinion list names ") || blurb === "Entered as a decree") return blurb;
  return "";
}

// Unanimous splits use the outlined author-pill style. Divided splits stay filled.
export function votePillClass(item) {
  if (item?.unanimous && item?.split) return "unanimous";
  if (item?.split) return "split";
  return "warn";
}

// Display only. The stored citation is left as the Court printed it.
// "610/1" and "608 U.S 278" are shown in the same form as "610 U.S. 1".
export function formatCitation(citation) {
  if (!citation) return "";
  const text = String(citation).trim();
  const slash = text.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (slash) return `${slash[1]} U.S. ${slash[2]}`;
  const compact = text.match(/^(\d+)\s+U\.?\s*S\.?\s+(\d+)$/i);
  if (compact) return `${compact[1]} U.S. ${compact[2]}`;
  return text;
}

export function docketUrl(docket) {
  const compact = String(docket).replace(/\s+/g, "");
  if (/^\d+-\d+$/.test(compact)) {
    return `https://www.supremecourt.gov/docket/docketfiles/html/public/${compact}.html`;
  }
  if (/^\d+[Aa]\d+$/.test(compact)) {
    return `https://www.supremecourt.gov/docket/docketfiles/html/public/${compact.toLowerCase()}.html`;
  }
  return null;
}
