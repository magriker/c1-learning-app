import { archivePassage } from '../../services/materials'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id || id.length > 200) throw createError({ statusCode: 400, statusMessage: 'Invalid passage ID.' })
  let archived
  try {
    archived = await archivePassage(id)
  } catch (error) {
    console.error('Failed to archive passage:', error)
    throw createError({ statusCode: 500, statusMessage: 'Could not archive passage.' })
  }
  if (!archived) throw createError({ statusCode: 404, statusMessage: 'Passage not found.' })
  return archived
})
