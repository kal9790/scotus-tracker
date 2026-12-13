// The nine justices who have sat together since October Term 2022.
// Names are the ones the Court uses on its own justices page:
// https://www.supremecourt.gov/about/justices.aspx
// Order is seniority, which is how opinions usually list them.

export const JUSTICES = [
  { lastName: "Roberts", slug: "roberts", fullName: "John G. Roberts, Jr.", title: "Chief Justice" },
  { lastName: "Thomas", slug: "thomas", fullName: "Clarence Thomas", title: "Associate Justice" },
  { lastName: "Alito", slug: "alito", fullName: "Samuel A. Alito, Jr.", title: "Associate Justice" },
  { lastName: "Sotomayor", slug: "sotomayor", fullName: "Sonia Sotomayor", title: "Associate Justice" },
  { lastName: "Kagan", slug: "kagan", fullName: "Elena Kagan", title: "Associate Justice" },
  { lastName: "Gorsuch", slug: "gorsuch", fullName: "Neil M. Gorsuch", title: "Associate Justice" },
  { lastName: "Kavanaugh", slug: "kavanaugh", fullName: "Brett M. Kavanaugh", title: "Associate Justice" },
  { lastName: "Barrett", slug: "barrett", fullName: "Amy Coney Barrett", title: "Associate Justice" },
  { lastName: "Jackson", slug: "jackson", fullName: "Ketanji Brown Jackson", title: "Associate Justice" },
];

const BY_LAST = new Map(JUSTICES.map((justice) => [justice.lastName, justice]));
const BY_SLUG = new Map(JUSTICES.map((justice) => [justice.slug, justice]));

export function justiceByLastName(lastName) {
  return BY_LAST.get(lastName) ?? null;
}

export function justiceBySlug(slug) {
  return BY_SLUG.get(slug) ?? null;
}

export function justicePath(lastName) {
  const justice = justiceByLastName(lastName);
  return justice ? `/justices/${justice.slug}` : null;
}

// The "J." column on the Court's slip-opinion list.
// Checked against the opinions pages for October Terms 2022–2026.
export const LIST_AUTHOR_CODES = {
  R: "Roberts",
  T: "Thomas",
  A: "Alito",
  SS: "Sotomayor",
  EK: "Kagan",
  NG: "Gorsuch",
  BK: "Kavanaugh",
  AB: "Barrett",
  KJ: "Jackson",
};

export function listAuthorLastName(code) {
  if (!code) return null;
  return LIST_AUTHOR_CODES[code] ?? null;
}
