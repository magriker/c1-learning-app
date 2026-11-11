import { getPracticePassage } from '../../services/passages'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id || id.length > 200) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid passage ID.' })
  }
  let passage
  try {
    passage = await getPracticePassage(id)
  } catch (error) {
    console.error('Failed to load passage:', error)
    throw createError({ statusCode: 500, statusMessage: 'Could not load passage.' })
  }
  if (!passage) {
    throw createError({ statusCode: 404, statusMessage: 'Passage not found.' })
  }
  return passage
})
