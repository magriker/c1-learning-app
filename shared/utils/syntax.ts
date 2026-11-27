import type { SyntaxAnalysis } from '../types/syntax'
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, max = 1800, optional = false) => typeof value === 'string' && value.length <= max && (optional || !!value.trim())
const array = (value: unknown, min: number, max: number, check: (item: Record<string, unknown>) => boolean) => Array.isArray(value) && value.length >= min && value.length <= max && value.every(item => record(item) && check(item))
export function isSyntaxAnalysis(value: unknown): value is SyntaxAnalysis {
  return record(value) && typeof value.isCompleteSentence === 'boolean' && text(value.overview)
    && array(value.mainClauses, 0, 4, item => text(item.text, 1200) && text(item.subject, 1200, true) && text(item.verb, 1200, true) && text(item.object, 1200, true) && text(item.complement, 1200, true) && text(item.explanation))
    && (!value.isCompleteSentence || (Array.isArray(value.mainClauses) && value.mainClauses.length > 0))
    && array(value.clauses, 0, 8, item => text(item.text, 1200) && text(item.kind, 100) && text(item.role))
    && array(value.modifiers, 0, 8, item => text(item.text, 1200) && text(item.modifies, 1200) && text(item.explanation))
    && array(value.points, 0, 5, item => text(item.name, 150) && text(item.explanation))
    && array(value.examples, 1, 2, item => text(item.english, 1200) && text(item.japanese) && text(item.explanation))
    && text(value.note, 1800, true)
}
