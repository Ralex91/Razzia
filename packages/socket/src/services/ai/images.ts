import { z } from "zod"
import type { QuestionMedia } from "@razzia/common/types/game"
import { MAX_CREDIT_LENGTH, MEDIA_TYPES } from "@razzia/common/constants"

const COMMONS_API = "https://commons.wikimedia.org/w/api.php"

// Wikimedia asks API clients to identify themselves.
const USER_AGENT = "Razzia/4 (self-hosted quiz game)"

const SEARCH_TIMEOUT_MS = 10_000

const MAX_PARALLEL_SEARCHES = 4

const ACCEPTED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
])

const metadataValue = z.object({ value: z.string() }).optional()

const searchResultSchema = z.object({
  query: z
    .object({
      pages: z.array(
        z.object({
          index: z.number().optional(),
          imageinfo: z
            .array(
              z.object({
                url: z.string(),
                thumburl: z.string().optional(),
                mime: z.string(),
                extmetadata: z
                  .object({
                    Artist: metadataValue,
                    LicenseShortName: metadataValue,
                  })
                  .optional(),
              }),
            )
            .optional(),
        }),
      ),
    })
    .optional(),
})

/** Artist fields are HTML (links, spans): keep the text only. */
const stripHtml = (html: string) =>
  html
    // A space, not nothing: adjacent tags hold separate names.
    .replace(/<[^>]*>/gu, " ")
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, '"')
    .replace(/&#0?39;/gu, "'")
    .replace(/\s+/gu, " ")
    .replace(/ ([,.;:])/gu, "$1")
    .trim()

const buildCredit = (artist?: string, license?: string) => {
  const parts = [
    artist ? stripHtml(artist) : "",
    license ? stripHtml(license) : "",
    "Wikimedia Commons",
  ].filter(Boolean)

  return parts.join(" · ").slice(0, MAX_CREDIT_LENGTH)
}

/**
 * Finds a picture on Wikimedia Commons for a search query and returns it as
 * question media (hotlinked, with its author and license as credit). Returns
 * null when nothing fits or the search fails: a missing picture never fails
 * the generation.
 */
export const findCommonsImage = async (
  query: string,
): Promise<QuestionMedia | null> => {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: "5",
    prop: "imageinfo",
    iiprop: "url|mime|extmetadata",
    iiextmetadatafilter: "Artist|LicenseShortName",
    iiurlwidth: "1280",
  })

  try {
    const response = await fetch(`${COMMONS_API}?${params.toString()}`, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    })

    if (!response.ok) {
      return null
    }

    const result = searchResultSchema.safeParse(await response.json())

    if (!result.success || !result.data.query) {
      return null
    }

    // Pages come back unordered, `index` is the search rank.
    const image = [...result.data.query.pages]
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .flatMap((page) => page.imageinfo ?? [])
      .find((info) => ACCEPTED_MIMES.has(info.mime))

    if (!image) {
      return null
    }

    return {
      type: MEDIA_TYPES.IMAGE,
      url: image.thumburl ?? image.url,
      credit: buildCredit(
        image.extmetadata?.Artist?.value,
        image.extmetadata?.LicenseShortName?.value,
      ),
    }
  } catch (error) {
    console.warn(`AI: image search failed for "${query}":`, error)

    return null
  }
}

/** Runs `task` over `items` with at most `limit` running at once. */
export const mapWithLimit = async <T, R>(
  items: T[],
  limit: number,
  task: (_item: T) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = new Array<R>(items.length)
  let next = 0

  const worker = async () => {
    while (next < items.length) {
      const index = next

      next += 1
      // Sequential on purpose: each worker takes the next item when done.
      // oxlint-disable-next-line eslint/no-await-in-loop
      results[index] = await task(items[index])
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  )

  return results
}

export const findImages = (queries: Array<string | undefined>) =>
  mapWithLimit(queries, MAX_PARALLEL_SEARCHES, (query) =>
    query ? findCommonsImage(query) : Promise.resolve(null),
  )
