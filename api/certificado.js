import { sql } from './_db.js'
import { garantirTabelasCert, gerarToken, inserirCertificado, ipDe, lerToken, registrarAcesso } from './_cert.js'
import {
  MAX_NOME, chaveTelefone, cpfValido, emailValido, formatarNome, identificar, mascararCpf,
  normalizarCodigo, normalizarEmail, soDigitos, validarNomeImpresso,
} from '../src/certificadoRegras.js'

const LIMITE_FALHAS = 15 // tentativas sem sucesso por IP...
const JANELA_MIN = 15 // ...a cada 15 minutos

const publico = (c) => ({
  codigo: c.codigo,
  nome: c.nome_impresso,
  cpf: mascararCpf(c.cpf),
  emitidoEm: c.emitido_em,
})

async function verificar(req, res) {
  const { nome, email, whatsapp } = req.body || {}
  const ip = ipDe(req)
  const n = String(nome || '').replace(/\s+/g, ' ').trim()
  if (!n || n.length > MAX_NOME || !emailValido(email) || !chaveTelefone(whatsapp)) {
    return res.status(400).json({ erro: 'Preencha nome completo, WhatsApp com DDD e e-mail válidos.' })
  }

  const [{ falhas }] = await sql`
    SELECT count(*)::int AS falhas FROM cert_acessos
    WHERE ip = ${ip} AND etapa = 'verificar' AND resultado <> 'confirmado'
      AND criado_em > now() - make_interval(mins => ${JANELA_MIN})`
  if (falhas >= LIMITE_FALHAS) {
    return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' })
  }

  const participantes = await sql`SELECT id, nome, email, whatsapp, presente FROM cert_participantes`
  const r = identificar(participantes, { nome: n, email, whatsapp })
  const log = { etapa: 'verificar', nome: n, email: normalizarEmail(email), whatsapp: soDigitos(whatsapp), ip, conferidos: r.conferidos, participanteId: r.participante?.id }

  if (r.status !== 'confirmado') {
    await registrarAcesso({ ...log, resultado: r.status })
    return res.status(200).json({ status: r.status })
  }

  const [ativo] = await sql`
    SELECT emitido_em FROM cert_certificados
    WHERE participante_id = ${r.participante.id} AND revogado_em IS NULL`
  if (ativo) {
    await registrarAcesso({ ...log, resultado: 'ja_emitido' })
    return res.status(200).json({ status: 'ja_emitido', emitidoEm: ativo.emitido_em })
  }

  await registrarAcesso({ ...log, resultado: 'confirmado' })
  return res.status(200).json({
    status: 'confirmado',
    token: gerarToken(r.participante.id),
    nomeCadastrado: formatarNome(r.participante.nome),
    conferidos: r.conferidos,
  })
}

async function emitir(req, res) {
  const { token, nome, cpf } = req.body || {}
  const ip = ipDe(req)
  const id = lerToken(token)
  if (!id) return res.status(401).json({ erro: 'Sua confirmação expirou. Confirme seus dados novamente.', expirado: true })

  const [p] = await sql`SELECT id, nome, presente FROM cert_participantes WHERE id = ${id}`
  if (!p || !p.presente) return res.status(403).json({ erro: 'Participação não confirmada.' })

  const v = validarNomeImpresso(nome, p.nome)
  if (!v.ok) return res.status(400).json({ erro: v.erro })
  const cpfDig = soDigitos(cpf)
  if (cpfDig && !cpfValido(cpfDig)) return res.status(400).json({ erro: 'CPF inválido. Confira os números ou deixe em branco.' })

  const c = await inserirCertificado({ participanteId: p.id, nome: v.nome, cpf: cpfDig || null, emitidoPor: 'participante' })
  if (!c) {
    await registrarAcesso({ etapa: 'emitir', resultado: 'ja_emitido', participanteId: p.id, nome: v.nome, ip })
    return res.status(409).json({ erro: 'O certificado deste participante já foi emitido. Fale com a organização para uma nova emissão.' })
  }
  await registrarAcesso({ etapa: 'emitir', resultado: v.ajustado ? 'emitido_nome_ajustado' : 'emitido', participanteId: p.id, certificadoId: c.id, nome: v.nome, ip })
  return res.status(201).json({ certificado: publico(c) })
}

async function validar(req, res) {
  const codigo = normalizarCodigo(req.body?.codigo)
  if (!codigo) return res.status(400).json({ erro: 'Código inválido. O formato é SAX-XXXX-XXXX.' })
  const [c] = await sql`
    SELECT codigo, nome_impresso, cpf, emitido_em, revogado_em
    FROM cert_certificados WHERE codigo = ${codigo}`
  if (!c) return res.status(200).json({ status: 'inexistente', codigo })
  return res.status(200).json({
    status: c.revogado_em ? 'revogado' : 'valido',
    certificado: { ...publico(c), revogadoEm: c.revogado_em },
  })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ erro: 'Método não permitido.' })
  }
  res.setHeader('Cache-Control', 'no-store')
  try {
    await garantirTabelasCert()
    const acao = req.body?.acao
    if (acao === 'verificar') return await verificar(req, res)
    if (acao === 'emitir') return await emitir(req, res)
    if (acao === 'validar') return await validar(req, res)
    return res.status(400).json({ erro: 'Ação inválida.' })
  } catch (e) {
    console.error('Falha no certificado', e.message)
    return res.status(500).json({ erro: 'Erro interno. Tente novamente em instantes.' })
  }
}
