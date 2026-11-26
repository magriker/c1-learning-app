import { createHash } from 'node:crypto'

export const passageTextHash = (text: string) => createHash('sha256').update(text).digest('hex')

// Do not display stale translations if the source was changed outside the app.
export function readPassageTranslationData(text: string, json: string | null): { paragraphs: string[], model: string | null } | null {
  if (!json) return null
  try {
    const saved = JSON.parse(json)
    if (saved?.sourceHash !== passageTextHash(text) || !Array.isArray(saved.paragraphs)
      || saved.paragraphs.length !== text.split(/\n\s*\n/).length
      || !saved.paragraphs.every((item: unknown) => typeof item === 'string' && !!item.trim())) return null
    return { paragraphs: saved.paragraphs, model: typeof saved.model === 'string' ? saved.model : null }
  } catch { return null }
}

export function readPassageTranslations(text: string, json: string | null): string[] | null {
  return readPassageTranslationData(text, json)?.paragraphs || null
}
