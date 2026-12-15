import { describe, expect, it } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import {
  helpText,
  main,
  parseArgs,
  planFiles,
  renderConfig,
  renderWorkflow,
  writePlannedFiles,
} from "../bin/elek-init.mjs";

describe("elek-init", () => {
  it("uses low-friction defaults for a first review workflow", () => {
    const options = parseArgs(["--provider=deepseek"]);

    expect(options.provider).toBe("deepseek");
    expect(options.model).toBe("deepseek-v4-pro");
    expect(options.secret).toBe("DEEPSEEK_API_KEY");
    expect(options.thinking).toBe("high");
    expect(options.writeConfig).toBe(true);
  });

  it("defaults to Together DeepSeek Flash with high thinking", () => {
    const options = parseArgs(["--provider=together"]);

    expect(options.provider).toBe("together");
    expect(options.model).toBe("deepseek-ai/DeepSeek-V4.1-Flash-1017-fast");
    expect(options.secret).toBe("TOGETHER_API_KEY");
    expect(options.thinking).toBe("high");
  });

  it("inherits the Action model unless the workflow pins it", () => {
    const workflow = renderWorkflow(parseArgs([]));
    expect(workflow).toContain("together_api_key:");
    expect(workflow).not.toContain("model:");
    expect(renderWorkflow(parseArgs(["--model", "custom"]))).toContain("model: custom");
    expect(renderWorkflow(parseArgs(["--model", parseArgs([]).model]))).toContain("model: deepseek-ai/");
  });

  it("previews both files as JSON without writing anything", () => {
    const dir = mkdtempSync(join(tmpdir(), "elek-init-preview-"));
    try {
      const result = Bun.spawnSync(["node", join(process.cwd(), "bin/elek-init.mjs"), "--dry-run=json"], { cwd: dir });
      expect(result.exitCode).toBe(0);
      const plan = JSON.parse(result.stdout.toString());
      expect(plan.files).toEqual(planFiles(parseArgs([])));
      expect(plan.secret).toBe("TOGETHER_API_KEY");
      expect(existsSync(join(dir, ".github"))).toBe(false);
      expect(existsSync(join(dir, ".elek.yml"))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("uses OpenCode Go defaults with the shared OpenCode key", () => {
    const options = parseArgs(["--provider=opencode-go"]);

    expect(options.provider).toBe("opencode-go");
    expect(options.model).toBe("deepseek-v4.1-flash");
    expect(options.secret).toBe("OPENCODE_API_KEY");
    expect(options.thinking).toBe("high");
    expect(renderWorkflow(options)).toContain("opencode_api_key: ${{ secrets.OPENCODE_API_KEY }}");
  });

  it("renders a safe review-only workflow", () => {
    const workflow = renderWorkflow(parseArgs([
      "--provider",
      "openrouter",
      "--model",
      "moonshotai/kimi-k2.7-code",
      "--secret",
      "OPENROUTER_API_KEY",
      "--thinking",
      "xhigh",
      "--action-ref",
      "owner/elek@v2",
    ]));

    expect(workflow).toContain("pull_request:\n    types: [opened, synchronize, reopened, ready_for_review]");
    expect(workflow).toContain("if: ${{ github.event.pull_request.head.repo.full_name == github.repository }}");
    expect(workflow).not.toContain("issue_comment");
    expect(workflow).not.toContain("issues:\n");
    // PR events review by default, so the starter needs no prompt.
    expect(workflow).not.toContain("prompt:");
    expect(workflow).toContain("contents: read");
    expect(workflow).toContain("pull-requests: write");
    expect(workflow).toContain("issues: write");
    expect(workflow).not.toContain("timeout-minutes:");
    expect(workflow).toContain("name: Checkout repository");
    expect(workflow).toContain("actions/checkout@v6.0.3");
    expect(workflow).toContain("fetch-depth: 0");
    expect(workflow).toContain("name: Run elek review");
    expect(workflow).toContain("openrouter_api_key: ${{ secrets.OPENROUTER_API_KEY }}");
    expect(workflow).toContain("provider: openrouter");
    expect(workflow).toContain("model: moonshotai/kimi-k2.7-code");
    expect(workflow).toContain("thinking: xhigh");
    expect(workflow).toContain("uses: owner/elek@v2");
    expect(workflow).toContain("config_path: .elek.yml");
    expect(workflow).not.toContain("contents: write");
  });

  it("uses the configured repo config path in the workflow", () => {
    const workflow = renderWorkflow(parseArgs(["--config-path", ".github/elek.yml"]));

    expect(workflow).toContain("config_path: .github/elek.yml");
    expect(planFiles(parseArgs(["--config-path", ".github/elek.yml"])).map((file) => file.path)).toEqual([
      ".github/workflows/elek.yml",
      ".github/elek.yml",
    ]);
  });

  it("renders repo config for one-session review policy", () => {
    const config = renderConfig();

    expect(config).not.toContain("review_strategy");
    expect(config).toContain("severity_threshold: important");
    expect(config).not.toContain("knowledge_paths:");
    expect(config).not.toContain("ignore_paths:");
    expect(config).toContain("instructions:");
    expect(config).toContain("security-sensitive behavior changes");
  });

  it("can write only the workflow when config is disabled", () => {
    const options = parseArgs(["--no-config", "true", "--config=false"]);
    const files = planFiles(options);

    expect(files.map((file) => file.path)).toEqual([".github/workflows/elek.yml"]);
    expect(renderWorkflow(options)).not.toContain("config_path:");
  });

  it("rejects workflow and config path collisions", () => {
    expect(() => planFiles(parseArgs(["--workflow", ".elek.yml", "--config-path", ".elek.yml"]))).toThrow(
      "must be different files",
    );
  });

  it("writes planned files and refuses to overwrite without --force", () => {
    const dir = mkdtempSync(join(tmpdir(), "elek-init-test-"));
    try {
      const options = parseArgs([
        "--workflow",
        ".github/workflows/review.yml",
      ]);
      const written = writePlannedFiles(options, dir);

      expect(written).toEqual([".github/workflows/review.yml", ".elek.yml"]);
      expect(existsSync(join(dir, ".github/workflows/review.yml"))).toBe(true);
      expect(readFileSync(join(dir, ".elek.yml"), "utf8")).toContain("severity_threshold: important");
      expect(() => writePlannedFiles(options, dir)).toThrow("already exists");
      expect(writePlannedFiles({ ...options, force: true }, dir)).toEqual([
        ".github/workflows/review.yml",
        ".elek.yml",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects unsupported choices before writing files", () => {
    expect(() => parseArgs(["--provider", "unknown"])).toThrow("Unsupported provider");
    expect(() => parseArgs(["--strategy", "crosscheck"])).toThrow("Unknown option");
    expect(() => parseArgs(["--max-cost-usd", "0.10"])).toThrow("Unknown option");
    expect(() => parseArgs(["--secret", "MY-SECRET"])).toThrow("valid GitHub Actions secret name");
    expect(() => parseArgs(["--secret", "GITHUB_TOKEN"])).toThrow("valid GitHub Actions secret name");
    expect(parseArgs(["--thinking", "max"]).thinking).toBe("max");
    expect(() => parseArgs(["--thinking", "ultra"])).toThrow("off, minimal, low, medium, high, xhigh, max");
    expect(() => parseArgs(["--action-ref", "owner/elek@v1\nbad"])).toThrow("non-empty action reference");
  });

  it("rejects output paths outside the repository", () => {
    expect(() => parseArgs(["--workflow", "../elek.yml"])).toThrow("inside the repository root");
    expect(() => parseArgs(["--config-path", ".github/../elek.yml"])).toThrow("inside the repository root");
    expect(() => parseArgs(["--workflow", "/tmp/elek.yml"])).toThrow("relative to the repository root");
    expect(() => parseArgs(["--config-path", "bad\npath.yml"])).toThrow("control characters");
    expect(() => parseArgs(["--workflow", " .github/workflows/elek.yml"])).toThrow("leading or trailing whitespace");
  });

  it("documents config file controls", () => {
    expect(helpText()).toContain("--config");
    expect(helpText()).toContain("--no-config");
    expect(helpText()).toContain("--thinking");
    expect(helpText()).toContain("--help, -h");
    expect(parseArgs(["--help"]).help).toBe(true);
    expect(parseArgs(["-h"]).help).toBe(true);
  });

  it("prints help and writes files from the CLI entry point", () => {
    const dir = mkdtempSync(join(tmpdir(), "elek-init-cli-test-"));
    const writes: string[] = [];
    const originalWrite = process.stdout.write;
    process.stdout.write = ((chunk: string) => {
      writes.push(chunk);
      return true;
    }) as typeof process.stdout.write;
    try {
      expect(main(["--help"], dir)).toBe(0);
      expect(main(["--provider", "openai"], dir)).toBe(0);
    } finally {
      process.stdout.write = originalWrite;
      rmSync(dir, { recursive: true, force: true });
    }

    expect(writes[0]).toContain("Create a starter elek GitHub Actions workflow.");
    expect(writes.join("")).toContain("Created .github/workflows/elek.yml and .elek.yml.");
    expect(writes.join("")).toContain("Add repository secret OPENAI_API_KEY");
  });

  it("rejects stray positional arguments", () => {
    expect(() => parseArgs(["extra"])).toThrow("Unexpected argument: extra");
  });
});

