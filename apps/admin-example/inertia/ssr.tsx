import { client } from '~/client'
import Layout from '~/layouts/default'
import ReactDOMServer from 'react-dom/server'
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react'
import { TuyauProvider } from '@adonisjs/inertia/react'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { dashkitPages } from '@tzelonpulse/dashkit/client'

export default function render(page: any) {
  return createInertiaApp({
    page,
    render: ReactDOMServer.renderToString,
    resolve: (name) => {
      return resolvePageComponent<ResolvedComponent>(
        [`./pages/${name}.tsx`, name],
        {
          ...dashkitPages,
          ...import.meta.glob<ResolvedComponent>('./pages/**/*.tsx', { eager: true }),
        },
        Layout
      )
    },
    setup: ({ App, props }) => {
      return (
        <TuyauProvider client={client}>
          <App {...props} />
        </TuyauProvider>
      )
    },
  })
}
