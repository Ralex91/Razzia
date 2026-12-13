import fs from "fs"
import { StatusCodes } from "http-status-codes"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { Question } from "@razzia/common/types/game"
import { QUIZZ_MODES, SESSION_ROLES } from "@razzia/common/constants"
import { app } from "@razzia/socket/app"
import { AiError } from "@razzia/socket/services/ai/errors"
import { mintToken } from "@razzia/socket/services/auth"
import { getPath, initConfig, saveQuizz } from "@razzia/socket/services/config"
import { createQuestion, createQuizz } from "@razzia/socket/test/fixtures"

const env = vi.hoisted(() => ({
  aiConfig: null as null | Record<string, unknown>,
}))

const provider = vi.hoisted(() => ({ generate: vi.fn() }))

const images = vi.hoisted(() => ({ find: vi.fn() }))

vi.mock("@razzia/socket/env", async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>()

  return {
    ...original,
    get aiConfig() {
      return env.aiConfig
    },
  }
})

vi.mock("@razzia/socket/services/ai/providers/openai", () => ({
  generateWithOpenAi: provider.generate,
}))

vi.mock("@razzia/socket/services/ai/images", () => ({
  findImages: images.find,
}))

const CONFIG = {
  provider: "openai",
  model: "llama3.1:8b",
  baseUrl: "http://openwebui.local/api",
  timeoutMs: 1000,
  maxQuestions: 10,
  responseFormat: "json_schema",
  images: "wikimedia",
}

const GENERATE_BODY = {
  topic: "Space",
  language: "English",
  gameMode: QUIZZ_MODES.QUIZ,
  questionCount: 2,
  difficulty: "easy",
  questionTypes: ["single"],
  time: 15,
}

const rawQuestion = (question: string, extra: object = {}) => ({
  type: "single",
  question,
  category: null,
  note: null,
  answers: ["Yes", "No"],
  solutions: [0],
  estimation: null,
  ...extra,
})

let managerToken = ""

const request = (path: string, body?: unknown, token = managerToken) =>
  app.request(`/api${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

beforeAll(async () => {
  managerToken = (await mintToken("manager", SESSION_ROLES.MANAGER)).token
})

beforeEach(() => {
  fs.rmSync(getPath(), { recursive: true, force: true })
  initConfig()
  env.aiConfig = CONFIG
  provider.generate.mockReset()
  images.find.mockReset()
})

describe("ai api", () => {
  it("requires a manager session", async () => {
    const { token } = await mintToken("player", SESSION_ROLES.PLAYER)

    expect((await request("/ai/status", undefined, token)).status).toBe(
      StatusCodes.UNAUTHORIZED,
    )
  })

  it("reports the status without leaking the key", async () => {
    env.aiConfig = { ...CONFIG, apiKey: "secret" }

    const status: unknown = await (await request("/ai/status")).json()

    expect(status).toEqual({
      enabled: true,
      provider: "openai",
      model: "llama3.1:8b",
      maxQuestions: 10,
      images: true,
    })
  })

  it("is disabled without configuration", async () => {
    env.aiConfig = null

    expect(await (await request("/ai/status")).json()).toEqual({
      enabled: false,
    })

    const response = await request("/ai/generate", GENERATE_BODY)

    expect(response.status).toBe(StatusCodes.SERVICE_UNAVAILABLE)
    expect(await response.json()).toEqual({ error: "errors:ai.disabled" })
  })

  it("generates a draft pack without saving it", async () => {
    provider.generate.mockResolvedValue({
      subject: "Space Quiz",
      questions: [
        rawQuestion("Is the Sun a star?"),
        { ...rawQuestion("Broken"), answers: ["only"] },
        rawQuestion("Is Pluto a planet?"),
      ],
    })

    const response = await request("/ai/generate", GENERATE_BODY)
    const body = (await response.json()) as {
      quizz: { subject: string; questions: Question[] }
      dropped: number
    }

    expect(response.status).toBe(StatusCodes.OK)
    expect(body.quizz.subject).toBe("Space Quiz")
    // Truncated to questionCount before the broken one is dropped.
    expect(body.quizz.questions.map((q) => q.question)).toEqual([
      "Is the Sun a star?",
    ])
    expect(body.quizz.questions[0].time).toBe(15)
    expect(body.dropped).toBe(1)
    expect(fs.readdirSync(getPath("quizz"))).toEqual(["example.json"])
  })

  it("validates the request", async () => {
    const response = await request("/ai/generate", {
      ...GENERATE_BODY,
      questionTypes: [],
    })

    expect(response.status).toBe(StatusCodes.BAD_REQUEST)
    expect(await response.json()).toEqual({ error: "errors:ai.noQuestionType" })
  })

  it("refuses more questions than AI_MAX_QUESTIONS", async () => {
    const response = await request("/ai/generate", {
      ...GENERATE_BODY,
      questionCount: 11,
    })

    expect(await response.json()).toEqual({
      error: "errors:ai.tooManyQuestions",
    })
    expect(provider.generate).not.toHaveBeenCalled()
  })

  it("maps provider failures to error keys", async () => {
    provider.generate.mockRejectedValue(
      new AiError("errors:ai.timeout", "slow"),
    )
    vi.spyOn(console, "error").mockImplementation(() => undefined)

    const response = await request("/ai/generate", GENERATE_BODY)

    expect(response.status).toBe(StatusCodes.GATEWAY_TIMEOUT)
    expect(await response.json()).toEqual({ error: "errors:ai.timeout" })
  })

  it("rejects malformed model output", async () => {
    provider.generate.mockResolvedValue({ nope: true })
    vi.spyOn(console, "error").mockImplementation(() => undefined)

    const response = await request("/ai/generate", GENERATE_BODY)

    expect(response.status).toBe(StatusCodes.BAD_GATEWAY)
    expect(await response.json()).toEqual({
      error: "errors:ai.invalidResponse",
    })
  })

  it("runs one generation at a time per manager", async () => {
    let release: () => void = () => undefined
    provider.generate.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({ subject: "S", questions: [rawQuestion("Q?")] })
        }),
    )

    const first = request("/ai/generate", GENERATE_BODY)

    await vi.waitFor(() => expect(provider.generate).toHaveBeenCalled())

    const second = await request("/ai/generate", GENERATE_BODY)

    expect(second.status).toBe(StatusCodes.TOO_MANY_REQUESTS)
    release()
    expect((await first).status).toBe(StatusCodes.OK)
  })

  it("extends a pack with new, non-duplicated questions", async () => {
    const { id } = saveQuizz(
      createQuizz([createQuestion({ question: "Is the Sun a star?" })]),
    )

    provider.generate.mockResolvedValue({
      subject: "ignored",
      questions: [
        rawQuestion("is the sun a star?"),
        rawQuestion("Is Mars red?"),
      ],
    })

    const response = await request(`/ai/quizz/${id}/questions`, {
      questionCount: 2,
      difficulty: "mixed",
      questionTypes: ["single"],
      time: 20,
    })
    const body = (await response.json()) as { questions: Question[] }

    expect(response.status).toBe(StatusCodes.OK)
    expect(body.questions.map((q) => q.question)).toEqual(["Is Mars red?"])

    const [, { prompt }] = provider.generate.mock.calls[0] as [
      unknown,
      { prompt: string },
    ]

    expect(prompt).toContain("- Is the Sun a star?")
  })

  it("returns 404 when extending an unknown pack", async () => {
    const response = await request("/ai/quizz/missing/questions", {
      questionCount: 2,
      difficulty: "mixed",
      questionTypes: ["single"],
      time: 20,
    })

    expect(response.status).toBe(StatusCodes.NOT_FOUND)
  })

  it("marks generated questions and lists the pack as AI-made", async () => {
    provider.generate.mockResolvedValue({
      subject: "Space Quiz",
      questions: [rawQuestion("Is the Sun a star?")],
    })

    const { quizz } = (await (
      await request("/ai/generate", GENERATE_BODY)
    ).json()) as { quizz: { questions: Question[] } }

    expect(quizz.questions[0].aiGenerated).toBe(true)

    saveQuizz({
      ...createQuizz([]),
      subject: "AI pack",
      questions: quizz.questions,
    })

    const list = (await (await request("/quizz")).json()) as {
      quizz: Array<{ subject: string; aiGenerated: boolean }>
    }

    expect(list.quizz).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subject: "AI pack", aiGenerated: true }),
        expect.objectContaining({
          subject: "Example Quizz",
          aiGenerated: false,
        }),
      ]),
    )
  })

  it("illustrates questions only when asked", async () => {
    const media = {
      type: "image",
      url: "https://upload.wikimedia.org/sun.jpg",
      credit: "NASA · Public domain · Wikimedia Commons",
    }

    provider.generate.mockResolvedValue({
      subject: "Space",
      questions: [
        rawQuestion("Is the Sun a star?", { imageQuery: "sun" }),
        rawQuestion("Is Pluto a planet?", { imageQuery: "pluto" }),
      ],
    })
    images.find.mockResolvedValue([media, null])

    const without = (await (
      await request("/ai/generate", GENERATE_BODY)
    ).json()) as { quizz: { questions: Question[] } }

    expect(images.find).not.toHaveBeenCalled()
    expect(without.quizz.questions[0].media).toBeUndefined()

    const withImages = (await (
      await request("/ai/generate", { ...GENERATE_BODY, includeImages: true })
    ).json()) as { quizz: { questions: Question[] } }

    expect(images.find).toHaveBeenCalledWith(["sun", "pluto"])
    expect(withImages.quizz.questions.map((q) => q.media)).toEqual([
      media,
      undefined,
    ])
  })

  it("skips image search when AI_IMAGES is off", async () => {
    env.aiConfig = { ...CONFIG, images: "off" }
    provider.generate.mockResolvedValue({
      subject: "Space",
      questions: [rawQuestion("Is the Sun a star?", { imageQuery: "sun" })],
    })

    await request("/ai/generate", { ...GENERATE_BODY, includeImages: true })

    expect(images.find).not.toHaveBeenCalled()
  })
})

describe("ai revise", () => {
  const original = (question: string, extra: Partial<Question> = {}) =>
    createQuestion({
      question,
      time: 45,
      cooldown: 8,
      maxPoints: 500,
      ...extra,
    })

  it("revises a selection and keeps settings the AI never sees", async () => {
    const media = { type: "image" as const, url: "/media/sun.png" }

    provider.generate.mockResolvedValue({
      subject: "Space",
      questions: [
        rawQuestion("Is the Sun a STAR?", { sourceIndex: 0 }),
        rawQuestion("Brand new?", { sourceIndex: null }),
        rawQuestion("Bogus source?", { sourceIndex: 9 }),
      ],
    })

    const response = await request("/ai/revise", {
      gameMode: QUIZZ_MODES.QUIZ,
      subject: "Space",
      prompt: "Shout it",
      questions: [original("Is the Sun a star?", { media })],
    })
    const body = (await response.json()) as {
      revisions: Array<{ sourceIndex: number | null; question: Question }>
    }

    expect(response.status).toBe(StatusCodes.OK)
    expect(body.revisions.map((r) => r.sourceIndex)).toEqual([0, null, null])
    expect(body.revisions[0].question).toMatchObject({
      question: "Is the Sun a STAR?",
      time: 45,
      cooldown: 8,
      maxPoints: 500,
      media,
      aiGenerated: true,
    })
    expect(body.revisions[1].question.time).toBe(20)

    const [, { prompt }] = provider.generate.mock.calls[0] as [
      unknown,
      { prompt: string },
    ]

    expect(prompt).toContain("Shout it")
    expect(prompt).toContain('"hasPicture": true')
  })

  it("accepts half-written questions from the editor", async () => {
    provider.generate.mockResolvedValue({
      subject: "S",
      questions: [rawQuestion("Fixed?", { sourceIndex: 0 })],
    })

    const response = await request("/ai/revise", {
      gameMode: QUIZZ_MODES.QUIZ,
      subject: "S",
      prompt: "Fill in the blanks",
      questions: [createQuestion({ question: "", answers: ["", ""] })],
    })

    expect(response.status).toBe(StatusCodes.OK)
  })

  it("requires a prompt and a selection", async () => {
    const base = {
      gameMode: QUIZZ_MODES.QUIZ,
      subject: "S",
      prompt: "x",
      questions: [createQuestion()],
    }

    expect(
      await (await request("/ai/revise", { ...base, prompt: " " })).json(),
    ).toEqual({ error: "errors:ai.promptEmpty" })
    expect(
      await (await request("/ai/revise", { ...base, questions: [] })).json(),
    ).toEqual({ error: "errors:ai.noSelection" })
  })
})
