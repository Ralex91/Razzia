import { useMutation } from "@tanstack/react-query"
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import { useTranslation } from "react-i18next"
import { SESSION_ROLES } from "@razzia/common/constants"
import ManagerPassword from "@razzia/web/features/manager/components/ManagerPassword"
import {
  managerLogin,
  managerRedeem,
} from "@razzia/web/features/manager/queries"
import { ApiError } from "@razzia/web/lib/api"
import { getRole, setToken } from "@razzia/web/lib/session"

const ManagerAuthPage = () => {
  const navigate = useNavigate()
  const { t } = useTranslation()
  // /manager?ticket=… logs the manager in without
  // the password. The ticket is read once, leaves the address at once, and
  // the server accepts it only once.
  const { ticket: searchTicket } = Route.useSearch()
  const [ticket] = useState(searchTicket)
  const redeemedRef = useRef(false)

  const onSuccess = (session: { token: string }) => {
    setToken(session.token)
    navigate({ to: "/manager/config", replace: true })
  }

  const onError = (error: Error) => {
    toast.error(
      t(error instanceof ApiError ? error.key : "errors:route.description"),
    )
  }

  const { mutate, isPending } = useMutation({
    mutationFn: managerLogin,
    onSuccess,
    onError,
  })

  const redeem = useMutation({
    mutationFn: managerRedeem,
    onSuccess,
    onError,
  })

  useEffect(() => {
    if (!ticket || redeemedRef.current) {
      return
    }

    redeemedRef.current = true
    navigate({ to: "/manager", search: {}, replace: true })
    redeem.mutate(ticket)
  }, [ticket, redeem, navigate])

  if (ticket && !redeem.isError) {
    return null
  }

  return <ManagerPassword onSubmit={mutate} disabled={isPending} />
}

export const Route = createFileRoute("/(auth)/manager/")({
  beforeLoad: () => {
    if (getRole() === SESSION_ROLES.MANAGER) {
      // oxlint-disable-next-line typescript/only-throw-error
      throw redirect({ to: "/manager/config", replace: true })
    }
  },
  component: ManagerAuthPage,
})
