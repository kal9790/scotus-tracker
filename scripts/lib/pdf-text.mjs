// Read an opinion PDF with pdftotext.
//
// Poppler 24's -raw output keeps the Court's spacing and matches the
// saved record. Later Poppler builds have dropped spaces in -raw, which
// glued syllabus words together. When -raw looks poorly spaced, this
// file falls back to the default extractor, then to word boxes.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isDictionaryWord } from "./ligatures.mjs";

const execFileAsync = promisify(execFile);
const MAX_BUFFER = 20 * 1024 * 1024;

const LONG_TOKEN = /\b[A-Za-z]{22,}\b/g;
const GLUED_CITATION = /[A-Za-z],[0-9]{2,}/g;
const GLUED_FUNCTION_WORD = /\b(to|when|which|the|and)([a-z]{6,})\b/g;
const KNOWN_GLUED = /\b(?:Trumpfailed|requireseekingrecon\w*|whentheState\w*|providingbenefits\w*)\b/gi;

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
  return defects.spaceCount - defects.longTokens.length * 40 - defects.gluedCount * 4;
}

function decodeXml(value) {
  return String(value)
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function textFromBbox(xml) {
  const pages = [...String(xml).matchAll(/<page\b[^>]*>([\s\S]*?)<\/page>/g)];
  const linesOut = [];
  for (const page of pages) {
    const words = [...page[1].matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([\s\S]*?)<\/word>/g)]
      .map((match) => ({
        x: Number(match[1]),
        y: Number(match[2]),
        text: decodeXml(match[5]),
      }));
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
  return linesOut.join("\n");
}

async function runPdfToText(file, args) {
  const { stdout } = await execFileAsync("pdftotext", [...args, file, "-"], {
    maxBuffer: MAX_BUFFER,
  });
  return stdout;
}

export async function extractPdfText(file) {
  const raw = await runPdfToText(file, ["-raw"]);
  if (!looksPoorlySpaced(raw)) return raw;

  const candidates = [raw];
  try {
    candidates.push(await runPdfToText(file, []));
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
