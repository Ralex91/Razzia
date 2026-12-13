import type { QuestionMedia as QuestionMediaType } from "@razzia/common/types/game"
import { MEDIA_TYPES } from "@razzia/common/constants"

interface Props {
  media?: QuestionMediaType
  alt?: string
  autoPlay?: boolean
}

const QuestionMedia = ({ media, alt = "", autoPlay = true }: Props) => {
  if (media?.type === MEDIA_TYPES.IMAGE) {
    const image = (
      <img
        alt={alt}
        src={media.url}
        className="max-h-60 w-auto rounded-md sm:max-h-100"
      />
    )

    if (!media.credit) {
      return image
    }

    // Third-party pictures (e.g. Wikimedia Commons) must show their author
    // and license.
    return (
      <figure className="flex flex-col items-center">
        {image}
        <figcaption className="mt-1 max-w-md truncate rounded bg-black/30 px-1.5 text-[10px] text-white/80">
          {media.credit}
        </figcaption>
      </figure>
    )
  }

  if (media?.type === MEDIA_TYPES.VIDEO) {
    return (
      <video
        className="m-4 mb-2 aspect-video max-h-60 w-auto rounded-md px-4 sm:max-h-100"
        src={media.url}
        autoPlay={autoPlay}
        controls
      />
    )
  }

  if (media?.type === MEDIA_TYPES.AUDIO) {
    return (
      <audio
        className="m-4 mb-2 w-full max-w-md rounded-md"
        src={media.url}
        autoPlay={autoPlay}
        controls
      />
    )
  }

  return null
}

export default QuestionMedia
