import { expect, it } from "bun:test";
import { prepareReview, reviewPages } from "../src/review/findings";

const finding = {
  title: "Wrong page size", severity: "important",
  evidence: "The slice stops one item early.\nIts upper bound is exclusive.",
  impact: "Each page drops one item.",
  fix: "Slice through the last item.",
  anchor: { path: "src/page.ts", startLine: 12, line: 14 },
};
const review = (...findings: unknown[]) => prepareReview(JSON.stringify({ findings }), "success");

it("renders one validated finding in both places without parsing Markdown", () => {
  const result = review(finding);
  expect(result.usable).toBe(true);
  expect(result.inline).toHaveLength(1);
  expect(result.inline[0]).toMatchObject(finding.anchor);
  for (const field of [finding.title, finding.evidence, finding.impact, finding.fix]) {
    expect(result.inline[0].body).toContain(field);
    expect(result.body).toContain(field);
  }
  expect(result.body).toContain("src/page.ts:12-14");
});

it("keeps complete findings when a sibling or position is invalid", () => {
  const result = review(null, { ...finding, anchor: { path: "src/page.ts", line: 0 } }, finding);
  expect(result.inline).toHaveLength(1);
  expect(result.body.split(finding.title)).toHaveLength(3);
  expect(review({ ...finding, anchor: null }).body).toContain(finding.fix);
  expect(review({ ...finding, anchor: { ...finding.anchor, startLine: 22 } }).inline).toEqual([]);
});

it("accepts fenced JSON and explicit empty reviews, fails closed on invalid output", () => {
  expect(prepareReview('```json\n{"findings":[]}\n```', "success").usable).toBe(true);
  expect(review().body).toContain("No high-confidence");
  for (const output of ["", "## Findings", "{}", '{"findings":[{}]}', '{"findings":null}']) {
    expect(prepareReview(output, "success").usable).toBe(false);
  }
  expect(prepareReview('{"findings":[]}', "failure").usable).toBe(false);
});

it("rejects approval claims and redacts both copies before posting", () => {
  expect(review({ ...finding, title: "Safe to merge" }).usable).toBe(false);
  const secret = "ghp_" + "x".repeat(30);
  const result = review({ ...finding, evidence: secret });
  expect(result.body).toContain("[REDACTED]");
  expect(JSON.stringify(result)).not.toContain(secret);
});

it("preserves long reviews across GitHub comments, including non-BMP characters", () => {
  const text = "x".repeat(59_999) + "🧭" + "y".repeat(50_000) + "\n\n### Important\n\n" + "z".repeat(30_000);
  const pages = reviewPages(text);
  expect(pages.join("") === text).toBe(true);
  expect(pages.every(page => page.length <= 60_000 && !/[\uD800-\uDBFF]$/.test(page))).toBe(true);
  expect(pages[2]).toStartWith("### Important");
});
