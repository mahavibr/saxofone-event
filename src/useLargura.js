import { useEffect, useState } from 'react'

/** Largura atual de um elemento (atualiza no redimensionamento). */
export function useLargura(ref, inicial = 800) {
  const [largura, setLargura] = useState(inicial)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new ResizeObserver(([e]) => setLargura(Math.floor(e.contentRect.width)))
    obs.observe(el)
    return () => obs.disconnect()
  }, [ref])
  return largura
}
