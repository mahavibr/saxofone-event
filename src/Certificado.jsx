import { useEffect, useRef, useState } from 'react'
import './App.css'
import { Header } from './App.jsx'
import { CertificadoFrente, CertificadoVerso, Escala } from './CertificadoArte.jsx'
import { EVENTO, dataPorExtenso } from './certificadoConfig.js'
import { baixarPdf, baixarPng } from './certificadoExport.js'
import {
  chaveTelefone, cpfValido, emailValido, formatarCpf, formatarTelefone, mascararCpf,
  normalizarCodigo, soDigitos, validarNomeImpresso,
} from './certificadoRegras.js'
import { useLargura } from './useLargura.js'

const CHAVE_LOCAL = 'sax-certificados'
const ROTULOS = { email: 'e-mail', whatsapp: 'WhatsApp', nome: 'nome' }

const lista = (itens) => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`)

function lerSalvos() {
  try { return JSON.parse(localStorage.getItem(CHAVE_LOCAL)) || [] } catch { return [] }
}
function salvar(cert) {
  try {
    const outros = lerSalvos().filter((c) => c.codigo !== cert.codigo)
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify([cert, ...outros].slice(0, 10)))
  } catch { /* sem armazenamento local */ }
}

async function api(corpo) {
  const r = await fetch('/api/certificado', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j.erro || 'Não foi possível concluir. Tente novamente.'), { status: r.status, dados: j })
  return j
}

function Contato() {
  return (
    <p className="cert-contato">
      Fale com a organização pelo WhatsApp:{' '}
      <a href="https://wa.me/5515997174741" target="_blank" rel="noopener noreferrer">(15) 99717-4741</a> (Giancarlo) ou{' '}
      <a href="https://wa.me/5511941743352" target="_blank" rel="noopener noreferrer">(11) 94174-3352</a> (José de Carvalho).
    </p>
  )
}

const AVISOS = {
  nao_encontrado: {
    titulo: 'Não encontramos sua inscrição',
    texto: 'Nenhum dos dados informados confere com a lista de participantes. Confira se usou o mesmo e-mail, WhatsApp e nome da inscrição no Sympla.',
  },
  ausente: {
    titulo: 'Presença não registrada',
    texto: 'Encontramos sua inscrição, mas não há registro de presença no evento. Se você esteve lá, a organização pode corrigir.',
  },
  ambiguo: {
    titulo: 'Dados de inscrições diferentes',
    texto: 'Os dados informados correspondem a mais de uma inscrição. Confira se digitou seus próprios dados em todos os campos.',
  },
  ja_emitido: {
    titulo: 'Certificado já emitido',
    texto: 'Por segurança, cada inscrição gera um único certificado. Se você perdeu o arquivo ou precisa corrigir algum dado, a organização pode liberar uma nova emissão.',
  },
}

function Aviso({ aviso }) {
  const a = AVISOS[aviso.status]
  return (
    <div className="cert-aviso" role="alert">
      <strong>{a.titulo}</strong>
      <p>
        {a.texto}
        {aviso.emitidoEm && <> Emitido em {new Date(aviso.emitidoEm).toLocaleDateString('pt-BR')}.</>}
      </p>
      <Contato />
    </div>
  )
}

function Previa({ cert, previa, refFrente, refVerso }) {
  const caixa = useRef(null)
  const largura = useLargura(caixa)
  return (
    <div className="cert-previas" ref={caixa}>
      <span className="cert-previa-rotulo">Frente</span>
      <Escala largura={largura}><CertificadoFrente ref={refFrente} cert={cert} previa={previa} /></Escala>
      <span className="cert-previa-rotulo">Verso</span>
      <Escala largura={largura}><CertificadoVerso ref={refVerso} cert={cert} previa={previa} /></Escala>
    </div>
  )
}

function Downloads({ cert, refFrente, refVerso }) {
  const [gerando, setGerando] = useState('')
  const [erro, setErro] = useState('')
  const rodar = async (tipo, fn) => {
    setGerando(tipo)
    setErro('')
    try { await fn() } catch (e) {
      console.error(e)
      setErro('Não foi possível gerar o arquivo. Tente de novo ou use outro navegador.')
    } finally { setGerando('') }
  }
  return (
    <div className="cert-downloads">
      <button className="btn" disabled={!!gerando} onClick={() => rodar('pdf', () => baixarPdf(refFrente.current, refVerso.current, cert))}>
        {gerando === 'pdf' ? 'Gerando PDF…' : 'Baixar PDF'}
      </button>
      <button className="btn btn-outline" disabled={!!gerando} onClick={() => rodar('png', () => baixarPng(refFrente.current, cert))}>
        {gerando === 'png' ? 'Gerando imagem…' : 'Baixar imagem (PNG)'}
      </button>
      <button className="adm-link" disabled={!!gerando} onClick={() => rodar('verso', () => baixarPng(refVerso.current, cert, ' (verso)'))}>
        {gerando === 'verso' ? 'gerando…' : 'baixar o verso em PNG'}
      </button>
      {erro && <p className="form-erro" role="alert">{erro}</p>}
    </div>
  )
}

export default function Certificado() {
  const [etapa, setEtapa] = useState('dados')
  const [form, setForm] = useState({ nome: '', whatsapp: '', email: '' })
  const [aviso, setAviso] = useState(null)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [verif, setVerif] = useState(null)
  const [nomeImpresso, setNomeImpresso] = useState('')
  const [cpf, setCpf] = useState('')
  const [aceite, setAceite] = useState(false)
  const [cert, setCert] = useState(null)
  const [salvos, setSalvos] = useState(lerSalvos)
  const refFrente = useRef(null)
  const refVerso = useRef(null)

  const topo = () => window.scrollTo({ top: 0, behavior: 'smooth' })
  const campo = (k) => (e) => setForm((f) => ({ ...f, [k]: k === 'whatsapp' ? formatarTelefone(e.target.value) : e.target.value }))

  const formOk = form.nome.trim().split(/\s+/).length >= 2 && chaveTelefone(form.whatsapp) && emailValido(form.email)

  const verificar = async (e) => {
    e.preventDefault()
    setErro('')
    setAviso(null)
    if (!formOk) return setErro('Preencha nome completo, WhatsApp com DDD e e-mail válidos.')
    setEnviando(true)
    try {
      const r = await api({ acao: 'verificar', ...form })
      if (r.status === 'confirmado') {
        setVerif(r)
        setNomeImpresso(r.nomeCadastrado)
        setAceite(false)
        setEtapa('confirmar')
        topo()
      } else {
        setAviso(r)
      }
    } catch (e2) { setErro(e2.message) } finally { setEnviando(false) }
  }

  const validacaoNome = verif ? validarNomeImpresso(nomeImpresso, verif.nomeCadastrado) : { ok: false }
  const cpfDig = soDigitos(cpf)
  const cpfOk = !cpfDig || cpfValido(cpfDig)

  const emitir = async () => {
    setErro('')
    if (!validacaoNome.ok) return setErro(validacaoNome.erro)
    if (!cpfOk) return setErro('CPF inválido. Confira os números ou deixe em branco.')
    setEnviando(true)
    try {
      const r = await api({ acao: 'emitir', token: verif.token, nome: validacaoNome.nome, cpf: cpfDig })
      salvar(r.certificado)
      setSalvos(lerSalvos())
      setCert(r.certificado)
      setEtapa('pronto')
      topo()
    } catch (e) {
      if (e.dados?.expirado) {
        setEtapa('dados')
        setVerif(null)
      }
      setErro(e.message)
    } finally { setEnviando(false) }
  }

  const abrirSalvo = (c) => { setCert(c); setEtapa('pronto'); topo() }
  const recomecar = () => {
    setForm({ nome: '', whatsapp: '', email: '' })
    setVerif(null); setCert(null); setCpf(''); setAviso(null); setErro(''); setEtapa('dados'); topo()
  }

  const certPrevia = { nome: validacaoNome.ok ? validacaoNome.nome : nomeImpresso || ' ', cpf: cpfDig && cpfOk ? mascararCpf(cpfDig) : '' }

  return (
    <>
      <Header />
      <section className="partituras-page cert-page">
        <div className="container">
          <h1>Certificado de Participação</h1>
          <p className="partituras-subtitle">{EVENTO.nome} — {EVENTO.subtitulo} · {EVENTO.dataCurta} · {EVENTO.cargaHoraria} horas</p>

          <ol className="cert-passos" aria-label="Etapas">
            {['Seus dados', 'Confirmação', 'Download'].map((t, i) => {
              const atual = ['dados', 'confirmar', 'pronto'].indexOf(etapa)
              return <li key={t} className={i === atual ? 'atual' : i < atual ? 'feita' : ''}><span>{i < atual ? '✓' : i + 1}</span>{t}</li>
            })}
          </ol>

          {etapa === 'dados' && (
            <>
              {salvos.length > 0 && (
                <div className="form-card cert-salvos">
                  <h2>Emitidos neste aparelho</h2>
                  {salvos.map((c) => (
                    <div key={c.codigo} className="cert-salvo">
                      <span><b>{c.nome}</b> · {c.codigo}</span>
                      <button className="gallery-btn" onClick={() => abrirSalvo(c)}>Abrir e baixar</button>
                    </div>
                  ))}
                </div>
              )}
              <form className="form-card cert-form" onSubmit={verificar} noValidate>
                <h2>Confirme sua participação</h2>
                <p className="form-desc">
                  Informe os mesmos dados que você usou na inscrição. Conferimos na lista de presença do evento: basta que
                  um deles confira para liberar o certificado, que sai sempre no nome da inscrição.
                </p>
                <label className="cert-campo">
                  <span>Nome completo</span>
                  <input value={form.nome} onChange={campo('nome')} autoComplete="name" maxLength={120} placeholder="Como na inscrição" />
                </label>
                <label className="cert-campo">
                  <span>WhatsApp (com DDD)</span>
                  <input value={form.whatsapp} onChange={campo('whatsapp')} autoComplete="tel-national" inputMode="tel" placeholder="(11) 91234-5678" />
                </label>
                <label className="cert-campo">
                  <span>E-mail</span>
                  <input value={form.email} onChange={campo('email')} autoComplete="email" inputMode="email" type="email" placeholder="voce@email.com" />
                </label>
                {aviso && <Aviso aviso={aviso} />}
                {erro && <p className="form-erro" role="alert">{erro}</p>}
                <div className="form-acoes">
                  <button className="btn" type="submit" disabled={enviando || !formOk}>{enviando ? 'Conferindo…' : 'Confirmar dados'}</button>
                </div>
              </form>
              <p className="cert-rodape-pagina">
                Recebeu um certificado e quer conferir se é autêntico? <a href="/certificado/validar">Validar certificado</a>
              </p>
            </>
          )}

          {etapa === 'confirmar' && verif && (
            <>
              <div className="form-card">
                <div className="cert-ok">
                  <span aria-hidden="true">✓</span>
                  <div>
                    <strong>Participação confirmada</strong>
                    <p>Conferimos: {lista(verif.conferidos.map((c) => ROTULOS[c]))}.</p>
                  </div>
                </div>

                <label className="cert-campo">
                  <span>Nome que vai no certificado</span>
                  <input value={nomeImpresso} onChange={(e) => setNomeImpresso(e.target.value)} maxLength={120} />
                  <small>Você pode corrigir acentos e maiúsculas ou completar sobrenomes. Não é possível trocar o nome da inscrição.</small>
                </label>
                {!validacaoNome.ok && nomeImpresso.trim() && <p className="form-erro">{validacaoNome.erro}</p>}

                <label className="cert-campo">
                  <span>CPF <em>(opcional, recomendado)</em></span>
                  <input value={cpf} onChange={(e) => setCpf(formatarCpf(e.target.value))} inputMode="numeric" placeholder="000.000.000-00" />
                  <small>Muitas faculdades pedem o CPF no certificado para aceitar horas complementares. Ele sai parcialmente oculto (***.456.789-**).</small>
                </label>
                {!cpfOk && cpfDig.length === 11 && <p className="form-erro">CPF inválido.</p>}

                <label className="adm-check cert-aceite">
                  <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
                  <span>
                    Confirmo que sou a pessoa inscrita, que estive presente no evento e que os dados acima estão corretos.
                    Sei que o certificado é emitido <b>uma única vez</b>.
                  </span>
                </label>
                {erro && <p className="form-erro" role="alert">{erro}</p>}
                <div className="form-acoes">
                  <button className="btn btn-outline" onClick={recomecar} disabled={enviando}>Voltar</button>
                  <button className="btn" onClick={emitir} disabled={enviando || !aceite || !validacaoNome.ok || !cpfOk}>
                    {enviando ? 'Emitindo…' : 'Gerar certificado'}
                  </button>
                </div>
              </div>
              <h2 className="cert-previa-titulo">Prévia</h2>
              <Previa cert={certPrevia} previa refFrente={refFrente} refVerso={refVerso} />
            </>
          )}

          {etapa === 'pronto' && cert && (
            <>
              <div className="form-card cert-pronto">
                <div className="cert-ok">
                  <span aria-hidden="true">✓</span>
                  <div>
                    <strong>Certificado emitido</strong>
                    <p>Código de verificação <b className="cert-codigo">{cert.codigo}</b> · emitido em {dataPorExtenso(cert.emitidoEm)}</p>
                  </div>
                </div>
                <p className="cert-guarde">
                  Guarde os arquivos: por segurança, o certificado não pode ser gerado de novo. Uma cópia fica salva neste aparelho.
                </p>
                <Downloads cert={cert} refFrente={refFrente} refVerso={refVerso} />
              </div>
              <Previa cert={cert} refFrente={refFrente} refVerso={refVerso} />
              <div className="form-acoes cert-acoes-fim">
                <a className="gallery-btn" href={`/certificado/validar?codigo=${cert.codigo}`}>Ver página de validação</a>
                <button className="gallery-btn" onClick={recomecar}>Emitir para outra pessoa</button>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}

export function ValidarCertificado() {
  const inicial = new URLSearchParams(window.location.search).get('codigo') || ''
  const [codigo, setCodigo] = useState(inicial)
  const inicialOk = !!normalizarCodigo(inicial)
  const [res, setRes] = useState(null)
  const [erro, setErro] = useState(inicial && !inicialOk ? 'Código inválido. O formato é SAX-XXXX-XXXX.' : '')
  const [carregando, setCarregando] = useState(inicialOk)

  const consultar = async (c) => {
    setErro('')
    setRes(null)
    if (!normalizarCodigo(c)) return setErro('Código inválido. O formato é SAX-XXXX-XXXX.')
    setCarregando(true)
    try { setRes(await api({ acao: 'validar', codigo: c })) } catch (e) { setErro(e.message) } finally { setCarregando(false) }
  }

  // Link do QR code: já chega com o código e consulta direto.
  useEffect(() => {
    if (!inicialOk) return
    api({ acao: 'validar', codigo: inicial })
      .then(setRes, (e) => setErro(e.message))
      .finally(() => setCarregando(false))
  }, [inicial, inicialOk])

  const c = res?.certificado
  return (
    <>
      <Header />
      <section className="partituras-page cert-page">
        <div className="container">
          <h1>Validar Certificado</h1>
          <p className="partituras-subtitle">Confira a autenticidade de um certificado do {EVENTO.grupo}</p>
          <form className="form-card cert-form" onSubmit={(e) => { e.preventDefault(); consultar(codigo) }}>
            <label className="cert-campo">
              <span>Código de verificação</span>
              <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="SAX-XXXX-XXXX" autoCapitalize="characters" spellCheck={false} />
            </label>
            {erro && <p className="form-erro" role="alert">{erro}</p>}
            <div className="form-acoes">
              <button className="btn" type="submit" disabled={carregando || !codigo.trim()}>{carregando ? 'Consultando…' : 'Validar'}</button>
            </div>
          </form>

          {res?.status === 'valido' && (
            <div className="form-card cert-resultado cert-resultado-ok">
              <div className="cert-ok"><span aria-hidden="true">✓</span><div><strong>Certificado autêntico</strong><p>Emitido pelo {EVENTO.grupo}.</p></div></div>
              <dl>
                <dt>Participante</dt><dd>{c.nome}</dd>
                {c.cpf && <><dt>CPF</dt><dd>{c.cpf}</dd></>}
                <dt>Evento</dt><dd>{EVENTO.nome} — {EVENTO.subtitulo}</dd>
                <dt>Data e local</dt><dd>{EVENTO.data} · {EVENTO.local}, {EVENTO.cidade}/SP</dd>
                <dt>Carga horária</dt><dd>{EVENTO.cargaHoraria} horas (presencial)</dd>
                <dt>Código</dt><dd className="cert-codigo">{c.codigo}</dd>
                <dt>Emitido em</dt><dd>{dataPorExtenso(c.emitidoEm)}</dd>
              </dl>
            </div>
          )}
          {res?.status === 'revogado' && (
            <div className="form-card cert-resultado cert-resultado-erro" role="alert">
              <strong>Certificado cancelado</strong>
              <p>O certificado {c.codigo} ({c.nome}) foi cancelado em {new Date(c.revogadoEm).toLocaleDateString('pt-BR')} e não tem mais validade. Peça ao participante a versão atual.</p>
            </div>
          )}
          {res?.status === 'inexistente' && (
            <div className="form-card cert-resultado cert-resultado-erro" role="alert">
              <strong>Certificado não encontrado</strong>
              <p>Nenhum certificado foi emitido com o código {res.codigo}. Confira as letras e números.</p>
            </div>
          )}
          <p className="cert-rodape-pagina"><a href="/certificado">Emitir meu certificado</a></p>
        </div>
      </section>
    </>
  )
}
