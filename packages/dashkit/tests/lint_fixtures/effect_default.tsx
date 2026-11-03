import React from 'react'

export function EffectDefault() {
  React.useEffect(() => {
    void fetch('/admin/posts')
  }, [])
  return null
}
