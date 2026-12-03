import { create } from "zustand"
import type { QuizzMode } from "@razzia/common/types/game"
import type { StatusDataMap } from "@razzia/common/types/game/status"
import type { Status } from "@razzia/web/features/game/utils/createStatus"
import { QUIZZ_MODES } from "@razzia/common/constants"

interface PlayerInfo {
  username?: string
  points?: number
}

interface PlayerState<T> {
  gameId: string | null
  inviteCode: string | null
  gameMode: QuizzMode
  generatedUsernames: boolean
  joinTicket: string | null
  background: string | undefined
  player: PlayerInfo | null
  status: Status<T> | null
}

type PlayerStore<T> = PlayerState<T> & {
  updatePlayer: (
    _state:
      | Partial<PlayerState<T>>
      | ((_state: PlayerState<T>) => Partial<PlayerState<T>>),
  ) => void
  resetPlayer: () => void
}

const initialState: PlayerState<StatusDataMap> = {
  gameId: null,
  inviteCode: null,
  gameMode: QUIZZ_MODES.QUIZ,
  generatedUsernames: false,
  joinTicket: null,
  background: undefined,
  player: null,
  status: null,
}

export const usePlayerStore = create<PlayerStore<StatusDataMap>>((set) => ({
  ...initialState,

  updatePlayer: (state) => set(state),

  resetPlayer: () => set(initialState),
}))
