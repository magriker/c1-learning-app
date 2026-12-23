import OpenAI from 'openai'
import { describe, expect, it, vi } from 'vitest'
import { generatePassageDraft, generationMaxOutputTokens, generationModel } from '../../server/services/generation'
import { categoryLabels } from '../../shared/utils/learning'
import { makePassageInput } from '../helpers/material'
import { makeTransformationInput } from '../helpers/transformation'
import { makeCrossTextInput } from '../helpers/cross-text'
import { makeGappedTextInput } from '../helpers/gapped-text'
import { makeMultipleMatchingInput } from '../helpers/multiple-matching'

function validOutput() {
  const draft = makePassageInput('An original generated title')
  const paragraph = Array.from({ length: 10 }, () => 'The library welcomes people who want to learn a new skill.').join(' ')
  return {
    title: draft.title,
    paragraphs: Array.from({ length: 6 }, (_, index) => `${paragraph} Paragraph ${index + 1}.`),
    questions: draft.questions.map(({ evidence: _evidence, ...question }, index) => ({
      ...question, category: Object.keys(categoryLabels)[index]!, evidenceParagraph: index + 1,
    })),
  }
}

const responseFor = (body: unknown) => ({ status: 'completed' as const, output_text: JSON.stringify(body) })

function validPartSixOutput() {
  const input = makeCrossTextInput()
  return { title: input.title, texts: input.texts!, questions: input.questions.map(({ prompt, correctOptionLabel, explanation }, index) => ({ prompt, correctOptionLabel, explanation, evidenceTexts: [['A', 'C'], ['B', 'D'], ['A', 'B', 'C', 'D'], ['A', 'D']][index]! })) }
}

function validPartOneOutput() {
  const { title, questions } = validOutput()
  const fillers = 'The volunteers looked for practical ways to support local people and keep their plans on track.'
  return {
    title,
    paragraphs: [
      Array.from({ length: 4 }, (_, i) => `${fillers} The project aimed to [[${i + 1}]].`).join(' '),
      Array.from({ length: 4 }, (_, i) => `${fillers} The team decided to [[${i + 5}]] this time.`).join(' '),
    ],
    questions: [...questions, ...questions.slice(0, 2)].map(({ difficulty, options, correctOptionLabel, explanation }) => ({
      difficulty, options, correctOptionLabel, explanation,
    })),
  }
}

function validPartTwoOutput() {
  const { title, paragraphs } = validPartOneOutput()
  return {
    title,
    paragraphs,
    questions: Array.from({ length: 8 }, (_, index) => ({
      acceptedWords: index === 0 ? ['until', 'till'] : ['until'],
      explanation: 'until と till は時を表す接続詞です。',
    })),
  }
}

describe('GPT-6 Luna passage generation', () => {
  it('generates editable C1 Part 8 with the chosen section count, ten questions and extracted evidence', async () => {
    for (const count of [2, 4, 6]) {
      const input = makeMultipleMatchingInput('Generated Part 8', count)
      const raw = { title: input.title, texts: input.texts, questions: input.questions.map(q => ({ prompt: q.prompt, correctOptionLabel: q.correctOptionLabel, explanation: q.explanation })) }
      const createResponse = vi.fn(async () => responseFor(raw))
      const { draft } = await generatePassageDraft({ part: 8, topic: 'Neighbourhoods', sectionCount: count }, { apiKey: 'test', createResponse })
      expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
        input: JSON.stringify({ topic: 'Neighbourhoods', sectionCount: count }),
        instructions: expect.stringMatching(/Part 8 \(Multiple Matching\)[\s\S]*CEFR C1[\s\S]*NOT Part 6/),
        text: { format: expect.objectContaining({ schema: expect.objectContaining({ properties: expect.objectContaining({ texts: expect.objectContaining({ minItems: count, maxItems: count }), questions: expect.objectContaining({ minItems: 10, maxItems: 10 }) }) }) }) },
      }))
      expect(draft).toMatchObject({ part: 8, texts: input.texts, sourceType: 'custom' })
      expect(draft.questions).toHaveLength(10)
      expect(draft.questions[0]!.options).toHaveLength(count)
      expect(draft.questions[0]!.evidence).toBe(`A: ${input.texts![0]}`)
      expect(draft.questions[4]!.correctOptionLabel).toBe(input.questions[4]!.correctOptionLabel)
    }
    const input = makeMultipleMatchingInput()
    await expect(generatePassageDraft({ part: 8, topic: 'Neighbourhoods' }, { apiKey: 'test', createResponse: async () => responseFor(input) })).resolves.toHaveProperty('draft.part', 8)
  })

  it('rejects malformed Part 8 sections, unavailable answers, question counts, explanations and length', async () => {
    const input = makeMultipleMatchingInput()
    const cases = [
      [{ ...input, texts: input.texts!.slice(0, 3) }, 'INVALID_PARAGRAPHS'],
      [{ ...input, texts: ['', ...input.texts!.slice(1)] }, 'INVALID_PARAGRAPHS'],
      [{ ...input, texts: input.texts!.map(() => input.texts![0]) }, 'INVALID_DRAFT'],
      [{ ...input, questions: input.questions.slice(0, 9) }, 'INVALID_DRAFT'],
      ...[{ correctOptionLabel: 'E' }, { correctOptionLabel: 'Z' }, { prompt: '' }, { explanation: '' }].map(change => [{ ...input, questions: [{ ...input.questions[0], ...change }, ...input.questions.slice(1)] }, 'INVALID_DRAFT']),
      [{ ...input, texts: ['Tiny A.', 'Tiny B.', 'Tiny C.', 'Tiny D.'] }, 'INVALID_LENGTH'],
      [{ ...input, texts: input.texts!.map(t => `${t} ${'word '.repeat(150)}`) }, 'INVALID_LENGTH'],
    ] as const
    for (const [body, code] of cases) await expect(generatePassageDraft({ part: 8, topic: 'Neighbourhoods' }, { apiKey: 'test', createResponse: async () => responseFor(body) })).rejects.toMatchObject({ code })
    const createResponse = vi.fn(async () => responseFor(input))
    for (const sectionCount of [null, '4', 1, 7, 2.5]) await expect(generatePassageDraft({ part: 8, topic: 'Neighbourhoods', sectionCount }, { apiKey: 'test', createResponse })).rejects.toMatchObject({ code: 'INVALID_SECTION_COUNT', statusCode: 400 })
    expect(createResponse).not.toHaveBeenCalled()
  })
  it('requests C1 Part 7 and returns editable shared candidates with actual surrounding evidence', async () => {
    const input = makeGappedTextInput()
    const raw = { title: input.title, paragraphs: input.text.split('\n\n'), paragraphOptions: input.paragraphOptions, questions: input.questions }
    const createResponse = vi.fn(async () => responseFor(raw))
    const { draft } = await generatePassageDraft({ part: 7, topic: 'Neighbourhoods' }, { apiKey: 'test', createResponse })
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
      instructions: expect.stringMatching(/Part 7 \(Gapped Text\)[\s\S]*CEFR C1[\s\S]*BOTH the preceding and following/),
      text: { format: expect.objectContaining({ schema: expect.objectContaining({ required: ['title', 'paragraphs', 'paragraphOptions', 'questions'] }) }) },
    }))
    expect(draft).toMatchObject({ part: 7, text: input.text, paragraphOptions: input.paragraphOptions })
    expect(draft.questions).toHaveLength(6)
    expect(draft.questions[0]!.evidence).toBe(`空欄前: ${raw.paragraphs[0]}\n\n空欄後: ${raw.paragraphs[2]}`)
    expect(draft.questions[0]!.options).toEqual(input.paragraphOptions)
  })

  it('rejects invalid Part 7 structure, candidates, explanations, duplicate answers and completed length', async () => {
    const input = makeGappedTextInput()
    const raw = { title: input.title, paragraphs: input.text.split('\n\n'), paragraphOptions: input.paragraphOptions!, questions: input.questions }
    const cases = [
      [{ ...raw, paragraphs: raw.paragraphs.slice(0, 12) }, 'INVALID_PARAGRAPHS'],
      [{ ...raw, paragraphs: raw.paragraphs.map(p => p.replace('[[6]]', '[[5]]')) }, 'INVALID_DRAFT'],
      [{ ...raw, paragraphs: raw.paragraphs.map((p, i) => i === 0 ? `${p}\n\nExtra paragraph.` : p) }, 'INVALID_DRAFT'],
      [{ ...raw, paragraphOptions: raw.paragraphOptions.slice(0, 6) }, 'INVALID_DRAFT'],
      ...[{ correctOptionLabel: 'H' }, { correctOptionLabel: 'B' }, { explanation: '' }].map(change => [{ ...raw, questions: [{ ...raw.questions[0], ...change }, ...raw.questions.slice(1)] }, 'INVALID_DRAFT']),
      [{ ...raw, paragraphOptions: raw.paragraphOptions.map(option => ({ ...option, text: 'Identical paragraph.' })) }, 'INVALID_DRAFT'],
      [{ ...raw, paragraphs: raw.paragraphs.map((p, i) => i % 2 === 0 ? 'Short.' : p), paragraphOptions: raw.paragraphOptions.map(option => ({ ...option, text: `Short ${option.label}.` })) }, 'INVALID_LENGTH'],
      [{ ...raw, paragraphOptions: raw.paragraphOptions.map(option => ({ ...option, text: `${option.text} ${'word '.repeat(100)}` })) }, 'INVALID_LENGTH'],
    ] as const
    for (const [body, code] of cases) await expect(generatePassageDraft({ part: 7, topic: 'Neighbourhoods' }, { apiKey: 'test', createResponse: async () => responseFor(body) })).rejects.toMatchObject({ code })
  })
  it('requests four C1 texts and comparative questions and extracts actual evidence from multiple texts', async () => {
    const raw = validPartSixOutput()
    const createResponse = vi.fn(async () => responseFor(raw))
    const { draft } = await generatePassageDraft({ part: 6, topic: 'Museums' }, { apiKey: 'test', createResponse })
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
      instructions: expect.stringMatching(/Part 6 \(Cross-text Multiple Matching\)[\s\S]*CEFR C1[\s\S]*both agreement and disagreement/),
      text: { format: expect.objectContaining({ schema: expect.objectContaining({ required: ['title', 'texts', 'questions'] }) }) },
    }))
    expect(draft.texts).toEqual(raw.texts)
    expect(draft.text.split('\n\n')).toHaveLength(4)
    expect(draft.questions).toHaveLength(4)
    expect(draft.questions[0]!.evidence).toBe(`A: ${raw.texts[0]}\n\nC: ${raw.texts[2]}`)
    expect(draft.questions[0]!.options.map(option => option.label)).toEqual(['A', 'B', 'C', 'D'])
  })

  it('rejects malformed generated Part 6 texts, questions, evidence references and length', async () => {
    const raw = validPartSixOutput()
    const cases = [
      [{ ...raw, texts: raw.texts.slice(0, 3) }, 'INVALID_PARAGRAPHS'],
      [{ ...raw, questions: raw.questions.slice(0, 3) }, 'INVALID_DRAFT'],
      [{ ...raw, texts: raw.texts.map(() => 'Too short.') }, 'INVALID_LENGTH'],
      [{ ...raw, texts: [`${raw.texts[0]} ${Array.from({ length: 100 }, () => 'word').join(' ')}`, ...raw.texts.slice(1)] }, 'INVALID_LENGTH'],
      ...[['A'], ['A', 'A'], ['A', 'E'], ['A', 'B']].map(evidenceTexts => [{ ...raw, questions: [{ ...raw.questions[0], evidenceTexts }, ...raw.questions.slice(1)] }, 'INVALID_EVIDENCE_REFERENCE']),
      [{ ...raw, questions: [{ ...raw.questions[0], explanation: '' }, ...raw.questions.slice(1)] }, 'INVALID_DRAFT'],
    ] as const
    for (const [body, code] of cases) await expect(generatePassageDraft({ part: 6, topic: 'Museums' }, { apiKey: 'test', createResponse: async () => responseFor(body) })).rejects.toMatchObject({ code })
  })

  it('accepts an omitted, empty or whitespace-only Part 4 topic and requests varied subject matter', async () => {
    for (const body of [{ part: 4 }, { part: 4, topic: '' }, { part: 4, topic: '  \n ' }]) {
      const createResponse = vi.fn(async () => responseFor(makeTransformationInput()))
      const { draft } = await generatePassageDraft(body, { apiKey: 'test-key', createResponse })
      expect(draft.questions).toHaveLength(6)
      expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
        input: JSON.stringify({ topic: '' }),
        instructions: expect.stringContaining('If it is empty, choose a broad range of accessible subjects across the six questions'),
      }))
    }
  })

  it('rejects malformed Part 4 topics and still requires topics for the other parts', async () => {
    const createResponse = vi.fn(async () => responseFor(makeTransformationInput()))
    for (const topic of [null, 42, [], {}, 'x'.repeat(201)]) {
      await expect(generatePassageDraft({ part: 4, topic }, { apiKey: 'test-key', createResponse })).rejects.toMatchObject({ code: 'INVALID_TOPIC' })
    }
    for (const part of [1, 2, 3, 5, 6, 7, 8]) {
      await expect(generatePassageDraft({ part, topic: '  ' }, { apiKey: 'test-key', createResponse })).rejects.toMatchObject({ code: 'INVALID_TOPIC' })
    }
    expect(createResponse).not.toHaveBeenCalled()
  })

  it('requests six C1 transformations and returns a validated editable Part 4 draft', async () => {
    const input = makeTransformationInput()
    const createResponse = vi.fn(async () => responseFor(input))
    const { draft } = await generatePassageDraft({ part: 4, topic: 'Research' }, { apiKey: 'test-key', createResponse })
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
      instructions: expect.stringMatching(/Part 4 \(Key Word Transformations\)[\s\S]*CEFR C1[\s\S]*Contracted forms count as two words/),
      text: { format: expect.objectContaining({ schema: expect.objectContaining({
        required: ['title', 'questions'],
        properties: expect.objectContaining({ questions: expect.objectContaining({ minItems: 6, maxItems: 6 }) }),
      }) }) },
    }))
    expect(draft).toMatchObject({ part: 4, text: '', sourceType: 'custom', questions: input.questions })
  })

  it('rejects malformed generated Part 4 questions and alternatives', async () => {
    const raw = makeTransformationInput()
    const invalid = [
      { ...raw, title: '' },
      { ...raw, questions: raw.questions.slice(0, 5) },
      ...[
        { keyWord: 'TWO WORDS' }, { targetSentence: 'I [[2]] your advice.' },
        { prompt: '' }, { explanation: '' }, { acceptedWords: ['wish that I had taken it seriously'] },
        { acceptedWords: ['wish I had taken', 'invalid alternative'] },
      ].map(change => ({ ...raw, questions: [{ ...raw.questions[0], ...change }, ...raw.questions.slice(1)] })),
    ]
    for (const body of invalid) {
      await expect(generatePassageDraft({ part: 4, topic: 'Research' }, {
        apiKey: 'test-key', createResponse: async () => responseFor(body),
      })).rejects.toMatchObject({ statusCode: 502, code: 'INVALID_DRAFT' })
    }
  })

  it('uses the requested canonical model, a bounded nonstored request and a validated draft', async () => {
    const raw = { ...validOutput(), sourceType: 'official', sourceTitle: 'Claimed official material' }
    const createResponse = vi.fn(async () => responseFor(raw))
    const result = await generatePassageDraft({ topic: '  Urban green spaces  ', model: 'another-model' }, { apiKey: 'private-test-key', createResponse })
    const request = createResponse.mock.calls[0]!
    expect(request).toHaveLength(1)
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
      model: 'gpt-6-luna', input: JSON.stringify({ topic: 'Urban green spaces' }),
      max_output_tokens: generationMaxOutputTokens, store: false,
      text: { format: expect.objectContaining({ type: 'json_schema', strict: true }) },
    }))
    expect(JSON.stringify(createResponse.mock.calls)).not.toContain('private-test-key')
    expect(result.model).toBe(generationModel)
    expect(result.draft.questions).toHaveLength(6)
    expect(result.draft.sourceType).toBe('custom')
    expect(result.draft.sourceTitle).toBe('AI生成教材（GPT-6 Luna）')
  })

  it('extracts actual paragraph text even if the model supplies a paraphrased or altered quote', async () => {
    const raw = validOutput()
    raw.paragraphs[0] = raw.paragraphs[0]!.replace('library welcomes', 'library’s staff welcome')
    const response = {
      ...raw,
      questions: raw.questions.map(question => ({ ...question, evidence: '“A separately generated quote that does not exactly match.”' })),
    }
    const result = await generatePassageDraft({ topic: '歴史' }, { apiKey: 'test-key', createResponse: async () => responseFor(response) })
    expect(result.draft.text).toBe(raw.paragraphs.join('\n\n'))
    result.draft.questions.forEach((question, index) => {
      expect(question.evidence).toBe(raw.paragraphs[index])
      expect(result.draft.text).toContain(question.evidence)
      expect(question.evidence).not.toContain('separately generated quote')
    })
  })

  it('generates Part 1 with its eight-gap schema and applies the selected part on the server', async () => {
    const raw = validPartOneOutput()
    const createResponse = vi.fn(async () => responseFor({ ...raw, part: 5 }))
    const { draft } = await generatePassageDraft({ topic: 'Community projects', part: 1 }, { apiKey: 'test-key', createResponse })
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
      instructions: expect.stringContaining('Part 1 practice material'),
      text: { format: expect.objectContaining({
        schema: expect.objectContaining({
          properties: expect.objectContaining({ questions: expect.objectContaining({ minItems: 8, maxItems: 8 }) }),
        }),
      }) },
    }))
    expect(draft.part).toBe(1)
    expect(draft.text).toBe(raw.paragraphs.join('\n\n'))
    expect(draft.questions.map(question => question.prompt)).toEqual(Array.from({ length: 8 }, (_, i) => `Gap ${i + 1}`))
    expect(draft.questions.every(question => question.category === 'vocabulary')).toBe(true)
  })

  it('rejects invalid Part 1 markers, question count, answer keys and duplicate choices', async () => {
    const raw = validPartOneOutput()
    const cases = [
      [{ ...raw, paragraphs: raw.paragraphs.map(p => p.replace('[[8]]', '[[7]]')) }, 'INVALID_DRAFT'],
      [{ ...raw, questions: raw.questions.slice(0, 7) }, 'INVALID_DRAFT'],
      [{ ...raw, questions: raw.questions.map(q => ({ ...q, correctOptionLabel: 'E' })) }, 'INVALID_DRAFT'],
      [{ ...raw, questions: raw.questions.map(q => ({ ...q, options: q.options.map(o => ({ ...o, text: 'Repeated option' })) })) }, 'DUPLICATE_OPTIONS'],
    ] as const
    for (const [body, code] of cases) {
      await expect(generatePassageDraft({ topic: 'Community projects', part: 1 }, {
        apiKey: 'test-key', createResponse: async () => responseFor(body),
      })).rejects.toMatchObject({ statusCode: 502, code })
    }
  })

  it('requests C1 open cloze and retains one or more accepted answers in the Part 2 draft', async () => {
    const raw = validPartTwoOutput()
    const createResponse = vi.fn(async () => responseFor(raw))
    const { draft } = await generatePassageDraft({ topic: 'Community projects', part: 2 }, { apiKey: 'test-key', createResponse })
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
      instructions: expect.stringMatching(/Part 2 \(Open Cloze\)[\s\S]*CEFR C1-level passage/),
      text: { format: expect.objectContaining({
        schema: expect.objectContaining({
          properties: expect.objectContaining({ questions: expect.objectContaining({ minItems: 8, maxItems: 8 }) }),
        }),
      }) },
    }))
    expect(draft.part).toBe(2)
    expect(draft.text).toBe(raw.paragraphs.join('\n\n'))
    expect(draft.questions).toHaveLength(8)
    expect(draft.questions[0]).toMatchObject({ acceptedWords: ['until', 'till'], explanation: raw.questions[0]!.explanation, options: [] })
    expect(draft.questions[1]?.acceptedWords).toEqual(['until'])
  })

  it('rejects invalid Part 2 gaps, missing explanations and malformed alternative answers', async () => {
    const raw = validPartTwoOutput()
    const cases = [
      { ...raw, paragraphs: raw.paragraphs.map(paragraph => paragraph.replace('[[8]]', '[[7]]')) },
      { ...raw, questions: raw.questions.slice(0, 7) },
      { ...raw, questions: [{ ...raw.questions[0], explanation: '' }, ...raw.questions.slice(1)] },
      ...[[], ['until then'], ['until', 'UNTIL']].map(acceptedWords => ({
        ...raw, questions: [{ ...raw.questions[0], acceptedWords }, ...raw.questions.slice(1)],
      })),
    ]
    for (const body of cases) {
      await expect(generatePassageDraft({ topic: 'Community projects', part: 2 }, {
        apiKey: 'test-key', createResponse: async () => responseFor(body),
      })).rejects.toMatchObject({ statusCode: 502, code: 'INVALID_DRAFT' })
    }
  })

  it('rejects invalid topics or missing configuration without making a provider request', async () => {
    const createResponse = vi.fn(async () => responseFor(validOutput()))
    for (const body of [null, {}, { topic: '' }, { topic: '   ' }, { topic: 123 }, { topic: 'a'.repeat(201) }]) {
      await expect(generatePassageDraft(body, { apiKey: 'test-key', createResponse })).rejects.toMatchObject({ statusCode: 400 })
    }
    await expect(generatePassageDraft({ topic: 'Environment' }, { apiKey: '', createResponse })).rejects.toMatchObject({ statusCode: 503 })
    await expect(generatePassageDraft({ topic: 'Environment', part: 9 }, { apiKey: 'test-key', createResponse })).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_PART' })
    expect(createResponse).not.toHaveBeenCalled()
  })

  it('requests C1 Word Formation and validates the stem and accepted forms', async () => {
    const raw = validPartTwoOutput()
    const output = {
      ...raw,
      questions: raw.questions.map(() => ({ wordStem: 'authorise', acceptedWords: ['authorisation', 'authorization'], explanation: '名詞形が必要です。' })),
    }
    const createResponse = vi.fn(async () => responseFor(output))
    const { draft } = await generatePassageDraft({ topic: 'Archives', part: 3 }, { apiKey: 'test-key', createResponse })
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({
      instructions: expect.stringMatching(/Part 3 \(Word Formation\)[\s\S]*CEFR C1-level passage[\s\S]*negative prefixes/),
      text: { format: expect.objectContaining({ schema: expect.objectContaining({
        properties: expect.objectContaining({ questions: expect.objectContaining({
          minItems: 8, maxItems: 8, items: expect.objectContaining({ required: ['wordStem', 'acceptedWords', 'explanation'] }),
        }) }),
      }) }) },
    }))
    expect(draft).toMatchObject({ part: 3, text: raw.paragraphs.join('\n\n') })
    expect(draft.questions).toHaveLength(8)
    expect(draft.questions[0]).toMatchObject({ wordStem: 'AUTHORISE', acceptedWords: ['authorisation', 'authorization'], options: [] })
    for (const invalid of [{ wordStem: '' }, { wordStem: 'two words' }, { acceptedWords: ['AUTHORISE'] }, { acceptedWords: ['two words'] }]) {
      await expect(generatePassageDraft({ topic: 'Archives', part: 3 }, {
        apiKey: 'test-key',
        createResponse: async () => responseFor({ ...output, questions: [{ ...output.questions[0], ...invalid }, ...output.questions.slice(1)] }),
      })).rejects.toMatchObject({ code: 'INVALID_DRAFT' })
    }
  })

  it('rejects incomplete responses, refusal/empty text, and invalid JSON', async () => {
    await expect(generatePassageDraft({ topic: 'Environment' }, {
      apiKey: 'test-key', createResponse: async () => ({ status: 'incomplete', output_text: '{', incomplete_details: { reason: 'max_output_tokens' } }),
    })).rejects.toMatchObject({ statusCode: 502, code: 'INCOMPLETE_RESPONSE', diagnostics: { reason: 'max_output_tokens' } })
    await expect(generatePassageDraft({ topic: 'Environment' }, {
      apiKey: 'test-key', createResponse: async () => ({ status: 'completed', output_text: '' }),
    })).rejects.toMatchObject({ statusCode: 422 })
    await expect(generatePassageDraft({ topic: 'Environment' }, {
      apiKey: 'test-key', createResponse: async () => ({ status: 'completed', output_text: 'not JSON' }),
    })).rejects.toMatchObject({ statusCode: 502 })
  })

  it('rejects malformed material, wrong length, missing coverage, invalid references and duplicate choices', async () => {
    const invalid = []
    const short = validOutput(); short.paragraphs.fill('Too short.'); invalid.push(short)
    const missing = validOutput(); missing.questions.pop(); invalid.push(missing)
    const repeatedCategory = validOutput(); repeatedCategory.questions[0]!.category = repeatedCategory.questions[1]!.category; invalid.push(repeatedCategory)
    const wrongEvidence = validOutput(); wrongEvidence.questions[0]!.evidenceParagraph = 99; invalid.push(wrongEvidence)
    const duplicate = validOutput(); duplicate.questions[0]!.options[1]!.text = duplicate.questions[0]!.options[0]!.text; invalid.push(duplicate)
    const wrongAnswer = validOutput(); wrongAnswer.questions[0]!.correctOptionLabel = 'E'; invalid.push(wrongAnswer)
    for (const body of [null, [], {}, ...invalid]) {
      await expect(generatePassageDraft({ topic: 'Environment' }, {
        apiKey: 'test-key', createResponse: async () => responseFor(body),
      })).rejects.toMatchObject({ statusCode: 502 })
    }
  })

  it('distinguishes duplicate choices from invalid evidence references without including content in diagnostics', async () => {
    const duplicate = validOutput()
    duplicate.questions[2]!.options[1]!.text = duplicate.questions[2]!.options[0]!.text
    await expect(generatePassageDraft({ topic: '歴史' }, { apiKey: 'test-key', createResponse: async () => responseFor(duplicate) }))
      .rejects.toMatchObject({ code: 'DUPLICATE_OPTIONS', diagnostics: { question: 3 }, message: expect.stringContaining('設問3の選択肢') })
    for (const reference of [0, 7, 1.5]) {
      const invalid = validOutput()
      invalid.questions[4]!.evidenceParagraph = reference
      await expect(generatePassageDraft({ topic: '歴史' }, { apiKey: 'test-key', createResponse: async () => responseFor(invalid) }))
        .rejects.toMatchObject({ code: 'INVALID_EVIDENCE_REFERENCE', diagnostics: { question: 5 }, message: expect.stringContaining('設問5の根拠') })
    }
  })

  it('sanitizes provider failures and never exposes the raw message or key', async () => {
    const secret = 'SECRET-KEY-AND-PRIVATE-PROVIDER-DETAILS'
    const cases = [
      { error: new OpenAI.AuthenticationError(401, {}, secret, new Headers()), status: 503 },
      { error: new OpenAI.PermissionDeniedError(403, {}, secret, new Headers()), status: 503 },
      { error: new OpenAI.NotFoundError(404, {}, secret, new Headers()), status: 503 },
      { error: new OpenAI.RateLimitError(429, {}, secret, new Headers()), status: 429 },
      { error: new OpenAI.BadRequestError(400, { message: secret }, secret, new Headers()), status: 502 },
      { error: new OpenAI.APIConnectionTimeoutError({ message: secret }), status: 504 },
      { error: new Error(secret), status: 502 },
    ]
    for (const testCase of cases) {
      try {
        await generatePassageDraft({ topic: 'Environment' }, { apiKey: secret, createResponse: async () => { throw testCase.error } })
        throw new Error('Expected generation failure')
      } catch (error) {
        expect(error).toMatchObject({ statusCode: testCase.status })
        expect(String(error)).not.toContain(secret)
        expect(JSON.stringify(error)).not.toContain(secret)
      }
    }
  })

  it('allows only one active call and releases the lock after completion or failure', async () => {
    let resolveResponse!: (response: ReturnType<typeof responseFor>) => void
    const active = generatePassageDraft({ topic: 'Environment' }, {
      apiKey: 'test-key', createResponse: () => new Promise(resolve => { resolveResponse = resolve }),
    })
    const second = vi.fn(async () => responseFor(validOutput()))
    await expect(generatePassageDraft({ topic: 'Another theme' }, { apiKey: 'test-key', createResponse: second })).rejects.toMatchObject({ statusCode: 409 })
    expect(second).not.toHaveBeenCalled()
    resolveResponse(responseFor(validOutput()))
    await active
    await expect(generatePassageDraft({ topic: 'Environment' }, { apiKey: 'test-key', createResponse: second })).resolves.toHaveProperty('draft')
  })
})
