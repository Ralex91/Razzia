import { afterEach, describe, expect, it, vi } from "vitest"
import {
  findCommonsImage,
  mapWithLimit,
} from "@razzia/socket/services/ai/images"

const page = (index: number, mime: string, extra: object = {}) => ({
  index,
  imageinfo: [
    {
      url: `https://upload.wikimedia.org/${index}.full`,
      thumburl: `https://upload.wikimedia.org/${index}.thumb`,
      mime,
      ...extra,
    },
  ],
})

const mockFetch = (body: unknown, ok = true) =>
  vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(JSON.stringify(body), { status: ok ? 200 : 500 }),
    )

afterEach(() => {
  vi.restoreAllMocks()
})

describe("findCommonsImage", () => {
  it("returns the best ranked supported image with its credit", async () => {
    const fetchMock = mockFetch({
      query: {
        pages: [
          page(2, "image/jpeg", {
            extmetadata: {
              Artist: {
                value:
                  '<span><a href="x">Jane &amp; John</a></span><span>Doe</span> <a>, studio</a>',
              },
              LicenseShortName: { value: "CC BY-SA 4.0" },
            },
          }),
          page(1, "image/tiff"),
        ],
      },
    })

    const media = await findCommonsImage("eiffel tower")

    expect(media).toEqual({
      type: "image",
      url: "https://upload.wikimedia.org/2.thumb",
      credit: "Jane & John Doe, studio · CC BY-SA 4.0 · Wikimedia Commons",
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]

    expect(url).toContain("gsrsearch=eiffel+tower+filetype%3Abitmap")
    expect(new Headers(init.headers).get("User-Agent")).toContain("Razzia")
  })

  it("returns null when nothing fits or the request fails", async () => {
    mockFetch({ query: { pages: [page(1, "image/svg+xml")] } })
    expect(await findCommonsImage("logo")).toBeNull()

    mockFetch({})
    expect(await findCommonsImage("nothing")).toBeNull()

    mockFetch({ error: "boom" }, false)
    expect(await findCommonsImage("down")).toBeNull()

    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"))
    expect(await findCommonsImage("offline")).toBeNull()
  })
})

describe("mapWithLimit", () => {
  it("keeps the order and never exceeds the limit", async () => {
    let running = 0
    let peak = 0

    const results = await mapWithLimit([1, 2, 3, 4, 5], 2, async (n) => {
      running += 1
      peak = Math.max(peak, running)
      await new Promise((resolve) => {
        setTimeout(resolve, 5)
      })
      running -= 1

      return n * 10
    })

    expect(results).toEqual([10, 20, 30, 40, 50])
    expect(peak).toBe(2)
  })
})
