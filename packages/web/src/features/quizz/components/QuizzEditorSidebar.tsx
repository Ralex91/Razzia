import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  restrictToFirstScrollableAncestor,
  restrictToVerticalAxis,
} from "@dnd-kit/modifiers"
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { useQuery } from "@tanstack/react-query"
import clsx from "clsx"
import { Plus, Sparkles, X } from "lucide-react"
import { useRef, useState } from "react"
import { useFormContext, type FieldErrors } from "react-hook-form"
import { useTranslation } from "react-i18next"
import type { Question } from "@razzia/common/types/game"
import Button from "@razzia/web/components/Button"
import AiReviseDialog from "@razzia/web/features/ai/components/AiReviseDialog"
import { aiStatusQuery } from "@razzia/web/features/ai/queries"
import QuizzEditorCard from "@razzia/web/features/quizz/components/QuizzEditorCard"
import {
  useQuizzEditor,
  type QuizzFormValues,
} from "@razzia/web/features/quizz/contexts/quizz-editor-context"

interface SortableItemProps {
  id: string
  question: Question
  index: number
  isActive: boolean
  errors?: FieldErrors<Question>
  canDelete: boolean
  onClick: () => void
  onDelete: () => void
  isSelecting: boolean
  isSelected: boolean
}

const SortableItem = ({
  id,
  question,
  index,
  isActive,
  errors,
  canDelete,
  onClick,
  onDelete,
  isSelecting,
  isSelected,
}: SortableItemProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: isSelecting })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={clsx(isDragging && "shadow-lg")}
    >
      <QuizzEditorCard
        question={question}
        index={index}
        isActive={isActive}
        errors={errors}
        canDelete={canDelete}
        onClick={onClick}
        onDelete={onDelete}
        isSelecting={isSelecting}
        isSelected={isSelected}
      />
    </div>
  )
}

const QuizzEditorSidebar = () => {
  const {
    questions,
    questionIds,
    currentIndex,
    setCurrentIndex,
    addQuestion,
    removeQuestion,
    reorderQuestions,
    isSelecting,
    setSelecting,
    selectedIndexes,
    toggleSelected,
    setAllSelected,
  } = useQuizzEditor()
  const { data: aiStatus } = useQuery(aiStatusQuery())
  const [isReviseOpen, setReviseOpen] = useState(false)
  const {
    formState: { errors },
  } = useFormContext<QuizzFormValues>()
  const { t } = useTranslation()

  const isDragging = useRef(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  )

  const handleSlideClick = (index: number) => () => {
    if (isDragging.current) {
      return
    }

    if (isSelecting) {
      toggleSelected(index)

      return
    }

    setCurrentIndex(index)
  }

  const allSelected = selectedIndexes.length === questions.length
  const maxSelection = aiStatus?.enabled ? aiStatus.maxQuestions : 0

  const handleDelete = (index: number) => () => {
    removeQuestion(index)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    isDragging.current = false
    const { active, over } = event

    if (!over || active.id === over.id) {
      return
    }

    const from = questionIds.findIndex((id) => id === active.id)
    const to = questionIds.findIndex((id) => id === over.id)
    reorderQuestions(from, to)
  }

  return (
    <aside className="z-10 m-3 flex w-72 shrink-0 flex-col gap-2 overflow-auto rounded-xl bg-background p-3 shadow-sm">
      {aiStatus?.enabled && !isSelecting && (
        <Button
          size="sm"
          className="mb-1 bg-violet-500/15 py-2 text-violet-700"
          onClick={() => setSelecting(true)}
        >
          <Sparkles className="size-4" />
          {t("manager:ai.revise.open")}
        </Button>
      )}

      {aiStatus?.enabled && isSelecting && (
        <div className="sticky -top-3 z-10 -mx-3 -mt-3 mb-1 flex flex-col gap-2 border-b border-accent bg-background p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">
              {t("manager:ai.revise.selected", {
                count: selectedIndexes.length,
              })}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="rounded-sm px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-muted"
                onClick={() => setAllSelected(!allSelected)}
              >
                {t(
                  allSelected
                    ? "manager:ai.revise.selectNone"
                    : "manager:ai.revise.selectAll",
                )}
              </button>
              <button
                type="button"
                aria-label={t("common:cancel")}
                className="rounded-sm p-1 text-muted-foreground hover:bg-muted"
                onClick={() => setSelecting(false)}
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("manager:ai.revise.selectHint")}
          </p>
          <Button
            size="sm"
            className="bg-violet-600 py-2"
            disabled={
              selectedIndexes.length === 0 ||
              selectedIndexes.length > maxSelection
            }
            onClick={() => setReviseOpen(true)}
          >
            <Sparkles className="size-4" />
            {t("manager:ai.revise.title")}
          </Button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToFirstScrollableAncestor]}
        onDragStart={() => {
          isDragging.current = true
        }}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={questionIds}
          strategy={verticalListSortingStrategy}
        >
          <div className="flex flex-col gap-2">
            {questions.map((question, index) => (
              <SortableItem
                key={questionIds[index]}
                id={questionIds[index]}
                question={question}
                index={index}
                isActive={currentIndex === index}
                errors={errors.questions?.[index]}
                canDelete={questions.length > 1}
                onClick={handleSlideClick(index)}
                onDelete={handleDelete(index)}
                isSelecting={isSelecting}
                isSelected={selectedIndexes.includes(index)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <Button
        onClick={addQuestion}
        className="bg text-md mt-1 mb-8 flex items-center justify-center gap-1 bg-accent text-accent-foreground"
      >
        <Plus className="size-6" />
        {t("quizz:addQuestion")}
      </Button>

      {aiStatus?.enabled && (
        <AiReviseDialog
          open={isReviseOpen}
          onOpenChange={setReviseOpen}
          imagesAvailable={aiStatus.images}
        />
      )}
    </aside>
  )
}

export default QuizzEditorSidebar
