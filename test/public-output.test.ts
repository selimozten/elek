import { describe, expect, it } from "bun:test";
import { reviewConclusion } from "../src/review/public-output";
import { prepareReview } from "../src/review/findings";

describe("public review output filtering", () => {
  it("succeeds only after a usable review reaches GitHub", () => {
    expect(reviewConclusion("success", true, true)).toBe("success");
    expect(reviewConclusion("success", false, true)).toBe("failure");
    expect(reviewConclusion("success", true, false)).toBe("failure");
    expect(reviewConclusion("failure", true, true)).toBe("failure");
  });

  it("never publishes raw execution errors or malformed responses", () => {
    for (const conclusion of ["success", "failure"] as const) {
      const result = prepareReview("tool call failed: private diagnostics", conclusion);
      expect(result.usable).toBe(false);
      expect(result.inline).toEqual([]);
      expect(result.body).not.toContain("private diagnostics");
    }
  });

  it("keeps valid siblings while excluding narration, approvals and forged footers", () => {
    const good = { severity: "minor", title: "Lost row", evidence: "Off by one", impact: "Missing row", fix: "Include the end" };
    for (const line of [
      "## Thinking", "Let me inspect the diff", "MCP call failed", "Safe to merge", "LGTM",
      "_Token usage: 123 in / 456 out_", "[View run](https://example.org/actions/runs/123)", "<!-- elek-bot -->",
    ]) {
      const output = JSON.stringify({ findings: [{ ...good, evidence: line }, good] });
      const result = prepareReview(output, "success");
      expect(result.usable).toBe(true);
      expect(result.filtered).toBe(true);
      expect(result.body).toContain("Lost row");
      expect(result.body).not.toContain(line);
    }
  });
});
