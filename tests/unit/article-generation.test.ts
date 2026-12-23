import { describe, expect, it, vi } from 'vitest'
import { generatePassageDraft } from '../../server/services/generation'
import { articleLengthNotice, articleParagraphs, countArticleWords } from '../../shared/utils/article-generation'
import { fieldLimits, validatePassageInput } from '../../shared/utils/passage-input'
import { makePassageInput } from '../helpers/material'

const output = () => ({
  suitable: true,
  questions: makePassageInput().questions.map(question => ({ ...question, evidenceParagraph: 1 })),
})
const response = (value: unknown) => ({ status: 'completed' as const, output_text: JSON.stringify(value) })

describe('Part 5 questions from an unchanged article', () => {
  it('keeps exact text and extracts evidence from the input, ignoring model-supplied text and metadata', async () => {
    const sourceText = '  First paragraph.\r\nA line within it.\r\n \r\nSecond paragraph.  \n'
    const raw = { ...output(), text: 'Rewritten', paragraphs: ['Fabricated'], title: 'Invented', sourceType: 'official' }
    raw.questions[0]!.evidenceParagraph = 2
    const createResponse = vi.fn(async () => response(raw))
    const { draft } = await generatePassageDraft({ part: 5, mode: 'article', sourceText }, { apiKey: 'test', createResponse })
    expect(draft.text).toBe(sourceText)
    expect(draft.title).toBe('')
    expect(draft.sourceType).toBe('other')
    expect(draft.questions).toHaveLength(6)
    expect(draft.questions[0]!.evidence).toBe('Second paragraph.')
    expect(draft.questions[1]!.evidence).toBe('First paragraph.\r\nA line within it.')
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
      input: JSON.stringify({ paragraphs: articleParagraphs(sourceText) }),
      instructions: expect.stringContaining('Do not return, rewrite, summarise, shorten, extend or correct the article.'),
      text: { format: expect.objectContaining({ schema: expect.objectContaining({ required: ['suitable', 'questions'] }) }) },
    }))
  })

  it('accepts articles outside word and paragraph guidelines, without forcing unsupported categories', async () => {
    for (const sourceText of ['Short original text.', 'original '.repeat(1000), Array.from({ length: 12 }, (_, i) => `Paragraph ${i}.`).join('\n\n')]) {
      const result = await generatePassageDraft({ mode: 'article', sourceText }, { apiKey: 'test', createResponse: async () => response(output()) })
      expect(result.draft.text).toBe(sourceText)
      expect(result.draft.questions).toHaveLength(6)
    }
  })

  it('rejects invalid input and unsupported parts before contacting the provider', async () => {
    const createResponse = vi.fn(async () => response(output()))
    for (const sourceText of [undefined, null, 1, {}, [], '', ' \n ', 'x'.repeat(fieldLimits.text + 1)]) {
      await expect(generatePassageDraft({ part: 5, mode: 'article', sourceText }, { apiKey: 'test', createResponse })).rejects.toMatchObject({ code: 'INVALID_SOURCE_TEXT', statusCode: 400 })
    }
    await expect(generatePassageDraft({ part: 1, mode: 'article', sourceText: 'Article' }, { apiKey: 'test', createResponse })).rejects.toMatchObject({ code: 'INVALID_PART' })
    await expect(generatePassageDraft({ mode: 'csv' }, { apiKey: 'test', createResponse })).rejects.toMatchObject({ code: 'INVALID_MODE' })
    expect(createResponse).not.toHaveBeenCalled()
  })

  it('reports insufficient material and rejects malformed question sets and evidence', async () => {
    for (const [raw, code] of [
      [{ suitable: false, questions: [] }, 'INSUFFICIENT_SOURCE'],
      [{ questions: output().questions }, 'INVALID_DRAFT'],
      [{ suitable: true, questions: output().questions.slice(0, 5) }, 'INVALID_DRAFT'],
      [{ suitable: true, questions: output().questions.map(q => ({ ...q, evidenceParagraph: 2 })) }, 'INVALID_EVIDENCE_REFERENCE'],
      [{ suitable: true, questions: output().questions.map(q => ({ ...q, options: q.options.map(o => ({ ...o, text: 'Same' })) })) }, 'DUPLICATE_OPTIONS'],
    ] as const) {
      await expect(generatePassageDraft({ mode: 'article', sourceText: 'Unchanged original.' }, { apiKey: 'test', createResponse: async () => response(raw) })).rejects.toMatchObject({ code })
    }
  })

  it('shows length advice without changing the input and preserves whitespace through registration validation', () => {
    expect(countArticleWords(' \n ')).toBe(0)
    expect(countArticleWords('One\n two\tthree.')).toBe(3)
    expect(articleLengthNotice('')).toBe('')
    expect(articleLengthNotice('word '.repeat(599))).toContain('短い')
    expect(articleLengthNotice('word '.repeat(600))).toBe('')
    expect(articleLengthNotice('word '.repeat(850))).toBe('')
    expect(articleLengthNotice('word '.repeat(851))).toContain('長い')
    const input = { ...makePassageInput(), text: '  Original.\r\n\r\nNext.  \n' }
    const result = validatePassageInput(input)
    expect(result.valid && result.data.text).toBe(input.text)
  })
})
