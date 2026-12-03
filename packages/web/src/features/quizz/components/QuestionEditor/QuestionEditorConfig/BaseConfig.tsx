import {
  ArrowBigDownDash,
  Clock,
  Image,
  Library,
  ListChecks,
  Star,
  Timer,
  Upload,
} from "lucide-react"
import { type ChangeEvent, useState } from "react"
import { Controller, useFormContext } from "react-hook-form"
import toast from "react-hot-toast"
import { useTranslation } from "react-i18next"
import type { ScoringMode, UploadedMedia } from "@razzia/common/types/game"
import {
  MAX_POINTS,
  NO_TIME_LIMIT,
  MEDIA_TYPES,
  QUIZZ_MODES,
} from "@razzia/common/constants"
import { isMultiOptions } from "@razzia/common/questions/options"
import Button from "@razzia/web/components/Button"
import Input from "@razzia/web/components/Input"
import Loader from "@razzia/web/components/Loader"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@razzia/web/components/Select"
import Switch from "@razzia/web/components/Switch"
import { QUESTION_REGISTRY } from "@razzia/web/features/questions"
import MediaLibrary from "@razzia/web/features/quizz/components/QuestionEditor/MediaLibrary"
import ConfigField from "@razzia/web/features/quizz/components/QuestionEditor/QuestionEditorConfig/ConfigField"
import ConfigNumberInput from "@razzia/web/features/quizz/components/QuestionEditor/QuestionEditorConfig/ConfigNumberInput"
import ConfigSection from "@razzia/web/features/quizz/components/QuestionEditor/QuestionEditorConfig/ConfigSection"
import {
  useQuizzEditor,
  type QuizzFormValues,
} from "@razzia/web/features/quizz/contexts/quizz-editor-context"
import {
  IMAGE_UPLOAD_ACCEPT,
  isImageFile,
  useUploadMedia,
} from "@razzia/web/features/quizz/hooks/useUploadMedia"

const DEFAULT_TIME = 20
const DEFAULT_PENALTY = 100

const BaseConfig = () => {
  const { currentQuestion, currentIndex, gameMode, updateQuestion } =
    useQuizzEditor()
  const { control, setValue } = useFormContext<QuizzFormValues>()
  const { t } = useTranslation()
  const [isMediaLibraryOpen, setIsMediaLibraryOpen] = useState(false)
  const isTimeLimitEnabled = currentQuestion.time !== NO_TIME_LIMIT
  const isPenaltyEnabled = (currentQuestion.penalty ?? 0) > 0
  const { scoringModes } = QUESTION_REGISTRY[currentQuestion.type]
  const { options } = currentQuestion
  const scoringMode = isMultiOptions(options) ? options.scoringMode : undefined
  const { upload, pendingCount } = useUploadMedia((media) => {
    if (media.type !== MEDIA_TYPES.IMAGE) {
      toast.error(t("quizz:backgroundImageOnly"))

      return
    }

    setValue("background", media.url, { shouldDirty: true })
  })

  const handleScoringModeChange = (nextMode: ScoringMode) => {
    updateQuestion(currentIndex, { options: { scoringMode: nextMode } })
  }

  const handleToggleTimeLimit = (checked: boolean) => {
    updateQuestion(currentIndex, {
      time: checked ? DEFAULT_TIME : NO_TIME_LIMIT,
    })
  }

  const handleTogglePenalty = (checked: boolean) => {
    updateQuestion(currentIndex, {
      penalty: checked ? DEFAULT_PENALTY : undefined,
    })
  }

  const handleUploadImage = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    const imageFiles = files.filter(isImageFile)

    if (imageFiles.length !== files.length) {
      toast.error(t("quizz:backgroundImageOnly"))
    }

    upload(imageFiles)
    event.target.value = ""
  }

  const handleSelectBackground = (media: UploadedMedia) => {
    setValue("background", media.url, { shouldDirty: true })
  }

  const scoringOptions = scoringModes?.map((value) => ({
    value,
    label: t(`quizz:question.config.scoringMode.${value}`),
  }))

  return (
    <>
      {gameMode !== QUIZZ_MODES.SURVEY && (
        <ConfigSection title={t("quizz:question.config.scoring")}>
          <ConfigField>
            <ConfigField.Label
              icon={<Star className="size-4" />}
              label={t("quizz:question.config.maxPoints")}
              unit="pts"
            />
            <ConfigNumberInput
              name="maxPoints"
              label={t("quizz:question.config.maxPoints")}
              fallback={MAX_POINTS}
              min={0}
            />
            <ConfigField.Description>
              {t("quizz:question.config.maxPointsHint")}
            </ConfigField.Description>
          </ConfigField>

          <ConfigField>
            <ConfigField.Label
              icon={<ArrowBigDownDash className="size-4" />}
              label={t("quizz:question.config.penalty")}
              unit={isPenaltyEnabled ? "pts" : undefined}
              action={
                <Switch
                  aria-label={t("quizz:question.config.penalty")}
                  checked={isPenaltyEnabled}
                  onCheckedChange={handleTogglePenalty}
                />
              }
            />
            {isPenaltyEnabled && (
              <ConfigNumberInput
                name="penalty"
                label={t("quizz:question.config.penalty")}
                fallback={DEFAULT_PENALTY}
                min={1}
              />
            )}
            <ConfigField.Description>
              {t("quizz:question.config.penaltyHint")}
            </ConfigField.Description>
          </ConfigField>

          {scoringModes && scoringMode && (
            <ConfigField>
              <ConfigField.Label
                icon={<ListChecks className="size-4" />}
                label={t("quizz:question.config.scoringMode")}
              />
              <Select
                value={scoringMode}
                onValueChange={handleScoringModeChange}
              >
                <SelectTrigger
                  aria-label={t("quizz:question.config.scoringMode")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {scoringOptions?.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ConfigField.Description>
                {t(`quizz:question.config.scoringModeHint.${scoringMode}`)}
              </ConfigField.Description>
            </ConfigField>
          )}
        </ConfigSection>
      )}

      <ConfigSection title={t("quizz:question.config.timings")}>
        <ConfigField>
          <ConfigField.Label
            icon={<Clock className="size-4" />}
            label={t("quizz:question.config.questionDisplay")}
            unit="sec"
          />
          <ConfigNumberInput
            name="cooldown"
            label={t("quizz:question.config.questionDisplay")}
            min={3}
          />
          <ConfigField.Description>
            {t("quizz:question.config.questionDisplayHint")}
          </ConfigField.Description>
        </ConfigField>

        <ConfigField>
          <ConfigField.Label
            icon={<Timer className="size-4" />}
            label={t("quizz:question.config.answerTime")}
            unit={isTimeLimitEnabled ? "sec" : undefined}
            action={
              <Switch
                aria-label={t("quizz:question.config.answerTime")}
                checked={isTimeLimitEnabled}
                onCheckedChange={handleToggleTimeLimit}
              />
            }
          />
          {isTimeLimitEnabled && (
            <ConfigNumberInput
              name="time"
              label={t("quizz:question.config.answerTime")}
              min={5}
            />
          )}
          <ConfigField.Description>
            {isTimeLimitEnabled
              ? t("quizz:question.config.answerTimeHint")
              : t("quizz:question.config.noTimeLimitHint")}
          </ConfigField.Description>
        </ConfigField>

        <ConfigField>
          <label
            htmlFor="quizz-background-url"
            className="flex items-center gap-2 text-sm font-semibold text-foreground"
          >
            <Image className="size-4" />
            {t("quizz:backgroundUrl")}
          </label>
          <Controller
            control={control}
            name="background"
            render={({ field }) => (
              <Input
                {...field}
                id="quizz-background-url"
                variant="sm"
                placeholder={t("quizz:backgroundUrlPlaceholder")}
              />
            )}
          />
          <ConfigField.Description>
            {t("quizz:backgroundUrlHint")}
          </ConfigField.Description>
          <div className="flex flex-wrap gap-2">
            <label
              htmlFor="quizz-background-upload"
              className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-white focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 hover:brightness-[1.05]"
            >
              {pendingCount > 0 ? (
                <Loader className="size-4 text-white" />
              ) : (
                <Upload className="size-4" />
              )}
              {t("quizz:media.upload")}
              <input
                id="quizz-background-upload"
                type="file"
                accept={IMAGE_UPLOAD_ACCEPT}
                className="sr-only"
                disabled={pendingCount > 0}
                onChange={handleUploadImage}
              />
            </label>
            <Button
              type="button"
              size="sm"
              className="bg-accent text-accent-foreground"
              onClick={() => setIsMediaLibraryOpen(true)}
            >
              <Library className="size-4" />
              {t("quizz:media.library")}
            </Button>
          </div>
          <MediaLibrary
            open={isMediaLibraryOpen}
            onOpenChange={setIsMediaLibraryOpen}
            fixedFilter={MEDIA_TYPES.IMAGE}
            onSelectMedia={handleSelectBackground}
          />
        </ConfigField>
      </ConfigSection>
    </>
  )
}

export default BaseConfig
