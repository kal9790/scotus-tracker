# October Term

A small website of recent U.S. Supreme Court opinions: the case name, docket number, decision date, a link to the official PDF, and — when the Court’s syllabus lists it — how each justice voted.

It is meant to be simple enough to read if you have only tinkered with code. The finished site is a folder of plain files, so you can put it on the internet later without running a server.

The site is not the Supreme Court, and it is not legal advice.

## Run it

You need [Node.js](https://nodejs.org/) 18 or newer. In this folder:

```bash
npm install
npm run dev
```

Open the address the command prints, usually `http://localhost:4321`.

To make the files you would upload to a host:

```bash
npm run build
npm run preview
```

`npm run build` writes a `dist/` folder. Netlify, Cloudflare Pages, GitHub Pages, and almost any host that serves files can publish that folder. You do not need a database.

## Refresh the opinions

The Court posts new slip opinions on [supremecourt.gov](https://www.supremecourt.gov/opinions/slipopinion/). A GitHub Action (`.github/workflows/refresh-opinions.yml`) runs the refresh twice a week from October through June, then opens a pull request if the saved record changed. It does not merge that pull request, and it does not push to `main`. You can also refresh by hand:

1. Install Poppler, which provides the `pdftotext` command.
   - Ubuntu or Debian: `sudo apt install poppler-utils`
   - macOS: `brew install poppler`
2. Run:

```bash
npm run refresh
```

That script reads the Court’s opinion list for each term in `scripts/refresh-data.mjs` (the `TERMS` list near the top), downloads any PDFs it does not already have, and rewrites `src/data/cases.json`. It also reads the current term’s argument calendars from the Court’s calendars-and-lists page and rewrites `src/data/pending.json`. It then reads each case’s Supreme Court docket and, when an official lower-court PDF can be checked, rewrites `src/data/lower-courts.json`. Then run `npm run dev` again.

To refresh only the lower-court file, from the opinions and pending cases already saved:

```bash
npm run refresh:lower
```

That command uses the Supreme Court’s docket pages, GovInfo’s USCOURTS collection, and the D.C. Circuit’s own opinion pages. It does not use a third-party case database. A PDF link is saved only after the official address returns the document. Set `GOVINFO_API_KEY` if you want the refresh to ask `api.govinfo.gov` first. Without that key, it uses the public GovInfo package addresses. The key is not written into the repository.

To follow a new October Term, add its year to `TERMS` and refresh. October Term 2026 is the term that began in October 2026, even though many of its opinions will be dated 2027.

PDFs are saved under `data/cache/` so the next refresh is faster. That folder is not part of the git history. The JSON file is. The JSON is what the site actually reads.

If the Court’s website refuses a connection, the script keeps the opinions it already had for that term. It will not replace good data with an empty list.

## Lean scores

The lean view under Stats is calculated from the vote lineups in `src/data/cases.json` when the site is built. Choosing an October Term recalculates it from that term’s divided cases. The calculation uses only those lineups.

`src/data/lean.json` is an older offline model, the Split-Vote Lean Score. The site does not draw that file.

## What to open first

If you want to learn the project, go in this order. You can ignore the rest until you care.

1. `src/data/cases.json` — one opinion per object. This is the whole database. Names, dates, links, and votes are in here. There is no hidden spreadsheet.
2. `src/pages/index.astro` — the decision list. The part between the two `---` lines is JavaScript that runs when the site is built. Below that is the HTML. `filters.js` only shows and hides cards.
3. `src/pages/cases/[slug].astro` — one page per case. The square brackets mean “make a page for each opinion.”
4. `src/lib/stats.mjs` — the counts on the stats pages. They are ordinary loops over the JSON.
5. `scripts/lib/parse-lineup.mjs` — the hardest file. It reads one sentence from the syllabus. Come back to it after the pages make sense.
6. `DATA_LICENSES.md` — which sources are safe if you publish the site or someday charge for it.

`npm test` checks the syllabus reader and the counts against real syllabus sentences.

## How the pieces fit

```
scripts/refresh-data.mjs   downloads the Court's lists, PDFs, and argument calendars
scripts/lib/parse-lineup.mjs   reads the vote sentence in a syllabus
scripts/lib/pending.mjs    reads argument calendars into pending cases
scripts/lib/lower-court.mjs   reads docket lower courts and official PDF addresses
src/data/cases.json        opinions, which the site displays
src/data/pending.json      argued cases with no opinion yet
src/data/lower-courts.json lower court, docket number, decision date, and PDF link
src/data/lean.json         an older offline model, not drawn on the site
src/pages/                 one file per page of the site
src/lib/stats.mjs          the math for the charts and the agreement matrix
src/lib/lean.mjs           ideological lean, from the same vote lineups
src/layouts/Base.astro     the header and footer shared by every page
```

Astro turns the pages into plain HTML when you build. A browser does not need Node after that.

## Where the votes come from

Only from the syllabus in the Court’s PDF. A typical sentence looks like this:

> Kavanaugh, J., delivered the opinion of the Court, in which Roberts, C. J., and Thomas, Alito, Gorsuch, and Barrett, JJ., joined.

The program turns that sentence into a lineup. It does not invent votes.

- If the syllabus does not list each justice, the case is marked “Votes not listed.” That is common for a short per curiam. It is not treated as 9–0.
- If the sentence is too tangled to read safely, the case is marked “Lineup not confirmed,” and the sentence is still shown so you can read it yourself.
- Stats use only argued cases with a complete lineup.

A justice who concurs, or who concurs only in the judgment, is counted with the Court’s result and shown in the majority. The portrait is marked so you can tell that vote from a justice who simply joined the opinion. A justice who dissents only in part stays marked that way on the case page. Agreement uses a separate disposition vote. Joining the Court’s opinion except as to one part counts as the majority. Joining only part of a dissent counts only when `src/data/disposition-overrides.json` records that the joined part seeks a different judgment, with a link to the slip opinion. A justice who both concurs and dissents is not forced into an opinion split such as 6–3. If that justice concurred in the judgment, the case can show a separate judgment split. The stats page says this in plain language too.

Running headers from the PDF, such as “Cite as,” “Syllabus,” “Opinion of the Court,” and “OCTOBER TERM,” are left out of the quoted sentence. A word broken with a hyphen at the end of a line is joined back together. The Court’s PDFs draw fi, fl, ff, ffi, and ffl as ligatures and then omit those letters from the text layer. When the broken token is not already an English word, and exactly one missing i or l after an f makes a dictionary word, that word is restored. “fled” is a real word, so it stays unless the context is a filing: a justice’s designation, a paper such as an opinion or a petition, a passive or participial “was fled” or “still fled”, “the fled”, a hyphenated “-fled”, or a noun then “fled in” or “fled after”. “The defendant fled the country” is left as printed.

The case page also quotes the syllabus “Held:” section when the PDF has one. That text is copied, not rewritten. Facts printed before “Held:” are left out, and so are the judgment line (“Reversed and remanded.”) and the vote lineup that follow the holding. Points such as “(a)” and “(b)” are shown as separate paragraphs. A per curiam or order with no Held section says that no syllabus holding is available. The program does not invent one.

The case page shows the Court’s disposition when the syllabus prints a judgment line, such as “117 F. 4th 389, reversed and remanded.” or “Affirmed.”, or when a per curiam, dismissal, decree, or application states the result at the end of the order. The lower-court reporter citation is left off the label. If neither place states a disposition the program can read, the page omits it.

## Publishing later

`DATA_LICENSES.md` is the list to read before you put the site on the public internet or charge for it. The short version: stay with the Court’s own PDFs. Do not paste in Oyez summaries or Supreme Court Database spreadsheets. Those sources do not allow commercial use.

The code in this folder is MIT-licensed (`LICENSE`). That license does not cover the Court’s opinions or the justice portraits. The opinions are U.S. government works. The portraits are official photographs by Supreme Court staff, public domain, and stored as small images in `public/justices/`. Credits and the file-page links are in `DATA_LICENSES.md` and on the Sources & credits page.
