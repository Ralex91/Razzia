import type { ReactNode } from "react"
import clsx from "clsx"
import { Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { Question } from "@razzia/common/types/game"
import { MEDIA_TYPES, QUESTION_TYPES } from "@razzia/common/constants"
import { isEstimationOptions } from "@razzia/common/questions/options"

interface Props {
  questions: Question[]
  onRemove: (_index: number) => void
  /** Optional line shown above each question (e.g. what it replaces). */
  annotations?: ReactNode[]
}

const AiQuestionPreview = ({ questions, onRemove, annotations }: Props) => {
  const { t } = useTranslation()

  return (
    <ol className="space-y-2">
      {questions.map((question, index) => (
        <li
          // oxlint-disable-next-line react/no-array-index-key
          key={`${index}-${question.question}`}
          className="rounded-md border-2 border-accent p-3"
        >
          {annotations?.[index]}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground uppercase">
                {index + 1}. {t(`manager:ai.types.${question.type}`)}
                {question.category && ` · ${question.category}`}
              </p>
              <p className="font-medium text-foreground">{question.question}</p>
            </div>
            <button
              type="button"
              className="shrink-0 rounded-sm p-1.5 hover:bg-red-600/10"
              title={t("manager:ai.removeQuestion")}
              onClick={() => onRemove(index)}
            >
              <Trash2 className="size-4 stroke-red-500" />
            </button>
          </div>

          {question.media?.type === MEDIA_TYPES.IMAGE && (
            <figure className="mt-2">
              <img
                src={question.media.url}
                alt=""
                loading="lazy"
                className="max-h-32 rounded-md"
              />
              {question.media.credit && (
                <figcaption className="mt-0.5 text-[10px] text-muted-foreground">
                  {question.media.credit}
                </figcaption>
              )}
            </figure>
          )}

          {question.type === QUESTION_TYPES.ESTIMATION &&
          isEstimationOptions(question.options) ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {t("manager:ai.estimationPreview", {
                value: question.solutions?.[0] ?? "?",
                min: question.options.min,
                max: question.options.max,
                margin: question.options.margin,
              })}
            </p>
          ) : (
            <ul className="mt-2 grid grid-cols-2 gap-1">
              {question.answers.map((answer, answerIndex) => (
                <li
                  // oxlint-disable-next-line react/no-array-index-key
                  key={answerIndex}
                  className={clsx(
                    "truncate rounded-sm px-2 py-1 text-sm",
                    question.solutions?.includes(answerIndex)
                      ? "bg-green-500/15 font-semibold text-green-700"
                      : "bg-muted text-foreground",
                  )}
                >
                  {answer}
                </li>
              ))}
            </ul>
          )}

          {question.note && (
            <p className="mt-1 text-xs text-muted-foreground italic">
              {question.note}
            </p>
          )}
        </li>
      ))}
    </ol>
  )
}

export default AiQuestionPreview
