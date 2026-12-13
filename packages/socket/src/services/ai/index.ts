import type { AiStatus, Question, QuizzMode } from "@razzia/common/types/game"
import type {
  AiExtendRequest,
  AiGenerateRequest,
  AiReviseRequest,
  AiRevision,
} from "@razzia/common/validators/ai"
import type { QuizzValidated } from "@razzia/common/validators/quizz"
import type { AiProviderClient } from "@razzia/socket/services/ai/providers/types"
import { AI_PROVIDERS, QUESTION_TYPES } from "@razzia/common/constants"
import { aiConfig, type AiConfig } from "@razzia/socket/env"
import { AiError } from "@razzia/socket/services/ai/errors"
import { findImages } from "@razzia/socket/services/ai/images"
import {
  buildRevisePrompt,
  buildUserPrompt,
  SYSTEM_PROMPT,
} from "@razzia/socket/services/ai/prompt"
import { generateWithAnthropic } from "@razzia/socket/services/ai/providers/anthropic"
import { generateWithOpenAi } from "@razzia/socket/services/ai/providers/openai"
import {
  type GeneratedItem,
  generatedPackSchema,
  toQuizzQuestions,
} from "@razzia/socket/services/ai/schema"
import { getQuizzById } from "@razzia/socket/services/config"
import {
  badGateway,
  gatewayTimeout,
  invalidInput,
  serviceUnavailable,
  tooManyRequests,
} from "@razzia/socket/services/errors"

const DEFAULT_COOLDOWN = 5

const DEFAULT_TIME = 20

const ALL_TYPES = Object.values(QUESTION_TYPES)

const PROVIDERS: Record<AiConfig["provider"], AiProviderClient> = {
  [AI_PROVIDERS.ANTHROPIC]: generateWithAnthropic,
  [AI_PROVIDERS.OPENAI]: generateWithOpenAi,
}

/** One generation at a time per manager: they are slow and cost money. */
const inFlight = new Set<string>()

const imagesEnabled = (config: AiConfig) => config.images !== "off"

export const getAiStatus = (): AiStatus =>
  aiConfig
    ? {
        enabled: true,
        provider: aiConfig.provider,
        model: aiConfig.model,
        maxQuestions: aiConfig.maxQuestions,
        images: imagesEnabled(aiConfig),
      }
    : { enabled: false }

const requireConfig = (questionCount: number): AiConfig => {
  if (!aiConfig) {
    throw serviceUnavailable("errors:ai.disabled")
  }

  if (questionCount > aiConfig.maxQuestions) {
    throw invalidInput("errors:ai.tooManyQuestions")
  }

  return aiConfig
}

const toDomainError = (error: AiError) => {
  console.error(`AI generation failed (${error.key}): ${error.detail}`)

  if (error.key === "errors:ai.timeout") {
    return gatewayTimeout(error.key)
  }

  if (error.key === "errors:ai.rateLimited") {
    return tooManyRequests(error.key)
  }

  return badGateway(error.key)
}

const runGeneration = async (
  clientId: string,
  config: AiConfig,
  prompt: string,
) => {
  if (inFlight.has(clientId)) {
    throw tooManyRequests("errors:ai.busy")
  }

  inFlight.add(clientId)

  try {
    const raw = await PROVIDERS[config.provider](config, {
      system: SYSTEM_PROMPT,
      prompt,
    })
    const parsed = generatedPackSchema.safeParse(raw)

    if (!parsed.success) {
      throw new AiError(
        "errors:ai.invalidResponse",
        `Output does not match the pack schema: ${parsed.error.message}`,
      )
    }

    return parsed.data
  } catch (error) {
    if (error instanceof AiError) {
      throw toDomainError(error)
    }

    throw error
  } finally {
    inFlight.delete(clientId)
  }
}

/**
 * Looks up a picture for every item that asked for one. Questions whose
 * search finds nothing keep their current media (if any).
 */
const attachImages = async (
  config: AiConfig,
  items: GeneratedItem[],
  includeImages?: boolean,
): Promise<GeneratedItem[]> => {
  if (!includeImages || !imagesEnabled(config)) {
    return items
  }

  const images = await findImages(items.map((item) => item.imageQuery))

  return items.map((item, index) => {
    const media = images[index]

    return media ? { ...item, question: { ...item.question, media } } : item
  })
}

const requireQuestions = (items: GeneratedItem[]) => {
  if (items.length === 0) {
    throw badGateway("errors:ai.emptyResult")
  }
}

export interface GeneratedQuizz {
  quizz: QuizzValidated
  dropped: number
}

/** Generates a new pack. Nothing is saved: the manager reviews it first. */
export const generateQuizz = async (
  clientId: string,
  request: AiGenerateRequest,
): Promise<GeneratedQuizz> => {
  const config = requireConfig(request.questionCount)
  const pack = await runGeneration(clientId, config, buildUserPrompt(request))
  const { items, dropped } = toQuizzQuestions(
    pack.questions.slice(0, request.questionCount),
    {
      gameMode: request.gameMode,
      time: request.time,
      cooldown: DEFAULT_COOLDOWN,
    },
    request.questionTypes,
  )

  requireQuestions(items)

  const illustrated = await attachImages(config, items, request.includeImages)

  return {
    quizz: {
      gameMode: request.gameMode,
      subject: pack.subject.trim() || request.topic,
      questions: illustrated.map((item) => item.question),
    },
    dropped,
  }
}

export interface GeneratedQuestions {
  questions: Question[]
  dropped: number
}

/** Generates extra questions for an existing pack, without saving them. */
export const extendQuizz = async (
  clientId: string,
  quizzId: string,
  request: AiExtendRequest,
): Promise<GeneratedQuestions> => {
  const config = requireConfig(request.questionCount)
  const quizz = getQuizzById(quizzId)
  const pack = await runGeneration(
    clientId,
    config,
    buildUserPrompt({
      ...request,
      topic: quizz.subject,
      language: "the same language as the existing questions",
      gameMode: quizz.gameMode,
      existingQuestions: quizz.questions.map((question) => question.question),
    }),
  )
  const known = new Set(
    quizz.questions.map((q) => q.question.trim().toLowerCase()),
  )
  const { items, dropped } = toQuizzQuestions(
    pack.questions
      .filter((question) => !known.has(question.question.trim().toLowerCase()))
      .slice(0, request.questionCount),
    {
      gameMode: quizz.gameMode,
      time: request.time,
      cooldown: DEFAULT_COOLDOWN,
    },
    request.questionTypes,
  )

  requireQuestions(items)

  const illustrated = await attachImages(config, items, request.includeImages)

  return { questions: illustrated.map((item) => item.question), dropped }
}

/**
 * Settings the AI never sees (timing, scoring, input mode, media) are carried
 * over from the question a revision replaces.
 */
const mergeWithSource = (
  revised: Question,
  source: Question | undefined,
): Question => {
  if (!source) {
    return revised
  }

  const merged: Question = {
    ...revised,
    time: source.time,
    cooldown: source.cooldown,
    ...(source.maxPoints === undefined ? {} : { maxPoints: source.maxPoints }),
    ...(source.penalty === undefined ? {} : { penalty: source.penalty }),
    media: revised.media ?? source.media,
  }

  if (!merged.media) {
    delete merged.media
  }

  if (
    revised.type === QUESTION_TYPES.MULTI &&
    source.type === QUESTION_TYPES.MULTI &&
    source.options
  ) {
    merged.options = source.options
  }

  if (
    revised.type === QUESTION_TYPES.ESTIMATION &&
    revised.options &&
    "min" in revised.options &&
    source.options &&
    "inputMode" in source.options
  ) {
    merged.options = { ...revised.options, inputMode: source.options.inputMode }
  }

  return merged
}

export interface RevisedQuestions {
  revisions: AiRevision[]
  dropped: number
}

/** Rewrites a selection of questions following a free prompt. */
export const reviseQuestions = async (
  clientId: string,
  request: AiReviseRequest,
): Promise<RevisedQuestions> => {
  const config = requireConfig(request.questions.length)
  const gameMode: QuizzMode = request.gameMode
  const pack = await runGeneration(clientId, config, buildRevisePrompt(request))
  const { items, dropped } = toQuizzQuestions(
    // A model splitting questions may return more, but not without bound.
    pack.questions.slice(0, request.questions.length * 3),
    { gameMode, time: DEFAULT_TIME, cooldown: DEFAULT_COOLDOWN },
    ALL_TYPES,
  )

  requireQuestions(items)

  const isKnownSource = (index: number | null): index is number =>
    index !== null && index >= 0 && index < request.questions.length

  const illustrated = await attachImages(config, items, request.includeImages)

  return {
    revisions: illustrated.map(({ question, sourceIndex }) => {
      const source = isKnownSource(sourceIndex) ? sourceIndex : null

      return {
        sourceIndex: source,
        question: mergeWithSource(
          question,
          source === null ? undefined : request.questions[source],
        ),
      }
    }),
    dropped,
  }
}
