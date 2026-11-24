import { listManagedPassages } from '../../../services/materials'

export default defineEventHandler(async () => {
  try {
    return await listManagedPassages()
  } catch (error) {
    console.error('Failed to load managed passages:', error)
    throw createError({ statusCode: 500, statusMessage: 'Could not load managed passages.' })
  }
})
