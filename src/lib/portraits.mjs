// Official portraits from Wikimedia Commons. Each file page was checked
// on December 6, 2026. Every one uses a public-domain U.S. government
// license (PD-USGov or PD-USGov-SCOTUS). The photographs are works of
// Supreme Court staff in the Collection of the Supreme Court of the
// United States. They are not covered by the MIT license on the code.
//
// The site ships a small copy. It does not hotlink to Wikimedia.

export const PORTRAITS = [
  {
    lastName: "Roberts",
    src: "/justices/roberts.webp",
    photographer: "Steve Petteway",
    credit: "Steve Petteway, official portrait of the Chief Justice",
    license: "Public domain, U.S. government work (PD-USGov)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Official_roberts_CJ.jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/4/43/Official_roberts_CJ.jpg",
  },
  {
    lastName: "Thomas",
    src: "/justices/thomas.webp",
    photographer: "Steve Petteway",
    credit: "Steve Petteway, Collection of the Supreme Court of the United States",
    license: "Public domain, U.S. government work (PD-USGov-SCOTUS)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Clarence_Thomas_official_SCOTUS_portrait.jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/5/58/Clarence_Thomas_official_SCOTUS_portrait.jpg",
  },
  {
    lastName: "Alito",
    src: "/justices/alito.webp",
    photographer: "Steve Petteway",
    credit: "Steve Petteway, Collection of the Supreme Court of the United States",
    license: "Public domain, U.S. government work (PD-USGov)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Samuel_Alito_official_photo.jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/a/ac/Samuel_Alito_official_photo.jpg",
  },
  {
    lastName: "Sotomayor",
    src: "/justices/sotomayor.webp",
    photographer: "Steve Petteway",
    credit: "Steve Petteway, Collection of the Supreme Court of the United States",
    license: "Public domain, U.S. government work (PD-USGov)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Sonia_Sotomayor_in_SCOTUS_robe.jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/1/15/Sonia_Sotomayor_in_SCOTUS_robe.jpg",
  },
  {
    lastName: "Kagan",
    src: "/justices/kagan.webp",
    photographer: "Steve Petteway",
    credit: "Steve Petteway, Collection of the Supreme Court of the United States",
    license: "Public domain, U.S. government work (PD-USGov-SCOTUS)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Elena_Kagan_Official_SCOTUS_Portrait_(2013).jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/c/ce/Elena_Kagan_Official_SCOTUS_Portrait_%282013%29.jpg",
  },
  {
    lastName: "Gorsuch",
    src: "/justices/gorsuch.webp",
    photographer: "Franz Jantzen",
    credit: "Franz Jantzen, Collection of the Supreme Court of the United States",
    license: "Public domain, U.S. government work (PD-USGov-SCOTUS)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Associate_Justice_Neil_Gorsuch_Official_Portrait.jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/9/97/Associate_Justice_Neil_Gorsuch_Official_Portrait.jpg",
  },
  {
    lastName: "Kavanaugh",
    src: "/justices/kavanaugh.webp",
    photographer: null,
    credit: "Collection of the Supreme Court of the United States. The file page does not name the photographer.",
    license: "Public domain, U.S. government work (PD-USGov-SCOTUS)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Associate_Justice_Brett_Kavanaugh_Official_Portrait.jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/a/a2/Associate_Justice_Brett_Kavanaugh_Official_Portrait.jpg",
  },
  {
    lastName: "Barrett",
    src: "/justices/barrett.webp",
    photographer: null,
    credit: "United States Supreme Court. The file page does not name the photographer.",
    license: "Public domain, U.S. government work (PD-USGov-SCOTUS)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Amy_Coney_Barrett_official_portrait.jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/f/f2/Amy_Coney_Barrett_official_portrait.jpg",
  },
  {
    lastName: "Jackson",
    src: "/justices/jackson.webp",
    photographer: "Fred Schilling",
    credit: "Fred Schilling, Collection of the Supreme Court of the United States",
    license: "Public domain, U.S. government work (PD-USGov-SCOTUS)",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Ketanji_Brown_Jackson_official_SCOTUS_portrait.jpg",
    sourceFile: "https://upload.wikimedia.org/wikipedia/commons/d/d6/Ketanji_Brown_Jackson_official_SCOTUS_portrait.jpg",
  },
];

const BY_LAST = new Map(PORTRAITS.map((portrait) => [portrait.lastName, portrait]));

export function portraitFor(lastName) {
  return BY_LAST.get(lastName) ?? null;
}

export function initialsFor(fullName) {
  const parts = String(fullName).replace(/,?\s+Jr\.?/i, "").split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts[parts.length - 1]?.[0] ?? "";
  return `${first}${last}`.toUpperCase();
}
