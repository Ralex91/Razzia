import { create } from "zustand"
import type { GameSettings, Player } from "@razzia/common/types/game"
import type { StatusDataMap } from "@razzia/common/types/game/status"
import type { Status } from "@razzia/web/features/game/utils/createStatus"
import { createDefaultGameSettings } from "@razzia/common/constants"

interface ManagerState<T> {
  gameId: string | null
  inviteCode: string | null
  settings: GameSettings
  locked: boolean
  background: string | undefined
  status: Status<T> | null
  players: Player[]
}

type ManagerStore<T> = ManagerState<T> & {
  updateManager: (_state: Partial<ManagerState<T>>) => void
  resetManager: () => void
}

const initialState: ManagerState<StatusDataMap> = {
  gameId: null,
  inviteCode: null,
  settings: createDefaultGameSettings(),
  locked: false,
  background: undefined,
  status: null,
  players: [],
}

export const useManagerStore = create<ManagerStore<StatusDataMap>>((set) => ({
  ...initialState,

  updateManager: (state) => set(state),

  resetManager: () => set(initialState),
}))
