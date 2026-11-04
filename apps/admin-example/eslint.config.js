import { configApp } from '@adonisjs/eslint-config'
import { react } from '@adonisjs/eslint-config/react'

export default configApp(
  {
    ignores: [
      '.adonisjs/**',
      '.vite/**',
      'dist/**',
      'build/**',
      'tmp/**',
      'public/assets/**',
      'database/schema.ts',
    ],
  },
  ...react
)
