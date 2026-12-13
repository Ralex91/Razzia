import { zodResolver } from "@hookform/resolvers/zod"
import {
  createContext,
  useContext,
  useState,
  type PropsWithChildren,
} from "react"
import { flushSync } from "react-dom"
import {
  FormProvider,
  useFieldArray,
  useForm,
  useWatch,
  type FieldPath,
} from "react-hook-form"
import type {
  Question,
  QuizzMode,
  QuizzWithId,
} from "@razzia/common/types/game"
import type { AiRevision } from "@razzia/common/validators/ai"
import { QUESTION_TYPES, QUIZZ_MODES } from "@razzia/common/constants"
import {
  quizzValidator,
  type QuizzValidated,
} from "@razzia/common/validators/quizz"

export interface QuizzFormValues {
  gameMode: QuizzMode
  subject: string
  questions: Question[]
}

interface QuizzEditorContextType {
  quizzId: string | null
  gameMode: QuizzMode
  questions: Question[]
  questionIds: string[]
  currentIndex: number
  currentQuestion: Question
  currentQuestionId: string
  isRemoving: boolean
  setCurrentIndex: (_index: number) => void
  addQuestion: () => void
  removeQuestion: (_index: number) => void
  reorderQuestions: (_from: number, _to: number) => void
  updateQuestion: (_index: number, _updates: Partial<Question>) => void
  /** Selection for the AI editor, by question id so it survives reordering. */
  isSelecting: boolean
  setSelecting: (_selecting: boolean) => void
  selectedIndexes: number[]
  toggleSelected: (_index: number) => void
  setAllSelected: (_selected: boolean) => void
  /**
   * Replaces the questions at `indexes` (the selection the AI revised) by
   * their revisions. A question without revision is kept, new questions go
   * after the last selected one.
   */
  applyRevisions: (_indexes: number[], _revisions: AiRevision[]) => void
  questionPath: <K extends FieldPath<Question>>(
    _field: K,
  ) => `questions.${number}.${K}`
}

const QuizzEditorContext = createContext<QuizzEditorContextType | null>(null)

const defaultQuestion = (): Question => ({
  type: QUESTION_TYPES.SINGLE,
  question: "",
  answers: ["", ""],
  solutions: [0],
  cooldown: 5,
  time: 20,
})

const clampIndex = (index: number, length: number) =>
  Math.max(0, Math.min(index, length - 1))

type QuizzEditorProviderProps = PropsWithChildren<{
  initialData?: QuizzWithId
}>

export const QuizzEditorProvider = ({
  children,
  initialData,
}: QuizzEditorProviderProps) => {
  const form = useForm<QuizzFormValues, unknown, QuizzValidated>({
    resolver: zodResolver(quizzValidator),
    defaultValues: {
      gameMode: initialData?.gameMode ?? QUIZZ_MODES.QUIZ,
      subject: initialData?.subject ?? "Untitled Quizz",
      questions: initialData ? initialData.questions : [defaultQuestion()],
    },
  })

  const { control, getValues, setValue, formState } = form
  const { fields, append, remove, move, replace } = useFieldArray({
    control,
    name: "questions",
  })
  const [currentIndex, setCurrentIndex] = useState(0)
  const [removingFrom, setRemovingFrom] = useState<Question[] | null>(null)
  const [isSelecting, setIsSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const questions = useWatch({ control, name: "questions" })
  const gameMode = useWatch({ control, name: "gameMode" })
  const safeIndex = clampIndex(currentIndex, questions.length)
  const currentQuestion = questions[safeIndex]
  const questionIds = fields.map((field) => field.id)
  const selectedIndexes = questionIds.flatMap((id, index) =>
    selectedIds.includes(id) ? [index] : [],
  )

  const setSelecting = (selecting: boolean) => {
    setIsSelecting(selecting)
    setSelectedIds([])
  }

  const toggleSelected = (index: number) => {
    const id = questionIds[index]

    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  const setAllSelected = (selected: boolean) =>
    setSelectedIds(selected ? questionIds : [])

  const applyRevisions = (indexes: number[], revisions: AiRevision[]) => {
    const current = getValues("questions")
    const lastSelected = Math.max(...indexes)
    const added = revisions
      .filter((revision) => revision.sourceIndex === null)
      .map((revision) => revision.question)

    const next = current.flatMap((question, index) => {
      const position = indexes.indexOf(index)

      if (position === -1) {
        return [question]
      }

      const replacements = revisions
        .filter((revision) => revision.sourceIndex === position)
        .map((revision) => revision.question)
      const kept = replacements.length > 0 ? replacements : [question]

      return index === lastSelected ? [...kept, ...added] : kept
    })

    replace(next)
    setCurrentIndex(Math.min(...indexes))
    setSelecting(false)
  }

  const addQuestion = () => {
    const category = questions.at(-1)?.category

    append({ ...defaultQuestion(), ...(category ? { category } : {}) })
    setCurrentIndex(questions.length)
  }

  const removeQuestion = (index: number) => {
    flushSync(() => setRemovingFrom(questions))
    remove(index)

    setCurrentIndex((current) => {
      if (current < index) {
        return current
      }

      if (current > index) {
        return current - 1
      }

      return clampIndex(current, questions.length - 1)
    })
  }

  const reorderQuestions = (from: number, to: number) => {
    move(from, to)
    setCurrentIndex(to)
  }

  const questionPath = <K extends FieldPath<Question>>(field: K) =>
    `questions.${currentIndex}.${field}` as const

  const updateQuestion = (index: number, updates: Partial<Question>) => {
    setValue(
      `questions.${index}`,
      { ...getValues(`questions.${index}`), ...updates },
      { shouldValidate: formState.isSubmitted, shouldDirty: true },
    )
  }

  return (
    <FormProvider {...form}>
      <QuizzEditorContext.Provider
        value={{
          quizzId: initialData?.id ?? null,
          gameMode,
          questions,
          questionIds,
          currentIndex,
          currentQuestion,
          currentQuestionId: questionIds[safeIndex],
          isRemoving: removingFrom === questions,
          setCurrentIndex,
          addQuestion,
          removeQuestion,
          reorderQuestions,
          updateQuestion,
          questionPath,
          isSelecting,
          setSelecting,
          selectedIndexes,
          toggleSelected,
          setAllSelected,
          applyRevisions,
        }}
      >
        {children}
      </QuizzEditorContext.Provider>
    </FormProvider>
  )
}

export const useQuizzEditor = () => {
  const ctx = useContext(QuizzEditorContext)

  if (!ctx) {
    throw new Error("useQuizzEditor must be used inside QuizzEditorProvider")
  }

  return ctx
}
