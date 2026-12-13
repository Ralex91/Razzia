import { z } from "zod"
import type { Question } from "@razzia/common/types/game"
import {
  AI_DIFFICULTIES,
  AI_LIMITS,
  QUESTION_TYPES,
  QUIZZ_MODES,
} from "@razzia/common/constants"

const questionCount = z
  .number("errors:ai.invalidQuestionCount")
  .int("errors:ai.invalidQuestionCount")
  .min(AI_LIMITS.MIN_QUESTIONS, "errors:ai.invalidQuestionCount")
  .max(AI_LIMITS.MAX_QUESTIONS, "errors:ai.invalidQuestionCount")

const sharedOptions = {
  questionCount,
  difficulty: z.enum(AI_DIFFICULTIES),
  questionTypes: z
    .array(z.enum(QUESTION_TYPES))
    .min(1, "errors:ai.noQuestionType"),
  time: z
    .number("errors:ai.invalidTime")
    .int("errors:ai.invalidTime")
    .min(AI_LIMITS.MIN_TIME, "errors:ai.invalidTime")
    .max(AI_LIMITS.MAX_TIME, "errors:ai.invalidTime"),
  instructions: z
    .string()
    .trim()
    .max(AI_LIMITS.INSTRUCTIONS_MAX_LENGTH, "errors:ai.instructionsTooLong")
    .optional(),
  includeImages: z.boolean().optional(),
}

/** Asks the AI for a brand new question pack. */
export const aiGenerateValidator = z.object({
  ...sharedOptions,
  topic: z
    .string()
    .trim()
    .min(1, "errors:ai.topicEmpty")
    .max(AI_LIMITS.TOPIC_MAX_LENGTH, "errors:ai.topicTooLong"),
  language: z
    .string()
    .trim()
    .min(1, "errors:ai.languageEmpty")
    .max(AI_LIMITS.LANGUAGE_MAX_LENGTH, "errors:ai.languageEmpty"),
  gameMode: z.enum(QUIZZ_MODES),
})

/** Asks the AI for more questions to append to an existing pack. */
export const aiExtendValidator = z.object(sharedOptions)

/**
 * Questions sent to the AI editor. Loose on purpose: the editor may hold
 * half-written questions, the AI is often asked to fix exactly those.
 */
const revisableQuestion = z.looseObject({
  type: z.enum(QUESTION_TYPES),
  question: z.string(),
  answers: z.array(z.string()),
  solutions: z.array(z.number()).optional(),
})

/** Rewrites a selection of questions with a free prompt. */
export const aiReviseValidator = z.object({
  gameMode: z.enum(QUIZZ_MODES),
  subject: z.string().max(AI_LIMITS.TOPIC_MAX_LENGTH),
  questions: z
    .array(revisableQuestion)
    .min(1, "errors:ai.noSelection")
    .max(AI_LIMITS.MAX_QUESTIONS, "errors:ai.invalidQuestionCount"),
  prompt: z
    .string()
    .trim()
    .min(1, "errors:ai.promptEmpty")
    .max(AI_LIMITS.PROMPT_MAX_LENGTH, "errors:ai.instructionsTooLong"),
  includeImages: z.boolean().optional(),
})

export type AiReviseRequest = Omit<
  z.infer<typeof aiReviseValidator>,
  "questions"
> & { questions: Question[] }

/** One revised question, and which selected question it replaces. */
export interface AiRevision {
  /** Index in the request's `questions`, or null for a new question. */
  sourceIndex: number | null
  question: Question
}

export type AiGenerateRequest = z.infer<typeof aiGenerateValidator>

export type AiExtendRequest = z.infer<typeof aiExtendValidator>
