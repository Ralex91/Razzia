import { queryOptions } from "@tanstack/react-query"
import type {
  AiExtendRequest,
  AiGenerateRequest,
  AiReviseRequest,
} from "@razzia/common/validators/ai"
import { api, unwrap } from "@razzia/web/lib/api"

export const aiKeys = {
  status: ["ai", "status"] as const,
}

export const aiStatusQuery = () =>
  queryOptions({
    queryKey: aiKeys.status,
    queryFn: () => unwrap(api.ai.status.$get()),
    staleTime: Infinity,
  })

export const generateQuizz = (json: AiGenerateRequest) =>
  unwrap(api.ai.generate.$post({ json }), "errors:ai.requestFailed")

export const extendQuizz = ({
  id,
  json,
}: {
  id: string
  json: AiExtendRequest
}) =>
  unwrap(
    api.ai.quizz[":id"].questions.$post({ param: { id }, json }),
    "errors:ai.requestFailed",
  )

export const reviseQuestions = ({ questions, ...json }: AiReviseRequest) =>
  unwrap(
    // Spread into plain objects: the route accepts open question objects.
    api.ai.revise.$post({
      json: { ...json, questions: questions.map((q) => ({ ...q })) },
    }),
    "errors:ai.requestFailed",
  )
