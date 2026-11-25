import { VocabularyError } from '../services/vocabulary'

export async function vocabularyHandler<T>(action: () => Promise<T>): Promise<T> {
  try { return await action() } catch (error) {
    if (error instanceof VocabularyError) {
      if (error.statusCode >= 500) console.warn('[vocabulary]', { code: error.code })
      throw createError({ statusCode: error.statusCode, statusMessage: 'Vocabulary request failed.', data: { message: error.message, code: error.code } })
    }
    // Do not expose or log provider errors, learner text or connection details.
    console.warn('[vocabulary]', { code: 'INTERNAL_ERROR' })
    throw createError({ statusCode: 500, statusMessage: 'Vocabulary request failed.', data: { message: '単語情報を処理できませんでした。再度お試しください。' } })
  }
}
