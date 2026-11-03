import * as React from 'react'

export function EffectNamespace() {
  React.useEffect(() => {
    void fetch('/admin/posts')
  }, [])
  return null
}
