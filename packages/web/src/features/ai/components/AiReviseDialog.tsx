import { useMutation } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"
import { useState } from "react"
import { useFormContext } from "react-hook-form"
import toast from "react-hot-toast"
import { useTranslation } from "react-i18next"
import type { AiReviseRequest, AiRevision } from "@razzia/common/validators/ai"
import { AI_LIMITS } from "@razzia/common/constants"
import Button from "@razzia/web/components/Button"
import AiDialogShell from "@razzia/web/features/ai/components/AiDialogShell"
import {
  AiField,
  AiImagesSwitch,
} from "@razzia/web/features/ai/components/AiOptionsFields"
import AiQuestionPreview from "@razzia/web/features/ai/components/AiQuestionPreview"
import { reviseQuestions } from "@razzia/web/features/ai/queries"
import {
  type QuizzFormValues,
  useQuizzEditor,
} from "@razzia/web/features/quizz/contexts/quizz-editor-context"
import { ApiError } from "@razzia/web/lib/api"

interface Props {
  open: boolean
  onOpenChange: (_open: boolean) => void
  imagesAvailable: boolean
}

const SUGGESTIONS = [
  "fixErrors",
  "easier",
  "harder",
  "shorter",
  "distractors",
  "notes",
  "translate",
  "images",
] as const

interface Result {
  /** Editor positions of the questions that were sent, in order. */
  indexes: number[]
  revisions: AiRevision[]
}

const AiReviseDialog = ({ open, onOpenChange, imagesAvailable }: Props) => {
  const { t } = useTranslation()
  const { gameMode, questions, selectedIndexes, applyRevisions } =
    useQuizzEditor()
  const { getValues } = useFormContext<QuizzFormValues>()
  const [prompt, setPrompt] = useState("")
  const [includeImages, setIncludeImages] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  const revision = useMutation({
    mutationFn: ({
      request,
    }: {
      indexes: number[]
      request: AiReviseRequest
    }) => reviseQuestions(request),
    onSuccess: ({ revisions, dropped }, { indexes }) => {
      setResult({ indexes, revisions })

      if (dropped > 0) {
        toast(t("manager:ai.dropped", { count: dropped }))
      }
    },
    onError: (error) =>
      toast.error(
        t(error instanceof ApiError ? error.key : "errors:ai.requestFailed"),
      ),
  })

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setResult(null)
    }

    onOpenChange(next)
  }

  const handleRevise = () => {
    if (!prompt.trim()) {
      toast.error(t("errors:ai.promptEmpty"))

      return
    }

    revision.mutate({
      indexes: selectedIndexes,
      request: {
        gameMode,
        subject: getValues("subject"),
        prompt: prompt.trim(),
        includeImages,
        questions: selectedIndexes.map((index) => questions[index]),
      },
    })
  }

  const handleSuggestion = (key: (typeof SUGGESTIONS)[number]) => () => {
    setPrompt(t(`manager:ai.revise.suggestions.${key}`))

    if (key === "images") {
      setIncludeImages(true)
    }
  }

  const handleApply = () => {
    if (!result) {
      return
    }

    applyRevisions(result.indexes, result.revisions)
    toast.success(
      t("manager:ai.revise.applied", { count: result.revisions.length }),
    )
    handleOpenChange(false)
  }

  const removeRevision = (index: number) =>
    setResult((current) =>
      current
        ? {
            ...current,
            revisions: current.revisions.filter((_, i) => i !== index),
          }
        : current,
    )

  const annotation = ({ sourceIndex }: AiRevision) => {
    if (!result || sourceIndex === null) {
      return (
        <p className="mb-1 text-xs font-semibold text-violet-700">
          {t("manager:ai.revise.newQuestion")}
        </p>
      )
    }

    const editorIndex = result.indexes[sourceIndex]

    return (
      <p className="mb-1 truncate text-xs text-muted-foreground">
        <span className="font-semibold">
          {t("manager:ai.revise.replaces", { number: editorIndex + 1 })}
        </span>{" "}
        <span className="line-through">{questions[editorIndex]?.question}</span>
      </p>
    )
  }

  const untouched = result
    ? result.indexes.length -
      new Set(
        result.revisions
          .map((r) => r.sourceIndex)
          .filter((index) => index !== null),
      ).size
    : 0

  const footer = result ? (
    <>
      <Button
        size="sm"
        className="mr-auto bg-accent text-accent-foreground"
        onClick={() => setResult(null)}
      >
        {t("common:previous")}
      </Button>
      <Button
        size="sm"
        className="bg-accent text-accent-foreground"
        onClick={handleRevise}
      >
        <RefreshCw className="size-4" />
        {t("manager:ai.regenerate")}
      </Button>
      <Button
        size="sm"
        disabled={result.revisions.length === 0}
        onClick={handleApply}
      >
        {t("manager:ai.revise.apply")}
      </Button>
    </>
  ) : (
    <Button size="sm" className="px-5 py-2" onClick={handleRevise}>
      {t("manager:ai.revise.submit")}
    </Button>
  )

  return (
    <AiDialogShell
      open={open}
      onOpenChange={handleOpenChange}
      title={t("manager:ai.revise.title")}
      subtitle={t("manager:ai.revise.selected", {
        count: selectedIndexes.length,
      })}
      busy={revision.isPending}
      footer={footer}
    >
      {result ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t("manager:ai.revise.previewHint")}
            {untouched > 0 &&
              ` ${t("manager:ai.revise.untouched", { count: untouched })}`}
          </p>
          <AiQuestionPreview
            questions={result.revisions.map((r) => r.question)}
            annotations={result.revisions.map(annotation)}
            onRemove={removeRevision}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <AiField
            label={t("manager:ai.revise.prompt")}
            htmlFor="ai-revise-prompt"
          >
            <textarea
              id="ai-revise-prompt"
              rows={4}
              autoFocus
              maxLength={AI_LIMITS.PROMPT_MAX_LENGTH}
              placeholder={t("manager:ai.revise.promptPlaceholder")}
              className="resize-none rounded-lg border-2 border-accent px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </AiField>

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.filter(
              (key) => key !== "images" || imagesAvailable,
            ).map((key) => (
              <button
                key={key}
                type="button"
                onClick={handleSuggestion(key)}
                className="rounded-full border border-accent px-2.5 py-1 text-xs font-medium text-muted-foreground hover:border-primary hover:text-foreground"
              >
                {t(`manager:ai.revise.chips.${key}`)}
              </button>
            ))}
          </div>

          {imagesAvailable && (
            <AiImagesSwitch
              checked={includeImages}
              onChange={setIncludeImages}
            />
          )}
        </div>
      )}
    </AiDialogShell>
  )
}

export default AiReviseDialog
