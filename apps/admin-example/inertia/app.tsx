import './css/app.css'
import { client } from './client'
import Layout from '~/layouts/default'
import { createRoot } from 'react-dom/client'
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react'
import { TuyauProvider } from '@adonisjs/inertia/react'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { dashkitPages, registerDashkit } from '@tzelonpulse/dashkit/client'
import { ColorCell } from './dashkit/color_cell'
import { ColorEntry } from './dashkit/color_entry'
import { ColorField } from './dashkit/color_field'
import { PillarSummaryEntry } from './dashkit/pillar_summary_entry'
import { ScoreIconCell } from './dashkit/score_icon_cell'
import { VendorCell } from './dashkit/vendor_cell'

registerDashkit({
  fields: { color: ColorField },
  columns: { color: ColorCell, 'score-icon': ScoreIconCell, vendor: VendorCell },
  entries: { color: ColorEntry, 'pillar-summary': PillarSummaryEntry },
})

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
