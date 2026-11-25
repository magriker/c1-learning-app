import { GenerationError, generatePassageDraft } from '../../services/generation'

export default defineEventHandler(async (event) => {
  const body: unknown = await readBody(event)
  try {
    return await generatePassageDraft(body)
  } catch (error) {
    if (error instanceof GenerationError) {
      // Only whitelisted codes/counts are logged. Never log prompts, output or provider errors.
      console.warn('[generation]', { code: error.code, ...error.diagnostics })
      throw createError({ statusCode: error.statusCode, statusMessage: 'Could not generate passage.', data: { message: error.message, code: error.code } })
    }
    throw createError({ statusCode: 500, statusMessage: 'Could not generate passage.' })
  }
})
