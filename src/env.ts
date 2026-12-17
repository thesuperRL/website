import { defineEnvVars } from '@sveltejs/kit/env'

export const variables = defineEnvVars({
  DATABASE_URL: {
    description: 'Postgres connection string for /make-my-graph. Optional: every other page runs without it.',
    schema: (value) => value || undefined
  }
})
