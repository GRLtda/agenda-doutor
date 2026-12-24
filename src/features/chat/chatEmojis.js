// Emojis do chat por categoria, com palavras de busca em português. Documentação: docs/chat-whatsapp.md
// Formato: "emoji palavras" separados por "|" (compacto; vira objeto ao carregar).
const RAW = [
  ['faces', 'Carinhas', '😀 sorriso feliz|😃 sorriso feliz alegre|😄 sorriso olhos|😁 sorriso dentes|😆 rindo|😅 suor alivio|😂 rindo chorando kkk|🤣 rolando rindo kkk|🙂 sorriso leve|🙃 ponta cabeca|😉 piscadinha|😊 sorriso corado feliz|😇 anjo santo|🥰 apaixonado coracoes amor|😍 apaixonado olhos amor|🤩 estrela uau|😘 beijo|😗 beijo|😚 beijo|😙 beijo|🥲 emocionado lagrima|😋 delicia gostoso|😛 lingua|😜 lingua piscando brincadeira|🤪 maluco|😝 lingua|🤑 dinheiro|🤗 abraco|🤭 ops risadinha|🤫 silencio segredo|🤔 pensando duvida|🤐 boca fechada|🤨 desconfiado|😐 neutro|😑 sem expressao|😶 sem palavras|😏 malicioso|😒 chateado|🙄 revirando olhos|😬 nervoso|😌 aliviado calmo|😔 triste|😪 sono|😴 dormindo sono|😷 mascara doente|🤒 febre doente|🤕 machucado curativo|🤢 enjoo|🤧 espirro gripe|🥵 calor|🥶 frio|😵 tonto|🤯 mente explodindo|🥳 festa parabens|😎 oculos legal|🤓 estudioso|😕 confuso|😟 preocupado|🙁 triste|😮 surpreso|😲 espantado|😳 envergonhado|🥺 por favor pidao|😧 aflito|😨 medo|😰 ansioso|😢 chorando triste|😭 chorando muito|😱 susto grito|😖 dor|😞 decepcionado|😓 suor cansado|😩 cansado|🥱 bocejo sono|😤 bufando|😡 bravo raiva|😠 bravo|🤬 palavrao raiva|💀 caveira|🤡 palhaco|👻 fantasma|🤖 robo'],
  ['hands', 'Gestos e pessoas', '👍 joia ok legal sim positivo|👎 nao negativo|👌 ok perfeito|🙏 obrigado por favor oracao|👏 palmas parabens|🙌 comemorar|🤝 acordo combinado|👋 oi tchau aceno|🤚 mao|✋ mao pare|🖐️ mao|✌️ paz vitoria|🤞 dedos cruzados sorte|🤟 amor|🤘 rock|🤙 me liga|👈 esquerda|👉 direita|👆 cima|👇 baixo|☝️ atencao um|✊ punho|👊 soco|💪 forca forte|✍️ escrever assinar|🤳 selfie|💅 unha esmalte beleza|👀 olhos vendo|👁️ olho|👄 boca labios|🦷 dente dentista|👃 nariz|👂 orelha|🧠 cerebro|🫶 coracao maos amor|👶 bebe|🧒 crianca|👩 mulher|👨 homem|👵 avo idosa|👴 avo idoso|👩‍⚕️ medica doutora|👨‍⚕️ medico doutor|🧑‍⚕️ profissional saude|💆‍♀️ massagem relaxar|💇‍♀️ cabelo corte|🙋‍♀️ eu levantando mao|🙋‍♂️ eu levantando mao|🤷‍♀️ nao sei|🤷‍♂️ nao sei|🙇‍♀️ desculpa|💁‍♀️ informacao|🏃‍♀️ correndo atrasada|🧘‍♀️ yoga calma|👨‍👩‍👧 familia|🤰 gravida gestante'],
  ['hearts', 'Corações e símbolos', '❤️ coracao vermelho amor|🧡 coracao laranja|💛 coracao amarelo|💚 coracao verde|💙 coracao azul|💜 coracao roxo|🩷 coracao rosa|🤍 coracao branco|🖤 coracao preto|🤎 coracao marrom|💖 coracao brilhando|💗 coracao crescendo|💓 coracao batendo|💞 coracoes|💕 coracoes|💘 cupido flecha|💝 coracao presente|💔 coracao partido|✨ brilho|⭐ estrela|🌟 estrela brilhando|💫 tontura brilho|⚡ raio rapido|🔥 fogo|💯 cem perfeito|✅ certo confirmado feito|☑️ marcado|✔️ certo|❌ errado cancelar nao|❎ nao|⚠️ atencao cuidado aviso|❗ importante exclamacao|❓ pergunta duvida|‼️ urgente|🚫 proibido|⛔ pare|🔴 vermelho|🟠 laranja|🟡 amarelo|🟢 verde|🔵 azul|🟣 roxo|➡️ direita seta|⬅️ esquerda seta|⬆️ cima seta|⬇️ baixo seta|🔄 atualizar trocar|🆗 ok|🆕 novo|🔝 topo|1️⃣ um|2️⃣ dois|3️⃣ tres|4️⃣ quatro|5️⃣ cinco'],
  ['clinic', 'Clínica e agenda', '🩺 estetoscopio consulta medico|💉 injecao vacina botox|💊 remedio comprimido|🩹 curativo|🩸 sangue exame|🌡️ termometro febre|🔬 microscopio exame laboratorio|🧪 tubo exame|🧬 dna|🩻 raio x|🏥 hospital clinica|🚑 ambulancia emergencia|♿ acessibilidade|🧴 creme protetor hidratante|🧼 sabonete limpeza|🪥 escova dente|🪞 espelho|💄 batom maquiagem|📅 agenda data calendario|📆 calendario data|🗓️ agenda|⏰ horario despertador|⏳ aguardando espera|⌛ tempo|🕐 hora relogio|📍 local endereco|🗺️ mapa|📞 telefone ligar|📱 celular|☎️ telefone|✉️ carta email|📧 email|💬 mensagem conversa|🔔 lembrete aviso|📝 anotacao receita|📋 ficha prancheta|📄 documento|📎 anexo clipe|📁 pasta|🖊️ caneta assinar|🔗 link|🔍 buscar|🔒 seguro|💳 cartao pagamento|💰 dinheiro valor|💵 dinheiro|🧾 recibo nota|📈 crescendo|💻 computador|📷 foto camera|📸 foto|🎥 video|🚗 carro estacionamento|🅿️ estacionamento|🚪 porta sala'],
  ['party', 'Festa, natureza e comida', '🎉 festa parabens|🎊 festa confete|🎂 bolo aniversario|🍰 bolo|🎁 presente|🎈 balao|🥂 brinde|🍾 champanhe|🏆 trofeu|🥇 primeiro medalha|🎄 natal|🎅 papai noel natal|🎆 ano novo fogos|🐣 pascoa|🌸 flor|🌷 tulipa flor|🌹 rosa flor|🌻 girassol flor|🌺 flor|💐 buque flores|🍀 sorte trevo|🌿 planta natural|🌱 broto|🌳 arvore|☀️ sol bom dia|🌤️ sol nuvem|🌧️ chuva|🌈 arco iris|🌙 lua boa noite|❄️ neve frio|🌊 mar onda|🐶 cachorro|🐱 gato|🦋 borboleta|🐝 abelha|☕ cafe|🍵 cha|💧 agua gota|🥤 suco refrigerante|🍎 maca fruta|🍓 morango|🍌 banana|🥑 abacate|🥗 salada dieta|🍕 pizza|🍔 hamburguer|🍫 chocolate|🍦 sorvete|🍷 vinho|🍺 cerveja|⚽ futebol|🏋️ academia treino|🎵 musica|✈️ viagem aviao|🏖️ praia ferias|🏠 casa'],
]

export const EMOJI_CATEGORIES = RAW.map(([id, label, raw]) => ({
  id,
  label,
  items: raw.split('|').map(entry => {
    const at = entry.indexOf(' ')
    return { char: entry.slice(0, at), words: entry.slice(at + 1) }
  }),
}))

const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Busca por começo de palavra, sem acento. Todas as palavras digitadas precisam bater. */
export function searchEmojis(term, limit = 80) {
  const terms = plain(term).split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  const found = new Map()
  for (const category of EMOJI_CATEGORIES) {
    for (const item of category.items) {
      const words = item.words.split(' ')
      if (terms.every(t => words.some(w => w.startsWith(t)))) found.set(item.char, item)
    }
  }
  return [...found.values()].slice(0, limit)
}

const RECENT_KEY = 'chat:emojis'
const RECENT_MAX = 18
const STARTERS = ['😊', '🙏', '👍', '❤️', '😍', '👏', '🎉', '✅']

/** Usados por último neste navegador; antes do primeiro uso, os mais comuns em clínica. */
export function recentEmojis() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    if (Array.isArray(saved) && saved.length) return saved.filter(e => typeof e === 'string').slice(0, RECENT_MAX)
  } catch { /* sem localStorage: usa os iniciais */ }
  return STARTERS
}
export function rememberEmoji(char) {
  const next = [char, ...recentEmojis().filter(e => e !== char)].slice(0, RECENT_MAX)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* segue sem guardar */ }
  return next
}
