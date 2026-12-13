import { z } from "zod"
import type { Question, QuizzMode } from "@razzia/common/types/game"
import {
  ESTIMATION_INPUT_MODES,
  MAX_ANSWERS,
  MIN_ANSWERS,
  QUESTION_TYPES,
  QUIZZ_MODES,
  SCORING_MODES,
} from "@razzia/common/constants"
import { quizzValidator } from "@razzia/common/validators/quizz"

/**
 * What the model is asked to return. Deliberately loose (no min/max, optional
 * fields may be null or missing) so it fits every provider's structured-output
 * dialect and small local models: the real rules are enforced afterwards by
 * `toQuizzQuestions`.
 */
export const generatedPackSchema = z.object({
  subject: z.string().describe("Short, catchy title of the question pack"),
  questions: z.array(
    z.object({
      type: z.enum(QUESTION_TYPES),
      question: z.string(),
      category: z
        .string()
        .nullish()
        .describe("Optional round name shared by consecutive questions"),
      note: z
        .string()
        .nullish()
        .describe("One sentence explaining the answer, shown after reveal"),
      answers: z
        .array(z.string())
        .describe("2 to 4 options for single/multi, empty for estimation"),
      solutions: z
        .array(z.number())
        .describe(
          "0-based indexes of the correct answers, or the single expected value for estimation",
        ),
      estimation: z
        .object({
          min: z.number(),
          max: z.number(),
          step: z.number(),
          margin: z.number(),
        })
        .nullish()
        .describe("Slider bounds, only for estimation questions"),
      imageQuery: z
        .string()
        .nullish()
        .describe(
          "A few English keywords to find a matching picture, or null for no picture",
        ),
      sourceIndex: z
        .number()
        .nullish()
        .describe(
          "When revising: index of the input question this one replaces, null for a new question",
        ),
    }),
  ),
})

export type GeneratedPack = z.infer<typeof generatedPackSchema>

type GeneratedQuestion = GeneratedPack["questions"][number]

/** A usable question, plus what is needed to finish it. */
export interface GeneratedItem {
  question: Question
  imageQuery?: string
  sourceIndex: number | null
}

export interface QuestionDefaults {
  gameMode: QuizzMode
  time: number
  cooldown: number
}

const cleanText = (value: string | null | undefined) => {
  const text = value?.trim()

  return text === "" ? undefined : text
}

const toChoiceQuestion = (
  raw: GeneratedQuestion,
  base: Omit<Question, "type" | "answers">,
  isQuiz: boolean,
): Question | null => {
  const answers = raw.answers.map((answer) => answer.trim()).filter(Boolean)

  if (answers.length < MIN_ANSWERS || answers.length > MAX_ANSWERS) {
    return null
  }

  const solutions = [
    ...new Set(
      raw.solutions.filter(
        (index) =>
          Number.isInteger(index) && index >= 0 && index < answers.length,
      ),
    ),
  ].sort((a, b) => a - b)

  // A model that marks several answers on a "single" question is promoted to
  // "multi" rather than silently losing correct answers.
  const type =
    raw.type === QUESTION_TYPES.SINGLE && solutions.length > 1
      ? QUESTION_TYPES.MULTI
      : raw.type

  if (isQuiz && solutions.length === 0) {
    return null
  }

  return {
    ...base,
    type,
    answers,
    ...(isQuiz ? { solutions } : {}),
    ...(type === QUESTION_TYPES.MULTI
      ? { options: { scoringMode: SCORING_MODES.BALANCED } }
      : {}),
  }
}

const toEstimationQuestion = (
  raw: GeneratedQuestion,
  base: Omit<Question, "type" | "answers">,
  isQuiz: boolean,
): Question | null => {
  if (!raw.estimation) {
    return null
  }

  const { min, max, margin } = raw.estimation
  const step = raw.estimation.step > 0 ? raw.estimation.step : 1
  const solution = raw.solutions.at(0)

  if (isQuiz && (solution === undefined || solution < min || solution > max)) {
    return null
  }

  return {
    ...base,
    type: QUESTION_TYPES.ESTIMATION,
    answers: [],
    ...(isQuiz && solution !== undefined ? { solutions: [solution] } : {}),
    options: {
      inputMode: ESTIMATION_INPUT_MODES.SLIDER,
      min,
      max,
      step,
      margin: Math.max(0, margin),
    },
  }
}

const isValidQuestion = (question: Question, gameMode: QuizzMode) =>
  quizzValidator.safeParse({
    gameMode,
    subject: "check",
    questions: [question],
  }).success

/**
 * Turns the model output into questions Razzia accepts. Anything that cannot
 * be repaired is dropped (and counted) instead of failing the whole pack.
 */
export const toQuizzQuestions = (
  raw: GeneratedQuestion[],
  { gameMode, time, cooldown }: QuestionDefaults,
  allowedTypes: Array<Question["type"]>,
): { items: GeneratedItem[]; dropped: number } => {
  const isQuiz = gameMode === QUIZZ_MODES.QUIZ

  const items = raw.flatMap((item): GeneratedItem[] => {
    const question = cleanText(item.question)

    if (!question || !allowedTypes.includes(item.type)) {
      return []
    }

    const category = cleanText(item.category)
    const note = isQuiz ? cleanText(item.note) : undefined
    const base = {
      question,
      cooldown,
      time,
      aiGenerated: true,
      ...(category ? { category } : {}),
      ...(note ? { note } : {}),
    }

    const converted =
      item.type === QUESTION_TYPES.ESTIMATION
        ? toEstimationQuestion(item, base, isQuiz)
        : toChoiceQuestion(item, base, isQuiz)

    if (!converted || !isValidQuestion(converted, gameMode)) {
      return []
    }

    return [
      {
        question: converted,
        imageQuery: cleanText(item.imageQuery),
        sourceIndex:
          typeof item.sourceIndex === "number" &&
          Number.isInteger(item.sourceIndex)
            ? item.sourceIndex
            : null,
      },
    ]
  })

  return { items, dropped: raw.length - items.length }
}

/**
 * Pulls a JSON object out of a free-form model reply: strips reasoning blocks
 * (`<think>`) and markdown fences, then takes the outermost `{...}`.
 */
export const extractJson = (text: string): unknown => {
  const withoutThinking = text.replace(/<think>[\s\S]*?<\/think>/giu, "")
  const fenced = /```(?:json)?\s*([\s\S]*?)```/iu.exec(withoutThinking)
  const candidate = fenced?.[1] ?? withoutThinking
  const start = candidate.indexOf("{")
  const end = candidate.lastIndexOf("}")

  if (start === -1 || end <= start) {
    throw new SyntaxError("No JSON object in the response")
  }

  return JSON.parse(candidate.slice(start, end + 1))
}
