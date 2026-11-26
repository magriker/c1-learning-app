import Database from 'better-sqlite3'
import { readFile } from 'node:fs/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabase } from '../helpers/database'
import { makePassageInput } from '../helpers/material'
import { createPassage } from '../../server/services/materials'
import { generatePassageTranslations, getPassageTranslations } from '../../server/services/translations'
import { passageTextHash } from '../../server/utils/passage-translations'

describe('move the translation model into saved JSON', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>
  beforeEach(async () => { database = await createTestDatabase() })
  afterEach(async () => { await database?.cleanup() })
  const migrationPath = 'prisma/migrations/20261125020000_translation_model_in_json/migration.sql'

  it('preserves translations, model names and null states when removing the legacy column', async () => {
    const input = makePassageInput('Existing translated passage')
    const passage = await createPassage(input, database.prisma)
    const untranslated = await createPassage(makePassageInput('Untranslated'), database.prisma)
    const unknownModel = await createPassage(makePassageInput('Unknown model'), database.prisma)
    const modelOnly = await createPassage(makePassageInput('Model only'), database.prisma)
    const paragraphs = input.text.split(/\n\s*\n/).map((_, index) => `保存済みの訳${index + 1}`)
    const original = { sourceHash: passageTextHash(input.text), paragraphs }
    const db = new Database(database.url.slice(5))
    try {
      // Reconstruct the old schema in this isolated DB, then execute the real upgrade SQL.
      db.exec('ALTER TABLE "Passage" ADD COLUMN "translationModel" TEXT;')
      const set = db.prepare('UPDATE "Passage" SET "translationJson"=?, "translationModel"=? WHERE id=?')
      set.run(JSON.stringify(original), 'original-model', passage.id)
      set.run(JSON.stringify(original), null, unknownModel.id)
      set.run(null, 'metadata-only-model', modelOnly.id)
      const before = db.prepare('SELECT id,text,updatedAt FROM Passage ORDER BY id').all()
      db.exec(await readFile(migrationPath, 'utf8'))
      expect(db.prepare('PRAGMA table_info("Passage")').all().map((row: any) => row.name)).not.toContain('translationModel')
      expect(db.prepare('SELECT id,text,updatedAt FROM Passage ORDER BY id').all()).toEqual(before)
      const stored = (id: string) => (db.prepare('SELECT translationJson FROM Passage WHERE id=?').get(id) as { translationJson: string | null }).translationJson
      expect(JSON.parse(stored(passage.id)!)).toEqual({ ...original, model: 'original-model' })
      expect(stored(untranslated.id)).toBeNull()
      expect(JSON.parse(stored(unknownModel.id)!)).toEqual({ ...original, model: null })
      expect(JSON.parse(stored(modelOnly.id)!)).toEqual({ model: 'metadata-only-model' })
    } finally { db.close() }
    expect(await getPassageTranslations(passage.id, database.prisma)).toEqual({ passageId: passage.id, paragraphs, model: 'original-model' })
    const createResponse = vi.fn(async () => { throw new Error('Must not regenerate migrated translations') })
    expect(await generatePassageTranslations(passage.id, database.prisma, { apiKey: '', createResponse })).toEqual(await getPassageTranslations(passage.id, database.prisma))
    expect(createResponse).not.toHaveBeenCalled()
    expect(await database.prisma.question.count()).toBe(24)
    expect(await database.prisma.questionOption.count()).toBe(96)
  })

  it('stops safely on unexpected JSON rather than dropping the old model column', async () => {
    const passage = await createPassage(makePassageInput(), database.prisma)
    const db = new Database(database.url.slice(5))
    try {
      db.exec('ALTER TABLE "Passage" ADD COLUMN "translationModel" TEXT;')
      const sql = await readFile(migrationPath, 'utf8')
      for (const json of ['not-json', '[]']) {
        db.prepare('UPDATE Passage SET translationJson=?,translationModel=? WHERE id=?').run(json, 'keep-model', passage.id)
        expect(() => db.exec(sql)).toThrow()
        if (db.inTransaction) db.exec('ROLLBACK;')
        expect(db.prepare('SELECT translationJson,translationModel FROM Passage WHERE id=?').get(passage.id)).toEqual({ translationJson: json, translationModel: 'keep-model' })
      }
    } finally { db.close() }
  })
})
