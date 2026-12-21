import type {
  AiDifficulty,
  Question,
  QuestionType,
  QuizzMode,
} from "@razzia/common/types/game"
import {
  AI_DIFFICULTIES,
  QUESTION_TYPES,
  QUIZZ_MODES,
} from "@razzia/common/constants"

export interface PromptOptions {
  topic: string
  language: string
  gameMode: QuizzMode
  questionCount: number
  difficulty: AiDifficulty
  questionTypes: QuestionType[]
  instructions?: string
  includeImages?: boolean
  /** Questions already in the pack, to avoid repeating them when extending. */
  existingQuestions?: string[]
}

const TYPE_RULES: Record<QuestionType, string> = {
  [QUESTION_TYPES.SINGLE]:
    '- "single": 2 to 4 answers, exactly one correct. `solutions` holds its 0-based index. `estimation` is null.',
  [QUESTION_TYPES.MULTI]:
    '- "multi": 2 to 4 answers, at least two correct. `solutions` holds every correct 0-based index. `estimation` is null.',
  [QUESTION_TYPES.ESTIMATION]:
    '- "estimation": a question whose answer is a number. `answers` is empty, `solutions` holds the one exact expected value, `estimation` gives slider bounds `min` < value < `max`, a `step` > 0 and a `margin` (how far off still counts as correct, about 5-10% of the range).',
}

const DIFFICULTY_RULES: Record<AiDifficulty, string> = {
  [AI_DIFFICULTIES.EASY]: "Easy: general knowledge most players will know.",
  [AI_DIFFICULTIES.MEDIUM]: "Medium: requires some familiarity with the topic.",
  [AI_DIFFICULTIES.HARD]: "Hard: for enthusiasts and experts.",
  [AI_DIFFICULTIES.MIXED]: "Mixed: start easy and get progressively harder.",
}

export const SYSTEM_PROMPT = `You write question packs for Razzia, a live multiplayer quiz game played on a shared screen with phones as buzzers.

Write questions that are:
- factually correct and unambiguous, with exactly the stated number of correct answers;
- short enough to read in a few seconds on a big screen (question under 120 characters, answers under 60);
- varied, with plausible wrong answers and the correct answer at a random position.

Answer with a single JSON object and nothing else.`

const JSON_SHAPE = `{
  "subject": string,
  "questions": [{
    "type": "single" | "multi" | "estimation",
    "question": string,
    "category": string | null,
    "note": string | null,
    "answers": string[],
    "solutions": number[],
    "estimation": { "min": number, "max": number, "step": number, "margin": number } | null,
    "imageQuery": string | null,
    "sourceIndex": number | null
  }]
}`

const IMAGE_RULES = [
  "Pictures: set `imageQuery` to 2-5 English search keywords for a photo or illustration that fits the question (it is searched on Wikimedia Commons), or null when no picture helps.",
  "The picture must never give away the answer, unless the question is about recognising what it shows (e.g. `Which landmark is this?`).",
]

const NO_IMAGE_RULE = "Set `imageQuery` to null."

const imageLines = (includeImages?: boolean) =>
  includeImages ? IMAGE_RULES : [NO_IMAGE_RULE]

export const buildUserPrompt = (options: PromptOptions): string => {
  const isSurvey = options.gameMode === QUIZZ_MODES.SURVEY
  const lines = [
    `Topic: ${options.topic}`,
    `Language of every text field: ${options.language}`,
    `Number of questions: exactly ${options.questionCount}`,
    `Difficulty: ${DIFFICULTY_RULES[options.difficulty]}`,
    "",
    "Allowed question types (use only these, mix them when several are allowed):",
    ...options.questionTypes.map((type) => TYPE_RULES[type]),
    "",
  ]

  if (isSurvey) {
    lines.push(
      "This is a survey: questions ask for opinions, there is no correct answer. Leave `solutions` empty and `note` null.",
    )
  } else {
    lines.push(
      "Give each question a `note`: one sentence explaining the answer, or null.",
    )
  }

  lines.push(
    "Use `category` only to group consecutive questions into rounds, otherwise null.",
    "Set `sourceIndex` to null.",
    ...imageLines(options.includeImages),
  )

  if (options.existingQuestions?.length) {
    lines.push(
      "",
      "The pack already contains these questions. Do not repeat or rephrase them:",
      ...options.existingQuestions.map((question) => `- ${question}`),
    )
  }

  if (options.instructions) {
    lines.push(
      "",
      "Additional instructions from the host:",
      options.instructions,
    )
  }

  lines.push("", "Respond with JSON in exactly this shape:", JSON_SHAPE)

  return lines.join("\n")
}

export interface RevisePromptOptions {
  subject: string
  gameMode: QuizzMode
  questions: Question[]
  prompt: string
  includeImages?: boolean
}

/** What the model sees of a question: content only, no timing or scoring. */
const describeQuestion = (question: Question, index: number) => ({
  index,
  type: question.type,
  question: question.question,
  category: question.category ?? null,
  note: question.note ?? null,
  answers: question.answers,
  solutions: question.solutions ?? [],
  estimation:
    question.options && "min" in question.options
      ? {
          min: question.options.min,
          max: question.options.max,
          step: question.options.step,
          margin: question.options.margin,
        }
      : null,
  hasPicture: question.media !== undefined,
})

export const buildRevisePrompt = (options: RevisePromptOptions): string => {
  const isSurvey = options.gameMode === QUIZZ_MODES.SURVEY

  return [
    `You are editing questions of the pack "${options.subject}".`,
    "",
    "Questions to revise (JSON):",
    JSON.stringify(options.questions.map(describeQuestion), null, 2),
    "",
    "Instruction from the host:",
    options.prompt,
    "",
    "Rules:",
    "- Apply the instruction to every question above and return the revised questions.",
    "- Each revised question sets `sourceIndex` to the `index` of the question it replaces. Return one revised question per input question, in the same order, unless the instruction asks to add, split or merge questions.",
    "- Questions you add set `sourceIndex` to null.",
    "- Keep what the instruction does not ask to change, such as the language and the question type.",
    "- A question and its answers must always fit together: if you change what is asked, rewrite the answers and solutions to match. Every solution must be correct for the revised question.",
    ...Object.values(TYPE_RULES),
    isSurvey
      ? "- This is a survey: there is no correct answer. Leave `solutions` empty and `note` null."
      : "- Keep a `note` explaining the answer, or null.",
    ...imageLines(options.includeImages).map((line) => `- ${line}`),
    options.includeImages
      ? "- Questions with `hasPicture: true` keep their picture unless you set a new `imageQuery`."
      : "",
    "",
    "Respond with JSON in exactly this shape (`subject` is the pack title, unchanged):",
    JSON_SHAPE,
  ].join("\n")
}
