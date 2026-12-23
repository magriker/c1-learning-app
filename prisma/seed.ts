import 'dotenv/config'
import { createPrismaClient } from '../server/utils/create-prisma'
import { getDatabaseUrl } from '../server/utils/database-url'
import { seedSample } from './seed-data'
import { seedPartOneSample } from './seed-part-one'
import { seedPartTwoSample } from './seed-part-two'
import { seedPartThreeSample } from './seed-part-three'
import { seedPartFourSample } from './seed-part-four'
import { seedPartSixSample } from './seed-part-six'
import { seedPartSevenSample } from './seed-part-seven'

const prisma = createPrismaClient(getDatabaseUrl())
try {
  const passage = await seedSample(prisma)
  console.log(`Sample passage ready: ${passage.id}`)
  const partOne = await seedPartOneSample(prisma)
  console.log(`Sample passage ready: ${partOne.id}`)
  const partTwo = await seedPartTwoSample(prisma)
  console.log(`Sample passage ready: ${partTwo.id}`)
  const partThree = await seedPartThreeSample(prisma)
  console.log(`Sample passage ready: ${partThree.id}`)
  const partFour = await seedPartFourSample(prisma)
  console.log(`Sample passage ready: ${partFour.id}`)
  const partSix = await seedPartSixSample(prisma)
  console.log(`Sample passage ready: ${partSix.id}`)
  const partSeven = await seedPartSevenSample(prisma)
  console.log(`Sample passage ready: ${partSeven.id}`)
} finally {
  await prisma.$disconnect()
}
