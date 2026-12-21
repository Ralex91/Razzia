import type { ReactNode } from "react"
import { Loader2, X } from "lucide-react"
import { Dialog } from "radix-ui"
import { useTranslation } from "react-i18next"

interface Props {
  open: boolean
  onOpenChange: (_open: boolean) => void
  title: string
  subtitle?: string
  /** Blocks closing while a generation runs, so its result is not lost. */
  busy?: boolean
  children: ReactNode
  footer: ReactNode
}

const AiDialogShell = ({
  open,
  onOpenChange,
  title,
  subtitle,
  busy,
  children,
  footer,
}: Props) => {
  const { t } = useTranslation()

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => !busy && onOpenChange(next)}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-fade" />

        <Dialog.Content
          aria-describedby={undefined}
          onClick={(e) => e.stopPropagation()}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl bg-background p-6 shadow-xl data-[state=open]:animate-fade"
        >
          {!busy && (
            <Dialog.Close
              className="absolute top-5 right-5 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={t("common:close")}
            >
              <X className="size-5" />
            </Dialog.Close>
          )}

          <Dialog.Title className="shrink-0 pr-8 text-lg font-semibold text-foreground">
            {title}
          </Dialog.Title>
          {subtitle && (
            <p className="shrink-0 text-sm text-muted-foreground">{subtitle}</p>
          )}

          <div className="relative mt-4 min-h-0 flex-1 overflow-y-auto p-0.5">
            {busy ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
                <Loader2 className="size-8 animate-spin text-primary" />
                <p className="font-medium">{t("manager:ai.generating")}</p>
                <p className="text-sm">{t("manager:ai.generatingHint")}</p>
              </div>
            ) : (
              children
            )}
          </div>

          {!busy && (
            <div className="mt-4 flex shrink-0 flex-wrap justify-end gap-2">
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export default AiDialogShell
