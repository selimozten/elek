# Architecture

elek is a composite GitHub Action that wraps the Pi CLI. Each run reviews one
pull request in one read-only Pi session, and the host posts the result.

## Review flow

```mermaid
flowchart LR
    A[pull_request event] --> B[run.ts]
    B --> C[Gate: action, draft, actor, key]
    C --> D[Base-branch .elek.yml and knowledge]
    D --> E[Diff and PR conversation]
    E --> F[Prompt]
    F --> G[One Pi session: read grep find ls]
    G -->|JSON events| H[(Tracking comment)]
    G --> I[Sanitize and validate]
    I --> H
    I --> J[(Inline review comments)]
```

`src/entrypoints/run.ts` runs these steps:

1. Parse the inputs and the `pull_request` payload. Any other event ends the
   run as `skipped`.
2. Review only the `opened`, `synchronize`, `reopened`, and `ready_for_review`
   actions, and skip drafts.
3. Skip bots and actors who are not repository owners, members, or
   collaborators. A live permission lookup covers stale webhook data.
4. Check the provider key before any GitHub write. A fork PR without secrets
   ends as `skipped`. A same-repository run without a key fails and names the
   input to set.
5. Read policy and guidance from `origin/<base branch>`. Missing policy uses
   the default guidance paths. Never load policy from the PR checkout.
6. Build the diff from the checkout, or fetch it from the GitHub API.
7. Create or reuse the tracking comment, then run Pi and stream progress into
   it.
8. Sanitize the final answer, post it with a token usage line, and post the
   findings as inline comments on changed lines.

The run succeeds only when Pi succeeds, the answer is a usable review, and
GitHub accepts it.

## Pi process

`src/pi.ts` starts Pi with these flags:

- `--mode json`
- `--no-session`
- `--no-skills`
- `--no-context-files`
- `--no-approve`
- `--no-mcp`
- `--no-extensions`
- `-e src/pi-workspace-guard.ts`
- `--tools read,grep,find,ls`
- `--append-system-prompt` with the read-only reviewer contract

Pi runs in a copy of the checkout's tracked files with no `.git`, no untracked
files, and no protected names, so a search cannot reach a secret that is not
there. The workspace guard also blocks tool calls on paths outside that copy,
protected names, and symlink escapes, judging each path as Pi resolves it, and
withholds protected paths from search results. The child process gets an
environment allowlist: locale, temp directories, Pi paths, and the selected
provider's credentials. It never gets `GITHUB_TOKEN`. elek closes Pi's standard input, because Pi waits on
an open stdin pipe in JSON mode.

The runner reads the final assistant message and sums the provider-reported
tokens across turns. When the provider reports no usage, it estimates tokens
from the prompt and output length. It retries once for a confirmed transport
failure and never for other failures. `run_timeout_seconds` stops a run that
takes too long.

## Prompt

`src/github/data.ts` builds the prompt. It wraps untrusted evidence in tags:
the PR title and body, the diff, PR comments, prior review comments, and the
base-branch config and knowledge. Elek sends the full available diff and
paginates the discussion. Pi and the provider manage model context. An
`ignore_paths` rule affects reporting only. Skills enter the prompt as
base-branch text. Pi cannot discover or run checkout skills automatically.

The review request and steps follow the evidence. `src/review/contract.ts`
defines the JSON response. Each finding has a severity, title, evidence,
impact, fix and optional location.

## Public output

`src/review/findings.ts` validates each finding independently. The host
redacts token-shaped strings and rejects narration, forged footers and
approval claims. A failed run or unusable response produces a generic failure.
Only `{"findings":[]}` indicates that the review found no issues.

The host renders each finding once. It posts the full review, splitting long
reviews across GitHub comments. It also groups valid diff locations in a
`COMMENT` review. A missing location leaves the finding in the main review.
Hidden markers identify previously posted inline comments.

`src/github/comments.ts` owns the tracking comment. It reuses the newest
comment for the same provider and model, written by a trusted login, and marks
older ones as superseded.

## Security boundary

The model has read-only tools and no GitHub token. The host posts comments and
reviews with the `COMMENT` event. No code path approves, merges, closes, or
pushes. The workflow grants:

```yaml
permissions:
  contents: read
  pull-requests: write
  issues: write
```

## Main modules

| Module | Responsibility |
|---|---|
| `src/entrypoints/run.ts` | End-to-end run and GitHub delivery |
| `src/github/context.ts` | Inputs and the `pull_request` payload |
| `src/github/trigger.ts` | Which events and actors get a review |
| `src/credentials.ts` | Provider key check and fork skip |
| `src/config.ts` | `.elek.yml` parsing and base-branch loading |
| `src/github/data.ts` | Diff collection and the prompt |
| `src/review/contract.ts` | Structured response format |
| `src/pi.ts` | Pi process, JSON events, token usage, typed failures |
| `src/pi-workspace-guard.ts` | Path guard for Pi's read-only tools |
| `src/review-workspace.ts` | Tracked-files copy that Pi reviews |
| `src/review/public-output.ts` | Public output checks and delivery status |
| `src/review/findings.ts` | Finding validation, rendering and pagination |
| `src/entrypoints/post-buffered.ts` | Inline comments on changed lines |
| `src/github/comments.ts` | Tracking comment and PR review |
