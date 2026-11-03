import './css/app.css'
import { client } from './client'
import Layout from '~/layouts/default'
import { createRoot } from 'react-dom/client'
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react'
import { TuyauProvider } from '@adonisjs/inertia/react'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { dashkitPages } from 'dashkit/client'

const appName = import.meta.env.VITE_APP_NAME || 'AdonisJS'

void createInertiaApp({
  title: (title) => (title ? `${title} - ${appName}` : appName),
  resolve: (name) => {
    // Local pages win (`./pages/dashkit/form.tsx` would override), dashkit's
    // page map is the fallback.
    return resolvePageComponent<ResolvedComponent>(
      [`./pages/${name}.tsx`, name],
      { ...dashkitPages, ...import.meta.glob<ResolvedComponent>('./pages/**/*.tsx') },
      Layout
    )
  },
  setup({ el, App, props }) {
    createRoot(el).render(
      <TuyauProvider client={client}>
        <App {...props} />
      </TuyauProvider>
    )
  },
  progress: {
    color: '#4B5563',
  },
})
