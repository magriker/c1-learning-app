import { getCompletedClozeText } from '../../../services/cloze-review'
import { getPrisma } from '../../../utils/prisma'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const id = getRouterParam(event, 'id')
  if (!id || id.length > 200) throw createError({ statusCode: 400 })
  const prisma = getPrisma()
  const passage = await prisma.passage.findFirst({
    where: { id, part: 1, isArchived: false },
    select: { id: true, text: true },
  })
  if (!passage) throw createError({ statusCode: 404 })
  const text = await getCompletedClozeText(passage, prisma)
  if (text === null) throw createError({ statusCode: 403 })
  return { text }
})
