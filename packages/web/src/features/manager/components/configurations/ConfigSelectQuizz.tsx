import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import clsx from "clsx"
import { Check } from "lucide-react"
import { useState } from "react"
import toast from "react-hot-toast"
import { useTranslation } from "react-i18next"
import { STATUS } from "@razzia/common/types/game/status"
import Button from "@razzia/web/components/Button"
import Skeleton, { SkeletonRows } from "@razzia/web/components/Skeleton"
import AiBadge from "@razzia/web/features/ai/components/AiBadge"
import { useManagerStore } from "@razzia/web/features/game/stores/manager"
import { createStatus } from "@razzia/web/features/game/utils/createStatus"
import {
  createGame,
  quizzListQuery,
} from "@razzia/web/features/manager/queries"
import { ApiError } from "@razzia/web/lib/api"

const ConfigSelectQuizz = () => {
  const { data, isPending } = useQuery(quizzListQuery())
  const { updateManager } = useManagerStore()
  const [selected, setSelected] = useState<string | null>(null)
  const navigate = useNavigate()
  const { t } = useTranslation()

  const { mutate: start } = useMutation({
    mutationFn: createGame,
    onSuccess: ({ gameId, inviteCode }) => {
      updateManager({
        gameId,
        inviteCode,
        status: createStatus(STATUS.SHOW_ROOM, {
          text: "game:waitingForPlayers",
          inviteCode,
        }),
      })
      navigate({ to: "/party/manager/$gameId", params: { gameId } })
    },
    onError: (error) => {
      toast.error(
        t(error instanceof ApiError ? error.key : "errors:quizz.notFound"),
      )
    },
  })

  const handleSelect = (id: string) => () => {
    if (selected === id) {
      setSelected(null)
    } else {
      setSelected(id)
    }
  }

  const handleSubmit = () => {
    if (!selected) {
      toast.error(t("manager:quizz.pleaseSelect"))

      return
    }

    start(selected)
  }

  if (isPending) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <Skeleton className="mb-4 h-11 shrink-0" />
        <div className="min-h-0 flex-1 space-y-2 p-0.5">
          <SkeletonRows className="h-12" />
        </div>
      </div>
    )
  }

  const quizzList = data?.quizz ?? []

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {quizzList.length > 0 && (
        <Button className="mb-4 shrink-0" onClick={handleSubmit}>
          {t("manager:quizz.startGame")}
        </Button>
      )}
      <div className="min-h-0 flex-1 space-y-2 overflow-auto p-0.5">
        {quizzList.map((quizz) => (
          <button
            key={quizz.id}
            className="flex h-12 w-full items-center justify-between rounded-md border-2 border-accent p-3"
            onClick={handleSelect(quizz.id)}
          >
            <p className="min-w-0 truncate font-medium text-foreground">
              {quizz.subject}
            </p>
            {quizz.aiGenerated && <AiBadge className="mr-auto ml-2" />}

            <div
              className={clsx(
                "size-6 rounded bg-muted",
                selected === quizz.id && "border-primary/80 bg-primary",
              )}
            >
              {selected === quizz.id && (
                <Check className="size-full stroke-4 p-1 text-white" />
              )}
            </div>
          </button>
        ))}
        {!quizzList.length && (
          <div className="my-8 text-center text-muted-foreground">
            <p>{t("manager:quizz.notFound")}</p>
            <p className="text-sm">{t("manager:quizz.pleaseCreate")}</p>
          </div>
        )}
      </div>
    </div>
  )
}

export default ConfigSelectQuizz
