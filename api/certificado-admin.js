import { sql } from './_db.js'
import { senhaValida } from './_auth.js'
import { garantirTabelasCert, inserirCertificado, ipDe, registrarAcesso } from './_cert.js'
import { MAX_NOME, chaveTelefone, cpfValido, emailValido, normalizarEmail, soDigitos } from '../src/certificadoRegras.js'

async function listar(res) {
  const [participantes, certificados, acessos] = await Promise.all([
    sql`SELECT id, nome, email, whatsapp, origem, presente, criado_em FROM cert_participantes ORDER BY nome`,
    sql`SELECT id, participante_id, codigo, nome_impresso, cpf, emitido_por, emitido_em, revogado_em, motivo_revogacao
        FROM cert_certificados ORDER BY emitido_em DESC`,
    sql`SELECT id, criado_em, etapa, resultado, participante_id, certificado_id, nome, email, whatsapp, conferidos, ip
        FROM cert_acessos ORDER BY criado_em DESC LIMIT 1000`,
  ])
  return res.status(200).json({ participantes, certificados, acessos })
}

function dadosParticipante(b) {
  const nome = String(b.nome || '').replace(/\s+/g, ' ').trim()
  const email = normalizarEmail(b.email)
  const whatsapp = soDigitos(b.whatsapp)
  if (nome.length < 3 || nome.length > MAX_NOME) return { erro: 'Informe o nome completo.' }
  if (email && !emailValido(email)) return { erro: 'E-mail inválido.' }
  if (whatsapp && !chaveTelefone(whatsapp)) return { erro: 'WhatsApp inválido (use DDD + número).' }
  return { nome, email: email || null, whatsapp: whatsapp || null, presente: b.presente !== false }
}

async function salvarParticipante(body, res) {
  const d = dadosParticipante(body)
  if (d.erro) return res.status(400).json({ erro: d.erro })
  if (Number.isInteger(body.id)) {
    await sql`
      UPDATE cert_participantes
      SET nome = ${d.nome}, email = ${d.email}, whatsapp = ${d.whatsapp}, presente = ${d.presente}, atualizado_em = now()
      WHERE id = ${body.id}`
  } else {
    await sql`
      INSERT INTO cert_participantes (nome, email, whatsapp, presente, origem)
      VALUES (${d.nome}, ${d.email}, ${d.whatsapp}, ${d.presente}, 'admin')`
  }
  return res.status(200).json({ ok: true })
}

async function presenca({ id, presente }, res) {
  if (!Number.isInteger(id) || typeof presente !== 'boolean') return res.status(400).json({ erro: 'Dados inválidos.' })
  await sql`UPDATE cert_participantes SET presente = ${presente}, atualizado_em = now() WHERE id = ${id}`
  return res.status(200).json({ ok: true })
}

async function liberar({ certificadoId, motivo }, req, res) {
  if (!Number.isInteger(certificadoId)) return res.status(400).json({ erro: 'Certificado inválido.' })
  const m = String(motivo || '').trim().slice(0, 300) || 'Liberado pelo administrador para nova emissão'
  const [c] = await sql`
    UPDATE cert_certificados SET revogado_em = now(), motivo_revogacao = ${m}
    WHERE id = ${certificadoId} AND revogado_em IS NULL
    RETURNING participante_id`
  if (!c) return res.status(404).json({ erro: 'Certificado não encontrado ou já liberado.' })
  await registrarAcesso({ etapa: 'admin', resultado: 'liberado', participanteId: c.participante_id, certificadoId, nome: m, ip: ipDe(req) })
  return res.status(200).json({ ok: true })
}

async function emitir({ participanteId, nome, cpf }, req, res) {
  if (!Number.isInteger(participanteId)) return res.status(400).json({ erro: 'Participante inválido.' })
  const n = String(nome || '').replace(/\s+/g, ' ').trim()
  if (n.length < 3 || n.length > MAX_NOME) return res.status(400).json({ erro: 'Informe o nome que vai no certificado.' })
  const cpfDig = soDigitos(cpf)
  if (cpfDig && !cpfValido(cpfDig)) return res.status(400).json({ erro: 'CPF inválido.' })
  const [p] = await sql`SELECT id, presente FROM cert_participantes WHERE id = ${participanteId}`
  if (!p) return res.status(404).json({ erro: 'Participante não encontrado.' })
  if (!p.presente) return res.status(400).json({ erro: 'Marque o participante como presente antes de emitir.' })
  const c = await inserirCertificado({ participanteId, nome: n, cpf: cpfDig || null, emitidoPor: 'admin' })
  if (!c) return res.status(409).json({ erro: 'Já existe um certificado ativo. Libere-o antes de emitir outro.' })
  await registrarAcesso({ etapa: 'admin', resultado: 'emitido_admin', participanteId, certificadoId: c.id, nome: n, ip: ipDe(req) })
  return res.status(201).json({ ok: true, certificadoId: c.id })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ erro: 'Método não permitido.' })
  }
  if (!senhaValida(req.headers['x-admin-password'])) {
    return res.status(401).json({ erro: 'Senha incorreta.' })
  }
  res.setHeader('Cache-Control', 'no-store')
  const body = req.body || {}
  try {
    await garantirTabelasCert()
    if (body.acao === 'listar') return await listar(res)
    if (body.acao === 'salvar_participante') return await salvarParticipante(body, res)
    if (body.acao === 'presenca') return await presenca(body, res)
    if (body.acao === 'liberar') return await liberar(body, req, res)
    if (body.acao === 'emitir') return await emitir(body, req, res)
    return res.status(400).json({ erro: 'Ação inválida.' })
  } catch (e) {
    console.error('Falha no admin de certificados', e.message)
    return res.status(500).json({ erro: 'Erro interno.' })
  }
}
