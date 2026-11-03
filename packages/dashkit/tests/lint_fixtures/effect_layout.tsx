import { useLayoutEffect } from 'react'

export function EffectLayout() {
  useLayoutEffect(() => {
    document.title = 'dashkit'
  }, [])
  return null
}
