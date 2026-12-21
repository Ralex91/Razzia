import { describe, expect, it } from "vitest"
import { QUESTION_TYPES, QUIZZ_MODES } from "@razzia/common/constants"
import { buildUserPrompt } from "@razzia/socket/services/ai/prompt"
import {
  extractJson,
  type GeneratedPack,
  toQuizzQuestions as toItems,
} from "@razzia/socket/services/ai/schema"

type Raw = GeneratedPack["questions"][number]

const raw = (overrides: Partial<Raw> = {}): Raw => ({
  type: QUESTION_TYPES.SINGLE,
  question: "What is 2 + 2?",
  category: null,
  note: null,
  answers: ["3", "4", "5"],
  solutions: [1],
  estimation: null,
  ...overrides,
})

const toQuizzQuestions = (...args: Parameters<typeof toItems>) => {
  const { items, dropped } = toItems(...args)

  return { questions: items.map((item) => item.question), items, dropped }
}

const ALL_TYPES = Object.values(QUESTION_TYPES)
const QUIZ = { gameMode: QUIZZ_MODES.QUIZ, time: 20, cooldown: 5 }
const SURVEY = { gameMode: QUIZZ_MODES.SURVEY, time: 20, cooldown: 5 }

describe("toQuizzQuestions", () => {
  it("converts a valid single question with the defaults", () => {
    const { questions, dropped } = toQuizzQuestions(
      [raw({ note: " Basic maths ", category: "" })],
      QUIZ,
      ALL_TYPES,
    )

    expect(dropped).toBe(0)
    expect(questions).toEqual([
      {
        type: "single",
        question: "What is 2 + 2?",
        answers: ["3", "4", "5"],
        solutions: [1],
        note: "Basic maths",
        time: 20,
        cooldown: 5,
        aiGenerated: true,
      },
    ])
  })

  it("promotes a single question with several solutions to multi", () => {
    const { questions } = toQuizzQuestions(
      [raw({ solutions: [2, 0, 0] })],
      QUIZ,
      ALL_TYPES,
    )

    expect(questions[0]).toMatchObject({
      type: "multi",
      solutions: [0, 2],
      options: { scoringMode: "balanced" },
    })
  })

  it("drops questions it cannot repair", () => {
    const { questions, dropped } = toQuizzQuestions(
      [
        raw({ answers: ["only one"] }),
        raw({ answers: ["a", "b", "c", "d", "e"] }),
        raw({ solutions: [7] }),
        raw({ question: "   " }),
        raw({ type: QUESTION_TYPES.ESTIMATION, answers: [], solutions: [5] }),
        raw({
          type: QUESTION_TYPES.ESTIMATION,
          answers: [],
          solutions: [500],
          estimation: { min: 0, max: 100, step: 1, margin: 5 },
        }),
        raw(),
      ],
      QUIZ,
      ALL_TYPES,
    )

    expect(questions).toHaveLength(1)
    expect(dropped).toBe(6)
  })

  it("drops question types that were not requested", () => {
    const { questions } = toQuizzQuestions(
      [raw(), raw({ type: QUESTION_TYPES.MULTI, solutions: [0, 1] })],
      QUIZ,
      [QUESTION_TYPES.MULTI],
    )

    expect(questions.map((q) => q.type)).toEqual(["multi"])
  })

  it("builds estimation options and repairs a bad step", () => {
    const { questions } = toQuizzQuestions(
      [
        raw({
          type: QUESTION_TYPES.ESTIMATION,
          answers: ["ignored"],
          solutions: [1969],
          estimation: { min: 1900, max: 2000, step: 0, margin: -3 },
        }),
      ],
      QUIZ,
      ALL_TYPES,
    )

    expect(questions[0]).toMatchObject({
      type: "estimation",
      answers: [],
      solutions: [1969],
      options: {
        inputMode: "slider",
        min: 1900,
        max: 2000,
        step: 1,
        margin: 0,
      },
    })
  })

  it("strips solutions and notes in survey mode", () => {
    const { questions } = toQuizzQuestions(
      [raw({ solutions: [], note: "nope" })],
      SURVEY,
      ALL_TYPES,
    )

    expect(questions[0].solutions).toBeUndefined()
    expect(questions[0].note).toBeUndefined()
  })
})

describe("toQuizzQuestions extras", () => {
  it("keeps the image query and a valid source index", () => {
    const { items } = toQuizzQuestions(
      [
        raw({ imageQuery: " Eiffel Tower ", sourceIndex: 2 }),
        raw({ imageQuery: "", sourceIndex: 1.5 }),
        raw({ imageQuery: undefined, sourceIndex: undefined }),
      ],
      QUIZ,
      ALL_TYPES,
    )

    expect(
      items.map(({ imageQuery, sourceIndex }) => [imageQuery, sourceIndex]),
    ).toEqual([
      ["Eiffel Tower", 2],
      [undefined, null],
      [undefined, null],
    ])
  })
})

describe("extractJson", () => {
  it("reads plain, fenced and reasoning-prefixed replies", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 })
    expect(extractJson('Sure!\n```json\n{"a":2}\n```')).toEqual({ a: 2 })
    expect(
      extractJson('<think>maybe {"no":true}</think>\nHere: {"a":3} done'),
    ).toEqual({ a: 3 })
  })

  it("throws when there is no JSON object", () => {
    expect(() => extractJson("I cannot help with that")).toThrow(SyntaxError)
  })
})

describe("buildUserPrompt", () => {
  it("lists existing questions and host instructions", () => {
    const prompt = buildUserPrompt({
      topic: "Space",
      language: "French",
      gameMode: QUIZZ_MODES.QUIZ,
      questionCount: 3,
      difficulty: "easy",
      questionTypes: [QUESTION_TYPES.SINGLE],
      instructions: "For kids",
      existingQuestions: ["What is the Moon?"],
    })

    expect(prompt).toContain("Language of every text field: French")
    expect(prompt).toContain("exactly 3")
    expect(prompt).toContain("- What is the Moon?")
    expect(prompt).toContain("For kids")
    expect(prompt).not.toContain('"estimation": a question')
  })
})
