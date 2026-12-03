import type { ChangeEvent } from "react"
import { LayoutGrid, List, Search, Upload } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { UploadedMediaType } from "@razzia/common/types/game"
import { MEDIA_TYPES } from "@razzia/common/constants"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@razzia/web/components/Select"
import ToggleGroup from "@razzia/web/components/ToggleGroup"
import { UPLOAD_ACCEPT } from "@razzia/web/features/quizz/hooks/useUploadMedia"

export type MediaFilter = "all" | UploadedMediaType

export type MediaView = "grid" | "list"

const VIEWS = [
  { value: "grid", icon: LayoutGrid, labelKey: "quizz:media.view.grid" },
  { value: "list", icon: List, labelKey: "quizz:media.view.list" },
] as const

const FILTERS: Array<{ value: MediaFilter; labelKey: string }> = [
  { value: "all", labelKey: "quizz:media.filter.all" },
  { value: MEDIA_TYPES.IMAGE, labelKey: "quizz:question.media.image" },
  { value: MEDIA_TYPES.AUDIO, labelKey: "quizz:question.media.audio" },
  { value: MEDIA_TYPES.VIDEO, labelKey: "quizz:question.media.video" },
]

interface Props {
  search: string
  onSearchChange: (_search: string) => void
  filter: MediaFilter
  onFilterChange: (_filter: MediaFilter) => void
  view: MediaView
  onViewChange: (_view: MediaView) => void
  onUpload: (_files: File[]) => void
  showFilter?: boolean
  uploadAccept?: string
}

const MediaLibraryToolbar = ({
  search,
  onSearchChange,
  filter,
  onFilterChange,
  view,
  onViewChange,
  onUpload,
  showFilter = true,
  uploadAccept = UPLOAD_ACCEPT,
}: Props) => {
  const { t } = useTranslation()

  const handleSearchChange = (e: ChangeEvent<HTMLInputElement>) => {
    onSearchChange(e.target.value)
  }

  const handleFilterChange = (value: string) => {
    onFilterChange(value as MediaFilter)
  }

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    onUpload(Array.from(e.target.files ?? []))
    e.target.value = ""
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={search}
          onChange={handleSearchChange}
          placeholder={t("quizz:media.search")}
          className="h-10 w-full rounded-lg border-2 border-accent pr-3 pl-9 text-sm font-semibold text-foreground focus:border-primary focus:outline-none"
        />
      </div>

      {showFilter && (
        <Select value={filter} onValueChange={handleFilterChange}>
          <SelectTrigger
            aria-label={t("quizz:media.filterByType")}
            className="h-10 w-40"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILTERS.map(({ value, labelKey }) => (
              <SelectItem key={value} value={value}>
                {t(labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <ToggleGroup
        iconOnly
        value={view}
        onChange={onViewChange}
        items={VIEWS.map(({ value, icon, labelKey }) => ({
          value,
          icon,
          label: t(labelKey),
        }))}
      />

      <label className="flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-white hover:brightness-[1.05] active:brightness-[0.95]">
        <Upload className="size-4" />
        {t("quizz:media.upload")}
        <input
          type="file"
          multiple
          accept={uploadAccept}
          className="hidden"
          onChange={handleUpload}
        />
      </label>
    </div>
  )
}

export default MediaLibraryToolbar
