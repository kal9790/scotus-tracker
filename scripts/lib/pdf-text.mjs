// Read an opinion PDF with pdftotext.
//
// Poppler 24's -raw output keeps the Court's spacing and matches the
// saved record. Later Poppler builds have dropped spaces in -raw, which
// glued syllabus words together. When -raw looks poorly spaced, this
// file falls back to the default extractor, then to word boxes.
//
// Preliminary-print PDFs stamp "Page Proof Pending Publication" as a
// watermark whose baseline sits on the last syllabus line. Word-box
// reading order then mixes those four words into the vote passage.
// Drop the watermark by position, and strip any leftover header tokens
// from every extractor.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isDictionaryWord } from "./ligatures.mjs";

const execFileAsync = promisify(execFile);
const MAX_BUFFER = 20 * 1024 * 1024;

const LONG_TOKEN = /\b[A-Za-z]{22,}\b/g;
// A missing space in "Phillips,524" is a glued citation. A footnote
// marker such as "abandoned,15" is ordinary syllabus text.
const GLUED_CITATION = /[A-Z][A-Za-z.]{0,24},[0-9]{2,}/g;
const GLUED_FUNCTION_WORD = /\b(to|when|which|the|and)([a-z]{6,})\b/g;
const KNOWN_GLUED = /\b(?:Trumpfailed|requireseekingrecon\w*|whentheState\w*|providingbenefits\w*)\b/gi;
const PAGE_PROOF_WORDS = ["Page", "Proof", "Pending", "Publication"];

export function gluedWordTokens(text) {
  const found = [];
  const pattern = new RegExp(GLUED_FUNCTION_WORD.source, "g");
  let match = pattern.exec(String(text || ""));
  while (match) {
    const token = match[0];
    if (!isDictionaryWord(token) && isDictionaryWord(match[2])) found.push(token);
    match = pattern.exec(String(text || ""));
  }
  return found;
}

export function spacingDefects(text) {
  const value = String(text || "");
  const longTokens = (value.match(LONG_TOKEN) || []).filter((token) => !/^https?/i.test(token));
  const glued = [
    ...(value.match(GLUED_CITATION) || []),
    ...gluedWordTokens(value),
    ...(value.match(KNOWN_GLUED) || []),
  ];
  return {
    longTokens,
    gluedCount: glued.length,
    spaceCount: (value.match(/ /g) || []).length,
  };
}

export function looksPoorlySpaced(text) {
  const defects = spacingDefects(text);
  if (defects.longTokens.length > 0) return true;
  if (defects.gluedCount > 0) return true;
  return false;
}

export function spacingScore(text) {
  const defects = spacingDefects(text);
  const headerPenalty = pageProofHeaderPresent(text) ? 200 : 0;
  return defects.spaceCount - defects.longTokens.length * 40 - defects.gluedCount * 4 - headerPenalty;
}

export function pageProofHeaderPresent(text) {
  const value = String(text || "");
  if (/Page\s+Proof\s+Pending\s+Publication/i.test(value)) return true;
  if (/\bProof\b/.test(value) && /\bPending\b/.test(value) && /\bPublication\b/.test(value)) return true;
  return false;
}

function standaloneIndex(text, token, from = 0) {
  const pattern = new RegExp(`\\b${token}\\b`, "g");
  pattern.lastIndex = from;
  const match = pattern.exec(text);
  return match ? { index: match.index, length: token.length } : null;
}

// Remove Page / Proof / Pending / Publication when those four capitalised
// tokens appear in that order, even if syllabus words sit between them.
function stripInterleavedPageProof(text) {
  let result = String(text || "");
  for (let guard = 0; guard < 40; guard += 1) {
    const hits = [];
    let from = 0;
    for (const token of PAGE_PROOF_WORDS) {
      const hit = standaloneIndex(result, token, from);
      if (!hit) break;
      hits.push(hit);
      from = hit.index + hit.length;
    }
    if (hits.length !== PAGE_PROOF_WORDS.length) break;
    for (let index = hits.length - 1; index >= 0; index -= 1) {
      const hit = hits[index];
      result = `${result.slice(0, hit.index)} ${result.slice(hit.index + hit.length)}`;
    }
  }
  return result;
}

export function stripPageProofArtifacts(text) {
  let result = String(text || "");
  result = result.replace(/Page\s+Proof\s+Pending\s+Publication/gi, " ");
  result = result.replace(/Proof\s+Pending\s+Publication/gi, " ");
  result = stripInterleavedPageProof(result);
  return result.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}

function decodeXml(value) {
  return String(value)
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function dropPageProofWatermark(words) {
  const dropped = new Set();
  for (let index = 0; index < words.length; index += 1) {
    if (dropped.has(index) || words[index].text !== "Page") continue;
    const group = [index];
    let cursor = index;
    let complete = true;
    for (const token of PAGE_PROOF_WORDS.slice(1)) {
      const next = words.findIndex((word, wordIndex) => (
        !dropped.has(wordIndex)
        && !group.includes(wordIndex)
        && word.text === token
        && Math.abs(word.y - words[index].y) <= 3
        && word.x > words[cursor].x
      ));
      if (next < 0) {
        complete = false;
        break;
      }
      group.push(next);
      cursor = next;
    }
    if (!complete) continue;
    for (const wordIndex of group) dropped.add(wordIndex);
  }
  return words.filter((_, index) => !dropped.has(index));
}

export function textFromBbox(xml) {
  const pages = [...String(xml).matchAll(/<page\b[^>]*>([\s\S]*?)<\/page>/g)];
  const linesOut = [];
  for (const page of pages) {
    const words = dropPageProofWatermark(
      [...page[1].matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([\s\S]*?)<\/word>/g)]
        .map((match) => ({
          x: Number(match[1]),
          y: Number(match[2]),
          text: decodeXml(match[5]),
        })),
    );
    words.sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [];
    for (const word of words) {
      if (!lines.length || Math.abs(word.y - lines[lines.length - 1][0].y) > 2) lines.push([word]);
      else lines[lines.length - 1].push(word);
    }
    for (const line of lines) {
      line.sort((a, b) => a.x - b.x);
      linesOut.push(line.map((word) => word.text).join(" "));
    }
    linesOut.push("");
  }
  return stripPageProofArtifacts(linesOut.join("\n"));
}

async function runPdfToText(file, args) {
  const { stdout } = await execFileAsync("pdftotext", [...args, file, "-"], {
    maxBuffer: MAX_BUFFER,
  });
  return stdout;
}

export async function extractPdfText(file) {
  const raw = stripPageProofArtifacts(await runPdfToText(file, ["-raw"]));
  if (!looksPoorlySpaced(raw) && !pageProofHeaderPresent(raw)) return raw;

  const candidates = [raw];
  try {
    candidates.push(stripPageProofArtifacts(await runPdfToText(file, [])));
  } catch {
    // Default extractor is optional.
  }
  try {
    candidates.push(textFromBbox(await runPdfToText(file, ["-bbox"])));
  } catch {
    // Word-box extractor is optional.
  }

  return candidates.reduce((best, next) => (spacingScore(next) > spacingScore(best) ? next : best));
}
