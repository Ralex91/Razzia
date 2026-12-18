import defaultBackground from "@razzia/web/assets/background.png"
import { getBranding } from "@razzia/web/branding"

const GameBackground = ({
  background: quizBackground,
}: {
  background?: string
}) => {
  const themeBackground = getBranding()?.background ?? defaultBackground
  const primaryBackground = quizBackground?.trim()
    ? quizBackground
    : themeBackground
  const backgrounds = [
    ...new Set([primaryBackground, themeBackground, defaultBackground]),
  ]
  const [background] = backgrounds

  return (
    <div className="fixed top-0 left-0 h-full w-full">
      <img
        className="pointer-events-none h-full w-full object-cover select-none"
        src={background}
        onError={(event) => {
          const currentBackground = event.currentTarget.getAttribute("src")
          const currentIndex = backgrounds.indexOf(currentBackground ?? "")
          const nextBackground = backgrounds[currentIndex + 1]

          if (nextBackground) {
            event.currentTarget.src = nextBackground
          } else {
            event.currentTarget.onerror = null
          }
        }}
        alt="background"
      />
    </div>
  )
}

export default GameBackground
