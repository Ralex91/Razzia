import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { RefreshCw } from "lucide-react"
import { useState } from "react"
import toast from "react-hot-toast"
import { useTranslation } from "react-i18next"
import type { QuizzMode } from "@razzia/common/types/game"
import type { QuizzValidated } from "@razzia/common/validators/quizz"
import { QUIZZ_MODES } from "@razzia/common/constants"
import {
  type AiGenerateRequest,
  aiGenerateValidator,
} from "@razzia/common/validators/ai"
import Button from "@razzia/web/components/Button"
import Input from "@razzia/web/components/Input"
import ToggleGroup from "@razzia/web/components/ToggleGroup"
import AiDialogShell from "@razzia/web/features/ai/components/AiDialogShell"
import AiOptionsFields, {
  AiField,
} from "@razzia/web/features/ai/components/AiOptionsFields"
import AiQuestionPreview from "@razzia/web/features/ai/components/AiQuestionPreview"
import { generateQuizz } from "@razzia/web/features/ai/queries"
import {
  type AiOptions,
  DEFAULT_AI_OPTIONS,
  toRequestOptions,
} from "@razzia/web/features/ai/types"
import { createQuizz, quizzKeys } from "@razzia/web/features/manager/queries"
import { ApiError } from "@razzia/web/lib/api"

interface Props {
  open: boolean
  onOpenChange: (_open: boolean) => void
  maxQuestions: number
  imagesAvailable: boolean
}

const browserLanguageName = (code: string) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code
  } catch {
    return code
  }
}

const AiGenerateDialog = ({
  open,
  onOpenChange,
  maxQuestions,
  imagesAvailable,
}: Props) => {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [topic, setTopic] = useState("")
  const [language, setLanguage] = useState(() =>
    browserLanguageName(i18n.language),
  )
  const [gameMode, setGameMode] = useState<QuizzMode>(QUIZZ_MODES.QUIZ)
  const [options, setOptions] = useState<AiOptions>(DEFAULT_AI_OPTIONS)
  const [draft, setDraft] = useState<QuizzValidated | null>(null)

  const showError = (error: Error, fallback: string) =>
    toast.error(t(error instanceof ApiError ? error.key : fallback))

  const generation = useMutation({
    mutationFn: generateQuizz,
    onSuccess: ({ quizz, dropped }) => {
      setDraft(quizz)

      if (dropped > 0) {
        toast(t("manager:ai.dropped", { count: dropped }))
      }
    },
    onError: (error) => showError(error, "errors:ai.requestFailed"),
  })

  const save = useMutation({
    mutationFn: createQuizz,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: quizzKeys.all })
      toast.success(t("quizz:quizzSaved"))
      onOpenChange(false)
      setDraft(null)
    },
    onError: (error) => showError(error, "errors:quizz.failedToSave"),
  })

  const handleGenerate = () => {
    const request: AiGenerateRequest = {
      topic,
      language,
      gameMode,
      ...toRequestOptions(options),
    }
    const result = aiGenerateValidator.safeParse(request)

    if (!result.success) {
      toast.error(t(result.error.issues[0].message))

      return
    }

    if (result.data.questionCount > maxQuestions) {
      toast.error(t("errors:ai.tooManyQuestions"))

      return
    }

    generation.mutate(result.data)
  }

  const handleSave = (edit: boolean) => () => {
    if (!draft) {
      return
    }

    save.mutate(draft, {
      onSuccess: ({ id }) => {
        if (edit) {
          navigate({ to: "/manager/quizz/$quizzId", params: { quizzId: id } })
        }
      },
    })
  }

  const removeQuestion = (index: number) =>
    setDraft((current) =>
      current
        ? {
            ...current,
            questions: current.questions.filter((_, i) => i !== index),
          }
        : current,
    )

  const footer = draft ? (
    <>
      <Button
        size="sm"
        className="mr-auto bg-accent text-accent-foreground"
        onClick={() => setDraft(null)}
      >
        {t("common:previous")}
      </Button>
      <Button
        size="sm"
        className="bg-accent text-accent-foreground"
        onClick={handleGenerate}
      >
        <RefreshCw className="size-4" />
        {t("manager:ai.regenerate")}
      </Button>
      <Button
        size="sm"
        className="bg-accent text-accent-foreground"
        disabled={save.isPending || draft.questions.length === 0}
        onClick={handleSave(true)}
      >
        {t("manager:ai.saveAndEdit")}
      </Button>
      <Button
        size="sm"
        disabled={save.isPending || draft.questions.length === 0}
        onClick={handleSave(false)}
      >
        {t("common:save")}
      </Button>
    </>
  ) : (
    <Button size="sm" className="px-5 py-2" onClick={handleGenerate}>
      {t("manager:ai.generate")}
    </Button>
  )

  return (
    <AiDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={t("manager:ai.generateTitle")}
      subtitle={
        draft
          ? t("manager:ai.previewHint", { count: draft.questions.length })
          : undefined
      }
      busy={generation.isPending}
      footer={footer}
    >
      {draft ? (
        <div className="space-y-3">
          <AiField label={t("manager:ai.subject")} htmlFor="ai-subject">
            <Input
              id="ai-subject"
              variant="sm"
              value={draft.subject}
              onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
            />
          </AiField>
          <AiQuestionPreview
            questions={draft.questions}
            onRemove={removeQuestion}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <AiField label={t("manager:ai.topic")} htmlFor="ai-topic">
            <Input
              id="ai-topic"
              variant="sm"
              autoFocus
              placeholder={t("manager:ai.topicPlaceholder")}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleGenerate()}
            />
          </AiField>

          <div className="grid grid-cols-2 gap-3">
            <AiField label={t("manager:ai.language")} htmlFor="ai-language">
              <Input
                id="ai-language"
                variant="sm"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              />
            </AiField>

            <AiField label={t("manager:ai.mode")}>
              <ToggleGroup
                value={gameMode}
                onChange={setGameMode}
                items={[
                  { value: QUIZZ_MODES.QUIZ, label: t("manager:ai.modeQuiz") },
                  {
                    value: QUIZZ_MODES.SURVEY,
                    label: t("manager:ai.modeSurvey"),
                  },
                ]}
              />
            </AiField>
          </div>

          <AiOptionsFields
            value={options}
            onChange={setOptions}
            maxQuestions={maxQuestions}
            imagesAvailable={imagesAvailable}
          />
        </div>
      )}
    </AiDialogShell>
  )
}

export default AiGenerateDialog
