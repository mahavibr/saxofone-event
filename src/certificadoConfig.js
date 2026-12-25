// Conteúdo do certificado. Edite aqui nomes, títulos e textos.
//
// Assinaturas: para incluir a assinatura manuscrita de alguém, salve um PNG com
// fundo transparente em public/assinaturas/ (com autorização da pessoa) e
// informe o caminho em `imagem`, ex.: '/assinaturas/jose.png'.

// Tamanho da arte: A4 paisagem a 96 dpi
export const LARGURA = 1123
export const ALTURA = 794

export const SITE_URL = 'https://saxofone-event.vercel.app'
export const URL_VALIDACAO = `${SITE_URL}/certificado/validar`

export const EVENTO = {
  grupo: 'Grupo Sax Erudito Sacro',
  nome: '1º Encontro do Grupo Sax Erudito Sacro',
  subtitulo: 'Comemoração de 10 Anos',
  data: '21 de novembro de 2026',
  dataCurta: '21/11/2026',
  horario: 'das 8h às 17h',
  local: "UniSant'Anna – Centro Universitário Sant'Anna",
  endereco: 'Rua Voluntários da Pátria, 257 – Santana, São Paulo/SP',
  cidade: 'São Paulo',
  cargaHoraria: 8,
  cargaHorariaExtenso: 'oito',
  modalidade: 'presencial',
}

export const ASSINATURAS = [
  {
    nome: 'Prof. Dr. José de Carvalho',
    titulo: 'Doutor em Música (UNIRIO)',
    funcao: 'Organização do Evento',
    imagem: null,
  },
  {
    nome: 'Prof. Me. Giancarlo Medeiros',
    titulo: 'Mestre em Música (UFRJ)',
    funcao: 'Coordenação do Evento',
    imagem: null,
  },
]

export const PROGRAMACAO = [
  { horario: '08:00 – 08:45', atividade: 'Credenciamento e café de boas-vindas' },
  { horario: '08:45 – 09:00', atividade: 'Cerimônia de abertura — Uma Década' },
  { horario: '09:00 – 10:00', atividade: 'Palestra: O Saxofone que Venceu o Tempo', responsavel: 'Prof. Me. Giancarlo Medeiros (UFRJ / Conservatório de Tatuí)' },
  { horario: '10:00 – 11:00', atividade: 'Palestra: Como ser uma Referência Sonora — técnicas de respiração', responsavel: 'Prof. Me. Amarildo Nascimento (USP / OSUSP)' },
  { horario: '11:00 – 11:30', atividade: 'Palestra: Seu Saxofone trabalha a seu favor? — manutenção e regulagem', responsavel: 'Luthier Caio Henrique' },
  { horario: '11:30 – 12:30', atividade: 'Fisioterapia para Músicos — saúde e prevenção de lesões', responsavel: 'Deise Barroso Minhoto (T.O., FMUSP) e Filipe Tavares de Lima (Fisioterapeuta)' },
  { horario: '12:30 – 13:30', atividade: 'Intervalo para almoço', intervalo: true },
  { horario: '13:30 – 14:20', atividade: 'Concerto especial', responsavel: 'Quarteto de Saxofones Cia.Sax' },
  { horario: '14:20 – 14:45', atividade: 'Exposição de instrumentos e acessórios' },
  { horario: '14:45 – 16:45', atividade: 'Prática de conjunto: A Arte de Tocar Junto — afinação coletiva, equilíbrio sonoro e escuta ativa', responsavel: 'Prof. Dr. José de Carvalho e Prof. Me. Giancarlo Medeiros' },
  { horario: '16:45 – 17:00', atividade: 'Encerramento e reconhecimentos' },
]

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function dataPorExtenso(iso) {
  const d = new Date(iso)
  const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'numeric', year: 'numeric' })
    .formatToParts(d)
    .reduce((acc, x) => ({ ...acc, [x.type]: x.value }), {})
  return `${Number(p.day)} de ${MESES[Number(p.month) - 1]} de ${p.year}`
}

export function linkValidacao(codigo) {
  return `${URL_VALIDACAO}?codigo=${encodeURIComponent(codigo)}`
}
