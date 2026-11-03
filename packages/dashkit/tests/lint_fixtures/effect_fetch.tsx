import { useEffect } from 'react'

export function EffectFetch() {
  useEffect(() => {
    void fetch('/admin/posts')
  }, [])
  return null
}
