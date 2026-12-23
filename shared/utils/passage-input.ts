import type { PassageInput, PassagePart } from '../types/materials'
import { categoryLabels } from './learning'
import { isWrittenPart, normalizeOpenClozeWord, openClozeAcceptedWordLimit } from './open-cloze'
import { normalizeTransformationAnswer, transformationGap } from './key-word-transformation'
import { hasSixParagraphGaps, paragraphLabels } from './gapped-text'
import { sectionLabels, minimumSections, maximumSections } from './multiple-matching'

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
export const fieldLimits = { title: 200, text: 50000, matchingText: 12000, sectionText: 8000, sourceTitle: 500, sourceReference: 2000, prompt: 2000, option: 2000, explanation: 10000, evidence: 10000 }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function passageQuestionCount(part: PassagePart) {
  if (part === 6) return 4
  if (part === 8) return 10
  return part === 4 || part === 5 || part === 7 ? 6 : 8
}

export function emptyPassageInput(part: PassagePart = 5): PassageInput {
  return {
    part, title: '', text: '', sourceType: 'custom', sourceTitle: '', sourceReference: '',
    ...(part === 6 || part === 8 ? { texts: ['', '', '', ''] } : {}),
    ...(part === 7 ? { paragraphOptions: paragraphLabels.map(label => ({ label, text: '' })) } : {}),
    questions: Array.from({ length: passageQuestionCount(part) }, () => ({
      prompt: '', category: part === 8 ? 'paraphrasing' : part === 7 ? 'text_structure' : part === 6 ? 'author_attitude' : part === 4 ? 'paraphrasing' : part === 2 ? 'grammar' : part === 5 ? '' : 'vocabulary', difficulty: 'medium', explanation: '', evidence: '', correctOptionLabel: '',
      ...(part === 4 ? { keyWord: '', targetSentence: '' } : {}),
      options: part === 8 || part === 7 || part === 6 || part === 4 || isWrittenPart(part) ? [] : optionLabels.map(label => ({ label, text: '' })),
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
  let passageText = body.part === 4 || body.part === 6 || body.part === 8 ? '' : text(body.text, 'text', '本文', fieldLimits.text)
  // Preserve pasted Part 5 source text, including whitespace, after checking it.
  if ((body.part === 5 || body.part === undefined) && typeof body.text === 'string') {
    passageText = body.text
    if (passageText.length > fieldLimits.text) errors.text = `本文は${fieldLimits.text}文字以内で入力してください。`
  }
  let texts: string[] | undefined
  if (body.part === 6) {
    if (!Array.isArray(body.texts) || body.texts.length !== 4) errors.texts = '文章A〜Dをちょうど4つ入力してください。'
    const rawTexts = Array.isArray(body.texts) ? body.texts : []
    texts = optionLabels.map((label, index) => text(rawTexts[index], `texts.${index}`, `文章${label}`, fieldLimits.matchingText).replace(/\s+/g, ' '))
    passageText = texts.join('\n\n')
  }
  if (body.part === 8) {
    const rawTexts = Array.isArray(body.texts) ? body.texts : []
    if (rawTexts.length < minimumSections || rawTexts.length > maximumSections) errors.texts = '本文のセクションを2〜6つ入力してください。'
    texts = rawTexts.slice(0, maximumSections).map((value, index) => text(value, `texts.${index}`, `セクション${sectionLabels[index]}`, fieldLimits.sectionText).replace(/\s+/g, ' '))
    if (new Set(texts.map(value => value.toLowerCase())).size !== texts.length) errors.texts = '各セクションには異なる本文を入力してください。'
    passageText = texts.join('\n\n')
    if (passageText.length > fieldLimits.text) errors.texts = `本文全体は${fieldLimits.text}文字以内で入力してください。`
  }
  const sourceType = choice(body.sourceType ?? 'custom', 'sourceType', '出典種別', sourceLabels)
  const sourceTitle = text(body.sourceTitle, 'sourceTitle', '出典名', fieldLimits.sourceTitle, false)
  const sourceReference = text(body.sourceReference, 'sourceReference', '出典の場所', fieldLimits.sourceReference, false)
  const part = body.part === 1 || body.part === 2 || body.part === 3 || body.part === 4 || body.part === 6 || body.part === 7 || body.part === 8 ? body.part : 5
  if (body.part !== undefined && body.part !== 1 && body.part !== 2 && body.part !== 3 && body.part !== 4 && body.part !== 5 && body.part !== 6 && body.part !== 7 && body.part !== 8) {
    errors.part = 'Part 1〜8のいずれかを指定してください。'
  }
  const questionCount = passageQuestionCount(part)
  if (isClozePart(part) && passageText && !errors.text) {
    const gaps = Array.from(passageText.matchAll(clozeMarker), match => match[1])
    if (gaps.length !== questionCount || gaps.some((gap, index) => gap !== String(index + 1))) {
      errors.text = '本文に空欄 [[1]] から [[8]] を順番に1回ずつ入れてください。'
    }
  }
  let paragraphOptions: { label: string, text: string }[] | undefined
  if (part === 7) {
    passageText = passageText.replace(/\r\n?/g, '\n')
    const sections = passageText.split(/\n\s*\n/)
    if (!hasSixParagraphGaps(passageText) || /^\[\[/.test(sections[0] ?? '') || /^\[\[/.test(sections.at(-1) ?? '')
      || sections.some((section, index) => /^\[\[/.test(section) && /^\[\[/.test(sections[index + 1] ?? ''))) {
      errors.text = '本文に空欄 [[1]] から [[6]] を順番に1回ずつ、前後を空行で区切った独立した段落として入れてください。各空欄の前後には本文が必要です。'
    }
    const rawOptions: unknown[] = Array.isArray(body.paragraphOptions) ? body.paragraphOptions : []
    if (rawOptions.length !== 7 || paragraphLabels.some(label => rawOptions.filter(option => isRecord(option) && option.label === label).length !== 1)) {
      errors.paragraphOptions = '段落候補A〜Gを1つずつ登録してください。'
    }
    paragraphOptions = paragraphLabels.map((label, index) => {
      const option = rawOptions.find(option => isRecord(option) && option.label === label)
      const value = text(isRecord(option) ? option.text : undefined, `paragraphOptions.${index}.text`, `段落候補${label}`, fieldLimits.option)
      if (/\[\[|\]\]/.test(value)) errors[`paragraphOptions.${index}.text`] = '段落候補には空欄記号を含めないでください。'
      return { label, text: value.replace(/\s+/g, ' ') }
    })
    if (new Set(paragraphOptions.map(option => option.text.toLowerCase())).size !== 7) errors.paragraphOptions = '段落候補には異なる内容を入力してください。'
  }
  const usedParagraphs = new Set<string>()
  if (!Array.isArray(body.questions) || body.questions.length !== questionCount) {
    errors.questions = `設問をちょうど${questionCount}問登録してください。`
  }
  const questions = (Array.isArray(body.questions) ? body.questions.slice(0, questionCount) : []).map((raw: unknown, index: number) => {
    const path = `questions.${index}`
    const label = `${part === 7 || isWrittenPart(part) ? '空欄' : '設問'}${index + 1}`
    const question = isRecord(raw) ? raw : {}
    const prompt = isClozePart(part) || part === 7 ? `Gap ${index + 1}` : text(question.prompt, `${path}.prompt`, part === 4 ? `${label}の元の文` : `${label}の設問文`, fieldLimits.prompt)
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
    if (part === 7) {
      const correctOptionLabel = choice(question.correctOptionLabel, `${path}.correctOptionLabel`, `${label}の正答`, Object.fromEntries(paragraphLabels.map(label => [label, label])))
      if (correctOptionLabel && usedParagraphs.has(correctOptionLabel)) errors[`${path}.correctOptionLabel`] = '同じ段落候補を複数の空欄の正答にできません。'
      usedParagraphs.add(correctOptionLabel)
      const evidence = text(question.evidence, `${path}.evidence`, `${label}の根拠`, fieldLimits.evidence, false)
      return { prompt, explanation, evidence, correctOptionLabel, category: 'text_structure', difficulty: 'medium', options: paragraphOptions ?? [] }
    }
    if (part === 8) {
      const labels = sectionLabels.slice(0, texts?.length ?? 0)
      const correctOptionLabel = choice(question.correctOptionLabel, `${path}.correctOptionLabel`, `${label}の正答`, Object.fromEntries(labels.map(value => [value, value])))
      const evidence = text(question.evidence, `${path}.evidence`, `${label}の根拠`, fieldLimits.evidence, false)
      return { prompt, explanation, evidence, correctOptionLabel, category: 'paraphrasing', difficulty: 'medium', options: labels.map(label => ({ label, text: `Section ${label}` })) }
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
    : { valid: true, data: { part, title, text: passageText, ...(texts ? { texts } : {}), ...(paragraphOptions ? { paragraphOptions } : {}), sourceType, sourceTitle, sourceReference, questions } }
}
