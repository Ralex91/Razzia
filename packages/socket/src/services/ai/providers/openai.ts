import { z } from "zod"
import type { AiConfig } from "@razzia/socket/env"
import type {
  AiProviderClient,
  ProviderRequest,
} from "@razzia/socket/services/ai/providers/types"
import { AiError } from "@razzia/socket/services/ai/errors"
import {
  extractJson,
  generatedPackSchema,
} from "@razzia/socket/services/ai/schema"

type ResponseFormat = AiConfig["responseFormat"]

const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({ content: z.string().nullish() }),
      }),
    )
    .min(1),
})

const buildResponseFormat = (format: ResponseFormat) => {
  switch (format) {
    case "json_schema":
      return {
        type: "json_schema",
        json_schema: {
          name: "question_pack",
          strict: false,
          schema: z.toJSONSchema(generatedPackSchema),
        },
      }

    case "json_object":
      return { type: "json_object" }

    default:
      return undefined
  }
}

const trimSlash = (url: string) => url.replace(/\/+$/u, "")

const callCompletions = async (
  config: AiConfig,
  { system, prompt }: ProviderRequest,
  format: ResponseFormat,
): Promise<Response> => {
  const responseFormat = buildResponseFormat(format)

  try {
    return await fetch(`${trimSlash(config.baseUrl ?? "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.model,
        stream: false,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
        ...(config.maxTokens ? { max_tokens: config.maxTokens } : {}),
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }),
      signal: AbortSignal.timeout(config.timeoutMs),
    })
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AiError(
        "errors:ai.timeout",
        "OpenAI-compatible request timed out",
      )
    }

    throw new AiError(
      "errors:ai.requestFailed",
      `Could not reach ${config.baseUrl}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

const readError = async (response: Response) => {
  try {
    return (await response.text()).slice(0, 500)
  } catch {
    return ""
  }
}

/**
 * Speaks the OpenAI chat completions protocol, which OpenAI, Open WebUI,
 * Ollama, LM Studio, OpenRouter, Mistral, Groq and vLLM all expose.
 */
export const generateWithOpenAi: AiProviderClient = async (config, request) => {
  let response = await callCompletions(config, request, config.responseFormat)

  // Many local backends (often behind Open WebUI) reject `response_format`:
  // retry once without it and rely on the prompt plus lenient JSON extraction.
  if (response.status === 400 && config.responseFormat !== "none") {
    console.warn(
      `AI: provider rejected response_format "${config.responseFormat}", retrying without it`,
      await readError(response),
    )
    response = await callCompletions(config, request, "none")
  }

  if (!response.ok) {
    const detail = `HTTP ${response.status}: ${await readError(response)}`

    if (response.status === 401 || response.status === 403) {
      throw new AiError("errors:ai.authFailed", detail)
    }

    if (response.status === 429) {
      throw new AiError("errors:ai.rateLimited", detail)
    }

    throw new AiError("errors:ai.requestFailed", detail)
  }

  const completion = completionSchema.safeParse(
    await response.json().catch(() => null),
  )

  if (!completion.success) {
    throw new AiError(
      "errors:ai.invalidResponse",
      "Response is not a chat completion",
    )
  }

  const [choice] = completion.data.choices

  if (choice.finish_reason === "length") {
    throw new AiError(
      "errors:ai.truncated",
      "Response hit the token limit before completing",
    )
  }

  try {
    return extractJson(choice.message.content ?? "")
  } catch (error) {
    throw new AiError(
      "errors:ai.invalidResponse",
      error instanceof Error ? error.message : String(error),
    )
  }
}
