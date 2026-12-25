import { timingSafeEqual } from 'node:crypto'

export function senhaValida(recebida) {
  const esperada = process.env.ADMIN_PASSWORD
  if (!esperada || typeof recebida !== 'string') return false
  const a = Buffer.from(recebida)
  const b = Buffer.from(esperada)
  return a.length === b.length && timingSafeEqual(a, b)
}
