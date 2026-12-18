export const syntaxMaxLength = 1200
export type SyntaxInput = {
  sentence: string
  passageId: string
  paragraphIndex: number
  startOffset: number
  endOffset: number
}
export type SyntaxAnalysis = {
  isCompleteSentence: boolean
  overview: string
  mainClauses: Array<{ text: string, subject: string, verb: string, object: string, complement: string, explanation: string }>
  clauses: Array<{ text: string, kind: string, role: string }>
  modifiers: Array<{ text: string, modifies: string, explanation: string }>
  points: Array<{ name: string, explanation: string }>
  examples: Array<{ english: string, japanese: string, explanation: string }>
  note: string
}
export type SyntaxPreview = {
  input: SyntaxInput
  contextText: string
  sourceTitle: string
  isArchived: boolean
  passagePart?: number
  analysis: SyntaxAnalysis | null
  model: string | null
  savedId: string | null
  analysisSaved: boolean
}
