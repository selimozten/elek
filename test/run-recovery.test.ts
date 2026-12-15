import { describe, expect, it } from "bun:test";
import { reviewPromptForAttempt, runPiWithTransientRecovery } from "../src/review/run-recovery";
import { formatTokenLine } from "../src/review/usage";
import type { PiRunResult } from "../src/types";

function result(overrides: Partial<PiRunResult> = {}): PiRunResult {
  return {
    conclusion: "failure",
    output: "failed",
    usage: { inputTokens: 100, outputTokens: 20, estimated: false },
    ...overrides,
  };
}

describe("transient review recovery", () => {
  it("changes the retry prompt to bypass a cached empty response", () => {
    const prompt = "Review this pull request.";

    expect(reviewPromptForAttempt(prompt, 0)).toBe(prompt);
    expect(reviewPromptForAttempt(prompt, 1)).toContain("<provider_recovery");
    expect(reviewPromptForAttempt(prompt, 1)).not.toBe(prompt);
  });

  it("retries one HTTP/2 stream reset and aggregates both attempts", async () => {
    const attempts = [
      result({
        output: "Stream error: h2 protocol error: error reading a body from connection",
        errorKind: "transport",
      }),
      result({
        conclusion: "success",
        output: "Verdict: approve — no Blocker or Important findings",
        usage: { inputTokens: 50, outputTokens: 10, estimated: true },
      }),
    ];
    let calls = 0;

    const recovered = await runPiWithTransientRecovery(async () => attempts[calls++]!);

    expect(calls).toBe(2);
    expect(recovered).toMatchObject({
      conclusion: "success",
      output: "Verdict: approve — no Blocker or Important findings",
      usage: { inputTokens: 150, outputTokens: 30, estimated: true },
    });
  });

  it("reports retry costs only when both attempts have prices", async () => {
    const usage = { inputTokens: 100, outputTokens: 50, estimated: false };
    for (const costUsd of [0.125, undefined]) {
      const result = await runPiWithTransientRecovery(async attempt => attempt === 0
        ? { conclusion: "failure", output: "", errorKind: "transport", usage: { ...usage, costUsd } }
        : { conclusion: "success", output: '{"findings":[]}', usage: { ...usage, costUsd: 0.25 } });
      expect(result.usage.costUsd).toBe(costUsd === undefined ? undefined : 0.375);
      expect(formatTokenLine(result.usage).includes("$0.3750")).toBe(costUsd !== undefined);
    }
  });

  it("does not retry an empty model completion", async () => {
    const attempts = [
      result({ output: "pi exited with code 0", errorKind: "empty" }),
      result({
        conclusion: "success",
        output: "Verdict: approve — no Blocker or Important findings",
      }),
    ];
    let calls = 0;
    const attemptNumbers: number[] = [];

    const recovered = await runPiWithTransientRecovery(async (attempt) => {
      attemptNumbers.push(attempt);
      return attempts[calls++]!;
    });

    expect(calls).toBe(1);
    expect(attemptNumbers).toEqual([0]);
    expect(recovered.conclusion).toBe("failure");
    expect(recovered.errorKind).toBe("empty");
  });

  it("does not retry model, policy, or timeout failures", async () => {
    for (const output of [
      "pi timed out after 600s",
      "Required review lanes failed: design",
      "Unauthorized",
    ]) {
      let calls = 0;
      const failed = await runPiWithTransientRecovery(async () => {
        calls++;
        return result({ output });
      });

      expect(calls).toBe(1);
      expect(failed.output).toBe(output);
    }
  });
});
