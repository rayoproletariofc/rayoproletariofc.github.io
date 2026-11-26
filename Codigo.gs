/**
 * RAYO PROLETÁRIO FC — app da agenda do time (Google Apps Script)
 *
 * Como instalar (uma vez só):
 *  1. Abra a planilha "Rayo Proletário FC — Agenda do time" e vá em Extensões > Apps Script.
 *     (Se usar uma planilha nova e vazia, a função configurar cria as abas sozinha.)
 *  2. Cole este arquivo no lugar do "Código.gs".
 *  3. Clique em + > HTML, dê o nome Index e cole o arquivo Index.html.
 *  4. Escolha a função "configurar" no topo e clique em Executar (autorize).
 *  5. Implantar > Nova implantação > tipo "App da Web"
 *     Executar como: Eu · Quem pode acessar: Qualquer pessoa.
 *  6. Copie o link do App da Web e mande para o time.
 *
 * Os dados ficam nas abas da planilha (Time, Agenda, Historia, Social, Info, Pedidos).
 * Você pode editar pelo app (botão "Área do time" + senha) ou direto na planilha.
 */

const ABAS = {
  Time: ['chave', 'valor'],
  Agenda: ['id', 'tipo', 'data', 'horario', 'adversario', 'mando', 'gols_rayo', 'gols_adv', 'titulo', 'local', 'obs'],
  Historia: ['id', 'ano', 'titulo', 'texto'],
  Social: ['id', 'data', 'titulo', 'texto'],
  Info: ['id', 'titulo', 'texto'],
  Pedidos: ['registrado_em', 'data_jogo', 'horario', 'time', 'responsavel', 'telefone', 'local', 'obs'],
  Estatisticas: ['data', 'ano', 'adversario', 'jogador', 'gols', 'assistencias']
};

// nome usado no app -> coluna da planilha
const CAMPOS = {
  Agenda: { id: 'id', type: 'tipo', date: 'data', time: 'horario', opp: 'adversario', mando: 'mando', gp: 'gols_rayo', gc: 'gols_adv', title: 'titulo', place: 'local', notes: 'obs' },
  Historia: { id: 'id', year: 'ano', title: 'titulo', text: 'texto' },
  Social: { id: 'id', date: 'data', title: 'titulo', text: 'texto' },
  Info: { id: 'id', title: 'titulo', text: 'texto' }
};
const TIPO_ABA = { ev: 'Agenda', hist: 'Historia', soc: 'Social', info: 'Info' };
const CHAVES_TIME = { name: 'nome', tag: 'frase', founded: 'fundado_em', campo: 'campo', cores: 'cores', whats: 'whatsapp', insta: 'instagram' };

/* ---------- página ---------- */

// Escudo do Rayo usado como ícone da aba do navegador (arquivo público no Drive)
const FAVICON = 'https://drive.google.com/uc?id=1RErdhZbDO3pbRZv_UAhaaLnf5816k0L6&export=download&format=png';

function doGet(e) {
  // Site no GitHub Pages: pede os dados aqui (…/exec?api=dados) e recebe JSON.
  if (e && e.parameter && e.parameter.api === 'dados') return json_({ ok: dadosCache_() });
  // Sem parâmetro: abre a versão antiga do app, servida pelo próprio Google (continua funcionando).
  const dados = dadosCache_();
  const modelo = HtmlService.createTemplateFromFile('Index');
  modelo.dados = JSON.stringify(dados).replace(/</g, '\\u003c');
  const pagina = modelo.evaluate()
    .setTitle(dados.team.name || 'Rayo Proletário FC')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  try { pagina.setFaviconUrl(FAVICON); } catch (e) { /* sem ícone, o app abre normalmente */ }
  return pagina;
}

/* ---------- API para o site no GitHub Pages ---------- */

/** O site manda {fn: 'nome', args: [...]} como texto; só as funções abaixo podem ser chamadas. */
function doPost(e) {
  let pedido;
  try { pedido = JSON.parse(e.postData.contents); } catch (x) { return json_({ erro: 'Pedido inválido.' }); }
  const permitidas = { getDados: getDados, entrar: entrar, salvarItem: salvarItem, excluirItem: excluirItem, pedidos: pedidos, reservar: reservar };
  const fn = permitidas[pedido && pedido.fn];
  if (!fn) return json_({ erro: 'Ação desconhecida.' });
  try { return json_({ ok: fn.apply(null, Array.isArray(pedido.args) ? pedido.args : []) }); }
  catch (x) { return json_({ erro: String((x && x.message) || x) }); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- funções chamadas pelo app ---------- */

function getDados() {
  return dadosCache_();
}

/* ---------- cache: o app não relê a planilha inteira a cada visita ---------- */

const CACHE_CHAVE = 'dados_app_v1', CACHE_SEG = 3600, CACHE_PEDACO = 40000;

function dadosCache_() {
  const c = CacheService.getScriptCache();
  try {
    const n = Number(c.get(CACHE_CHAVE + '_n'));
    if (n > 0) {
      const chaves = [];
      for (let i = 0; i < n; i++) chaves.push(CACHE_CHAVE + '_' + i);
      const partes = c.getAll(chaves);
      if (chaves.every(function (k) { return partes[k] != null; })) {
        return JSON.parse(chaves.map(function (k) { return partes[k]; }).join(''));
      }
    }
  } catch (e) { /* cache indisponível: lê a planilha */ }
  return guardarCache_(montar_());
}

function guardarCache_(dados) {
  try {
    const txt = JSON.stringify(dados), c = CacheService.getScriptCache(), mapa = {};
    let n = 0;
    for (let i = 0; i < txt.length; i += CACHE_PEDACO) mapa[CACHE_CHAVE + '_' + (n++)] = txt.slice(i, i + CACHE_PEDACO);
    mapa[CACHE_CHAVE + '_n'] = String(n);
    c.putAll(mapa, CACHE_SEG);
  } catch (e) { /* sem cache, segue normal */ }
  return dados;
}

function limparCache() {
  CacheService.getScriptCache().remove(CACHE_CHAVE + '_n');
}

/** Roda sozinho quando alguém edita a planilha à mão: o app passa a mostrar a mudança na hora. */
function onEdit() {
  limparCache();
}

/** Monta os dados de novo e guarda no cache (usado depois de qualquer alteração pelo app). */
function atualizado_() {
  limparCache();
  return guardarCache_(montar_());
}

function entrar(senha) {
  senhaOk_(senha);
  return true;
}

function salvarItem(senha, tipo, obj) {
  senhaOk_(senha);
  obj = obj || {};
  return comTrava_(function () {
    if (tipo === 'team') { salvarTime_(obj); return atualizado_(); }
    const aba = TIPO_ABA[tipo];
    if (!aba) throw new Error('Tipo inválido.');
    const sh = aba_(aba), head = cabecalho_(sh), mapa = CAMPOS[aba], reg = {};
    Object.keys(mapa).forEach(function (k) { if (k !== 'id' && obj[k] !== undefined) reg[mapa[k]] = obj[k]; });
    if (reg.data !== undefined) reg.data = paraBR_(data_(reg.data));
    const atual = obj.id ? ler_(aba).filter(function (r) { return r.id === obj.id; })[0] : null;
    if (atual) gravar_(sh, atual._linha, head, reg);
    else { reg.id = novoId_(); gravar_(sh, sh.getLastRow() + 1, head, reg); }
    return atualizado_();
  });
}

function excluirItem(senha, tipo, id) {
  senhaOk_(senha);
  return comTrava_(function () {
    const aba = TIPO_ABA[tipo];
    if (!aba) throw new Error('Tipo inválido.');
    const r = ler_(aba).filter(function (x) { return x.id === id; })[0];
    if (r) aba_(aba).deleteRow(r._linha);
    return atualizado_();
  });
}

function pedidos(senha) {
  senhaOk_(senha);
  return ler_('Pedidos').slice(-40).reverse().map(function (r) { delete r._linha; return r; });
}

/** Um time de fora marca um jogo numa data livre. Confirma na hora. */
function reservar(d) {
  d = d || {};
  const time = limpo_(d.team, 60), quem = limpo_(d.who, 60), fone = limpo_(d.phone, 30);
  const data = data_(d.date), hora = hora_(d.time), onde = limpo_(d.where, 40), obs = limpo_(d.obs, 300);
  if (!time || !quem || !fone || !data) throw new Error('Preencha nome do time, seu nome, telefone e a data.');
  if (fone.replace(/\D/g, '').length < 10) throw new Error('Confira o telefone: coloque o DDD.');

  return comTrava_(function () {
    const livre = ler_('Agenda').filter(function (e) { return tipo_(e.tipo) === 'livre' && data_(e.data) === data; })[0];
    if (!livre) throw new Error('Essa data acabou de ser marcada por outro time. Escolha outra data livre.');
    const t = lerTime_();
    const mando = onde === 'No nosso campo' ? 'fora' : onde === 'A combinar' ? '' : 'casa';
    const local = mando === 'fora' ? 'Campo do ' + time : mando === 'casa' ? (t.campo || 'Campo do Rayo') : 'A combinar';
    const horario = hora || hora_(livre.horario);
    const sh = aba_('Agenda');
    gravar_(sh, livre._linha, cabecalho_(sh), {
      tipo: 'jogo', horario: horario, adversario: time, mando: mando,
      gols_rayo: '', gols_adv: '', titulo: '', local: local,
      obs: obs ? 'Recado do adversário: ' + obs : 'Marcado pelo app'
    });
    const ps = aba_('Pedidos');
    gravar_(ps, ps.getLastRow() + 1, cabecalho_(ps), {
      registrado_em: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm'),
      data_jogo: paraBR_(data), horario: horario, time: time, responsavel: quem, telefone: fone, local: local, obs: obs
    });
    avisar_(t, { data: data, hora: horario, time: time, quem: quem, fone: fone, local: local, obs: obs });
    return { dados: atualizado_(), jogo: { date: data, time: horario, opp: time, place: local, mando: mando } };
  });
}

/* ---------- configuração inicial ---------- */

function configurar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Abra o Apps Script a partir da planilha: Extensões > Apps Script.');
  PropertiesService.getScriptProperties().setProperty('PLANILHA_ID', ss.getId());
  const email = Session.getEffectiveUser().getEmail() || '';
  const exemplo = {
    Time: [
      ['nome', 'Rayo Proletário FC'], ['frase', 'Time de várzea · feito pelo bairro'], ['fundado_em', '2019'],
      ['campo', 'Campo do bairro (coloque o endereço)'], ['cores', 'Vermelho, preto e branco'],
      ['whatsapp', ''], ['instagram', ''], ['senha_admin', 'rayo2026'], ['avisar_email', email]
    ],
    Agenda: [
      ['e0', 'jogo', '25/10/2026', '09:00', 'Real Periferia', 'casa', '1', '0', '', 'Campo do bairro', ''],
      ['e1', 'jogo', '08/11/2026', '09:00', 'Unidos da Várzea', 'casa', '3', '1', '', 'Campo do bairro', ''],
      ['e2', 'jogo', '15/11/2026', '10:00', 'Juventude Operária', 'fora', '2', '2', '', 'Campo da Vila', ''],
      ['e3', 'treino', '26/11/2026', '19:30', '', '', '', '', 'Treino coletivo', 'Quadra da praça', ''],
      ['e4', 'livre', '29/11/2026', '08:00', '', '', '', '', 'Manhã livre para amistoso', '', ''],
      ['e5', 'jogo', '06/12/2026', '10:00', 'Atlético Vila Nova', 'fora', '', '', '', 'Campo da Vila Nova', ''],
      ['e6', 'livre', '13/12/2026', '08:00', '', '', '', '', 'Manhã livre para amistoso', '', ''],
      ['e7', 'evento', '19/12/2026', '13:00', '', '', '', '', 'Confraternização de fim de ano', 'Sede do time', 'Cada um leva um prato'],
      ['e8', 'livre', '10/01/2027', '08:00', '', '', '', '', 'Volta das férias', '', ''],
      ['e9', 'livre', '17/01/2027', '08:00', '', '', '', '', '', '', '']
    ],
    Historia: [
      ['h1', '2019', 'A fundação', 'Um grupo de amigos que jogava junto toda semana resolveu dar nome, cor e camisa ao time.'],
      ['h2', '2021', 'A primeira camisa', 'Com uma vaquinha entre os jogadores e o comércio do bairro, saiu o primeiro uniforme vermelho e preto.'],
      ['h3', '2023', 'Mais que um time', 'O Rayo começa a organizar ações sociais e vira ponto de encontro da comunidade.'],
      ['h4', '2026', 'Hoje', 'Jogos todo domingo, treino semanal e as portas abertas para quem quiser jogar e ajudar.']
    ],
    Social: [
      ['s1', '20/12/2026', 'Natal solidário: arrecadação de brinquedos', 'Ponto de coleta nos jogos de dezembro e na confraternização.'],
      ['s2', '12/10/2026', 'Dia das Crianças no campo', 'Campo aberto para a molecada do bairro, com jogo, pipoca e brincadeiras.']
    ],
    Info: [
      ['i1', 'Onde jogamos', 'Campo do bairro, domingo de manhã quando o jogo é em casa. Coloque o endereço e um ponto de referência.'],
      ['i2', 'Treinos', 'Quartas-feiras, 19h30, na quadra da praça.'],
      ['i3', 'Uniforme', 'Titular: camisa vermelha, calção preto e meião vermelho.\nReserva: camisa branca.'],
      ['i4', 'Mensalidade e caixa', 'Valor da mensalidade, dia de pagar e chave Pix do tesoureiro.'],
      ['i5', 'Combinados do time', 'Chegar 30 minutos antes do jogo.\nAvisar no grupo se não puder ir.\nRespeito com árbitro, adversário e torcida.'],
      ['i6', 'Contatos', 'Capitão, técnico, diretoria e quem cuida do caixa — nome e telefone de cada um.']
    ]
  };
  Object.keys(ABAS).forEach(function (nome) {
    const sh = aba_(nome), linhas = exemplo[nome] || [];
    if (sh.getLastRow() <= 1 && linhas.length) {
      sh.getRange(2, 1, linhas.length, ABAS[nome].length).setNumberFormat('@').setValues(linhas);
    }
    sh.autoResizeColumns(1, ABAS[nome].length);
  });
  ['Página1', 'Planilha1', 'Sheet1'].forEach(function (n) {
    const s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
  MailApp.getRemainingDailyQuota(); // pede a permissão de enviar e-mail já na primeira execução
  Logger.log('Pronto! Agora: Implantar > Nova implantação > App da Web (Qualquer pessoa). Senha inicial: rayo2026 (troque na aba Time).');
}

/* ---------- ajudantes ---------- */

let PLANILHA_ = null;
function planilha_() {
  if (PLANILHA_) return PLANILHA_;
  const id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
  PLANILHA_ = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  return PLANILHA_;
}

function aba_(nome) {
  const ss = planilha_();
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
    sh.getRange(1, 1, 1, ABAS[nome].length).setValues([ABAS[nome]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function cabecalho_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
}

function ler_(nome) {
  const sh = aba_(nome), v = sh.getDataRange().getDisplayValues(), head = v[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const idCol = head.indexOf('id'), out = [];
  for (let i = 1; i < v.length; i++) {
    if (!v[i].some(function (c) { return String(c).trim() !== ''; })) continue;
    const o = { _linha: i + 1 };
    head.forEach(function (h, j) { if (h) o[h] = String(v[i][j] == null ? '' : v[i][j]).trim(); });
    if (idCol >= 0 && !o.id) { o.id = novoId_(); sh.getRange(i + 1, idCol + 1).setNumberFormat('@').setValue(o.id); }
    out.push(o);
  }
  return out;
}

function gravar_(sh, linha, head, reg) {
  const r = sh.getRange(linha, 1, 1, head.length);
  const atual = linha <= sh.getLastRow() ? r.getDisplayValues()[0] : head.map(function () { return ''; });
  r.setNumberFormat('@').setValues([head.map(function (h, j) { return seguro_(h in reg ? reg[h] : atual[j]); })]);
}

function montar_() {
  const conv = function (aba) {
    return ler_(aba).map(function (r) {
      const o = {};
      Object.keys(CAMPOS[aba]).forEach(function (k) { o[k] = r[CAMPOS[aba][k]] || ''; });
      return o;
    });
  };
  const events = conv('Agenda').map(function (e) { e.type = tipo_(e.type); e.date = data_(e.date); e.time = hora_(e.time); return e; })
    .filter(function (e) { return e.date; });
  const social = conv('Social').map(function (s) { s.date = data_(s.date); return s; }).filter(function (s) { return s.date; });
  // gols e assistências por jogador e por jogo: [data, jogador, gols, assistências]
  const stats = ler_('Estatisticas').map(function (r) {
    return [data_(r.data), r.jogador || '', Number(r.gols) || 0, Number(r.assistencias) || 0];
  }).filter(function (s) { return s[0] && s[1]; });
  return { team: lerTime_(), events: events, social: social, history: conv('Historia'), info: conv('Info'), stats: stats };
}

function lerTime_() {
  const kv = {};
  ler_('Time').forEach(function (r) { kv[String(r.chave || '').toLowerCase()] = r.valor || ''; });
  const t = {};
  Object.keys(CHAVES_TIME).forEach(function (k) { t[k] = kv[CHAVES_TIME[k]] || ''; });
  return t;
}

function chave_(nome) {
  const r = ler_('Time').filter(function (x) { return String(x.chave || '').toLowerCase() === nome; })[0];
  return r ? r.valor : '';
}

function salvarTime_(obj) {
  const sh = aba_('Time'), head = cabecalho_(sh), linhas = ler_('Time');
  Object.keys(CHAVES_TIME).forEach(function (k) {
    if (obj[k] === undefined) return;
    const chave = CHAVES_TIME[k];
    const r = linhas.filter(function (x) { return String(x.chave || '').toLowerCase() === chave; })[0];
    gravar_(sh, r ? r._linha : sh.getLastRow() + 1, head, { chave: chave, valor: limpo_(obj[k], 200) });
  });
}

function senhaOk_(p) {
  const s = chave_('senha_admin');
  if (!s) throw new Error('Cadastre uma senha na aba Time (linha senha_admin).');
  if (String(p) !== String(s)) { Utilities.sleep(800); throw new Error('Senha incorreta.'); }
}

function avisar_(t, p) {
  const para = chave_('avisar_email');
  if (!para) return;
  try {
    MailApp.sendEmail(para, 'Jogo marcado pelo app: ' + (t.name || 'Rayo') + ' × ' + p.time, [
      'Um time marcou jogo pelo app.', '',
      'Data: ' + paraBR_(p.data) + (p.hora ? ' às ' + p.hora : ''),
      'Adversário: ' + p.time,
      'Responsável: ' + p.quem + ' — ' + p.fone,
      'Local: ' + p.local,
      p.obs ? 'Recado: ' + p.obs : ''
    ].join('\n'));
  } catch (e) { /* o jogo já foi marcado; o aviso é opcional */ }
}

function comTrava_(fn) {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(15000)) throw new Error('O app está ocupado agora. Tente de novo em instantes.');
  try { return fn(); } finally { trava.releaseLock(); }
}

function tipo_(t) {
  const m = { 'jogo': 'jogo', 'livre': 'livre', 'data livre': 'livre', 'treino': 'treino', 'evento': 'evento' };
  return m[String(t || '').toLowerCase().trim()] || 'evento';
}

function data_(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + '-' + pad_(m[2]) + '-' + pad_(m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]);
  return '';
}

function paraBR_(iso) { return iso ? iso.split('-').reverse().join('/') : ''; }

function hora_(s) {
  const m = String(s || '').trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})?/);
  return m ? pad_(m[1]) + ':' + (m[2] || '00') : '';
}

function pad_(n) { return ('0' + n).slice(-2); }

function novoId_() { return Utilities.getUuid().slice(0, 8); }

function limpo_(s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || 200); }

function seguro_(s) {
  s = String(s == null ? '' : s).slice(0, 3000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
