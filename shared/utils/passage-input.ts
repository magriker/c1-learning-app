import type { PassageInput, PassagePart } from '../types/materials'
import { categoryLabels } from './learning'
import { isWrittenPart, normalizeOpenClozeWord, openClozeAcceptedWordLimit } from './open-cloze'
import { normalizeTransformationAnswer, transformationGap } from './key-word-transformation'

export const optionLabels = ['A', 'B', 'C', 'D'] as const
export const clozeMarker = /\[\[(\d+)\]\]/g
export function isClozePart(part: number | undefined) {
  return part === 1 || part === 2 || part === 3
}
export function requiresCompletedText(part: number | undefined) {
  return isClozePart(part) || part === 4
}
export const difficultyLabels: Record<string, string> = { easy: '易しい', medium: '標準', hard: '難しい' }
export const sourceLabels: Record<string, string> = { custom: '自作', official: '公式教材', other: 'その他' }
export const fieldLimits = { title: 200, text: 50000, matchingText: 12000, sourceTitle: 500, sourceReference: 2000, prompt: 2000, option: 2000, explanation: 10000, evidence: 10000 }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function passageQuestionCount(part: PassagePart) {
  if (part === 6) return 4
  return part === 4 || part === 5 ? 6 : 8
}

export function emptyPassageInput(part: PassagePart = 5): PassageInput {
  return {
    part, title: '', text: '', sourceType: 'custom', sourceTitle: '', sourceReference: '',
    ...(part === 6 ? { texts: ['', '', '', ''] } : {}),
    questions: Array.from({ length: passageQuestionCount(part) }, () => ({
      prompt: '', category: part === 6 ? 'author_attitude' : part === 4 ? 'paraphrasing' : part === 2 ? 'grammar' : part === 5 ? '' : 'vocabulary', difficulty: 'medium', explanation: '', evidence: '', correctOptionLabel: '',
      ...(part === 4 ? { keyWord: '', targetSentence: '' } : {}),
      options: part === 6 || part === 4 || isWrittenPart(part) ? [] : optionLabels.map(label => ({ label, text: '' })),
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
  let passageText = body.part === 4 || body.part === 6 ? '' : text(body.text, 'text', '本文', fieldLimits.text)
  let texts: string[] | undefined
  if (body.part === 6) {
    if (!Array.isArray(body.texts) || body.texts.length !== 4) errors.texts = '文章A〜Dをちょうど4つ入力してください。'
    const rawTexts = Array.isArray(body.texts) ? body.texts : []
    texts = optionLabels.map((label, index) => text(rawTexts[index], `texts.${index}`, `文章${label}`, fieldLimits.matchingText).replace(/\s+/g, ' '))
    passageText = texts.join('\n\n')
  }
  const sourceType = choice(body.sourceType ?? 'custom', 'sourceType', '出典種別', sourceLabels)
  const sourceTitle = text(body.sourceTitle, 'sourceTitle', '出典名', fieldLimits.sourceTitle, false)
  const sourceReference = text(body.sourceReference, 'sourceReference', '出典の場所', fieldLimits.sourceReference, false)
  const part = body.part === 1 || body.part === 2 || body.part === 3 || body.part === 4 || body.part === 6 ? body.part : 5
  if (body.part !== undefined && body.part !== 1 && body.part !== 2 && body.part !== 3 && body.part !== 4 && body.part !== 5 && body.part !== 6) {
    errors.part = 'Part 1〜6のいずれかを指定してください。'
  }
  const questionCount = passageQuestionCount(part)
  if (isClozePart(part) && passageText && !errors.text) {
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
    const prompt = isClozePart(part) ? `Gap ${index + 1}` : text(question.prompt, `${path}.prompt`, part === 4 ? `${label}の元の文` : `${label}の設問文`, fieldLimits.prompt)
    const explanation = text(question.explanation, `${path}.explanation`, `${label}の解説`, fieldLimits.explanation)
    const keyWord = part === 4 ? text(question.keyWord, `${path}.keyWord`, `${label}の指定語`, 80).toUpperCase() : undefined
    const targetSentence = part === 4 ? text(question.targetSentence, `${path}.targetSentence`, `${label}の空欄付きの文`, fieldLimits.prompt) : undefined
    if (part === 4) {
      if (!keyWord || !/^[A-Z]+$/.test(keyWord)) errors[`${path}.keyWord`] = `${label}の指定語を英単語1語で入力してください。`
      if (!targetSentence || targetSentence.split(transformationGap).length !== 2
        || targetSentence.replace(transformationGap, '').includes('[[') || targetSentence.replace(transformationGap, '').includes(']]')) {
        errors[`${path}.targetSentence`] = `${label}の文に空欄 [[1]] を1回だけ入れてください。`
      }
    }
    if (part === 4 || isWrittenPart(part)) {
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
          const normalized = part === 4 ? normalizeTransformationAnswer(word, keyWord) : normalizeOpenClozeWord(word)
          if (!normalized) {
            errors[answerPath] = part === 4
              ? `${label}の正答・別解は指定語を変えずに使い、3〜6語にしてください。短縮形は2語と数えます。`
              : `${label}の正答はそれぞれ英単語1語にしてください。複数ある場合はカンマで区切ってください。`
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
        prompt, category: part === 4 ? 'paraphrasing' : part === 3 ? 'vocabulary' : 'grammar', difficulty: 'medium',
        explanation, evidence: '', correctOptionLabel: '', options: [], acceptedWords,
        ...(wordStem ? { wordStem: wordStem.toUpperCase() } : {}),
        ...(part === 4 ? { keyWord, targetSentence } : {}),
      }
    }
    if (part === 6) {
      const correctOptionLabel = choice(question.correctOptionLabel, `${path}.correctOptionLabel`, `${label}の正答`, { A: 'A', B: 'B', C: 'C', D: 'D' })
      const evidence = text(question.evidence, `${path}.evidence`, `${label}の比較の根拠`, fieldLimits.evidence)
      return { prompt, explanation, evidence, correctOptionLabel, category: 'author_attitude', difficulty: 'medium', options: optionLabels.map(label => ({ label, text: `Writer ${label}` })) }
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
    : { valid: true, data: { part, title, text: passageText, ...(texts ? { texts } : {}), sourceType, sourceTitle, sourceReference, questions } }
}
