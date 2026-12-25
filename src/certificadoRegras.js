// Regras de identificação usadas pelo front e pela API do certificado.
// Mantidas aqui para que a validação no navegador e no servidor seja a mesma.

const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'du', 'del', 'van', 'von'])

export const MAX_NOME = 120

/** Minúsculas, sem acentos, só letras separadas por um espaço. */
export function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim()
}

/** Palavras significativas do nome (sem "de", "da", "dos"...). */
export function tokensNome(nome) {
  return normalizar(nome).split(' ').filter((t) => t && !PARTICULAS.has(t))
}

/** `curto` aparece dentro de `longo`, na mesma ordem. */
function subsequencia(curto, longo) {
  let i = 0
  for (const t of longo) if (t === curto[i]) i++
  return i === curto.length
}

/**
 * O nome digitado confere com o cadastrado? Exige o mesmo primeiro nome e que
 * o nome cadastrado inteiro esteja no digitado, na mesma ordem. Ignora acentos,
 * maiúsculas e "de/da/dos". Ex.: cadastro "Marcos Salviano" confere com
 * "Marcos Antônio Salviano", mas cadastro "Maria Aparecida dos Santos" não
 * confere com só "Maria Santos".
 */
export function nomeConfere(digitado, cadastrado) {
  const a = tokensNome(digitado)
  const b = tokensNome(cadastrado)
  if (a.length < 2 || b.length < 2 || a[0] !== b[0]) return false
  return subsequencia(b, a)
}

/**
 * Nome que vai impresso no certificado. Pode corrigir acentos e maiúsculas e
 * completar sobrenomes (até 3 palavras a mais), mas precisa conter o nome
 * cadastrado inteiro e começar pelo mesmo primeiro nome.
 */
export function validarNomeImpresso(impresso, cadastrado) {
  const limpo = String(impresso || '').replace(/\s+/g, ' ').trim()
  if (!limpo) return { ok: false, erro: 'Informe o nome que vai no certificado.' }
  if (limpo.length > MAX_NOME) return { ok: false, erro: 'Nome muito longo.' }
  if (!/^[\p{L}][\p{L}' .-]*$/u.test(limpo)) return { ok: false, erro: 'Use apenas letras no nome.' }
  const a = tokensNome(limpo)
  const b = tokensNome(cadastrado)
  if (a.length < 2) return { ok: false, erro: 'Informe o nome completo, com sobrenome.' }
  if (a[0] !== b[0] || !subsequencia(b, a) || a.length - b.length > 3) {
    return {
      ok: false,
      erro: 'O nome precisa ser o mesmo da inscrição. Você pode corrigir acentos e maiúsculas ou completar sobrenomes. Para outras mudanças, fale com a organização.',
    }
  }
  return { ok: true, nome: limpo, ajustado: normalizar(limpo) !== normalizar(cadastrado) }
}

/** "MARCOS DA SILVA" → "Marcos da Silva". */
export function formatarNome(nome) {
  return String(nome || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .split(' ')
    .map((p, i) => (i > 0 && PARTICULAS.has(p) ? p : p.replace(/(^|[-'])(\p{L})/gu, (_, s, l) => s + l.toUpperCase())))
    .join(' ')
}

export function normalizarEmail(email) {
  return String(email || '').trim().toLowerCase()
}

export function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizarEmail(email))
}

/**
 * Chave de comparação do telefone: DDD + 8 últimos dígitos. Assim
 * "+55 (11) 99616-1690", "11996161690" e "1196161690" (sem o 9) conferem.
 */
export function chaveTelefone(tel) {
  let d = String(tel || '').replace(/\D/g, '').replace(/^0+/, '')
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2)
  if (d.length < 10 || d.length > 11) return null
  return d.slice(0, 2) + d.slice(-8)
}

export function soDigitos(v) {
  return String(v || '').replace(/\D/g, '')
}

export function cpfValido(cpf) {
  const d = soDigitos(cpf)
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const dv = (n) => {
    let soma = 0
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i)
    const r = (soma * 10) % 11
    return r === 10 ? 0 : r
  }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}

/** CPF parcialmente oculto, como no padrão gov.br: ***.456.789-** */
export function mascararCpf(cpf) {
  const d = soDigitos(cpf)
  if (d.length !== 11) return ''
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`
}

export function formatarCpf(v) {
  const d = soDigitos(v).slice(0, 11)
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2')
}

export function formatarTelefone(v) {
  const d = soDigitos(v).slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export function normalizarCodigo(codigo) {
  const c = String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const corpo = c.startsWith('SAX') ? c.slice(3) : c
  return corpo.length === 8 ? `SAX-${corpo.slice(0, 4)}-${corpo.slice(4)}` : null
}

/**
 * Confere os dados digitados contra a lista de participantes.
 * Retorna { status: 'confirmado' | 'ausente' | 'ambiguo' | 'nao_encontrado', participante, conferidos }.
 */
export function identificar(participantes, { nome, email, whatsapp }) {
  const e = normalizarEmail(email)
  const t = chaveTelefone(whatsapp)
  const candidatos = []
  for (const p of participantes) {
    const conferidos = []
    if (e && p.email && normalizarEmail(p.email) === e) conferidos.push('email')
    if (t && p.whatsapp && chaveTelefone(p.whatsapp) === t) conferidos.push('whatsapp')
    if (nome && nomeConfere(nome, p.nome)) conferidos.push('nome')
    if (conferidos.length) candidatos.push({ participante: p, conferidos })
  }
  if (!candidatos.length) return { status: 'nao_encontrado', conferidos: [] }
  // Mais campos conferidos primeiro; no empate, o cadastro mais antigo.
  candidatos.sort((a, b) => b.conferidos.length - a.conferidos.length || a.participante.id - b.participante.id)
  const [melhor] = candidatos
  const empatados = candidatos.filter((c) => c.conferidos.length === melhor.conferidos.length)
  // Empate entre inscrições diferentes só é aceito se for a mesma pessoa inscrita
  // duas vezes (mesmo nome); aí vale sempre a mais antiga, e o bloqueio continua único.
  const mesmoNome = (c) => tokensNome(c.participante.nome).join(' ') === tokensNome(melhor.participante.nome).join(' ')
  if (empatados.length > 1 && !empatados.every(mesmoNome)) {
    return { status: 'ambiguo', conferidos: [] }
  }
  return {
    status: melhor.participante.presente ? 'confirmado' : 'ausente',
    participante: melhor.participante,
    conferidos: melhor.conferidos,
  }
}
