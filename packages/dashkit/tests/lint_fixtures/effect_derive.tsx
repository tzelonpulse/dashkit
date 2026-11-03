import { useEffect, useState } from 'react'

export function EffectDerive({ page }: { page: number }) {
  const [current, setCurrent] = useState(page)
  useEffect(() => {
    setCurrent(page)
  }, [page])
  return <span>{current}</span>
}
