import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Download, Sparkles, SquarePen, Trash2, Upload } from "lucide-react"
import { type ChangeEvent, useRef, useState } from "react"
import toast from "react-hot-toast"
import { useTranslation } from "react-i18next"
import type { QuizzValidated } from "@razzia/common/validators/quizz"
import AlertDialog from "@razzia/web/components/AlertDialog"
import Button from "@razzia/web/components/Button"
import { SkeletonRows } from "@razzia/web/components/Skeleton"
import AiBadge from "@razzia/web/features/ai/components/AiBadge"
import AiExtendDialog from "@razzia/web/features/ai/components/AiExtendDialog"
import AiGenerateDialog from "@razzia/web/features/ai/components/AiGenerateDialog"
import { aiStatusQuery } from "@razzia/web/features/ai/queries"
import {
  createQuizz,
  deleteQuizz,
  quizzKeys,
  quizzListQuery,
} from "@razzia/web/features/manager/queries"
import { api, ApiError, unwrap } from "@razzia/web/lib/api"

const downloadJson = (data: unknown, filename: string) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")

  a.href = url
  a.download = filename
  a.click()

  URL.revokeObjectURL(url)
}

const ConfigManageQuizz = () => {
  const { data, isPending } = useQuery(quizzListQuery())
  const { data: aiStatus } = useQuery(aiStatusQuery())
  const [isGenerateOpen, setGenerateOpen] = useState(false)
  const [extendTarget, setExtendTarget] = useState<{
    id: string
    subject: string
  } | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { t } = useTranslation()

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: quizzKeys.all })

  const onError = (error: Error, fallback: string) => {
    toast.error(t(error instanceof ApiError ? error.key : fallback))
  }

  const { mutate: remove } = useMutation({
    mutationFn: deleteQuizz,
    onSuccess: () => {
      invalidate()
      toast.success(t("manager:quizz.deleted"))
    },
    onError: (error) => onError(error, "errors:quizz.failedToDelete"),
  })

  const { mutate: importQuizz } = useMutation({
    mutationFn: createQuizz,
    onSuccess: () => {
      invalidate()
      toast.success(t("quizz:quizzSaved"))
    },
    onError: (error) => onError(error, "errors:quizz.failedToSave"),
  })

  const handleExport = (id: string) => async () => {
    try {
      const { id: _id, ...quizz } = await unwrap(
        api.quizz[":id"].$get({ param: { id } }),
      )

      downloadJson(quizz, `${quizz.subject}.json`)
    } catch (error) {
      onError(error as Error, "errors:quizz.notFound")
    }
  }

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]

    if (!file) {
      return
    }

    const reader = new FileReader()

    reader.onload = (event) => {
      try {
        importQuizz(
          JSON.parse(event.target?.result as string) as QuizzValidated,
        )
      } catch {
        toast.error("Invalid JSON file")
      }
    }

    reader.readAsText(file)
    e.target.value = ""
  }

  const quizz = data?.quizz ?? []

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-4 flex shrink-0 gap-2">
        <Button
          className="flex-1"
          onClick={() => navigate({ to: "/manager/quizz" })}
        >
          {t("manager:quizz.create")}
        </Button>
        {aiStatus?.enabled && (
          <Button
            className="aspect-square bg-accent px-3 text-accent-foreground"
            onClick={() => setGenerateOpen(true)}
            title={t("manager:ai.generateTitle")}
          >
            <Sparkles className="size-4" />
          </Button>
        )}
        <Button
          className="aspect-square bg-accent px-3 text-accent-foreground"
          onClick={() => fileInputRef.current?.click()}
          title={t("manager:quizz.import")}
        >
          <Upload className="size-4" />
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={handleImport}
        />
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-auto p-0.5">
        {isPending && <SkeletonRows className="h-12" />}

        {quizz.map((q) => (
          <div
            key={q.id}
            className="flex h-12 w-full items-center justify-between rounded-md border-2 border-accent p-3 pr-1.5"
          >
            <p className="min-w-0 truncate font-medium text-foreground">
              {q.subject}
            </p>
            {q.aiGenerated && <AiBadge className="mr-auto ml-2" />}
            <div className="flex gap-0.5">
              <button
                className="rounded-sm p-2 text-accent-foreground hover:bg-accent-foreground/10"
                title={t("manager:quizz.edit")}
                onClick={() =>
                  navigate({
                    to: "/manager/quizz/$quizzId",
                    params: { quizzId: q.id },
                  })
                }
              >
                <SquarePen className="size-4" />
              </button>

              {aiStatus?.enabled && (
                <button
                  className="rounded-sm p-2 text-accent-foreground hover:bg-accent-foreground/10"
                  title={t("manager:ai.extendTitle")}
                  onClick={() => setExtendTarget(q)}
                >
                  <Sparkles className="size-4" />
                </button>
              )}

              <button
                className="rounded-sm p-2 text-accent-foreground hover:bg-accent-foreground/10"
                onClick={() => handleExport(q.id)()}
                title={t("manager:quizz.export")}
              >
                <Download className="size-4" />
              </button>

              <AlertDialog
                trigger={
                  <button
                    className="rounded-sm p-2 hover:bg-red-600/10"
                    title={t("manager:quizz.delete")}
                  >
                    <Trash2 className="size-4 stroke-red-500" />
                  </button>
                }
                title={t("manager:quizz.delete")}
                description={t("manager:quizz.deleteConfirm", {
                  name: q.subject,
                })}
                confirmLabel={t("common:delete")}
                onConfirm={() => remove(q.id)}
              />
            </div>
          </div>
        ))}
        {!isPending && quizz.length === 0 && (
          <p className="my-8 text-center text-muted-foreground">
            {t("manager:quizz.none")}
          </p>
        )}
      </div>

      {aiStatus?.enabled && (
        <AiGenerateDialog
          open={isGenerateOpen}
          onOpenChange={setGenerateOpen}
          maxQuestions={aiStatus.maxQuestions}
          imagesAvailable={aiStatus.images}
        />
      )}

      {aiStatus?.enabled && extendTarget && (
        <AiExtendDialog
          key={extendTarget.id}
          quizzId={extendTarget.id}
          subject={extendTarget.subject}
          open
          onOpenChange={(open) => !open && setExtendTarget(null)}
          maxQuestions={aiStatus.maxQuestions}
          imagesAvailable={aiStatus.images}
        />
      )}
    </div>
  )
}

export default ConfigManageQuizz
