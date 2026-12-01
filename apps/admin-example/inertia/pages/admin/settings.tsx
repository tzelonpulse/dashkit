import { PanelPage, type PageProps } from '@tzelonpulse/dashkit/client'

export default function Settings({ page, nav, siteName }: PageProps<{ siteName: string }>) {
  return (
    <PanelPage page={page} nav={nav}>
      <p>Site name: {siteName}</p>
    </PanelPage>
  )
}
