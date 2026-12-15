import type { ReviewCommentEntry } from "./host-output.js";
import { publicFinding, unavailableReview } from "./public-output.js";

type Anchor = { path: string; line: number; startLine?: number };
const labels = { critical: "🔴 Blocker", important: "🟡 Important", minor: "🟢 Minor" };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function readAnchor(value: unknown): Anchor | undefined {
  if (!record(value)) return;
  const { path, line, startLine } = value;
  if (typeof path !== "string" || !path.trim() || /[\r\n]/.test(path) || !positive(line)) return;
  if (startLine == null || startLine === line) return { path, line };
  if (positive(startLine) && startLine < line) return { path, line, startLine };
}

function readFindings(output: string): unknown[] | undefined {
  const raw = output.trim();
  const fenced = /^```(?:json)?\s*\n([\s\S]*?)\n\s*```$/i.exec(raw);
  try {
    const parsed: unknown = JSON.parse(fenced?.[1] ?? raw);
    if (record(parsed) && Array.isArray(parsed.findings)) return parsed.findings;
  } catch {
    // An incomplete response must never look like a clean review.
  }
}

/** The same sanitized Markdown drives the full review and its inline comments. */
export function prepareReview(output: string, conclusion: "success" | "failure") {
  const inline: ReviewCommentEntry[] = [];
  const findings = conclusion === "success" ? readFindings(output) : undefined;
  const sections: string[] = [];
  for (const item of findings ?? []) {
    if (!record(item)) continue;
    const severity = text(item.severity).toLowerCase();
    if (severity !== "critical" && severity !== "important" && severity !== "minor") continue;
    const [title, evidence, impact, fix] = [item.title, item.evidence, item.impact, item.fix].map(text);
    if (!title || !evidence || !impact || !fix) continue;

    const anchor = readAnchor(item.anchor);
    const lines = [`### ${labels[severity]} — ${title}`];
    if (anchor) {
      const range = anchor.startLine ? `${anchor.startLine}-${anchor.line}` : String(anchor.line);
      lines.push(`\`${anchor.path}:${range}\``);
    }
    lines.push(evidence, `**Impact** ${impact}`, `**Fix** ${fix}`);
    const body = publicFinding(lines.join("\n\n"));
    if (!body) continue;
    sections.push(body);
    if (anchor) inline.push({ ...anchor, body });
  }

  if (findings?.length === 0) {
    return { body: "## Findings\n\nNo high-confidence findings.", usable: true, filtered: false, inline };
  }
  if (!sections.length) return unavailableReview(conclusion);
  return {
    body: "## Findings\n\n" + sections.join("\n\n"),
    usable: true,
    inline,
    filtered: sections.length !== findings?.length,
  };
}

/** Leave room under GitHub's comment limit for the host header and footer. */
export function reviewPages(body: string): string[] {
  const limit = 60_000;
  const pages: string[] = [];
  while (body.length > limit) {
    const boundary = body.lastIndexOf("\n\n### ", limit - 2);
    let end = boundary > 0 ? boundary + 2 : body.lastIndexOf("\n", limit - 1) + 1;
    if (!end) end = limit;
    if (/[\uD800-\uDBFF]/.test(body[end - 1])) end--;
    pages.push(body.slice(0, end));
    body = body.slice(end);
  }
  return [...pages, body];
}
