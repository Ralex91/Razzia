import { Sparkles } from "lucide-react"
import { useTranslation } from "react-i18next"
import { twMerge } from "tailwind-merge"

interface Props {
  /** Icon only, for tight spots like the editor cards. */
  compact?: boolean
  className?: string
}

/** Marks a pack or question written by the AI. */
const AiBadge = ({ compact, className }: Props) => {
  const { t } = useTranslation()

  return (
    <span
      title={t("manager:ai.badgeHint")}
      aria-label={t("manager:ai.badgeHint")}
      className={twMerge(
        "inline-flex shrink-0 items-center gap-1 rounded-md bg-violet-500/15 font-semibold text-violet-700",
        compact ? "p-0.5" : "px-1.5 py-0.5 text-xs",
        className,
      )}
    >
      <Sparkles className={compact ? "size-3" : "size-3.5"} />
      {!compact && t("manager:ai.badge")}
    </span>
  )
}

export default AiBadge
