import { useMutation } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { StatusCodes } from "http-status-codes"
import { type KeyboardEvent, useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import { useTranslation } from "react-i18next"
import { STATUS } from "@razzia/common/types/game/status"
import Button from "@razzia/web/components/Button"
import Card from "@razzia/web/components/Card"
import Input from "@razzia/web/components/Input"
import { joinGame } from "@razzia/web/features/game/queries"
import { usePlayerStore } from "@razzia/web/features/game/stores/player"
import { createStatus } from "@razzia/web/features/game/utils/createStatus"
import { ApiError } from "@razzia/web/lib/api"

const Username = () => {
  const { inviteCode, generatedUsernames, updatePlayer } = usePlayerStore()
  const navigate = useNavigate()
  const { username: urlUsername } = useSearch({ from: "/(auth)/" })
  const [username, setUsername] = useState(urlUsername?.trim() ?? "")
  const hasAutoJoinedRef = useRef(false)
  const { t } = useTranslation()

  const { mutate: join, isPending } = useMutation({
    mutationFn: joinGame,
    onSuccess: ({ gameId, ticket, username: name }) => {
      localStorage.setItem("game_id", gameId)

      if (inviteCode) {
        localStorage.setItem("game_pin", inviteCode)
      }

      updatePlayer({
        gameId,
        joinTicket: ticket,
        player: name ? { username: name, points: 0 } : null,
        status: createStatus(STATUS.WAIT, { text: "game:waitingForPlayers" }),
      })
      navigate({ to: "/party/$gameId", params: { gameId } })
    },
    onError: (error) => {
      toast.error(
        t(error instanceof ApiError ? error.key : "errors:route.description"),
      )

      if (error instanceof ApiError && error.status === StatusCodes.NOT_FOUND) {
        updatePlayer({ inviteCode: null, generatedUsernames: false })
      }
    },
  })

  const handleLogin = () => {
    if (!inviteCode) {
      return
    }

    join({
      inviteCode,
      username: generatedUsernames ? undefined : username,
    })
  }

  // Username from the join link (?pin=…&username=…): join once automatically.
  // If it is refused (taken, too long…), the field stays prefilled and editable.
  useEffect(() => {
    if (!inviteCode || generatedUsernames || hasAutoJoinedRef.current) {
      return
    }

    const name = urlUsername?.trim()

    if (!name) {
      return
    }

    hasAutoJoinedRef.current = true
    join({ inviteCode, username: name })
  }, [inviteCode, generatedUsernames, urlUsername, join])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      handleLogin()
    }
  }

  if (generatedUsernames) {
    return (
      <Card>
        <p className="mb-4 text-center text-lg font-semibold">
          {t("game:generatedUsernameNotice")}
        </p>
        <Button onClick={handleLogin} disabled={isPending}>
          {t("common:submit")}
        </Button>
      </Card>
    )
  }

  return (
    <Card>
      <Input
        className="text-center"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={t("game:usernamePlaceholder")}
      />
      <Button className="mt-4" onClick={handleLogin} disabled={isPending}>
        {t("common:submit")}
      </Button>
    </Card>
  )
}

export default Username
