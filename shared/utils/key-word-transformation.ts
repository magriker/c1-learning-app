export const transformationAnswerMaxLength = 120
export const transformationGap = '[[1]]'

const contractionEnding = /(?:n't|'m|'re|'ve|'ll|'d)$/
const contractedIsOrHas = /^(?:he|she|it|that|there|here|what|who|where|when|why|how|which)'s$/

export function normalizeTransformationAnswer(input: unknown, keyWord: string | null | undefined): string | null {
  if (typeof input !== 'string' || input.length > transformationAnswerMaxLength || !keyWord) return null
  const words = input.trim().toLowerCase().replaceAll('’', "'").split(/\s+/)
  if (!words.includes(keyWord.toLowerCase()) || words.some(word => !/^[a-z]+(?:['-][a-z]+)*$/.test(word))) return null
  const wordCount = words.reduce((count, word) => count + Number(contractionEnding.test(word) || contractedIsOrHas.test(word)) + 1, 0)
  return wordCount >= 3 && wordCount <= 6 ? words.join(' ') : null
}
