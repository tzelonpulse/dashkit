import SettingsPolicy from '#policies/settings_policy'
import { bouncerPolicy, definePage } from '@tzelonpulse/dashkit'

export default definePage({
  slug: 'settings',
  title: 'Settings',
  subheading: 'Workspace preferences',
  component: 'admin/settings',
  nav: { group: 'System', sort: 90 },
  authorize: bouncerPolicy(SettingsPolicy),
  props: async () => ({
    siteName: 'Dashkit Demo',
  }),
})
