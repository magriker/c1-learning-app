import { SubmissionError, submitPassageAnswers } from '../../services/attempts'

export default defineEventHandler(async (event) => {
  const body: unknown = await readBody(event)
  try {
    const result = await submitPassageAnswers(body)
    setResponseStatus(event, 201)
    return result
  } catch (error) {
    if (error instanceof SubmissionError) {
      throw createError({
        statusCode: error.statusCode,
        statusMessage: 'Answer submission rejected.',
        data: { message: error.message },
      })
    }
    console.error('Failed to save passage answers:', error)
    throw createError({ statusCode: 500, statusMessage: 'Could not save answers.' })
  }
})
