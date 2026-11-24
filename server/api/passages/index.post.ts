import { createPassage, MaterialValidationError } from '../../services/materials'

export default defineEventHandler(async (event) => {
  const body: unknown = await readBody(event)
  try {
    const passage = await createPassage(body)
    setResponseStatus(event, 201)
    return passage
  } catch (error) {
    if (error instanceof MaterialValidationError) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid passage input.', data: { fieldErrors: error.fieldErrors } })
    }
    console.error('Failed to create passage:', error)
    throw createError({ statusCode: 500, statusMessage: 'Could not create passage.' })
  }
})
