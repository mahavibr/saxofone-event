import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { sql } from './_db.js'

let pronto
export function garantirTabelasCert() {
  if (!sql) throw new Error('DATABASE_URL não configurada')
  pronto ??= (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS cert_participantes (
        id SERIAL PRIMARY KEY,
        nome TEXT NOT NULL,
        email TEXT,
        whatsapp TEXT,
        origem TEXT NOT NULL DEFAULT 'admin',
        chave_origem TEXT UNIQUE,
        presente BOOLEAN NOT NULL DEFAULT true,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
        atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
      )`
    await sql`
      CREATE TABLE IF NOT EXISTS cert_certificados (
        id SERIAL PRIMARY KEY,
        participante_id INT NOT NULL REFERENCES cert_participantes(id),
        codigo TEXT NOT NULL UNIQUE,
        nome_impresso TEXT NOT NULL,
        cpf TEXT,
        emitido_por TEXT NOT NULL,
        emitido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
        revogado_em TIMESTAMPTZ,
        motivo_revogacao TEXT
      )`
    // Bloqueio: no máximo um certificado ativo por participante.
    await sql`
      CREATE UNIQUE INDEX IF NOT EXISTS cert_um_ativo_por_participante
      ON cert_certificados (participante_id) WHERE revogado_em IS NULL`
    await sql`
      CREATE TABLE IF NOT EXISTS cert_acessos (
        id SERIAL PRIMARY KEY,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
        etapa TEXT NOT NULL,
        resultado TEXT NOT NULL,
        participante_id INT,
        certificado_id INT,
        nome TEXT,
        email TEXT,
        whatsapp TEXT,
        conferidos TEXT[],
        ip TEXT
      )`
    await sql`CREATE INDEX IF NOT EXISTS cert_acessos_ip_data ON cert_acessos (ip, criado_em)`
  })().catch((e) => {
    pronto = undefined
    throw e
  })
  return pronto
}

export function ipDe(req) {
  const xf = req.headers['x-forwarded-for']
  return String(Array.isArray(xf) ? xf[0] : xf || req.socket?.remoteAddress || '').split(',')[0].trim().slice(0, 64) || null
}

export async function registrarAcesso(a) {
  try {
    await sql`
      INSERT INTO cert_acessos (etapa, resultado, participante_id, certificado_id, nome, email, whatsapp, conferidos, ip)
      VALUES (${a.etapa}, ${a.resultado}, ${a.participanteId ?? null}, ${a.certificadoId ?? null},
              ${cortar(a.nome)}, ${cortar(a.email)}, ${cortar(a.whatsapp)}, ${a.conferidos ?? null}, ${a.ip ?? null})`
  } catch (e) {
    console.error('Falha ao registrar acesso', e.message)
  }
}

const cortar = (v) => (v == null ? null : String(v).slice(0, 160))

// ---------- Código de verificação ----------
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sem 0/O, 1/I

export function novoCodigo() {
  let s = ''
  for (let i = 0; i < 8; i++) s += ALFABETO[randomInt(ALFABETO.length)]
  return `SAX-${s.slice(0, 4)}-${s.slice(4)}`
}

// ---------- Token de confirmação (liga a etapa "verificar" à "emitir") ----------
const VALIDADE_TOKEN_MS = 30 * 60 * 1000

function segredo() {
  const s = process.env.CERT_SECRET || process.env.ADMIN_PASSWORD
  if (!s) throw new Error('CERT_SECRET não configurado')
  return s
}

const assinar = (dados) => createHmac('sha256', segredo()).update(`cert:${dados}`).digest('base64url')

export function gerarToken(participanteId) {
  const dados = `${participanteId}.${Date.now() + VALIDADE_TOKEN_MS}`
  return `${dados}.${assinar(dados)}`
}

export function lerToken(token) {
  const partes = String(token || '').split('.')
  if (partes.length !== 3) return null
  const [id, exp, assinatura] = partes
  const esperada = Buffer.from(assinar(`${id}.${exp}`))
  const recebida = Buffer.from(assinatura)
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null
  if (Number(exp) < Date.now()) return null
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

/** Insere o certificado. Retorna null se já existe um ativo para o participante. */
export async function inserirCertificado({ participanteId, nome, cpf, emitidoPor }) {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const [c] = await sql`
        INSERT INTO cert_certificados (participante_id, codigo, nome_impresso, cpf, emitido_por)
        VALUES (${participanteId}, ${novoCodigo()}, ${nome}, ${cpf || null}, ${emitidoPor})
        RETURNING id, codigo, nome_impresso, cpf, emitido_em, emitido_por`
      return c
    } catch (e) {
      if (e.code !== '23505') throw e
      if (String(e.constraint || e.message).includes('cert_um_ativo')) return null
      // colisão de código: tenta outro
    }
  }
  throw new Error('Não foi possível gerar um código único.')
}
