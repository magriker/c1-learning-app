export const openClozeWordMaxLength = 80
export const openClozeAcceptedWordLimit = 20

export function normalizeOpenClozeWord(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > openClozeWordMaxLength) return null
  const word = input.trim().replaceAll('’', "'")
  return /^[a-z]+(?:['-][a-z]+)*$/i.test(word) ? word.toLowerCase() : null
}
