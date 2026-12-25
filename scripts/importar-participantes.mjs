// Importa a lista de participantes (planilha do Sympla + extra.json) para o banco
// usado na emissão de certificados. Os dados pessoais ficam só no banco: a
// planilha está em disparozap/, que não vai para o git.
//
// Uso:
//   node --env-file=.env.production.local scripts/importar-participantes.mjs --dry-run
//   node --env-file=.env.production.local scripts/importar-participantes.mjs
//
// Opções:
//   --dry-run          só mostra o que seria importado
//   --planilha <arq>   outro .xlsx (padrão: o mais recente em disparozap/)
//   --incluir-nao-pagos  importa também quem está "Não pago" (como ausente)
//
// Rodar de novo é seguro: atualiza nome/e-mail/WhatsApp pelo nº do ingresso e
// não mexe na marcação de presença nem nos certificados já emitidos.

import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pastaZap = path.join(raiz, 'disparozap')
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const incluirNaoPagos = args.includes('--incluir-nao-pagos')
const iPlanilha = args.indexOf('--planilha')

let xlsx
try {
  xlsx = createRequire(path.join(pastaZap, 'package.json'))('xlsx')
} catch {
  console.error('Não achei o pacote xlsx. Rode "npm install" dentro de disparozap/ primeiro.')
  process.exit(1)
}

function planilhaPadrao() {
  const arquivos = fs.readdirSync(pastaZap)
    .filter((f) => f.startsWith('Lista de participantes') && f.endsWith('.xlsx'))
    .map((f) => ({ f, t: fs.statSync(path.join(pastaZap, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t)
  if (!arquivos.length) throw new Error('Nenhuma planilha "Lista de participantes*.xlsx" em disparozap/')
  return path.join(pastaZap, arquivos[0].f)
}

function lerPlanilha(arquivo) {
  const wb = xlsx.readFile(arquivo)
  const ws = wb.Sheets[wb.SheetNames[0]]
  // O Sympla exporta um "!ref" quebrado que esconde as colunas depois da A.
  let maxR = 0, maxC = 0
  for (const a of Object.keys(ws)) {
    if (a[0] === '!') continue
    const { r, c } = xlsx.utils.decode_cell(a)
    maxR = Math.max(maxR, r)
    maxC = Math.max(maxC, c)
  }
  ws['!ref'] = xlsx.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } })
  const linhas = xlsx.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '' })
  const h = linhas.findIndex((r) => r.map((c) => String(c).toLowerCase()).includes('nome') && r.some((c) => String(c).toLowerCase().includes('ingresso')))
  if (h === -1) throw new Error('Cabeçalho da planilha não encontrado')
  const cab = linhas[h].map((c) => String(c).trim().toLowerCase())
  const col = (n) => cab.indexOf(n.toLowerCase())
  const ci = {
    ingresso: col('Nº ingresso'), nome: col('Nome'), sobrenome: col('Sobrenome'), email: col('Email'),
    status: col('Estado de pagamento'), checkin: col('Check-in'), telefone: col('Telefone'), whatsapp: col('Seu WhatsApp'),
  }
  const out = []
  for (const r of linhas.slice(h + 1)) {
    const ingresso = String(r[ci.ingresso] || '').trim()
    const nome = `${String(r[ci.nome] || '').trim()} ${String(r[ci.sobrenome] || '').trim()}`.trim()
    if (!ingresso || !nome) continue
    const status = String(r[ci.status] || '').trim().toLowerCase()
    out.push({
      chave: `sympla:${ingresso}`,
      nome,
      email: String(r[ci.email] || '').trim().toLowerCase() || null,
      whatsapp: String(r[ci.whatsapp] || r[ci.telefone] || '').replace(/\D/g, '') || null,
      aprovado: status === 'aprovado',
      checkin: String(r[ci.checkin] || '').trim().toLowerCase() === 'sim',
    })
  }
  return out
}

function lerExtras() {
  const arq = path.join(pastaZap, 'extra.json')
  if (!fs.existsSync(arq)) return []
  return JSON.parse(fs.readFileSync(arq, 'utf8')).filter((e) => e.nome).map((e) => ({
    chave: `extra:${e.id || e.email || e.nome}`,
    nome: String(e.nome).trim(),
    email: String(e.email || '').trim().toLowerCase() || null,
    whatsapp: String(e.phone || '').replace(/\D/g, '') || null,
    aprovado: true,
    checkin: false,
  }))
}

const { chaveTelefone, tokensNome } = await import('../src/certificadoRegras.js')

// Mesma pessoa = mesmo nome + mesmo e-mail ou WhatsApp (ex.: ingresso + patrocínio,
// ou contato do extra.json que também está na planilha).
const chaveNome = (p) => tokensNome(p.nome).join(' ')
const mesmaPessoa = (a, b) => chaveNome(a) === chaveNome(b) &&
  ((a.email && a.email === b.email) || (a.whatsapp && chaveTelefone(a.whatsapp) && chaveTelefone(a.whatsapp) === chaveTelefone(b.whatsapp)))

const arquivo = iPlanilha >= 0 ? path.resolve(args[iPlanilha + 1]) : planilhaPadrao()
const todos = [...lerPlanilha(arquivo), ...lerExtras()]
const importar = []
let duplicados = 0
for (const p of todos.filter((x) => x.aprovado || incluirNaoPagos)) {
  if (importar.some((q) => mesmaPessoa(p, q))) duplicados++
  else importar.push(p)
}

console.log(`Planilha: ${path.basename(arquivo)}`)
console.log(`Encontrados: ${todos.length} · aprovados/extras: ${todos.filter((p) => p.aprovado).length} · não pagos: ${todos.filter((p) => !p.aprovado).length}`)
console.log(`Com check-in no Sympla: ${todos.filter((p) => p.checkin).length}`)
console.log(`Sem e-mail: ${importar.filter((p) => !p.email).length} · sem WhatsApp: ${importar.filter((p) => !p.whatsapp).length}`)
console.log(`Duplicados ignorados (mesma pessoa): ${duplicados}`)
console.log(`A importar: ${importar.length}${incluirNaoPagos ? ' (não pagos entram como ausentes)' : ''}`)

if (dryRun) {
  console.log('\n--dry-run: nada foi gravado.')
  process.exit(0)
}

if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
  console.error('\nDefina DATABASE_URL (ex.: vercel env pull .env.production.local --environment=production).')
  process.exit(1)
}

const { sql } = await import('../api/_db.js')
const { garantirTabelasCert } = await import('../api/_cert.js')
await garantirTabelasCert()

const existentes = await sql`SELECT id, nome, email, whatsapp, chave_origem FROM cert_participantes`
let novos = 0, atualizados = 0, jaCadastrados = 0
for (const p of importar) {
  // Pessoa já cadastrada por outra origem (admin ou outra planilha): não duplica.
  if (existentes.some((e) => e.chave_origem !== p.chave && mesmaPessoa(p, e))) {
    jaCadastrados++
    continue
  }
  const [r] = await sql`
    INSERT INTO cert_participantes (nome, email, whatsapp, origem, chave_origem, presente)
    VALUES (${p.nome}, ${p.email}, ${p.whatsapp}, ${p.chave.split(':')[0]}, ${p.chave}, ${p.aprovado})
    ON CONFLICT (chave_origem) DO UPDATE
      SET nome = EXCLUDED.nome, email = EXCLUDED.email, whatsapp = EXCLUDED.whatsapp, atualizado_em = now()
    RETURNING (xmax = 0) AS inserido`
  if (r.inserido) novos++
  else atualizados++
}
console.log(`\nPronto: ${novos} novos, ${atualizados} atualizados, ${jaCadastrados} já cadastrados por outra origem.`)
