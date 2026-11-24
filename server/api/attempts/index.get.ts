import { getAttemptHistory } from '../../services/progress'

export default defineEventHandler(async (event) => {
  const page = getQuery(event).page ?? '1'
  if (typeof page !== 'string' || !/^[1-9]\d{0,5}$/.test(page)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid history page.' })
  }
  try {
    return await getAttemptHistory(Number(page))
  } catch (error) {
    console.error('Failed to load history:', error)
    throw createError({ statusCode: 500, statusMessage: 'Could not load history.' })
  }
})
