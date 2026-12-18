import { defineEnvVars } from '@sveltejs/kit/env'

export const variables = defineEnvVars({
  DATABASE_URL: {
    description: "Postgres connection string for /graph's visitor spaceships. Optional: everything else runs without it.",
    schema: (value) => value || undefined
  }
})
