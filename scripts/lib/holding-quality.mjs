// Guardrails for syllabus holdings. A refresh must not replace a readable
// saved holding with glued words, a running header, or a dropped ligature.

const PAGE_PROOF = /Page\s+Proof\s+Pending\s+Publication/i;
const PAGE_PROOF_TOKENS = ["Proof", "Pending", "Publication"];
const LONG_TOKEN = /\b[A-Za-z]{22,}\b/;
const GLUED_WORDS = /\b(?:toelectoral|Trumpfailed|requireseekingrecon|whentheState|providingbenefits)\b/i;
const LIGATURE_TYPOS = [
  /\baffrmance\b/i,
  /\bfatly\b/,
  /\bChafn\b/,
  /\bChaffn\b/,
  /\bfactfnd(?:er|ers|ing)?\b/i,
  /\bGranfnanciera\b/,
  /\bfleatures\b/i,
  /\bflesharing\b/,
  /\bfle-sharing\b/,
  /\bfurry of\b/i,
  /\bineffcatious\b/i,
  /\b(?:Americancontrolled|Blockburgersurmounting|constructiverealization|individualizedexplanation)\b/,
  /\bfulfll(?:s|ed|ing)?\b/i,
  /\bpostconfnement\b/i,
  /\bDatafux\b/,
  /\bcon-fates\b/i,
  /\bHilfger\b/,
  /\brecodifed\b/i,
  /\bnonsuperfuous\b/i,
  /\bantitraffcking\b/i,
  /\bineffcatious\b/i,
  /\b(?:New York State Rife|semiautomatic rife|rifes)\b/,
  /\brife(?:'s)?\b/,
  /\bflings?\b/,
  /(?:^|[^0-9])\bft\b/,
];

function scatteredPageProof(text) {
  const value = String(text || "");
  return PAGE_PROOF_TOKENS.every((token) => new RegExp(`\\b${token}\\b`).test(value));
}

export function holdingDefects(text) {
  const value = String(text || "");
  const defects = [];
  if (!value) return defects;
  if (PAGE_PROOF.test(value) || scatteredPageProof(value)) defects.push("page-proof-header");
  if (LONG_TOKEN.test(value)) defects.push("run-together-token");
  if (GLUED_WORDS.test(value)) defects.push("glued-words");
  for (const pattern of LIGATURE_TYPOS) {
    if (pattern.test(value)) {
      defects.push(`ligature:${pattern}`);
      break;
    }
  }
  return defects;
}

export function holdingLooksDegraded(text) {
  return holdingDefects(text).length > 0;
}

export function preferSavedHolding(previousHolding, nextHolding) {
  if (!previousHolding) return false;
  if (!nextHolding) return true;
  const previousBad = holdingLooksDegraded(previousHolding);
  const nextBad = holdingLooksDegraded(nextHolding);
  if (nextBad && !previousBad) return true;
  return false;
}
