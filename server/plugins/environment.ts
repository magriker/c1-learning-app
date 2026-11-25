// Nuxt loads .env in development. Also support starting the built local app from the project root.
// dotenv preserves existing environment variables, including the isolated test DB and API key overrides.
import 'dotenv/config'

export default defineNitroPlugin(() => {})
