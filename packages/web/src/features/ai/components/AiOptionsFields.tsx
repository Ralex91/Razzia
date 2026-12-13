import clsx from "clsx"
import { Check } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { AiDifficulty, QuestionType } from "@razzia/common/types/game"
import type { AiOptions } from "@razzia/web/features/ai/types"
import {
  AI_DIFFICULTIES,
  AI_LIMITS,
  QUESTION_TYPES,
} from "@razzia/common/constants"
import Input from "@razzia/web/components/Input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@razzia/web/components/Select"
import Switch from "@razzia/web/components/Switch"

interface Props {
  value: AiOptions
  onChange: (_value: AiOptions) => void
  maxQuestions: number
  /** Server side image search available (AI_IMAGES). */
  imagesAvailable: boolean
}

export const AiField = ({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string
  htmlFor?: string
  children: React.ReactNode
  className?: string
}) => (
  <div className={clsx("flex flex-col gap-1", className)}>
    <label
      htmlFor={htmlFor}
      className="text-sm font-medium text-muted-foreground"
    >
      {label}
    </label>
    {children}
  </div>
)

const TYPE_LABELS: Record<QuestionType, string> = {
  [QUESTION_TYPES.SINGLE]: "manager:ai.types.single",
  [QUESTION_TYPES.MULTI]: "manager:ai.types.multi",
  [QUESTION_TYPES.ESTIMATION]: "manager:ai.types.estimation",
}

const DIFFICULTY_LABELS: Record<AiDifficulty, string> = {
  [AI_DIFFICULTIES.EASY]: "manager:ai.difficulty.easy",
  [AI_DIFFICULTIES.MEDIUM]: "manager:ai.difficulty.medium",
  [AI_DIFFICULTIES.HARD]: "manager:ai.difficulty.hard",
  [AI_DIFFICULTIES.MIXED]: "manager:ai.difficulty.mixed",
}

/** "Add pictures" toggle, shared with the AI editor. */
export const AiImagesSwitch = ({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (_checked: boolean) => void
}) => {
  const { t } = useTranslation()

  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor="ai-images">
        <span className="text-sm font-medium text-foreground">
          {t("manager:ai.images")}
        </span>
        <span className="block text-xs text-muted-foreground">
          {t("manager:ai.imagesHint")}
        </span>
      </label>
      <Switch
        id="ai-images"
        className="mt-1 shrink-0"
        checked={checked}
        onCheckedChange={onChange}
      />
    </div>
  )
}

const AiOptionsFields = ({
  value,
  onChange,
  maxQuestions,
  imagesAvailable,
}: Props) => {
  const { t } = useTranslation()

  const set = <K extends keyof AiOptions>(key: K, next: AiOptions[K]) =>
    onChange({ ...value, [key]: next })

  const toggleType = (type: QuestionType) => () =>
    set(
      "questionTypes",
      value.questionTypes.includes(type)
        ? value.questionTypes.filter((item) => item !== type)
        : [...value.questionTypes, type],
    )

  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <AiField label={t("manager:ai.questionCount")} htmlFor="ai-count">
          <Input
            id="ai-count"
            variant="sm"
            type="number"
            min={AI_LIMITS.MIN_QUESTIONS}
            max={maxQuestions}
            className="w-full text-center"
            value={Number.isNaN(value.questionCount) ? "" : value.questionCount}
            onChange={(e) => set("questionCount", e.target.valueAsNumber)}
          />
        </AiField>

        <AiField label={t("manager:ai.time")} htmlFor="ai-time">
          <Input
            id="ai-time"
            variant="sm"
            type="number"
            min={AI_LIMITS.MIN_TIME}
            max={AI_LIMITS.MAX_TIME}
            className="w-full text-center"
            value={Number.isNaN(value.time) ? "" : value.time}
            onChange={(e) => set("time", e.target.valueAsNumber)}
          />
        </AiField>

        <AiField label={t("manager:ai.difficulty.label")}>
          <Select
            value={value.difficulty}
            onValueChange={(next) => set("difficulty", next as AiDifficulty)}
          >
            <SelectTrigger aria-label={t("manager:ai.difficulty.label")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(AI_DIFFICULTIES).map((difficulty) => (
                <SelectItem key={difficulty} value={difficulty}>
                  {t(DIFFICULTY_LABELS[difficulty])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </AiField>
      </div>

      <AiField label={t("manager:ai.questionTypes")}>
        <div className="flex flex-wrap gap-2">
          {Object.values(QUESTION_TYPES).map((type) => {
            const active = value.questionTypes.includes(type)

            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={toggleType(type)}
                className={clsx(
                  "flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-sm font-semibold",
                  active
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-accent text-muted-foreground",
                )}
              >
                {active && <Check className="size-3.5" />}
                {t(TYPE_LABELS[type])}
              </button>
            )
          })}
        </div>
      </AiField>

      <AiField label={t("manager:ai.instructions")} htmlFor="ai-instructions">
        <textarea
          id="ai-instructions"
          rows={3}
          maxLength={AI_LIMITS.INSTRUCTIONS_MAX_LENGTH}
          placeholder={t("manager:ai.instructionsPlaceholder")}
          className="resize-none rounded-lg border-2 border-accent px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
          value={value.instructions}
          onChange={(e) => set("instructions", e.target.value)}
        />
      </AiField>

      {imagesAvailable && (
        <AiImagesSwitch
          checked={value.includeImages}
          onChange={(checked) => set("includeImages", checked)}
        />
      )}
    </>
  )
}

export default AiOptionsFields
