# Changelog

All notable changes to elek will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- **Migration** — The Action defaults to Together, `deepseek-ai/DeepSeek-V4.1-Flash-1017-fast`
  and high thinking. To retain the former defaults, set `provider: anthropic`
  and `thinking: medium`. Set `model` explicitly to pin your choice.
- Pi 1.10.0 receives the full available diff, discussion and base-branch guidance.
  `ignore_paths` no longer excludes patches from provider input. This can
  increase token usage. Use `knowledge_paths: []` to exclude guidance files.
- Elek renders the main review and inline comments from structured findings.
  Missing or invalid locations no longer discard a finding.
- Removed the `summary` Action output. The review stays on GitHub. The
  workflow log records skip reasons.

### Added

- `cost_usd` and the review footer report estimated cost when available.
- `elek-init --dry-run=json` previews generated files without writing them.

## [1.4.0] - 2026-11-05

### Security

- Pi reviews a copy of the reviewed commit's tracked files, including
  initialized submodules at the commits it records. It is written from raw
  git blobs, so no checkout filter runs and replace refs are ignored, and it
  leaves out `.git`, untracked files, symlinks, blobs over 8 MiB, and any
  protected name (`.env*`, `.git`, secret-, credential-, token- and
  private-key-named files). Checking paths around a live checkout could not
  be made airtight: grep and find search hidden files and apply their limits
  before any filter, so a protected file that is present can leak. The review
  fails if the copy cannot be made.
- The workspace guard now also filters `grep`, `find` and `ls` results. It
  checked only the path a tool was given, and both searches include hidden
  files, so a search of the repository root could return `.git/config` or an
  untracked `.env`. Lines naming a protected path are withheld silently: the
  output reads as if the file did not exist, so match counts cannot be used
  to spell out protected contents. A file name can contain grep's `:N: `
  delimiter, so a line is withheld when any split of it names a protected
  path; an ordinary line quoting a protected file name followed by such a
  delimiter is withheld too. Malformed grep output is withheld whole.
- Tool paths are judged the way Pi resolves them: `~`, `~/`, `file://` URLs
  and Unicode spaces are expanded first, every spelling Pi's `read` falls
  back to is checked, and protected names are matched on every path
  component and in NFKC form. On Windows, `~\` is expanded, MSYS drive paths
  are refused, and NTFS aliases (trailing dots or spaces, `::$DATA`) are
  refused.

### Changed

- Pi is 1.5.0 (was 1.1.0).
- With no `model` input, Elek passes no model to Pi and forwards only the
  selected provider's key, so Pi uses its own default model for that provider.
  Pi 1.5 read the previous empty `provider/` pattern as a literal model id.
  Providers without an Elek key input (Bedrock, Vertex, custom) and
  `opencode`/`opencode-go`, which share one key, now require `model`.
- Pi receives only the selected provider's key when Elek has an input for it.

### Fixed

- A review cut off by the model's output limit fails instead of posting as
  complete. Pi 1.5 exits 0 for it in JSON mode.
- When Pi resolves a `model` input fuzzily to a different id, the run logs a
  warning naming the model it used.
- `undici` is overridden to 8.12.4. The previous 8.10.2 override was inside
  the range of eight advisories, one of them high.

## [1.3.0] - 2026-10-16

elek is now a self-hosted GitHub Action only. The hosted GitHub App and cloud
are discontinued. This release narrows the Action to one job: a read-only
review of each pull request. It stays on v1. GitHub only warns about the
removed inputs below, so existing workflows keep running, but the inputs no
longer do anything.

### Added

- Every review applies the risk and design lenses and the candidate
  validation pass that `review_strategy: crosscheck` used to enable.
- Coverage for secret redaction, config edge cases, and token estimation.

### Changed

- elek reviews `pull_request` events only: `opened`, `synchronize`,
  `reopened`, and `ready_for_review`. Draft PRs wait until they are marked
  ready. Other events end with a warning and a `skipped` conclusion.
- `prompt` replaces only the default review request. The safety rules, review
  lenses, and response format always apply.
- The review footer shows token usage (`Token usage: 12,345 in / 678 out`)
  instead of an estimated price, and it is always shown.
- `elek-init` writes a `pull_request`-only workflow that skips fork PRs and
  no longer accepts `--strategy`.
- elek's own workflow reviews same-repository PRs with one advisory
  DeepSeek V4 Pro job.
- The docs describe the self-hosted Action only.

### Removed

- Inputs: `trigger_phrase`, `actor_filter`, `allowed_bots`, `mode`, `tools`,
  `system_prompt`, `base_branch`, `branch_prefix`, `max_turns`,
  `review_strategy`, `review_lenses`, `review_models`, `review_agent_count`,
  `advisor_model`, `advisor_thinking`, `validator_model`,
  `validator_thinking`, `show_cost`, `cost_rates`, and `max_cost_usd`.
- Outputs: `branch_name`, `session_id`, `cost_usd`, `review_summary_path`,
  and `review_summary_json`.
- `.elek.yml` keys: `review_strategy`, `review_lenses`, `review_models`,
  `review_agent_count`, `advisor_*`, `validator_*`, `cost_rates`, and
  `max_cost_usd`. elek now logs them as unknown keys.
- Comment, issue, and review-comment triggers: `@pi` mentions, the `pi` label,
  and `issues`, `issue_comment`, `pull_request_review`, and
  `pull_request_review_comment` handling.
- The `agent` and `review+edit` modes and every branch-push path.
- Review strategies (`solo`, `crosscheck`, `council`, `thermos`) and lens
  selection.
- The model price table and cost estimates.
- The `elek-analytics`, `elek-benchmark`, `elek-eval`, and `elek-feedback`
  CLIs and the review summary JSON they read.
- Hosted-service code and hooks: telemetry schema, the `eleksh[bot]` and
  `elek[bot]` trusted comment authors, `ELEK_PUBLIC_MODEL_LABEL`,
  `ELEK_TRACKING_COMMENT_ID`, and `ELEK_HEAD_REMOTE_REF`.
- The `ELEK_PI_TEXT_MODE` fallback to `pi -p`.
- `docs/LAUNCH.md`, `docs/PRODUCT_RESEARCH.md`, `docs/BRAND.md`,
  `docs/TELEMETRY.md`, `docs/example-prompt.md`, and the unused logo variants.

### Fixed

- `pull_request` opened, synchronize, reopened, and ready_for_review events
  now trigger a review without a `prompt:` input, as the README and
  `elek-init` workflow promised. Previously these runs logged "No trigger
  detected" and exited.
- Fork `pull_request` runs without a provider key, where GitHub withholds
  secrets and grants a read-only token, now exit with a notice and a
  `skipped` conclusion instead of failing after a 403 and a Pi auth error.
- A missing provider key on a same-repository run now fails before any GitHub
  writes, naming the input and secret to set.

## [1.2.3] - 2026-10-15

### Added

- `opencode-go` provider: new `opencode_api_key` Action input, passed to Pi as
  `OPENCODE_API_KEY` (OpenCode Zen and Go). `elek-init --provider opencode-go`
  generates a workflow with model `deepseek-v4.1-flash`.
- Built-in cost hint for `opencode-go/deepseek-v4.1-flash` ($0.15 / $0.60 per
  1M input/output tokens, from Pi's model catalog).

## [1.2.2] - 2026-10-10

### Changed

- Upgrade Pi from 0.84.2 to 1.1.0 while preserving the single-session review
  flow and host-side GitHub delivery.
- Disable Pi's built-in MCP discovery and project approval for noninteractive
  Action runs. Elek needs no MCP adapter, server, or generated configuration.
- Run CI on Node 24 and install from the production lockfile.
- Review selected perspectives in one native Pi session, followed by the
  Ponytail validation lens and host-side delivery.
- Give review runs a noninteractive, read-only contract so agents converge
  after verifying concrete findings.

### Added

- Provider retry counts and per-turn usage and duration in review metrics.

### Fixed

- Keep provider-default model selection working with Pi's required
  provider/model pairing.
- Pass Google API credentials through Pi's native `GEMINI_API_KEY` variable.
- Refresh runtime dependencies to clear the dependency audit.
- Fall back to live repository permissions when webhook actor-association
  data is stale, while preserving explicit allowlists and bot filters.
- Retry one confirmed transient provider transport failure without reusing a
  cached empty response.

## [1.1.4] - 2026-06-21

### Changed

- Sharpen the public README pitch around review-only AI for pull requests and
  move one-minute setup above the advanced workflow reference.
- Hide hosted/internal model names from public review footer instructions when
  `ELEK_PUBLIC_MODEL_LABEL` is configured, while preserving internal model
  labels for tracking and analytics.
- Redact configured internal model labels from public review output before
  posting comments.

### Fixed

- Strip model-prefixed run footers from model-generated public review output.

## [1.1.3] - 2026-06-19

### Added

- Brand guide documenting logo assets, palette, voice, and usage rules.
- Minimal social/brand card asset for repository and launch materials.
- Estimated token usage and review cost reporting in final comments and
  action outputs.
- `show_cost` and `cost_rates` inputs for transparent BYOK pricing.
- Product research and roadmap notes comparing elek's direction with current
  AI review tools.
- Shared review finding contract requiring severity, confidence, evidence,
  impact, and a concrete fix for surfaced findings.
- Repo-local `.elek.yml` config for review defaults, severity policy, ignored
  paths, and extra reviewer instructions.
- Zero-dependency `elek-init` setup helper for generating a starter workflow
  and repo review policy.
- Machine-readable review summary JSON output with duration, model labels,
  per-run cost, pricing source, and inline-comment posting counts.

### Changed

- Refresh elek logo, wordmark, and tracking-comment spinner with a warmer,
  more minimal identity system.
- Tighten the README hero around the review-only positioning.
- Render the elek mark and name in tracking/final review comment headers.
- Document why default workflow comments still appear as `github-actions[bot]`
  and how to use a GitHub App or bot token for a custom avatar.
- Correct agent docs to distinguish GitHub Actions workflows from Dependabot
  configuration.
- Clarify multi-agent review strategy docs and prompts around the orchestrator
  model as the final validator and posting reviewer.
- Preserve requested multi-agent review strategies for large pull requests by
  warning on size thresholds instead of silently downgrading to solo review.
- Prefer representative prioritized diff slices for large prompts so production
  files remain visible when early docs or workflow changes are large.

### Fixed

- Prevent model tool-failure narration, MCP gateway errors, internal reasoning,
  and model-owned delivery footers from being published as public review output.
- Scope sticky tracking comments to the final posting lane so reviewer models
  cannot overwrite each other's public comments.
- Normalize tracking signatures during comment updates so stale lane markers do
  not cause sticky-comment churn after strategy changes.
- Reject internal delivery chatter in MCP tracking and inline-comment handlers
  before it can be buffered or posted.
- Post structured inline finding fallbacks from the host when the model returns
  parseable findings but does not use the inline-comment tool.
- Report unknown and partially known model pricing as unknown or "at least"
  instead of implying an exact zero-cost review.
- Keep valid public review headings such as "Code Health" while still rejecting
  generic internal analysis headings.

### Removed

- Unused legacy spinner assets from the pre-elek branding pass.

## [1.1.2] - 2026-06-13

### Added

- MIT license file and security policy for vulnerability reporting.
- Weekly Dependabot maintenance for GitHub Actions and npm dependencies.
- CI audit gate for high-severity runtime dependency advisories.
- Exact top-level dependency pins for more predictable action installs.
- CodeQL code scanning workflow for JavaScript/TypeScript security analysis.

### Changed

- Hard CI and CodeQL workflows now run on every pull request so branch
  protection can require them without docs-only PRs waiting on skipped checks.
- Self-review workflow concurrency now separates pull request and issue comment
  events so bot tracking comments cannot cancel in-flight PR reviews.
- Composite action runtime installs now omit dev dependencies and avoid
  writing a transient package lockfile.
- Dependabot version-update policy now defers semver-major upgrades to manual
  migration PRs.
- Runtime MCP adapter dependency updated to `pi-mcp-adapter` 2.10.0.

## [1.1.1] - 2026-06-13

### Changed

- Switch the secondary self-review workflow to OpenRouter Kimi K2.7 Code.
- Keep the low-level `tools` input limited to legacy `agent` mode; review
  modes always use their safe mode presets.
- Refresh model examples to current Claude, OpenAI, OpenRouter, and DeepSeek
  review choices, including provider-specific reasoning-effort notes.

### Removed

- Drop the deprecated secondary-provider action input and examples; use
  OpenRouter or another supported provider instead.

### Fixed

- Align generated review prompts with the actual tool surface for `review`,
  `review+edit`, and legacy `agent` modes.
- Avoid telling `review+edit` models to run shell/git commands when MCP is
  disabled but `bash` is still unavailable.
- Warn when `crosscheck` or `council` is configured outside `mode: review`
  instead of silently falling back to solo review.

## [1.1.0] - 2026-06-13

### Added

- Elek branding assets and updated action, package, and README branding.
- `solo`, `crosscheck`, and `council` review strategies for single-model,
  multi-model, and review-council runs.
- Read-only candidate review lenses and final validator synthesis for
  cross-model review flows.

### Changed

- Default generated work branches now use the `elek/` prefix, and contributor
  docs now describe professional branch and PR naming conventions.
- Self-review workflow is advisory while the regular CI workflow remains the
  hard merge gate.
- Action/runtime dependencies moved to the maintained pi package and current
  GitHub Actions runtime packages.

### Fixed

- Inline review posting now validates diff anchors before posting.
- Buffered review comments are grouped into one GitHub review where possible,
  with a fallback issue comment when inline anchors are invalid.
- Advisory self-review prompts now tell models to verify external version
  claims before treating them as findings.

## [1.0.0] - 2026-06-13

### Added

- **Mode system** (`mode` input): `review` (default), `review+edit`, `agent`.
  Each mode picks a tool allowlist and toggles MCP injection. `review` is
  read-only with inline-comment posting; `agent` is the legacy full-bash mode.
- **Review-only MCP server** (`src/mcp/github-review-server.ts`) exposing
  exactly two tools: `create_inline_comment` and `update_tracking_comment`.
  The model can post line-specific review threads but cannot approve, merge,
  or close; that is structural, not a runtime check.
- **Iterate-on-prior-reviews**: `<comments>` block in the prompt now includes
  the bot's own previous reviews. Prompt instructs the model to open with a
  status update for each prior finding before listing new ones.
- **Animated pi-logo spinner** (SVG) for the tracking comment header,
  replacing the previous GIF. Works on fork PRs because the URL points to
  `selimozten/elek@main` rather than `${GITHUB_HEAD_REF}`.
- **CI workflow** (`.github/workflows/ci.yml`): `bun test` + `tsc --noEmit`
  on every PR.
- **AGENTS.md** + **docs/ARCHITECTURE.md** for coding agents and contributors.

### Changed

- Default tools tightened: `read,grep,find,ls,mcp` (was
  `read,write,edit,bash,grep,find,ls`).
- `pi --mode json` is the default; previously fell back to text mode after
  CI hangs were debugged.
- Tracking comment dedup now uses signature only (no bot-login filter), so
  PATs and GitHub Apps reuse the same comment instead of accumulating new
  ones.
- Final review truncation bumped from 4,000 to 60,000 chars (GitHub's
  comment limit is 65,536).

### Fixed

- Pi child-process hang in CI (8-minute zero-output stall before the 30-min
  timeout). Root cause: stdin left open with `stdio: ["pipe", ...]`. Fixed by
  switching to `stdio: ["ignore", ...]`.
- `mcp` proxy tool was filtered by the `--tools` allowlist, leaving the
  model with no path to the MCP server. Now included in `review` and
  `review+edit` modes.
- Race between progress-update and final-review-post overwrote the review
  body. `pi.ts` now `await`s `onProgress({type:"done"})` before resolving.
- `confirmed: false` opt-out was dead in production: handlers wrote the
  buffer entry without the `confirmed` field. Now propagated.
- `pulls.get()` was called even when the model supplied a `commit_id`,
  wasting one API call per inline comment. Now skipped.
- `ensureHeadSha` retried on every entry after a failure, amplifying rate
  limits. Now caches the failure.
- `parseInt` of a non-numeric `trackingCommentId` produced `NaN`. Now
  validated with `Number.isFinite`.
- `package-lock.json` no longer committed (gitignored; composite Action
  installs fresh in CI).
- Type-check (`bunx tsc --noEmit`) passes; previously had latent Octokit
  adapter mismatches.
