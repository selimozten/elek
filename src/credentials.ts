/**
 * Provider credential preflight.
 *
 * Without a key Pi exits with "No API key found … Use /login", after Elek has
 * already posted a tracking comment. On fork pull_request runs GitHub
 * withholds repository secrets and grants a read-only token, so that path
 * also fails to post anything. Checking before any GitHub writes lets fork
 * runs skip cleanly and misconfigured runs fail with the input to fix.
 */

interface ProviderKey {
  /** Env vars Elek forwards to Pi for this provider; any one suffices. */
  envVars: string[];
  /** Action input that populates the env var. */
  input: string;
  /** Conventional repository secret name for the setup hint. */
  secret: string;
}

/**
 * Only providers whose key Elek wires through an action input. Other
 * providers (Bedrock, Vertex, custom models) authenticate in ways Elek cannot
 * see, so Pi stays the authority for them.
 */
const PROVIDER_KEYS: Record<string, ProviderKey> = {
  anthropic: { envVars: ["ANTHROPIC_API_KEY"], input: "anthropic_api_key", secret: "ANTHROPIC_API_KEY" },
  openai: { envVars: ["OPENAI_API_KEY"], input: "openai_api_key", secret: "OPENAI_API_KEY" },
  google: { envVars: ["GEMINI_API_KEY", "GOOGLE_API_KEY"], input: "google_api_key", secret: "GOOGLE_API_KEY" },
  deepseek: { envVars: ["DEEPSEEK_API_KEY"], input: "deepseek_api_key", secret: "DEEPSEEK_API_KEY" },
  groq: { envVars: ["GROQ_API_KEY"], input: "groq_api_key", secret: "GROQ_API_KEY" },
  mistral: { envVars: ["MISTRAL_API_KEY"], input: "mistral_api_key", secret: "MISTRAL_API_KEY" },
  together: { envVars: ["TOGETHER_API_KEY"], input: "together_api_key", secret: "TOGETHER_API_KEY" },
  xai: { envVars: ["XAI_API_KEY"], input: "xai_api_key", secret: "XAI_API_KEY" },
  openrouter: { envVars: ["OPENROUTER_API_KEY"], input: "openrouter_api_key", secret: "OPENROUTER_API_KEY" },
  opencode: { envVars: ["OPENCODE_API_KEY"], input: "opencode_api_key", secret: "OPENCODE_API_KEY" },
  "opencode-go": { envVars: ["OPENCODE_API_KEY"], input: "opencode_api_key", secret: "OPENCODE_API_KEY" },
};

/** The env vars carrying a provider's key, or undefined when Elek does not wire it. */
export function providerKeyEnvVars(provider: string): string[] | undefined {
  const id = normalizeProvider(provider);
  return Object.hasOwn(PROVIDER_KEYS, id) ? PROVIDER_KEYS[id].envVars : undefined;
}

/** Pi matches provider ids case-insensitively; so must every lookup here. */
export function normalizeProvider(provider: string): string {
  return provider.trim().toLowerCase();
}

/**
 * Providers whose default model Pi chooses when Elek passes no model: each has
 * its own key input and an entry in Pi's per-provider defaults (pinned by
 * test/credentials.test.ts against the installed Pi). opencode and
 * opencode-go share OPENCODE_API_KEY, so Pi would see both and pick across
 * them.
 */
const DEFAULT_MODEL_PROVIDERS = new Set([
  "anthropic", "openai", "google", "deepseek", "groq", "mistral", "together", "xai", "openrouter",
]);

/** Why an empty `model` input cannot run for this provider, if it cannot. */
export function missingModelProblem(provider: string, model: string): string | undefined {
  if (model || DEFAULT_MODEL_PROVIDERS.has(normalizeProvider(provider))) return undefined;
  return `Set the \`model\` input: Elek cannot choose a default model for provider "${provider}".`;
}

/** Test seam: the providers allowed to run without a model input. */
export const __defaultModelProviders = DEFAULT_MODEL_PROVIDERS;

export type CredentialPreflight =
  | { action: "continue" }
  | { action: "skip"; message: string }
  | { action: "fail"; message: string };

export interface CredentialPreflightRequest {
  provider: string;
  env: Record<string, string | undefined>;
  /** Raw GITHUB_EVENT_NAME: pull_request_target runs with the base repository's secrets. */
  rawEventName: string | undefined;
  isForkPR: boolean;
}

export function credentialPreflight(request: CredentialPreflightRequest): CredentialPreflight {
  const provider = normalizeProvider(request.provider);
  const key = Object.hasOwn(PROVIDER_KEYS, provider) ? PROVIDER_KEYS[provider] : undefined;
  if (key?.envVars.some((name) => Boolean(request.env[name]?.trim()))) {
    return { action: "continue" };
  }

  // Unmapped providers skip too: the read-only fork token cannot post a review.
  if (request.isForkPR && request.rawEventName === "pull_request") {
    return {
      action: "skip",
      message:
        `Skipping elek review: this pull request comes from a fork, and GitHub does not ` +
        `pass repository secrets or a write token to fork workflows.`,
    };
  }

  if (!key) return { action: "continue" };

  return {
    action: "fail",
    message:
      `No API key for provider "${request.provider}": ${key.envVars.join(" / ")} is empty. ` +
      `Add a repository secret (for example ${key.secret}) and pass it to the action with ` +
      `\`${key.input}: \${{ secrets.${key.secret} }}\`.`,
  };
}
