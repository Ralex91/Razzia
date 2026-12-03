import z from "zod"
import { SESSION_ROLES } from "@razzia/common/constants"

export const usernameValidator = z
  .string()
  .trim()
  .min(1, "errors:auth.usernameTooShort")
  .max(24, "errors:auth.usernameTooLong")
  .refine(
    (value) => /[\p{L}\p{N}\p{S}\p{P}]/u.test(value),
    "errors:auth.usernameTooShort",
  )

export const inviteCodeValidator = z
  .string()
  .length(6, "errors:auth.invalidInviteCode")

export const sessionClaimsValidator = z.object({
  sub: z.string().min(1),
  role: z.enum(SESSION_ROLES),
  iat: z.number(),
  exp: z.number(),
})

export const joinTicketClaimsValidator = z.object({
  sub: z.string().min(1),
  gameId: z.string().min(1),
  username: usernameValidator.optional(),
  iat: z.number(),
  exp: z.number(),
})

export const managerLoginValidator = z.object({
  password: z.string().min(1, "errors:manager.invalidPassword"),
})

// One-time login ticket for the manager
export const MANAGER_TICKET_TYPE = "manager-ticket"

export const managerTicketClaimsValidator = z.object({
  typ: z.literal(MANAGER_TICKET_TYPE),
  jti: z.string().min(1),
  iat: z.number(),
  exp: z.number(),
})

export const managerRedeemValidator = z.object({
  ticket: z.string().min(1, "errors:manager.invalidTicket"),
})

export const sessionRequestValidator = z.object({
  token: z.string().optional(),
})
