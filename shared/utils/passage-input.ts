import type { PassageInput, PassagePart } from '../types/materials'
import { categoryLabels } from './learning'
import { isWrittenPart, normalizeOpenClozeWord, openClozeAcceptedWordLimit } from './open-cloze'

export const optionLabels = ['A', 'B', 'C', 'D'] as const
export const clozeMarker = /\[\[(\d+)\]\]/g
export function isClozePart(part: number | undefined) {
  return part === 1 || part === 2 || part === 3
}
export const difficultyLabels: Record<string, string> = { easy: '易しい', medium: '標準', hard: '難しい' }
export const sourceLabels: Record<string, string> = { custom: '自作', official: '公式教材', other: 'その他' }
export const fieldLimits = { title: 200, text: 50000, sourceTitle: 500, sourceReference: 2000, prompt: 2000, option: 2000, explanation: 10000, evidence: 10000 }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function passageQuestionCount(part: PassagePart) {
  return part === 5 ? 6 : 8
}

export function emptyPassageInput(part: PassagePart = 5): PassageInput {
  return {
    part, title: '', text: '', sourceType: 'custom', sourceTitle: '', sourceReference: '',
    questions: Array.from({ length: passageQuestionCount(part) }, () => ({
      prompt: '', category: part === 2 ? 'grammar' : part === 5 ? '' : 'vocabulary', difficulty: 'medium', explanation: '', evidence: '', correctOptionLabel: '',
      options: isWrittenPart(part) ? [] : optionLabels.map(label => ({ label, text: '' })),
    })),
  }
}

// Input is unknown on the server. Never trust client-only validation or grading flags.
export function validatePassageInput(body: unknown):
  | { valid: false, errors: Record<string, string> }
  | { valid: true, data: PassageInput } {
  const errors: Record<string, string> = {}
  if (!isRecord(body)) return { valid: false, errors: { form: '教材の形式が正しくありません。' } }

  function text(value: unknown, path: string, label: string, max: number, required = true) {
    if (!required && (value === undefined || value === null)) return ''
    if (typeof value !== 'string') {
      errors[path] = `${label}を文字列で入力してください。`
      return ''
    }
    const normalized = value.trim()
    if (required && !normalized) errors[path] = `${label}を入力してください。`
    else if (normalized.length > max) errors[path] = `${label}は${max}文字以内で入力してください。`
    return normalized
  }

  function choice(value: unknown, path: string, label: string, choices: Record<string, string>) {
    if (typeof value !== 'string' || !Object.hasOwn(choices, value)) {
      errors[path] = `${label}を選択してください。`
      return ''
    }
    return value
  }

  const title = text(body.title, 'title', 'タイトル', fieldLimits.title, false)
  const passageText = text(body.text, 'text', '本文', fieldLimits.text)
  const sourceType = choice(body.sourceType ?? 'custom', 'sourceType', '出典種別', sourceLabels)
  const sourceTitle = text(body.sourceTitle, 'sourceTitle', '出典名', fieldLimits.sourceTitle, false)
  const sourceReference = text(body.sourceReference, 'sourceReference', '出典の場所', fieldLimits.sourceReference, false)
  const part = body.part === 1 || body.part === 2 || body.part === 3 ? body.part : 5
  if (body.part !== undefined && body.part !== 1 && body.part !== 2 && body.part !== 3 && body.part !== 5) {
    errors.part = 'Part 1、Part 2、Part 3、Part 5のいずれかを指定してください。'
  }
  const questionCount = passageQuestionCount(part)
  if (part !== 5 && passageText && !errors.text) {
    const gaps = Array.from(passageText.matchAll(clozeMarker), match => match[1])
    if (gaps.length !== questionCount || gaps.some((gap, index) => gap !== String(index + 1))) {
      errors.text = '本文に空欄 [[1]] から [[8]] を順番に1回ずつ入れてください。'
    }
  }
  if (!Array.isArray(body.questions) || body.questions.length !== questionCount) {
    errors.questions = `設問をちょうど${questionCount}問登録してください。`
  }
  const questions = (Array.isArray(body.questions) ? body.questions.slice(0, questionCount) : []).map((raw: unknown, index: number) => {
    const path = `questions.${index}`
    const label = `${isWrittenPart(part) ? '空欄' : '設問'}${index + 1}`
    const question = isRecord(raw) ? raw : {}
    const prompt = part !== 5 ? `Gap ${index + 1}` : text(question.prompt, `${path}.prompt`, `${label}の設問文`, fieldLimits.prompt)
    const explanation = text(question.explanation, `${path}.explanation`, `${label}の解説`, fieldLimits.explanation)
    if (isWrittenPart(part)) {
      const answerPath = `${path}.acceptedWords`
      const wordStem = part === 3 ? normalizeOpenClozeWord(typeof question.wordStem === 'string' ? question.wordStem.trim() : '') : null
      if (part === 3 && !wordStem) errors[`${path}.wordStem`] = `${label}の元の単語を英単語1語で入力してください。`
      const rawWords = question.acceptedWords
      const acceptedWords: string[] = []
      if (!Array.isArray(rawWords) || !rawWords.length || rawWords.length > openClozeAcceptedWordLimit) {
        errors[answerPath] = `${label}の正答を1〜${openClozeAcceptedWordLimit}個入力してください。`
      } else {
        const seen = new Set<string>()
        for (const rawWord of rawWords) {
          const word = typeof rawWord === 'string' ? rawWord.trim() : ''
          const normalized = normalizeOpenClozeWord(word)
          if (!normalized) {
            errors[answerPath] = `${label}の正答はそれぞれ英単語1語にしてください。複数ある場合はカンマで区切ってください。`
            break
          }
          if (seen.has(normalized)) {
            errors[answerPath] = `${label}の正答に重複があります。`
            break
          }
          if (normalized === wordStem) {
            errors[answerPath] = `${label}の正答は元の単語から語形を変えてください。`
            break
          }
          seen.add(normalized)
          acceptedWords.push(word)
        }
      }
      return {
        prompt, category: part === 3 ? 'vocabulary' : 'grammar', difficulty: 'medium',
        explanation, evidence: '', correctOptionLabel: '', options: [], acceptedWords,
        ...(wordStem ? { wordStem: wordStem.toUpperCase() } : {}),
      }
    }
    const category = choice(question.category, `${path}.category`, `${label}のカテゴリ`, categoryLabels)
    const difficulty = choice(question.difficulty, `${path}.difficulty`, `${label}の難易度`, difficultyLabels)
    const evidence = text(question.evidence, `${path}.evidence`, `${label}の根拠`, fieldLimits.evidence, false)
    const correctOptionLabel = choice(question.correctOptionLabel, `${path}.correctOptionLabel`, `${label}の正答`, { A: 'A', B: 'B', C: 'C', D: 'D' })
    const rawOptions: unknown[] = Array.isArray(question.options) ? question.options : []
    if (rawOptions.length !== 4 || optionLabels.some(optionLabel => rawOptions.filter(option => isRecord(option) && option.label === optionLabel).length !== 1)) {
      errors[`${path}.options`] = `${label}にはA〜Dの選択肢を1つずつ登録してください。`
    }
    const options = optionLabels.map((optionLabel, optionIndex) => {
      const option = rawOptions.find(option => isRecord(option) && option.label === optionLabel)
      return {
        label: optionLabel,
        text: text(isRecord(option) ? option.text : undefined, `${path}.options.${optionIndex}.text`, `${label}の選択肢${optionLabel}`, fieldLimits.option),
      }
    })
    return { prompt, category, difficulty, explanation, evidence, correctOptionLabel, options }
  })
  return Object.keys(errors).length
    ? { valid: false, errors }
    : { valid: true, data: { part, title, text: passageText, sourceType, sourceTitle, sourceReference, questions } }
}
