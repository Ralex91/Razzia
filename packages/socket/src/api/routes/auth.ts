import { zValidator } from "@hono/zod-validator"
import { Hono, type Context } from "hono"
import { JwtTokenExpired } from "hono/utils/jwt/types"
import { StatusCodes } from "http-status-codes"
import type { SessionResponse } from "@razzia/common/types/auth"
import { SESSION_ROLES } from "@razzia/common/constants"
import {
  managerLoginValidator,
  managerRedeemValidator,
  sessionRequestValidator,
} from "@razzia/common/validators/auth"
import {
  DEFAULT_BODY_LIMIT,
  limitBody,
  readClaims,
} from "@razzia/socket/api/middleware"
import { i18nHook } from "@razzia/socket/api/validation"
import { managerPassword } from "@razzia/socket/env"
import {
  mintManagerTicket,
  mintToken,
  newClientId,
  redeemManagerTicket,
  verifyIgnoringExpiry,
  verifyToken,
} from "@razzia/socket/services/auth"

const readRequestToken = async (c: Context): Promise<string | undefined> => {
  try {
    const result = sessionRequestValidator.safeParse(await c.req.json())

    if (result.success && result.data.token) {
      return result.data.token
    }
  } catch {
    /* Empty */
  }

  const header = c.req.header("Authorization")

  return header?.startsWith("Bearer ")
    ? header.slice("Bearer ".length)
    : undefined
}

const checkManagerPassword = (password: string) => {
  if (!managerPassword) {
    return "errors:manager.passwordNotConfigured"
  }

  if (password !== managerPassword) {
    return "errors:manager.invalidPassword"
  }

  return null
}

const freshPlayerSession = (): Promise<SessionResponse> =>
  mintToken(newClientId(), SESSION_ROLES.PLAYER)

const routes = new Hono()
  .use(limitBody(DEFAULT_BODY_LIMIT))
  .post("/session", async (c) => {
    const token = await readRequestToken(c)

    if (!token) {
      return c.json(await freshPlayerSession())
    }

    try {
      const claims = await verifyToken(token)

      return c.json({
        token,
        clientId: claims.sub,
        role: claims.role,
        expiresAt: claims.exp,
      } satisfies SessionResponse)
    } catch (error) {
      if (error instanceof JwtTokenExpired) {
        try {
          const claims = await verifyIgnoringExpiry(token)

          return c.json(await mintToken(claims.sub, SESSION_ROLES.PLAYER))
        } catch {
          /* Empty */
        }
      }

      return c.json(await freshPlayerSession())
    }
  })
  .post(
    "/manager",
    zValidator("json", managerLoginValidator, i18nHook),
    async (c) => {
      const error = checkManagerPassword(c.req.valid("json").password)

      if (error) {
        return c.json({ error }, StatusCodes.FORBIDDEN)
      }

      const claims = await readClaims(c)

      return c.json(
        await mintToken(claims?.sub ?? newClientId(), SESSION_ROLES.MANAGER),
      )
    },
  )
  // One-time login ticket, asked by an integration
  // that knows the manager password (from its server, never the browser)
  .post(
    "/manager/ticket",
    zValidator("json", managerLoginValidator, i18nHook),
    async (c) => {
      const error = checkManagerPassword(c.req.valid("json").password)

      if (error) {
        return c.json({ error }, StatusCodes.FORBIDDEN)
      }

      return c.json(await mintManagerTicket())
    },
  )
  // The browser trades the ticket (from /manager?ticket=…) for a manager
  // session, once
  .post(
    "/manager/redeem",
    zValidator("json", managerRedeemValidator, i18nHook),
    async (c) => {
      try {
        await redeemManagerTicket(c.req.valid("json").ticket)
      } catch {
        return c.json(
          { error: "errors:manager.invalidTicket" },
          StatusCodes.FORBIDDEN,
        )
      }

      const claims = await readClaims(c)

      return c.json(
        await mintToken(claims?.sub ?? newClientId(), SESSION_ROLES.MANAGER),
      )
    },
  )
  .post("/logout", async (c) => {
    const claims = await readClaims(c)

    if (!claims) {
      return c.json(
        { error: "errors:auth.unauthorized" },
        StatusCodes.UNAUTHORIZED,
      )
    }

    return c.json(await mintToken(claims.sub, SESSION_ROLES.PLAYER))
  })

export const auth = routes
