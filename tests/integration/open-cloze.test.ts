import Database from 'better-sqlite3'
import { readdir, readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { PART_TWO_SAMPLE_ID, seedPartTwoSample } from '../../prisma/seed-part-two'
import { submitPassageAnswers } from '../../server/services/attempts'
import { createTestDatabase } from '../helpers/database'

const migration = '20261217020000_part_two_answers'

it('preserves existing parts, their questions and option-answer history during migration', async () => {
  const db = new Database(':memory:')
  try {
    db.pragma('foreign_keys = ON')
    const directories = (await readdir('prisma/migrations', { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name).sort()
    const apply = async (name: string) => db.exec(await readFile(`prisma/migrations/${name}/migration.sql`, 'utf8'))
    for (const directory of directories) {
      if (directory === migration) break
      await apply(directory)
    }
    db.exec(`INSERT INTO "Passage" ("id", "part", "text", "updatedAt") VALUES ('cloze', 1, 'Saved cloze', 1), ('reading', 5, 'Saved reading', 1);
      INSERT INTO "Question" ("id", "passageId", "order", "prompt", "explanation", "category", "updatedAt") VALUES
        ('q1', 'cloze', 1, 'Gap 1', 'Existing explanation', 'vocabulary', 1);
      INSERT INTO "Attempt" ("id", "questionId", "selectedOptionLabel", "isCorrect", "categorySnapshot", "answeredAt") VALUES
        ('a1', 'q1', 'A', 1, 'vocabulary', 10);`)
    await apply(migration)
    expect(db.prepare('SELECT part FROM Passage ORDER BY part').all()).toEqual([{ part: 1 }, { part: 5 }])
    expect(db.prepare('SELECT selectedOptionLabel, enteredWord, answeredAt FROM Attempt').all()).toEqual([
      { selectedOptionLabel: 'A', enteredWord: null, answeredAt: 10 },
    ])
    db.exec(`INSERT INTO "Passage" ("id", "part", "text", "updatedAt") VALUES ('open', 2, 'Saved open cloze', 1);
      INSERT INTO "Question" ("id", "passageId", "order", "prompt", "explanation", "category", "updatedAt", "acceptedWordsJson")
        VALUES ('q2', 'open', 1, 'Gap 1', 'Existing explanation', 'grammar', 1, '["until","till"]');
      INSERT INTO "Attempt" ("id", "questionId", "enteredWord", "isCorrect", "categorySnapshot", "answeredAt")
        VALUES ('a2', 'q2', 'TILL', 1, 'grammar', 20);`)
    await apply('20261217030000_word_formation')
    db.exec(`INSERT INTO "Passage" ("id", "part", "text", "updatedAt") VALUES ('formation', 3, 'Saved word formation', 1);
      INSERT INTO "Question" ("id", "passageId", "order", "prompt", "explanation", "category", "updatedAt", "acceptedWordsJson", "wordStem")
        VALUES ('q3', 'formation', 1, 'Gap 1', 'Existing explanation', 'vocabulary', 1, '["accessible"]', 'ACCESS');`)
    await apply('20261217040000_key_word_transformations')
    db.exec(`INSERT INTO "Passage" ("id", "part", "text", "updatedAt") VALUES ('transform', 4, '', 1);
      INSERT INTO "Question" ("id", "passageId", "order", "prompt", "explanation", "category", "updatedAt", "keyWord", "targetSentence", "acceptedWordsJson")
        VALUES ('q4', 'transform', 1, 'I regret ignoring it.', 'Saved transformation', 'paraphrasing', 1, 'WISH', 'I [[1]] it.', '["wish I had considered"]');`)
    await apply('20261217050000_cross_text_matching')
    await apply('20261217060000_gapped_text')
    expect(db.prepare('SELECT part FROM Passage ORDER BY part').all()).toEqual([{ part: 1 }, { part: 2 }, { part: 3 }, { part: 4 }, { part: 5 }])
    expect(db.prepare('SELECT keyWord, targetSentence, acceptedWordsJson FROM Question WHERE id = ?').get('q4'))
      .toEqual({ keyWord: 'WISH', targetSentence: 'I [[1]] it.', acceptedWordsJson: '["wish I had considered"]' })
    expect(db.prepare('SELECT acceptedWordsJson, wordStem FROM Question WHERE id = ?').get('q2'))
      .toEqual({ acceptedWordsJson: '["until","till"]', wordStem: null })
    expect(db.prepare('SELECT acceptedWordsJson, wordStem, keyWord, targetSentence FROM Question WHERE id = ?').get('q3'))
      .toEqual({ acceptedWordsJson: '["accessible"]', wordStem: 'ACCESS', keyWord: null, targetSentence: null })
    expect(db.prepare('SELECT selectedOptionLabel, enteredWord, answeredAt FROM Attempt ORDER BY id').all()).toEqual([
      { selectedOptionLabel: 'A', enteredWord: null, answeredAt: 10 },
      { selectedOptionLabel: null, enteredWord: 'TILL', answeredAt: 20 },
    ])
    expect(db.pragma('foreign_key_check')).toEqual([])
  } finally { db.close() }
})

it('rejects partial, invalid and choice submissions without saving any Part 2 answers', async () => {
  const database = await createTestDatabase()
  try {
    await seedPartTwoSample(database.prisma)
    const questions = await database.prisma.question.findMany({ where: { passageId: PART_TWO_SAMPLE_ID }, orderBy: { order: 'asc' } })
    const words = ['was', 'till', 'which', 'nor', 'in', 'or', 'than', 'the']
    const answers = questions.map((question, index) => ({ questionId: question.id, enteredWord: words[index] }))
    for (const invalid of [
      answers.slice(0, 7),
      [{ ...answers[0], enteredWord: 'two words' }, ...answers.slice(1)],
      [{ ...answers[0], enteredWord: '  ' }, ...answers.slice(1)],
      [{ questionId: answers[0]!.questionId, selectedOptionId: 'A' }, ...answers.slice(1)],
      [{ ...answers[0], selectedOptionId: 'A' }, ...answers.slice(1)],
    ]) {
      await expect(submitPassageAnswers({ passageId: PART_TWO_SAMPLE_ID, answers: invalid }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    }
    expect(await database.prisma.attempt.count()).toBe(0)
    const result = await submitPassageAnswers({ passageId: PART_TWO_SAMPLE_ID, answers }, database.prisma)
    expect(result.correctCount).toBe(8)
    expect(await database.prisma.attempt.count({ where: { selectedOptionLabel: null } })).toBe(8)
  } finally { await database.cleanup() }
}, 60000)
