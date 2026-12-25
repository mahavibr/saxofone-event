// Gera PNG e PDF a partir dos nós do certificado renderizados em tamanho real.
import { ALTURA, EVENTO, LARGURA } from './certificadoConfig.js'

const ESCALA = 3 // 1123×794 × 3 ≈ 300 dpi em A4

async function opcoes(node) {
  const { getFontEmbedCSS } = await import('html-to-image')
  await document.fonts.ready
  return {
    width: LARGURA,
    height: ALTURA,
    pixelRatio: ESCALA,
    backgroundColor: '#FFFDF8',
    fontEmbedCSS: await getFontEmbedCSS(node).catch(() => undefined),
    style: { transform: 'none', margin: '0' },
  }
}

async function renderizar(node, tipo) {
  const lib = await import('html-to-image')
  const o = await opcoes(node)
  const fn = tipo === 'jpeg' ? (n, x) => lib.toJpeg(n, { ...x, quality: 0.93 }) : lib.toPng
  // O Safari às vezes ignora fontes/imagens na primeira renderização: a primeira serve de aquecimento.
  await fn(node, o)
  return fn(node, o)
}

function nomeArquivo(cert, extensao, sufixo = '') {
  const nome = cert.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w ]+/g, '').trim()
  return `Certificado ${nome}${sufixo} - ${cert.codigo}.${extensao}`
}

function baixar(url, arquivo) {
  const a = document.createElement('a')
  a.href = url
  a.download = arquivo
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export async function baixarPng(node, cert, sufixo = '') {
  const url = await renderizar(node, 'png')
  baixar(url, nomeArquivo(cert, 'png', sufixo))
}

export async function baixarPdf(frente, verso, cert) {
  const [{ jsPDF }, imgFrente, imgVerso] = await Promise.all([
    import('jspdf'),
    renderizar(frente, 'jpeg'),
    renderizar(verso, 'jpeg'),
  ])
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  pdf.setProperties({
    title: `Certificado de Participação — ${cert.nome}`,
    subject: `${EVENTO.nome} — ${EVENTO.subtitulo} (${EVENTO.dataCurta}), ${EVENTO.cargaHoraria} horas`,
    author: EVENTO.grupo,
    keywords: `certificado, ${cert.codigo}`,
    creator: EVENTO.grupo,
  })
  pdf.addImage(imgFrente, 'JPEG', 0, 0, 297, 210, undefined, 'FAST')
  pdf.addPage('a4', 'landscape')
  pdf.addImage(imgVerso, 'JPEG', 0, 0, 297, 210, undefined, 'FAST')
  pdf.save(nomeArquivo(cert, 'pdf'))
}
