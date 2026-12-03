import { describe, expect, it } from "vitest"
import { isImageFile } from "@razzia/web/features/quizz/hooks/useUploadMedia"

describe("isImageFile", () => {
  it("accepts supported image MIME types and extension-only files", () => {
    expect(
      isImageFile(new File([], "background.png", { type: "image/png" })),
    ).toBe(true)
    expect(isImageFile(new File([], "background.webp"))).toBe(true)
  })

  it("rejects non-image and unsupported files", () => {
    expect(isImageFile(new File([], "sound.mp3", { type: "audio/mpeg" }))).toBe(
      false,
    )
    expect(
      isImageFile(new File([], "document.png", { type: "application/pdf" })),
    ).toBe(false)
    expect(isImageFile(new File([], "document.pdf"))).toBe(false)
  })
})
