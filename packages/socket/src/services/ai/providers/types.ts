import type { AiConfig } from "@razzia/socket/env"

export interface ProviderRequest {
  system: string
  prompt: string
}

/** Returns the raw model output, parsed but not yet validated. */
export type AiProviderClient = (
  config: AiConfig,
  request: ProviderRequest,
) => Promise<unknown>
