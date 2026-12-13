import { randomBytes } from "crypto"
import z from "zod"
import type { AiProvider } from "@razzia/common/types/game"
import { AI_PROVIDERS } from "@razzia/common/constants"

const MIN_SECRET_LENGTH = 32

const optional = (schema: z.ZodString) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional())

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value)

const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess(emptyToUndefined, z.coerce.number().pipe(schema).optional())

export const AI_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const

export const AI_IMAGE_SOURCES = ["wikimedia", "off"] as const

export const AI_RESPONSE_FORMATS = [
  "json_schema",
  "json_object",
  "none",
] as const

const DEFAULT_ANTHROPIC_MODEL = "claude-opus-5-5"

const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1"

const envSchema = z
  .object({
    MANAGER_PASSWORD: optional(
      z.string().min(1, "MANAGER_PASSWORD cannot be empty"),
    ),
    JWT_SECRET: optional(
      z
        .string()
        .min(
          MIN_SECRET_LENGTH,
          `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`,
        ),
    ),
    GAME_SPEED: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.coerce
        .number()
        .positive("GAME_SPEED must be a positive number")
        .default(1),
    ),
    AI_PROVIDER: z.preprocess(
      (value) =>
        typeof value === "string" && value !== ""
          ? value.toLowerCase()
          : undefined,
      z
        .enum(AI_PROVIDERS, {
          error: `AI_PROVIDER must be one of: ${Object.values(AI_PROVIDERS).join(", ")}`,
        })
        .optional(),
    ),
    AI_API_KEY: optional(z.string()),
    AI_MODEL: optional(z.string()),
    AI_BASE_URL: z.preprocess(
      emptyToUndefined,
      z.url("AI_BASE_URL must be a valid URL").optional(),
    ),
    AI_MAX_TOKENS: optionalNumber(
      z.number().int().positive("AI_MAX_TOKENS must be a positive integer"),
    ),
    AI_TIMEOUT: optionalNumber(
      z.number().positive("AI_TIMEOUT must be a positive number of seconds"),
    ),
    AI_MAX_QUESTIONS: optionalNumber(
      z
        .number()
        .int()
        .min(1, "AI_MAX_QUESTIONS must be between 1 and 50")
        .max(50, "AI_MAX_QUESTIONS must be between 1 and 50"),
    ),
    AI_EFFORT: z.preprocess(
      emptyToUndefined,
      z
        .enum(AI_EFFORTS, {
          error: `AI_EFFORT must be one of: ${AI_EFFORTS.join(", ")}`,
        })
        .optional(),
    ),
    AI_RESPONSE_FORMAT: z.preprocess(
      emptyToUndefined,
      z
        .enum(AI_RESPONSE_FORMATS, {
          error: `AI_RESPONSE_FORMAT must be one of: ${AI_RESPONSE_FORMATS.join(", ")}`,
        })
        .default("json_schema"),
    ),
    AI_IMAGES: z.preprocess(
      (value) =>
        typeof value === "string" && value !== ""
          ? value.toLowerCase()
          : undefined,
      z
        .enum(AI_IMAGE_SOURCES, {
          error: `AI_IMAGES must be one of: ${AI_IMAGE_SOURCES.join(", ")}`,
        })
        .default("wikimedia"),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.AI_PROVIDER === AI_PROVIDERS.OPENAI && !env.AI_MODEL) {
      ctx.addIssue({
        code: "custom",
        path: ["AI_MODEL"],
        message: "AI_MODEL is required when AI_PROVIDER is openai",
      })
    }
  })

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  throw new Error(
    `Invalid environment:\n${parsed.error.issues
      .map((issue) => `  - ${issue.message}`)
      .join("\n")}`,
  )
}

export const managerPassword = parsed.data.MANAGER_PASSWORD

export const gameSpeed = parsed.data.GAME_SPEED

export const jwtSecret =
  parsed.data.JWT_SECRET ?? randomBytes(32).toString("hex")

export interface AiConfig {
  provider: AiProvider
  /** Left undefined for local servers that need no key. */
  apiKey?: string
  model: string
  baseUrl?: string
  /** Undefined means the provider default (only sent when set for OpenAI). */
  maxTokens?: number
  timeoutMs: number
  maxQuestions: number
  effort?: (typeof AI_EFFORTS)[number]
  responseFormat: (typeof AI_RESPONSE_FORMATS)[number]
  images: (typeof AI_IMAGE_SOURCES)[number]
}

const buildAiConfig = (env: typeof parsed.data): AiConfig | null => {
  if (!env.AI_PROVIDER) {
    return null
  }

  const isAnthropic = env.AI_PROVIDER === AI_PROVIDERS.ANTHROPIC

  return {
    provider: env.AI_PROVIDER,
    apiKey: env.AI_API_KEY,
    model: env.AI_MODEL ?? DEFAULT_ANTHROPIC_MODEL,
    baseUrl:
      env.AI_BASE_URL ?? (isAnthropic ? undefined : DEFAULT_OPENAI_BASE_URL),
    maxTokens: env.AI_MAX_TOKENS ?? (isAnthropic ? 16000 : undefined),
    timeoutMs: (env.AI_TIMEOUT ?? 180) * 1000,
    maxQuestions: env.AI_MAX_QUESTIONS ?? 30,
    effort: env.AI_EFFORT,
    responseFormat: env.AI_RESPONSE_FORMAT,
    images: env.AI_IMAGES,
  }
}

/** Null when no AI provider is configured: AI features are then hidden. */
export const aiConfig = buildAiConfig(parsed.data)
