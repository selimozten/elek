import { expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { parseInputs } from "../src/github/context";
import { buildPrompt } from "../src/github/data";
import { parseElekConfig } from "../src/config";
import { parseArgs } from "../bin/elek-init.mjs";

it("uses the same Together model for setup and runtime", () => {
  const action = parse(readFileSync("action.yml", "utf8"));
  const defaults = { provider: "together", model: "deepseek-ai/DeepSeek-V4.1-Flash-1017-fast", thinking: "high" };
  expect(action.inputs.provider.default).toBe(defaults.provider);
  expect(action.inputs.thinking.default).toBe(defaults.thinking);
  expect(action.inputs.model.default).toBe("");
  expect(parseArgs([])).toMatchObject(defaults);
  expect(parseInputs()).toMatchObject(defaults);
  expect(action.outputs.summary).toBeUndefined();
  expect(action.outputs.cost_usd).toBeDefined();
});

it("includes the entire diff and policy, regardless of model or ignore paths", () => {
  const diff = "diff --git a/yarn.lock b/yarn.lock\n@@ -0,0 +1 @@\n+" + "x".repeat(500_000) + "END";
  const instructions = Array.from({ length: 54 }, (_, i) => "rule " + i + "x".repeat(600));
  const repoConfig = parseElekConfig(JSON.stringify({ instructions, ignore_paths: ["yarn.lock"] }));
  expect(repoConfig.instructions).toEqual(instructions);
  const prompt = buildPrompt({
    diff, title: "Update", body: "", author: "alex", entityNumber: 1,
    comments: [], reviewComments: [], pr: { baseRef: "main", headRef: "update" },
  }, "Review", "test", undefined, { repoConfig });
  expect(prompt.includes(diff)).toBe(true);
  expect(prompt).toContain(instructions.at(-1)!);
  expect(prompt).toContain('"findings":[]');
  expect(prompt).not.toContain("Review lenses");
});

it("reads discussion beyond ten full pages", async () => {
  const { listPages } = await import("../src/github/retry");
  const comments = await listPages("discussion", async ({ page, per_page }) => ({
    data: page <= 11 ? Array(per_page).fill(page) : ["last reply"],
  }));
  expect(comments).toHaveLength(1101);
  expect(comments.at(-1)).toBe("last reply");
});
