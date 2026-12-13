import type { AiExtendRequest } from "@razzia/common/validators/ai"
import { AI_DIFFICULTIES, QUESTION_TYPES } from "@razzia/common/constants"

export type AiOptions = Required<AiExtendRequest>

export const DEFAULT_AI_OPTIONS: AiOptions = {
  questionCount: 10,
  difficulty: AI_DIFFICULTIES.MEDIUM,
  questionTypes: [QUESTION_TYPES.SINGLE, QUESTION_TYPES.MULTI],
  time: 20,
  instructions: "",
  includeImages: false,
}

/** Drops an empty `instructions` so it is not sent at all. */
export const toRequestOptions = ({ instructions, ...rest }: AiOptions) => ({
  ...rest,
  ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
})
