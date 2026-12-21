import Anthropic from "@anthropic-ai/sdk"
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod"
import type { AiProviderClient } from "@razzia/socket/services/ai/providers/types"
import { AiError } from "@razzia/socket/services/ai/errors"
import { generatedPackSchema } from "@razzia/socket/services/ai/schema"

export const generateWithAnthropic: AiProviderClient = async (
  config,
  { system, prompt },
) => {
  // Without AI_API_KEY the SDK falls back to ANTHROPIC_API_KEY and friends.
  const client = new Anthropic({
    ...(config.apiKey ? { apiKey: config.apiKey } : {}),
    ...(config.baseUrl ? { baseURL: config.baseUrl } : {}),
    timeout: config.timeoutMs,
  })

  try {
    const response = await client.messages.parse({
      model: config.model,
      max_tokens: config.maxTokens ?? 16000,
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: {
        format: zodOutputFormat(generatedPackSchema),
        ...(config.effort ? { effort: config.effort } : {}),
      },
    })

    if (response.stop_reason === "refusal") {
      throw new AiError("errors:ai.refused", "Model refused the request")
    }

    if (response.stop_reason === "max_tokens") {
      throw new AiError(
        "errors:ai.truncated",
        "Response hit AI_MAX_TOKENS before completing",
      )
    }

    if (!response.parsed_output) {
      throw new AiError("errors:ai.invalidResponse", "Empty structured output")
    }

    return response.parsed_output
  } catch (error) {
    if (error instanceof AiError) {
      throw error
    }

    if (error instanceof Anthropic.APIConnectionTimeoutError) {
      throw new AiError("errors:ai.timeout", error.message)
    }

    if (error instanceof Anthropic.AuthenticationError) {
      throw new AiError("errors:ai.authFailed", error.message)
    }

    if (error instanceof Anthropic.RateLimitError) {
      throw new AiError("errors:ai.rateLimited", error.message)
    }

    if (error instanceof Anthropic.APIError) {
      throw new AiError(
        "errors:ai.requestFailed",
        `Anthropic API ${error.status ?? "connection"} error: ${error.message}`,
      )
    }

    throw new AiError(
      "errors:ai.invalidResponse",
      error instanceof Error ? error.message : String(error),
    )
  }
}
