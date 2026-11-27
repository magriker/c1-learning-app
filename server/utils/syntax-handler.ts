import { SyntaxError } from '../services/syntax'
export async function syntaxHandler<T>(action: () => Promise<T>): Promise<T> {
  try { return await action() } catch (error) {
    if (error instanceof SyntaxError) {
      if (error.statusCode >= 500) console.warn('[syntax]', { code: error.code })
      throw createError({ statusCode: error.statusCode, statusMessage: 'Syntax request failed.', data: { message: error.message, code: error.code } })
    }
    console.warn('[syntax]', { code: 'INTERNAL_ERROR' })
    throw createError({ statusCode: 500, statusMessage: 'Syntax request failed.', data: { message: '構文解説を処理できませんでした。再度お試しください。' } })
  }
}
