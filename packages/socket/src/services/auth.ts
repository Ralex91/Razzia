import { sign, verify } from "hono/jwt"
import { v7 as uuid } from "uuid"
import type {
  JoinTicketClaims,
  ManagerTicketResponse,
  SessionClaims,
  SessionResponse,
  SessionRole,
} from "@razzia/common/types/auth"
import { SESSION_ROLES } from "@razzia/common/constants"
import {
  joinTicketClaimsValidator,
  MANAGER_TICKET_TYPE,
  managerTicketClaimsValidator,
  sessionClaimsValidator,
} from "@razzia/common/validators/auth"
import { jwtSecret } from "@razzia/socket/env"

const ALGORITHM = "HS256"
const PLAYER_TTL = 60 * 60 * 24 * 30
const MANAGER_TTL = 60 * 60 * 12

export const newClientId = (): string => uuid()

const parseClaims = (payload: unknown): SessionClaims => {
  const result = sessionClaimsValidator.safeParse(payload)

  if (!result.success) {
    throw new Error("Invalid session claims")
  }

  return result.data
}

export const mintToken = async (
  sub: string,
  role: SessionRole,
): Promise<SessionResponse> => {
  const iat = Math.floor(Date.now() / 1000)
  const exp = iat + (role === SESSION_ROLES.MANAGER ? MANAGER_TTL : PLAYER_TTL)

  const token = await sign({ sub, role, iat, exp }, jwtSecret, ALGORITHM)

  return { token, clientId: sub, role, expiresAt: exp }
}

export const verifyToken = async (token: string): Promise<SessionClaims> =>
  parseClaims(await verify(token, jwtSecret, ALGORITHM))

export const verifyIgnoringExpiry = async (
  token: string,
): Promise<SessionClaims> =>
  parseClaims(await verify(token, jwtSecret, { alg: ALGORITHM, exp: false }))

const JOIN_TICKET_TTL = 60 * 5

export const mintJoinTicket = (
  sub: string,
  gameId: string,
  username?: string,
): Promise<string> => {
  const iat = Math.floor(Date.now() / 1000)

  return sign(
    { sub, gameId, username, iat, exp: iat + JOIN_TICKET_TTL },
    jwtSecret,
    ALGORITHM,
  )
}

export const verifyJoinTicket = async (
  ticket: string,
): Promise<JoinTicketClaims> => {
  const result = joinTicketClaimsValidator.safeParse(
    await verify(ticket, jwtSecret, ALGORITHM),
  )

  if (!result.success) {
    throw new Error("Invalid join ticket")
  }

  return result.data
}

// One-time login ticket for the manager. An integration that knows the
// manager password asks for a ticket from its server, then opens
// /manager?ticket=… in the browser: the password never goes through the
// browser nor the address.
const MANAGER_TICKET_TTL = 60 * 5

// Tickets already used, until they expire (in memory: a restart only
// invalidates the tickets not used yet)
const usedManagerTickets = new Map<string, number>()

const forgetExpiredTickets = (now: number) => {
  for (const [jti, exp] of usedManagerTickets) {
    if (exp <= now) {
      usedManagerTickets.delete(jti)
    }
  }
}

export const mintManagerTicket = async (): Promise<ManagerTicketResponse> => {
  const iat = Math.floor(Date.now() / 1000)
  const exp = iat + MANAGER_TICKET_TTL
  const ticket = await sign(
    { typ: MANAGER_TICKET_TYPE, jti: uuid(), iat, exp },
    jwtSecret,
    ALGORITHM,
  )

  return { ticket, expiresAt: exp }
}

// Checks the ticket and burns it: a second use is refused
export const redeemManagerTicket = async (ticket: string): Promise<void> => {
  const result = managerTicketClaimsValidator.safeParse(
    await verify(ticket, jwtSecret, ALGORITHM),
  )

  if (!result.success) {
    throw new Error("Invalid manager ticket")
  }

  const now = Math.floor(Date.now() / 1000)

  forgetExpiredTickets(now)

  if (usedManagerTickets.has(result.data.jti)) {
    throw new Error("Manager ticket already used")
  }

  usedManagerTickets.set(result.data.jti, result.data.exp)
}
