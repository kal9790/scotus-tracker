# Data licenses

This file is for Clint, and for anyone who might later publish or charge money for the site.
It records what each source says about reuse, with a link, and whether that source is safe for a public site that might be monetized.

Nothing in here is legal advice. It is a reading of the pages linked below, checked on December 6, 2026.

The short version: the site uses Supreme Court slip opinions and official justice portraits. Those are U.S. government works. The ideological lean scores are an original model fit to those opinions. Oyez, the Supreme Court Database, Martin-Quinn scores, CourtListener’s API, and Justia’s website terms are not a good fit for a site that might make money, so their text and data are not in this project. The portraits were checked on Wikimedia Commons file pages; the photographs themselves are the Court’s, not Oyez’s.

## Used

### Supreme Court of the United States

- Opinion lists: <https://www.supremecourt.gov/opinions/slipopinion/> (terms 22, 23, 24, 25, and 26)
- The opinion PDFs linked from those lists
- Docket pages such as <https://www.supremecourt.gov/docket/docketfiles/html/public/24-43.html>
- Argument calendars linked from <https://www.supremecourt.gov/oral_arguments/calendarsandlists.aspx>, checked December 7, 2026. The current term’s monthly PDFs are named like `MonthlyArgumentCalOctober2026.pdf` under `/oral_arguments/argument_calendars/`.

What is stored in `src/data/pending.json`, from those argument calendars only:

- case name and docket number, as printed on the calendar
- argument date and the sitting (“Session beginning …”)
- the date the calendars were read

A case argued on or before that date, whose docket is not yet on the slip-opinion list, is pending. Later argument dates are kept as not-yet-argued. When the docket appears on the opinion list, it leaves the pending list.

### Lower courts: GovInfo USCOURTS and the D.C. Circuit

What is stored in `src/data/lower-courts.json`, from the Supreme Court’s public docket pages and, when a document can be checked, from GovInfo or the D.C. Circuit:

- the lower court, its case number or numbers, and its decision date, copied from the docket
- when the lower court is a federal court of appeals (1st through 11th, or the Federal Circuit) or a federal district court, the GovInfo `USCOURTS` package id and the public PDF and MODS addresses, and only after that PDF resolves
- when the lower court is the U.S. Court of Appeals for the D.C. Circuit, the PDF address on `media.cadc.uscourts.gov`, and only after that PDF resolves
- a publication label only when the official PDF’s opening text says the opinion is published, precedential, unpublished, or nonprecedential

GovInfo collection: <https://www.govinfo.gov/app/collection/uscourts>. The Government Publishing Office hosts United States Courts Opinions for the Administrative Office of the U.S. Courts. A package PDF looks like `https://www.govinfo.gov/content/pkg/USCOURTS-ca10-22-01445/pdf/USCOURTS-ca10-22-01445-0.pdf`. The D.C. Circuit is not in that collection. Its opinions are listed by the court at <https://media.cadc.uscourts.gov/opinions/>.

State courts, the local District of Columbia Court of Appeals, and federal opinions that are not on those sites are stored as names, numbers, and dates only. No third-party PDF is linked.

License, as stated in the same statute that covers the Supreme Court’s opinions: 17 U.S.C. § 105. These are U.S. government works. Commercial use: yes, with the same plain statement that this site is not the court.

If `GOVINFO_API_KEY` is set, the refresh may ask `api.govinfo.gov` whether a package exists. The key stays in the environment. It is not written into the JSON, the cache, or this file. Without a key, the refresh uses the public GovInfo addresses above.

What is stored in `src/data/cases.json`:

- case name, docket number, decision date, and U.S. Reports citation, from the Court’s list
- the author mark in the Court’s “J.” column
- the link to the official PDF
- when the syllabus prints one, the sentence that says who joined, concurred, or dissented
- when the syllabus prints a “Held:” section, that passage, copied as printed after running heads and line-break hyphens are removed, without the judgment line or the vote lineup that follows the holding
- when the syllabus judgment line or the Court’s order states the disposition, that result, with the lower-court reporter citation removed

What is not copied: the Court’s web design, seals, or the full text of opinions. The PDF stays on supremecourt.gov. The reader follows a link.

`src/data/disposition-overrides.json` records a few disposition votes the syllabus sentence does not settle. Each entry cites the slip-opinion PDF it was checked against. The short reason is this project’s note, not a copy of the opinion.

License, as stated in law that covers these documents:

- 17 U.S.C. § 105: “Copyright protection under this title is not available for any work of the United States Government, but the United States Government is not precluded from receiving and holding copyrights transferred to it by assignment, bequest, or otherwise.” <https://www.govinfo.gov/link/uscode/17/105>
- The Court held in Banks v. Manchester, 128 U.S. 244, 253 (1888), that a judge cannot claim a copyright in “the opinion or decision, the statement of the case, or the syllabus or headnote” prepared in that capacity.

Commercial use: yes. These are public-domain government works. A public site, including one that later charges money, can quote them and link to them. Say plainly that the site is not the Supreme Court.

### Ideological lean

The lean view is calculated at build time from the vote lineups in `src/data/cases.json`. Those votes come from the Court’s opinions. The page shows one score per justice for the selected October Term, an interval from leaving out one divided case at a time, and the number of divided cases used. It does not show issue-area scores, and it does not read an outside dataset.

`src/data/lean.json` is an older offline model, the Split-Vote Lean Score, fit to the same kind of vote records. The site does not draw that file. The file does not contain Supreme Court Database rows, Martin-Quinn scores, or Oyez data.

Commercial use: the scores are this project’s own summary of public-domain opinions. They are not a republication of the Supreme Court Database or of the Martin-Quinn scores.

### Official justice portraits

Small copies live in `public/justices/`. Each one was downloaded from Wikimedia Commons on December 6, 2026, then resized to 128 pixels. The site does not hotlink. The MIT license on the code does not cover these images.

Each file page was opened on its own. The license template on the page is what is recorded here. A file that was not clearly a public-domain U.S. government work would not have been used. No justice in the site’s data needed a fallback. Stephen Breyer and other retired justices do not appear in the vote data, so they have no portrait here.

| Justice | Photographer | Credit | License on the file page | Wikimedia file page | Original file |
| --- | --- | --- | --- | --- | --- |
| Roberts | Steve Petteway | Steve Petteway, official portrait of the Chief Justice | Public domain, U.S. government work (`PD-USGov`) | <https://commons.wikimedia.org/wiki/File:Official_roberts_CJ.jpg> | <https://upload.wikimedia.org/wikipedia/commons/4/43/Official_roberts_CJ.jpg> |
| Thomas | Steve Petteway | Steve Petteway, Collection of the Supreme Court of the United States | Public domain, U.S. government work (`PD-USGov-SCOTUS`) | <https://commons.wikimedia.org/wiki/File:Clarence_Thomas_official_SCOTUS_portrait.jpg> | <https://upload.wikimedia.org/wikipedia/commons/5/58/Clarence_Thomas_official_SCOTUS_portrait.jpg> |
| Alito | Steve Petteway | Steve Petteway, Collection of the Supreme Court of the United States | Public domain, U.S. government work (`PD-USGov`) | <https://commons.wikimedia.org/wiki/File:Samuel_Alito_official_photo.jpg> | <https://upload.wikimedia.org/wikipedia/commons/a/ac/Samuel_Alito_official_photo.jpg> |
| Sotomayor | Steve Petteway | Steve Petteway, Collection of the Supreme Court of the United States | Public domain, U.S. government work (`PD-USGov`) | <https://commons.wikimedia.org/wiki/File:Sonia_Sotomayor_in_SCOTUS_robe.jpg> | <https://upload.wikimedia.org/wikipedia/commons/1/15/Sonia_Sotomayor_in_SCOTUS_robe.jpg> |
| Kagan | Steve Petteway | Steve Petteway, Collection of the Supreme Court of the United States | Public domain, U.S. government work (`PD-USGov-SCOTUS`) | <https://commons.wikimedia.org/wiki/File:Elena_Kagan_Official_SCOTUS_Portrait_(2013).jpg> | <https://upload.wikimedia.org/wikipedia/commons/c/ce/Elena_Kagan_Official_SCOTUS_Portrait_%282013%29.jpg> |
| Gorsuch | Franz Jantzen | Franz Jantzen, Collection of the Supreme Court of the United States | Public domain, U.S. government work (`PD-USGov-SCOTUS`) | <https://commons.wikimedia.org/wiki/File:Associate_Justice_Neil_Gorsuch_Official_Portrait.jpg> | <https://upload.wikimedia.org/wikipedia/commons/9/97/Associate_Justice_Neil_Gorsuch_Official_Portrait.jpg> |
| Kavanaugh | Not named on the file page | Collection of the Supreme Court of the United States | Public domain, U.S. government work (`PD-USGov-SCOTUS`) | <https://commons.wikimedia.org/wiki/File:Associate_Justice_Brett_Kavanaugh_Official_Portrait.jpg> | <https://upload.wikimedia.org/wikipedia/commons/a/a2/Associate_Justice_Brett_Kavanaugh_Official_Portrait.jpg> |
| Barrett | Not named on the file page | United States Supreme Court | Public domain, U.S. government work (`PD-USGov-SCOTUS`) | <https://commons.wikimedia.org/wiki/File:Amy_Coney_Barrett_official_portrait.jpg> | <https://upload.wikimedia.org/wikipedia/commons/f/f2/Amy_Coney_Barrett_official_portrait.jpg> |
| Jackson | Fred Schilling | Fred Schilling, Collection of the Supreme Court of the United States | Public domain, U.S. government work (`PD-USGov-SCOTUS`) | <https://commons.wikimedia.org/wiki/File:Ketanji_Brown_Jackson_official_SCOTUS_portrait.jpg> | <https://upload.wikimedia.org/wikipedia/commons/d/d6/Ketanji_Brown_Jackson_official_SCOTUS_portrait.jpg> |

Commercial use: yes. These are public-domain U.S. government works. Say that the photographs are the Court’s, and that this site is not the Supreme Court.

## Considered and not used

### Oyez

- License page: <https://www.oyez.org/license>
- What that page shows: the Creative Commons Attribution-NonCommercial 4.0 badge. The badge image is at `https://i.creativecommons.org/l/by-nc/4.0/88x31.png`.
- What that page says: “Requests for specific licensing terms and other usage questions may be sent to comments@oyez.org.”
- The deed for that badge: <https://creativecommons.org/licenses/by-nc/4.0/>. NonCommercial means you may not use the material for commercial purposes.

Commercial use: no, not under the badge on the license page. A monetized site would need Oyez’s own permission.

This project does not copy Oyez summaries, questions, audio, or vote tables.

### Supreme Court Database

- Home: <https://scdb.la.psu.edu/>
- 2026 Release 01: <https://scdb.la.psu.edu/data/2026-release-01/>

What those pages say, as read on December 6, 2026: the database is a project of the Initiative on Legal Institutions and Democracy in the McCourtney Institute for Democracy, with support from Washington University in St. Louis and the National Science Foundation. Release 2026.01 was released September 7, 2026, and covers terms 1946–2025. The release page points readers to the codebook’s citation. The pages that could be read do not contain a sentence that allows commercial use.

This environment could not download the site’s raw HTML (the server returned 403, and a browser hit a Cloudflare check), so a footer badge, if it is only an image, was not read here.

A review dated November 25, 2026, which says it read the database’s own pages, reports that each page shows a Creative Commons badge linking to CC BY-NC 3.0 US: <https://creativecommons.org/licenses/by-nc/3.0/us/>. That NonCommercial term would block a monetized site.

Commercial use: not granted on the pages that could be read. Treat it as unsafe for a monetized site unless the maintainers say otherwise.

No database file is included in this project. The lean page names the database only as a validation comparison.

### Martin-Quinn scores

Andrew D. Martin and Kevin M. Quinn, “Dynamic Ideal Point Estimation via Markov Chain Monte Carlo for the U.S. Supreme Court, 1953–1999,” Political Analysis 10:134–153 (2002).

The lean page cites that paper because the offline checks compared the Split-Vote Lean Score with the Martin-Quinn scores. The Martin-Quinn scores themselves are not in this repository, and the site does not download them.

### CourtListener and the Free Law Project

- Bulk data: <https://www.courtlistener.com/help/api/bulk-data/>
- What that page says: “Our bulk data files are free of known copyright restrictions.”
- Membership API rules: <https://free.law/membership/allowed-api-usage/>
- What that page says: membership-based API access “may not be used to power a revenue-positive commercial product, service, or feature,” and commercial users should contact the Free Law Project for an agreement.

Commercial use: the API terms block a monetized product. The bulk-file sentence is about copyright, not a promise that a paid product may use the API. This project does not use either one. The Court’s own PDFs already have the opinions.

### Justia

- Terms: <https://www.justia.com/terms-of-service/>
- What those terms say: “Any unauthorized reproduction, publication, further distribution or public exhibition of the materials provided on the Service, in whole or in part, is strictly prohibited.”
- Section 12, “No resale of service”: “You agree not to reproduce, duplicate, copy, sell, trade, resell or exploit for any commercial purposes, any portion of the Service (including your Justia Account Identification), use of the Service, or access to the Service.”
- Section 18: “Justia claims no copyright in any works of the US Federal Government or US State Governments, including court documents, codes, and regulations.”
- Section 25: “JUSTIA and the Justia logo are trademarks of Justia Inc. … Without Justia’s prior permission, you agree not to display or use in any manner, the Justia Marks.”

Commercial use: Justia’s own service and editorial material, no. Federal government works, Justia says it claims no copyright in them, and this project takes those works from the Court instead of from Justia.

No Justia summary, page design, or logo is used, and the site does not link to Justia.

## Code in this repository

The program that builds the site is under the MIT license (`LICENSE`). That license covers the code. It does not change the status of the Court documents, and it does not cover the justice portraits in `public/justices/`. Do not drop an Oyez export or a Supreme Court Database file into `src/data/` if the site might be public and paid.
