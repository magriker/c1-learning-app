import 'dotenv/config'
import { getDatabaseUrl } from '../server/utils/database-url'
import { applyMigrations } from './apply-migrations'

await applyMigrations(getDatabaseUrl())
console.log('Database migrations applied.')
