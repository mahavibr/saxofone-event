import { forwardRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import '@fontsource/playfair-display/400.css'
import '@fontsource/playfair-display/400-italic.css'
import '@fontsource/playfair-display/600-italic.css'
import '@fontsource/playfair-display/700.css'
import '@fontsource/montserrat/400.css'
import '@fontsource/montserrat/500.css'
import '@fontsource/montserrat/600.css'
import '@fontsource/montserrat/700.css'
import './certificado.css'
import { ALTURA, ASSINATURAS, EVENTO, LARGURA, PROGRAMACAO, URL_VALIDACAO, dataPorExtenso, linkValidacao } from './certificadoConfig.js'

const DOMINIO_VALIDACAO = URL_VALIDACAO.replace(/^https?:\/\//, '')

function tamanhoNome(nome) {
  const n = nome.length
  if (n > 52) return 28
  if (n > 42) return 33
  if (n > 32) return 38
  return 44
}

function Cantos() {
  const c = (
    <svg viewBox="0 0 60 60" aria-hidden="true">
      <path d="M2 58 V14 Q2 2 14 2 H58" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M10 58 V20 Q10 10 20 10 H58" fill="none" stroke="currentColor" strokeWidth="0.8" />
      <circle cx="14" cy="14" r="3.2" fill="currentColor" />
    </svg>
  )
  return ['tl', 'tr', 'bl', 'br'].map((p) => <span key={p} className={`cert-canto cert-canto-${p}`}>{c}</span>)
}

function Faixa() {
  return (
    <div className="cert-faixa" aria-hidden="true">
      <span className="cert-faixa-texto">{EVENTO.grupo} · {EVENTO.subtitulo}</span>
    </div>
  )
}

function Selo() {
  return (
    <svg className="cert-selo" viewBox="0 0 140 170" aria-hidden="true">
      <defs>
        <linearGradient id="seloOuro" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3DC8A" />
          <stop offset="0.45" stopColor="#D4AF37" />
          <stop offset="1" stopColor="#8B6F47" />
        </linearGradient>
        <path id="seloArco" d="M70 70 m-47 0 a47 47 0 1 1 94 0 a47 47 0 1 1 -94 0" />
      </defs>
      <path d="M44 110 L30 166 L50 154 L62 170 L70 116 Z" fill="#9E1730" />
      <path d="M96 110 L110 166 L90 154 L78 170 L70 116 Z" fill="#C41E3A" />
      <g fill="url(#seloOuro)">
        {Array.from({ length: 24 }, (_, i) => (
          <circle key={i} cx={70 + 60 * Math.cos((i * Math.PI) / 12)} cy={70 + 60 * Math.sin((i * Math.PI) / 12)} r="9" />
        ))}
      </g>
      <circle cx="70" cy="70" r="60" fill="url(#seloOuro)" />
      <circle cx="70" cy="70" r="55" fill="none" stroke="#FFF6D8" strokeWidth="1" opacity="0.8" />
      <circle cx="70" cy="70" r="37" fill="#C41E3A" stroke="#FFF6D8" strokeWidth="1.2" />
      <text fontFamily="Montserrat" fontSize="8.6" fontWeight="700" letterSpacing="2.1" fill="#3A2A12">
        <textPath href="#seloArco" startOffset="0">SAX ERUDITO SACRO • SAX ERUDITO SACRO •</textPath>
      </text>
      <text x="70" y="77" textAnchor="middle" fontFamily="Playfair Display" fontWeight="700" fontSize="30" fill="#FFF6D8">10</text>
      <text x="70" y="92" textAnchor="middle" fontFamily="Montserrat" fontWeight="700" fontSize="8.5" letterSpacing="2.5" fill="#F3DC8A">ANOS</text>
    </svg>
  )
}

function Divisor() {
  return (
    <svg className="cert-divisor" viewBox="0 0 300 16" aria-hidden="true">
      <line x1="0" y1="8" x2="128" y2="8" stroke="#D4AF37" strokeWidth="1.2" />
      <path d="M150 1 L157 8 L150 15 L143 8 Z" fill="#C41E3A" />
      <circle cx="136" cy="8" r="2" fill="#D4AF37" />
      <circle cx="164" cy="8" r="2" fill="#D4AF37" />
      <line x1="172" y1="8" x2="300" y2="8" stroke="#D4AF37" strokeWidth="1.2" />
    </svg>
  )
}

function Verificacao({ codigo, compacto }) {
  return (
    <div className={`cert-verif${compacto ? ' cert-verif-compacto' : ''}`}>
      <div className="cert-qr">
        {codigo ? <QRCodeSVG value={linkValidacao(codigo)} size={compacto ? 58 : 66} fgColor="#1A1A1A" bgColor="#FFFFFF" level="M" /> : <div className="cert-qr-vazio" />}
      </div>
      <div>
        <span className="cert-verif-rotulo">Código de verificação</span>
        <strong className="cert-verif-codigo">{codigo || 'SAX-XXXX-XXXX'}</strong>
        <span className="cert-verif-url">Confira a autenticidade em {DOMINIO_VALIDACAO}</span>
      </div>
    </div>
  )
}

/** Frente do certificado. `cert`: { nome, cpf (mascarado), codigo, emitidoEm }. */
export const CertificadoFrente = forwardRef(function CertificadoFrente({ cert, previa }, ref) {
  const emitidoEm = cert.emitidoEm || new Date().toISOString()
  return (
    <div ref={ref} className="cert" style={{ width: LARGURA, height: ALTURA }}>
      <Faixa />
      <div className="cert-moldura"><Cantos /></div>
      <Selo />
      {previa && <div className="cert-previa" aria-hidden="true">PRÉVIA</div>}

      <div className="cert-conteudo">
        <span className="cert-sobretitulo">{EVENTO.grupo}</span>
        <div className="cert-titulo">Certificado</div>
        <span className="cert-subtitulo">de Participação</span>
        <Divisor />

        <span className="cert-certificamos">Certificamos que</span>
        <strong className="cert-nome" style={{ fontSize: tamanhoNome(cert.nome) }}>{cert.nome}</strong>
        <span className="cert-cpf">{cert.cpf ? `CPF ${cert.cpf}` : ' '}</span>

        <p className="cert-texto">
          participou do <b>{EVENTO.nome} — {EVENTO.subtitulo}</b>, evento {EVENTO.modalidade} realizado
          em {EVENTO.data}, {EVENTO.horario}, no {EVENTO.local}, em {EVENTO.cidade}/SP, com carga horária total
          de <b>{EVENTO.cargaHoraria} ({EVENTO.cargaHorariaExtenso}) horas</b>, compreendendo palestras, concerto e
          prática de conjunto, conforme conteúdo programático no verso.
        </p>
        <span className="cert-data">{EVENTO.cidade}, {dataPorExtenso(emitidoEm)}.</span>

        <div className="cert-assinaturas" style={{ gridTemplateColumns: `repeat(${ASSINATURAS.length}, 1fr)` }}>
          {ASSINATURAS.map((a) => (
            <div key={a.nome} className="cert-assinatura">
              <div className="cert-assinatura-img">{a.imagem && <img src={a.imagem} alt="" crossOrigin="anonymous" />}</div>
              <span className="cert-assinatura-linha" />
              <strong>{a.nome}</strong>
              <span>{a.titulo}</span>
              <em>{a.funcao}</em>
            </div>
          ))}
        </div>
      </div>

      <div className="cert-rodape">
        <Verificacao codigo={cert.codigo} />
        <span className="cert-rodape-nota">Documento emitido eletronicamente pelo {EVENTO.grupo}.</span>
      </div>
    </div>
  )
})

/** Verso: conteúdo programático, carga horária e dados de verificação. */
export const CertificadoVerso = forwardRef(function CertificadoVerso({ cert, previa }, ref) {
  return (
    <div ref={ref} className="cert cert-verso" style={{ width: LARGURA, height: ALTURA }}>
      <Faixa />
      <div className="cert-moldura"><Cantos /></div>
      {previa && <div className="cert-previa" aria-hidden="true">PRÉVIA</div>}

      <div className="cert-verso-conteudo">
        <div className="cert-verso-cab">
          <span className="cert-sobretitulo">{EVENTO.nome} — {EVENTO.subtitulo}</span>
          <div className="cert-verso-titulo">Conteúdo Programático</div>
          <span className="cert-verso-meta">
            {EVENTO.data} · {EVENTO.local} · {EVENTO.endereco}
          </span>
        </div>

        <table className="cert-prog">
          <tbody>
            {PROGRAMACAO.map((p) => (
              <tr key={p.horario} className={p.intervalo ? 'cert-prog-intervalo' : ''}>
                <td className="cert-prog-hora">{p.horario}</td>
                <td>
                  <span className="cert-prog-ativ">{p.atividade}</span>
                  {p.responsavel && <span className="cert-prog-resp">{p.responsavel}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="cert-verso-resumo">
          <div><span>Participante</span><strong>{cert.nome}</strong></div>
          <div><span>Carga horária total</span><strong>{EVENTO.cargaHoraria} horas</strong></div>
          <div><span>Modalidade</span><strong>Presencial</strong></div>
          <div><span>Realização</span><strong>{EVENTO.grupo}</strong></div>
        </div>
      </div>

      <div className="cert-rodape">
        <Verificacao codigo={cert.codigo} compacto />
        <span className="cert-rodape-nota">
          Carga horária computada das 8h às 17h, excluído o intervalo de almoço.
          {cert.codigo && <> Emitido em {dataPorExtenso(cert.emitidoEm)}.</>}
        </span>
      </div>
    </div>
  )
})

/** Mostra um certificado reduzido para caber na tela, mantendo o tamanho real para exportar. */
export function Escala({ largura, children }) {
  const fator = Math.min(1, largura / LARGURA)
  return (
    <div className="cert-escala" style={{ width: LARGURA * fator, height: ALTURA * fator }}>
      <div style={{ transform: `scale(${fator})`, transformOrigin: 'top left', width: LARGURA, height: ALTURA }}>{children}</div>
    </div>
  )
}
