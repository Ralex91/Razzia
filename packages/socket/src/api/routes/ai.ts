import { zValidator } from "@hono/zod-validator"
import type { Question } from "@razzia/common/types/game"
import {
  aiExtendValidator,
  aiGenerateValidator,
  aiReviseValidator,
} from "@razzia/common/validators/ai"
import { apiFactory } from "@razzia/socket/api/factory"
import {
  limitBody,
  QUIZZ_BODY_LIMIT,
  requireManager,
} from "@razzia/socket/api/middleware"
import { i18nHook } from "@razzia/socket/api/validation"
import {
  extendQuizz,
  generateQuizz,
  getAiStatus,
  reviseQuestions,
} from "@razzia/socket/services/ai"

const routes = apiFactory
  .createApp()
  .use(requireManager)
  // Revisions carry the selected questions, as large as a quiz upload.
  .use(limitBody(QUIZZ_BODY_LIMIT))
  .get("/status", (c) => c.json(getAiStatus()))
  .post(
    "/generate",
    zValidator("json", aiGenerateValidator, i18nHook),
    async (c) =>
      c.json(await generateQuizz(c.get("claims").sub, c.req.valid("json"))),
  )
  .post(
    "/quizz/:id/questions",
    zValidator("json", aiExtendValidator, i18nHook),
    async (c) =>
      c.json(
        await extendQuizz(
          c.get("claims").sub,
          c.req.param("id"),
          c.req.valid("json"),
        ),
      ),
  )
  .post(
    "/revise",
    zValidator("json", aiReviseValidator, i18nHook),
    async (c) => {
      const body = c.req.valid("json")

      return c.json(
        await reviseQuestions(c.get("claims").sub, {
          ...body,
          // Loosely validated: the editor may send half-written questions.
          questions: body.questions as unknown as Question[],
        }),
      )
    },
  )

export const ai = routes
