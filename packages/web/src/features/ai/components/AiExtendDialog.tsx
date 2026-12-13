import { useMutation, useQueryClient } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"
import { useState } from "react"
import toast from "react-hot-toast"
import { useTranslation } from "react-i18next"
import type { Question } from "@razzia/common/types/game"
import { aiExtendValidator } from "@razzia/common/validators/ai"
import Button from "@razzia/web/components/Button"
import AiDialogShell from "@razzia/web/features/ai/components/AiDialogShell"
import AiOptionsFields from "@razzia/web/features/ai/components/AiOptionsFields"
import AiQuestionPreview from "@razzia/web/features/ai/components/AiQuestionPreview"
import { extendQuizz } from "@razzia/web/features/ai/queries"
import {
  type AiOptions,
  DEFAULT_AI_OPTIONS,
  toRequestOptions,
} from "@razzia/web/features/ai/types"
import {
  quizzKeys,
  quizzQuery,
  updateQuizz,
} from "@razzia/web/features/manager/queries"
import { ApiError } from "@razzia/web/lib/api"

interface Props {
  quizzId: string
  subject: string
  open: boolean
  onOpenChange: (_open: boolean) => void
  maxQuestions: number
  imagesAvailable: boolean
}

const AiExtendDialog = ({
  quizzId,
  subject,
  open,
  onOpenChange,
  maxQuestions,
  imagesAvailable,
}: Props) => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [options, setOptions] = useState<AiOptions>({
    ...DEFAULT_AI_OPTIONS,
    questionCount: Math.min(5, maxQuestions),
  })
  const [questions, setQuestions] = useState<Question[] | null>(null)

  const showError = (error: Error, fallback: string) =>
    toast.error(t(error instanceof ApiError ? error.key : fallback))

  const generation = useMutation({
    mutationFn: extendQuizz,
    onSuccess: ({ questions: generated, dropped }) => {
      setQuestions(generated)

      if (dropped > 0) {
        toast(t("manager:ai.dropped", { count: dropped }))
      }
    },
    onError: (error) => showError(error, "errors:ai.requestFailed"),
  })

  // Re-reads the pack right before writing, so edits made since the dialog
  // opened are kept and the new questions are appended to them.
  const append = useMutation({
    mutationFn: async (added: Question[]) => {
      const { id: _id, ...current } = await queryClient.query({
        ...quizzQuery(quizzId),
        staleTime: 0,
      })

      return updateQuizz({
        id: quizzId,
        json: { ...current, questions: [...current.questions, ...added] },
      })
    },
    onSuccess: (_data, added) => {
      queryClient.invalidateQueries({ queryKey: quizzKeys.all })
      toast.success(t("manager:ai.appended", { count: added.length }))
      setQuestions(null)
      onOpenChange(false)
    },
    onError: (error) => showError(error, "errors:quizz.failedToSave"),
  })

  const handleGenerate = () => {
    const result = aiExtendValidator.safeParse(toRequestOptions(options))

    if (!result.success) {
      toast.error(t(result.error.issues[0].message))

      return
    }

    if (result.data.questionCount > maxQuestions) {
      toast.error(t("errors:ai.tooManyQuestions"))

      return
    }

    generation.mutate({ id: quizzId, json: result.data })
  }

  const footer = questions ? (
    <>
      <Button
        size="sm"
        className="mr-auto bg-accent text-accent-foreground"
        onClick={() => setQuestions(null)}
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
        disabled={append.isPending || questions.length === 0}
        onClick={() => append.mutate(questions)}
      >
        {t("manager:ai.append", { count: questions.length })}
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
      title={t("manager:ai.extendTitle")}
      subtitle={subject}
      busy={generation.isPending}
      footer={footer}
    >
      {questions ? (
        <AiQuestionPreview
          questions={questions}
          onRemove={(index) =>
            setQuestions(questions.filter((_, i) => i !== index))
          }
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t("manager:ai.extendHint")}
          </p>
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

export default AiExtendDialog
