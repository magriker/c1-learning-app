import { TranslationError } from '../services/translations'

export async function translationHandler<T>(action: () => Promise<T>): Promise<T> {
  try { return await action() } catch (error) {
    if (error instanceof TranslationError) {
      if (error.statusCode >= 500) console.warn('[translation]', { code: error.code })
      throw createError({ statusCode: error.statusCode, statusMessage: 'Translation request failed.', data: { message: error.message, code: error.code } })
    }
    console.warn('[translation]', { code: 'INTERNAL_ERROR' })
    throw createError({ statusCode: 500, statusMessage: 'Translation request failed.', data: { message: '日本語訳を取得できませんでした。再度お試しください。' } })
  }
}
