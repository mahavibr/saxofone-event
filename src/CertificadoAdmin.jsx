import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { Header } from './App.jsx'
import { CertificadoFrente, CertificadoVerso } from './CertificadoArte.jsx'
import { baixarPdf, baixarPng } from './certificadoExport.js'
import { cpfValido, formatarCpf, formatarNome, formatarTelefone, mascararCpf, normalizar, soDigitos } from './certificadoRegras.js'

const CHAVE_SENHA = 'sax-admin-senha' // mesma do painel de satisfação
const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')

const RESULTADOS = {
  confirmado: ['Confirmado', 'ok'],
  emitido: ['Emitiu', 'ok'],
  emitido_nome_ajustado: ['Emitiu (nome ajustado)', 'atencao'],
  emitido_admin: ['Emitido pelo admin', 'info'],
  liberado: ['Liberado p/ nova emissão', 'info'],
  ja_emitido: ['Bloqueado: já emitido', 'atencao'],
  nao_encontrado: ['Não encontrado', 'erro'],
  ausente: ['Sem presença', 'erro'],
  ambiguo: ['Dados conflitantes', 'erro'],
}
const ROTULO_CAMPO = { email: 'e-mail', whatsapp: 'WhatsApp', nome: 'nome' }

function lerSenha() {
  try { return sessionStorage.getItem(CHAVE_SENHA) || '' } catch { return '' }
}

function Selo({ resultado }) {
  const [txt, tipo] = RESULTADOS[resultado] || [resultado, 'info']
  return <span className={`cadm-selo cadm-${tipo}`}>{txt}</span>
}

function Modal({ titulo, children, onFechar }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  return (
    <div className="cadm-modal" role="dialog" aria-modal="true" aria-label={titulo} onClick={onFechar}>
      <div className="cadm-modal-caixa" onClick={(e) => e.stopPropagation()}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  )
}

/** Renderiza o certificado fora da tela, gera o arquivo e se desmonta. */
function Exportador({ pedido, onFim }) {
  const frente = useRef(null)
  const verso = useRef(null)
  useEffect(() => {
    let vivo = true
    const { cert, tipo } = pedido
    const fn = tipo === 'pdf' ? () => baixarPdf(frente.current, verso.current, cert) : () => baixarPng(frente.current, cert)
    fn().catch((e) => { console.error(e); alert('Falha ao gerar o arquivo.') }).finally(() => vivo && onFim())
    return () => { vivo = false }
  }, [pedido, onFim])
  return (
    <div className="cadm-fora" aria-hidden="true">
      <CertificadoFrente ref={frente} cert={pedido.cert} />
      <CertificadoVerso ref={verso} cert={pedido.cert} />
    </div>
  )
}

function FormParticipante({ inicial, onSalvar, onCancelar }) {
  const [f, setF] = useState({
    nome: inicial?.nome || '',
    email: inicial?.email || '',
    whatsapp: formatarTelefone(inicial?.whatsapp || ''),
    presente: inicial ? inicial.presente : true,
  })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: k === 'presente' ? e.target.checked : k === 'whatsapp' ? formatarTelefone(e.target.value) : e.target.value }))
  const enviar = async (e) => {
    e.preventDefault()
    setSalvando(true)
    setErro('')
    try { await onSalvar({ id: inicial?.id, ...f }) } catch (e2) { setErro(e2.message) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={enviar} className="cadm-form">
      <label className="cert-campo"><span>Nome completo</span><input value={f.nome} onChange={set('nome')} required autoFocus /></label>
      <label className="cert-campo"><span>E-mail</span><input value={f.email} onChange={set('email')} type="email" /></label>
      <label className="cert-campo"><span>WhatsApp</span><input value={f.whatsapp} onChange={set('whatsapp')} inputMode="tel" /></label>
      <label className="adm-check"><input type="checkbox" checked={f.presente} onChange={set('presente')} /> Esteve presente no evento</label>
      {erro && <p className="form-erro">{erro}</p>}
      <div className="form-acoes">
        <button type="button" className="gallery-btn" onClick={onCancelar}>Cancelar</button>
        <button className="gallery-btn gallery-btn-primary" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  )
}

function FormEmitir({ participante, onEmitir, onCancelar }) {
  const [nome, setNome] = useState(formatarNome(participante.nome))
  const [cpf, setCpf] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const cpfDig = soDigitos(cpf)
  const enviar = async (e) => {
    e.preventDefault()
    if (cpfDig && !cpfValido(cpfDig)) return setErro('CPF inválido.')
    setSalvando(true)
    setErro('')
    try { await onEmitir({ participanteId: participante.id, nome, cpf: cpfDig }) } catch (e2) { setErro(e2.message) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={enviar} className="cadm-form">
      <p className="form-desc">Cadastro: <b>{participante.nome}</b>. Como administrador, você pode ajustar livremente o nome impresso.</p>
      <label className="cert-campo"><span>Nome no certificado</span><input value={nome} onChange={(e) => setNome(e.target.value)} required autoFocus /></label>
      <label className="cert-campo"><span>CPF (opcional)</span><input value={cpf} onChange={(e) => setCpf(formatarCpf(e.target.value))} inputMode="numeric" /></label>
      {erro && <p className="form-erro">{erro}</p>}
      <div className="form-acoes">
        <button type="button" className="gallery-btn" onClick={onCancelar}>Cancelar</button>
        <button className="gallery-btn gallery-btn-primary" disabled={salvando}>{salvando ? 'Emitindo…' : 'Emitir certificado'}</button>
      </div>
    </form>
  )
}

function FormLiberar({ cert, onLiberar, onCancelar }) {
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const enviar = async (e) => {
    e.preventDefault()
    setSalvando(true)
    setErro('')
    try { await onLiberar({ certificadoId: cert.id, motivo }) } catch (e2) { setErro(e2.message) } finally { setSalvando(false) }
  }
  return (
    <form onSubmit={enviar} className="cadm-form">
      <p className="form-desc">
        O certificado <b>{cert.codigo}</b> ({cert.nome_impresso}) será <b>cancelado</b>: a página de validação passará a
        mostrá-lo como inválido, e o participante poderá emitir um novo (com novo código).
        Se a pessoa só perdeu o arquivo, prefira baixar o PDF aqui e enviar a ela.
      </p>
      <label className="cert-campo"><span>Motivo</span><input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: correção do nome" maxLength={300} autoFocus /></label>
      {erro && <p className="form-erro">{erro}</p>}
      <div className="form-acoes">
        <button type="button" className="gallery-btn" onClick={onCancelar}>Cancelar</button>
        <button className="gallery-btn gallery-btn-primary" disabled={salvando}>{salvando ? 'Liberando…' : 'Cancelar e liberar nova emissão'}</button>
      </div>
    </form>
  )
}

const paraArte = (c) => ({ nome: c.nome_impresso, cpf: mascararCpf(c.cpf), codigo: c.codigo, emitidoEm: c.emitido_em })

export default function CertificadoAdmin() {
  const [senha, setSenha] = useState(lerSenha)
  const [entrada, setEntrada] = useState('')
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [aba, setAba] = useState('participantes')
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [modal, setModal] = useState(null)
  const [exportando, setExportando] = useState(null)

  const chamar = useCallback(async (pwd, corpo) => {
    const r = await fetch('/api/certificado-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-password': pwd },
      body: JSON.stringify(corpo),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw Object.assign(new Error(j.erro || 'Erro.'), { status: r.status })
    return j
  }, [])

  const carregar = useCallback(async (pwd) => {
    setCarregando(true)
    setErro('')
    try {
      const j = await chamar(pwd, { acao: 'listar' })
      setDados(j)
      setSenha(pwd)
      try { sessionStorage.setItem(CHAVE_SENHA, pwd) } catch { /* ignora */ }
    } catch (e) {
      if (e.status === 401) {
        setSenha('')
        try { sessionStorage.removeItem(CHAVE_SENHA) } catch { /* ignora */ }
      }
      setErro(e.message)
    } finally {
      setCarregando(false)
    }
  }, [chamar])

  const [iniciou, setIniciou] = useState(false)
  if (!iniciou && senha) {
    setIniciou(true)
    carregar(senha)
  }

  const acao = async (corpo) => {
    await chamar(senha, corpo)
    setModal(null)
    await carregar(senha)
  }
  const fimExport = useCallback(() => setExportando(null), [])

  const v = useMemo(() => {
    if (!dados) return null
    const ativos = new Map(dados.certificados.filter((c) => !c.revogado_em).map((c) => [c.participante_id, c]))
    const historico = new Map()
    for (const c of dados.certificados) historico.set(c.participante_id, (historico.get(c.participante_id) || 0) + 1)
    const porId = new Map(dados.participantes.map((p) => [p.id, p]))
    const presentes = dados.participantes.filter((p) => p.presente)
    const verificacoes = dados.acessos.filter((a) => a.etapa === 'verificar')
    return {
      ativos, historico, porId,
      kpis: {
        presentes: presentes.length,
        emitidos: ativos.size,
        pendentes: presentes.filter((p) => !ativos.has(p.id)).length,
        verificacoes: verificacoes.length,
        falhas: verificacoes.filter((a) => ['nao_encontrado', 'ausente', 'ambiguo'].includes(a.resultado)).length,
        bloqueios: dados.acessos.filter((a) => a.resultado === 'ja_emitido').length,
      },
    }
  }, [dados])

  const participantesFiltrados = useMemo(() => {
    if (!dados) return []
    const q = normalizar(busca)
    const dq = soDigitos(busca)
    return dados.participantes.filter((p) => {
      const c = v.ativos.get(p.id)
      if (filtro === 'presentes' && !p.presente) return false
      if (filtro === 'ausentes' && p.presente) return false
      if (filtro === 'com' && !c) return false
      if (filtro === 'sem' && (c || !p.presente)) return false
      if (!q && !dq) return true
      return normalizar(`${p.nome} ${p.email || ''} ${c?.nome_impresso || ''} ${c?.codigo || ''}`).includes(q) || (dq.length >= 4 && (p.whatsapp || '').includes(dq))
    })
  }, [dados, v, busca, filtro])

  if (!dados) {
    return (
      <>
        <Header />
        <section className="partituras-page">
          <div className="container form-card adm-login">
            <h1>Admin</h1>
            <p className="partituras-subtitle">Certificados</p>
            <form onSubmit={(e) => { e.preventDefault(); carregar(entrada) }}>
              <input type="password" value={entrada} onChange={(e) => setEntrada(e.target.value)} placeholder="Senha" autoComplete="current-password" autoFocus />
              {erro && <p className="form-erro" role="alert">{erro}</p>}
              <button className="btn" type="submit" disabled={carregando || !entrada}>{carregando ? 'Entrando…' : 'Entrar'}</button>
            </form>
          </div>
        </section>
      </>
    )
  }

  const k = v.kpis
  const abas = [
    ['participantes', 'Participantes', dados.participantes.length],
    ['certificados', 'Certificados', dados.certificados.length],
    ['acessos', 'Acessos', dados.acessos.length],
  ]

  return (
    <>
      <Header />
      <section className="partituras-page adm-page cadm-page">
        <div className="container">
          <h1>Certificados</h1>
          <p className="partituras-subtitle">
            Lista de presença, certificados emitidos e registro de acessos · <a href="/certificado" target="_blank">abrir página pública</a> · <a href="/admin">pesquisa de satisfação</a>
          </p>
          {erro && <p className="form-erro" role="alert">{erro}</p>}

          <div className="adm-kpis">
            <div className="adm-kpi"><strong>{k.presentes}</strong><span>Presentes na lista</span></div>
            <div className="adm-kpi"><strong>{k.emitidos}</strong><span>Certificados ativos</span></div>
            <div className="adm-kpi"><strong>{k.pendentes}</strong><span>Presentes sem certificado</span></div>
            <div className="adm-kpi"><strong>{k.verificacoes}</strong><span>Tentativas de acesso</span></div>
            <div className="adm-kpi"><strong>{k.falhas}</strong><span>Não confirmadas</span></div>
            <div className="adm-kpi"><strong>{k.bloqueios}</strong><span>Bloqueios (já emitido)</span></div>
          </div>

          <div className="adm-abas" role="tablist">
            {abas.map(([id, rot, n]) => (
              <button key={id} role="tab" aria-selected={aba === id} className={`adm-aba${aba === id ? ' ativa' : ''}`} onClick={() => setAba(id)}>
                <span>{rot}</span><b>{n}</b>
              </button>
            ))}
          </div>

          {aba === 'participantes' && (
            <div className="form-card">
              <div className="cadm-barra">
                <input className="cadm-busca" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail, WhatsApp ou código" />
                <select value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtro">
                  <option value="todos">Todos</option>
                  <option value="presentes">Presentes</option>
                  <option value="ausentes">Ausentes</option>
                  <option value="com">Com certificado</option>
                  <option value="sem">Presentes sem certificado</option>
                </select>
                <button className="gallery-btn gallery-btn-primary" onClick={() => setModal({ tipo: 'participante' })}>+ Participante</button>
              </div>
              <p className="cadm-contagem">{participantesFiltrados.length} de {dados.participantes.length}</p>
              <div className="adm-tabela-wrap">
                <table className="adm-tabela cadm-tabela">
                  <thead>
                    <tr><th>Participante</th><th>Contato</th><th>Presente</th><th>Certificado</th><th></th></tr>
                  </thead>
                  <tbody>
                    {participantesFiltrados.map((p) => {
                      const c = v.ativos.get(p.id)
                      const ajustado = c && normalizar(c.nome_impresso) !== normalizar(p.nome)
                      const anteriores = (v.historico.get(p.id) || 0) - (c ? 1 : 0)
                      return (
                        <tr key={p.id} className={p.presente ? '' : 'cadm-ausente'}>
                          <td>
                            <b>{formatarNome(p.nome)}</b>
                            <small className="cadm-sub">{p.origem === 'admin' ? 'incluído pelo admin' : p.origem}</small>
                          </td>
                          <td><small>{p.email || '—'}<br />{p.whatsapp ? formatarTelefone(p.whatsapp.replace(/^55(?=\d{10,11}$)/, '')) : '—'}</small></td>
                          <td>
                            <label className="cadm-switch">
                              <input type="checkbox" checked={p.presente} onChange={(e) => acao({ acao: 'presenca', id: p.id, presente: e.target.checked }).catch((x) => setErro(x.message))} />
                              <span>{p.presente ? 'Sim' : 'Não'}</span>
                            </label>
                          </td>
                          <td>
                            {c ? (
                              <>
                                <span className="cert-codigo">{c.codigo}</span>
                                <small className="cadm-sub">{data(c.emitido_em)} · {c.emitido_por === 'admin' ? 'pelo admin' : 'pelo participante'}</small>
                                {ajustado && <small className="cadm-sub cadm-alerta">Impresso como: {c.nome_impresso}</small>}
                              </>
                            ) : <span className="cadm-sub">—</span>}
                            {anteriores > 0 && <small className="cadm-sub">{anteriores} cancelado(s) antes</small>}
                          </td>
                          <td className="cadm-acoes">
                            <button className="adm-link" onClick={() => setModal({ tipo: 'participante', p })}>editar</button>
                            {c ? (
                              <>
                                <button className="adm-link" disabled={!!exportando} onClick={() => setExportando({ cert: paraArte(c), tipo: 'pdf' })}>PDF</button>
                                <button className="adm-link" disabled={!!exportando} onClick={() => setExportando({ cert: paraArte(c), tipo: 'png' })}>PNG</button>
                                <button className="adm-link adm-perigo" onClick={() => setModal({ tipo: 'liberar', c })}>liberar nova emissão</button>
                              </>
                            ) : p.presente && (
                              <button className="adm-link" onClick={() => setModal({ tipo: 'emitir', p })}>emitir</button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {aba === 'certificados' && (
            <div className="form-card">
              <div className="adm-tabela-wrap">
                <table className="adm-tabela cadm-tabela">
                  <thead>
                    <tr><th>Código</th><th>Nome impresso</th><th>Cadastro</th><th>CPF</th><th>Emissão</th><th>Status</th><th></th></tr>
                  </thead>
                  <tbody>
                    {dados.certificados.map((c) => {
                      const p = v.porId.get(c.participante_id)
                      return (
                        <tr key={c.id} className={c.revogado_em ? 'cadm-ausente' : ''}>
                          <td className="cert-codigo">{c.codigo}</td>
                          <td><b>{c.nome_impresso}</b></td>
                          <td><small>{p ? formatarNome(p.nome) : '—'}</small></td>
                          <td><small>{mascararCpf(c.cpf) || '—'}</small></td>
                          <td><small>{data(c.emitido_em)}<br />{c.emitido_por === 'admin' ? 'pelo admin' : 'pelo participante'}</small></td>
                          <td>
                            {c.revogado_em
                              ? <><Selo resultado="liberado" /><small className="cadm-sub">{data(c.revogado_em)} · {c.motivo_revogacao}</small></>
                              : <span className="cadm-selo cadm-ok">Ativo</span>}
                          </td>
                          <td className="cadm-acoes">
                            <button className="adm-link" disabled={!!exportando} onClick={() => setExportando({ cert: paraArte(c), tipo: 'pdf' })}>PDF</button>
                            {!c.revogado_em && <button className="adm-link adm-perigo" onClick={() => setModal({ tipo: 'liberar', c })}>liberar</button>}
                          </td>
                        </tr>
                      )
                    })}
                    {!dados.certificados.length && <tr><td colSpan={7} className="adm-vazio">Nenhum certificado emitido ainda.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {aba === 'acessos' && (
            <div className="form-card">
              <p className="form-desc">Cada tentativa na página do certificado, com os dados digitados e o resultado. Últimos 1000 registros.</p>
              <div className="adm-tabela-wrap">
                <table className="adm-tabela cadm-tabela">
                  <thead>
                    <tr><th>Data</th><th>Resultado</th><th>Dados informados</th><th>Conferiu</th><th>Inscrição vinculada</th><th>IP</th></tr>
                  </thead>
                  <tbody>
                    {dados.acessos.map((a) => {
                      const p = a.participante_id && v.porId.get(a.participante_id)
                      return (
                        <tr key={a.id}>
                          <td><small>{data(a.criado_em)}</small></td>
                          <td><Selo resultado={a.resultado} /></td>
                          <td><small>{a.nome || '—'}{a.etapa === 'verificar' && <><br />{a.email || '—'} · {a.whatsapp ? formatarTelefone(a.whatsapp) : '—'}</>}</small></td>
                          <td><small>{a.conferidos?.length ? a.conferidos.map((x) => ROTULO_CAMPO[x] || x).join(', ') : '—'}</small></td>
                          <td><small>{p ? formatarNome(p.nome) : '—'}</small></td>
                          <td><small>{a.ip || '—'}</small></td>
                        </tr>
                      )
                    })}
                    {!dados.acessos.length && <tr><td colSpan={6} className="adm-vazio">Nenhum acesso registrado ainda.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="form-acoes">
            <button className="btn btn-outline" onClick={() => carregar(senha)} disabled={carregando}>{carregando ? 'Atualizando…' : 'Atualizar'}</button>
            <button className="btn btn-outline" onClick={() => { try { sessionStorage.removeItem(CHAVE_SENHA) } catch { /* ignora */ } setDados(null); setSenha(''); setIniciou(false) }}>Sair</button>
          </div>
        </div>
      </section>

      {modal?.tipo === 'participante' && (
        <Modal titulo={modal.p ? 'Editar participante' : 'Adicionar participante'} onFechar={() => setModal(null)}>
          <FormParticipante inicial={modal.p} onCancelar={() => setModal(null)} onSalvar={(f) => acao({ acao: 'salvar_participante', ...f })} />
        </Modal>
      )}
      {modal?.tipo === 'emitir' && (
        <Modal titulo="Emitir certificado" onFechar={() => setModal(null)}>
          <FormEmitir participante={modal.p} onCancelar={() => setModal(null)} onEmitir={(f) => acao({ acao: 'emitir', ...f })} />
        </Modal>
      )}
      {modal?.tipo === 'liberar' && (
        <Modal titulo="Liberar nova emissão" onFechar={() => setModal(null)}>
          <FormLiberar cert={modal.c} onCancelar={() => setModal(null)} onLiberar={(f) => acao({ acao: 'liberar', ...f })} />
        </Modal>
      )}
      {exportando && <Exportador pedido={exportando} onFim={fimExport} />}
    </>
  )
}
