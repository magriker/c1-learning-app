import { getLearningSummary } from '../../services/progress'

export default defineEventHandler(async () => {
  try {
    return await getLearningSummary()
  } catch (error) {
    console.error('Failed to load learning summary:', error)
    throw createError({ statusCode: 500, statusMessage: 'Could not load learning summary.' })
  }
})
