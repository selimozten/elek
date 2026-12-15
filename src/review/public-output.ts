import { sanitize } from "./host-output.js";
import { hasInternalDeliveryMarker } from "./delivery-patterns.js";

export function reviewConclusion(
  modelConclusion: "success" | "failure",
  usable: boolean,
  delivered: boolean,
): "success" | "failure" {
  return modelConclusion === "success" && usable && delivered ? "success" : "failure";
}

export function unavailableReview(conclusion: "success" | "failure") {
  const body = conclusion === "failure"
    ? "Elek could not complete this review run. See the workflow logs for details."
    : "Elek received no usable review from the model. No findings were posted.";
  return { body, usable: false, filtered: true, inline: [] };
}

export function publicFinding(markdown: string): string | undefined {
  const body = sanitize(markdown).trim();
  if (hasInternalDeliveryMarker(body) || hasMergeApprovalLanguage(body)) return;
  if (/<!--\s*elek-(?:bot|finding)\b/i.test(body)) return;
  if (body.split("\n").some(line => isHostManagedFooterLine(line.trim()))) return;
  return body;
}

function isHostManagedFooterLine(line: string): boolean {
  return (
    /^_?(?:estimated\s+)?token\s+usage:\s+.+_?$/i.test(line) ||
    /^\[view run\]\(https?:\/\/[^)]+\/actions\/runs\/[^)]+\)$/i.test(line) ||
    /^_?\*?.+?\s+·\s+\[view run\]\(https?:\/\/[^)]+\/actions\/runs\/[^)]+\)\*?_?$/i.test(line)
  );
}

function hasMergeApprovalLanguage(text: string): boolean {
  const normalized = text.toLowerCase();
  if (/\b(?:lgtm|ship it)\b/.test(normalized)) return true;
  if (/\bsafe to merge\b/.test(normalized) && !/\b(?:not|never|isn't|is not|cannot be|should not be|unsafe)\s+safe to merge\b/.test(normalized)) {
    return true;
  }
  return false;
}
