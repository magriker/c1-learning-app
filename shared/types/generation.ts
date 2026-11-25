import type { PassageInput } from './materials'

export const generationTopicMaxLength = 200

export interface GeneratedPassageDraft {
  draft: PassageInput
  model: string
}
