import { listPracticePassages } from '../../services/passages'

export default defineEventHandler(async () => {
  try {
    return await listPracticePassages()
  } catch (error) {
    console.error('Failed to load passage list:', error)
    throw createError({ statusCode: 500, statusMessage: 'Could not load passages.' })
  }
})
