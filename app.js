// App de Visitas Técnicas – Vivir Agrícola (v1)
const FAZENDAS = ['Cachoeira', 'Berrador', 'Pontal de Minas', 'Boa Vista'];
const TEMAS = ['Pragas e doenças', 'Mato', 'Nutrição', 'Irrigação', 'Máquinas e implementos', 'Pessoal / serviços manuais', 'Segurança'];
const STATUS = { ok: 'OK', atencao: 'Atenção', critico: 'Crítico' };
const RESP_PADRAO = 'Fernando Augusto Lacerda Lino – Coordenador de Planejamento Agrícola';

const $ = s => document.querySelector(s);
const app = $('#app');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const agoraLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtData = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '';
const fmtDataHora = s => s ? `${fmtData(s)} ${s.slice(11, 16)}` : '';
const fmtTs = ts => { const d = new Date(ts); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const config = {
  get responsavel() { return localStorage.getItem('responsavel') || RESP_PADRAO; },
  set responsavel(v) { localStorage.setItem('responsavel', v); }
};

let estado = { tela: 'inicio', filtro: 'Todas', busca: '', visita: null, aba: 'dados', midias: [], anterior: null };
let urls = [];

// ---------- utilidades ----------
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}
function blobURL(b) { const u = URL.createObjectURL(b); urls.push(u); return u; }
function limparURLs() { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; }

let ultimoSalvo = null;
function atualizaPill() {
  const p = $('#statusPill');
  const on = navigator.onLine;
  p.classList.toggle('off', !on);
  p.textContent = (on ? '● Online' : '● Offline') + ' · salvo' + (ultimoSalvo ? ' ' + ultimoSalvo.slice(0, 5) : '');
  p.title = 'Dados salvos no aparelho';
}
window.addEventListener('online', atualizaPill);
window.addEventListener('offline', atualizaPill);

let tSalvar = null;
function salvarDepois() {
  clearTimeout(tSalvar);
  tSalvar = setTimeout(salvarAgora, 300);
}
async function salvarAgora() {
  clearTimeout(tSalvar);
  if (!estado.visita) return;
  estado.visita.updatedAt = Date.now();
  await DB.putVisita(estado.visita);
  const d = new Date(); ultimoSalvo = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  atualizaPill();
}

function pegarGPS(timeout = 10000) {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      p => res({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
      () => res(null), { enableHighAccuracy: true, timeout, maximumAge: 60000 });
  });
}

async function comprimirImagem(file, max = 1600, q = 0.72) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
  const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, max / Math.max(w0, h0));
  const w = Math.round(w0 * k), h = Math.round(h0 * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
  return { blob, w, h };
}

function novaVisita() {
  return {
    id: uid(), createdAt: Date.now(), updatedAt: Date.now(),
    fazenda: '', data: agoraLocal(), talhao: '', participantes: '', objetivo: '',
    gps: null, gpsFotos: true, resumo: '', positivos: '', consideracoes: '',
    checklist: TEMAS.map(t => ({ id: uid(), tema: t, nome: 'Avaliação geral', talhao: '', status: '', obs: '' })),
    acoes: []
  };
}

function contagem(v) {
  const c = { ok: 0, atencao: 0, critico: 0 };
  (v.checklist || []).forEach(i => { if (c[i.status] !== undefined) c[i.status]++; });
  return c;
}

async function visitaAnterior(v) {
  if (!v.fazenda) return null;
  const todas = await DB.listVisitas();
  return todas.filter(x => x.id !== v.id && x.fazenda === v.fazenda && x.data < v.data)
    .sort((a, b) => b.data.localeCompare(a.data))[0] || null;
}

// ---------- navegação ----------
function setTopo(titulo, voltar) {
  $('#topTitle').textContent = titulo;
  $('#btnVoltar').classList.toggle('hidden', !voltar);
}
$('#btnVoltar').onclick = async () => { await salvarAgora(); irInicio(); };

async function irInicio() {
  estado.tela = 'inicio'; estado.visita = null; limparURLs();
  setTopo('Visitas Técnicas', false);
  await renderInicio();
  window.scrollTo(0, 0);
}

async function abrirVisita(id, aba = 'dados') {
  limparURLs();
  estado.visita = await DB.getVisita(id);
  estado.midias = await DB.midiasDaVisita(id);
  // visitas antigas/importadas: calcula fazenda e talhão pelo GPS uma vez
  for (const m of estado.midias) if (m.gps && !m.local) { m.local = GEO.localizar(m.gps.lat, m.gps.lng); await DB.putMidia(m); }
  if (estado.visita.gps && !estado.visita.gpsLocal) { estado.visita.gpsLocal = GEO.localizar(estado.visita.gps.lat, estado.visita.gps.lng); await DB.putVisita(estado.visita); }
  estado.anterior = await visitaAnterior(estado.visita);
  estado.tela = 'visita'; estado.aba = aba;
  renderVisita();
  window.scrollTo(0, 0);
}

// ---------- tela inicial ----------
async function renderInicio() {
  const todas = (await DB.listVisitas()).sort((a, b) => b.data.localeCompare(a.data));
  const busca = estado.busca.trim().toLowerCase();
  const lista = todas.filter(v => (estado.filtro === 'Todas' || v.fazenda === estado.filtro) &&
    (!busca || JSON.stringify([v.fazenda, v.talhao, v.participantes, v.objetivo, v.resumo, v.checklist.map(i => i.nome + ' ' + i.obs), v.acoes.map(a => a.acao)]).toLowerCase().includes(busca)));

  app.innerHTML = `
    <button class="btn" id="bNova" style="min-height:64px;font-size:20px">＋ Nova visita</button>
    <div class="chips">${['Todas', ...FAZENDAS].map(f => `<button class="chip ${estado.filtro === f ? 'on' : ''}" data-f="${esc(f)}">${esc(f)}</button>`).join('')}</div>
    <input type="search" id="busca" placeholder="Buscar (talhão, praga, ação...)" value="${esc(estado.busca)}">
    <h2>Histórico (${lista.length})</h2>
    <div id="lista">${lista.length ? lista.map(v => {
      const c = contagem(v);
      return `<button class="visita" data-id="${v.id}">
        <div class="t">${esc(v.fazenda || 'Fazenda não definida')}</div>
        <div class="s">${fmtDataHora(v.data)}${v.talhao ? ' · ' + esc(v.talhao) : ''}${v.objetivo ? ' · ' + esc(v.objetivo) : ''}</div>
        <div class="badges">${c.critico ? `<span class="b critico">${c.critico} crítico(s)</span>` : ''}${c.atencao ? `<span class="b atencao">${c.atencao} atenção</span>` : ''}${c.ok ? `<span class="b ok">${c.ok} OK</span>` : ''}${v.acoes.length ? `<span class="b rasc">${v.acoes.length} ação(ões)</span>` : ''}</div>
      </button>`;
    }).join('') : '<div class="vazio">Nenhuma visita ainda.</div>'}</div>
    <h2>Backup</h2>
    <div class="card">
      <div class="mini">O iPhone pode apagar dados de apps web pouco usados. Exporte com frequência e guarde o arquivo no OneDrive ou em Arquivos.</div>
      <button class="btn sec" id="bExpTudo">⬆︎ Exportar tudo</button>
      <button class="btn sec" id="bImp">⬇︎ Importar arquivo</button>
    </div>
    <h2>Configuração</h2>
    <div class="card">
      <label for="cfgResp">Responsável pela visita (sai no PDF)</label>
      <input type="text" id="cfgResp" value="${esc(config.responsavel)}">
    </div>
    <div class="mini" style="text-align:center;margin-top:16px">Visitas Técnicas v2 · dados guardados só neste aparelho</div>`;

  $('#bNova').onclick = async () => { const v = novaVisita(); await DB.putVisita(v); abrirVisita(v.id); };
  app.querySelectorAll('.chip').forEach(b => b.onclick = () => { estado.filtro = b.dataset.f; renderInicio(); });
  $('#busca').oninput = e => { estado.busca = e.target.value; clearTimeout(renderInicio._t); renderInicio._t = setTimeout(async () => { await renderInicio(); const b = $('#busca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 350); };
  app.querySelectorAll('.visita').forEach(b => b.onclick = () => abrirVisita(b.dataset.id));
  $('#bExpTudo').onclick = () => exportar(null);
  $('#bImp').onclick = () => $('#inImport').click();
  $('#cfgResp').onchange = e => { config.responsavel = e.target.value.trim() || RESP_PADRAO; toast('Responsável salvo'); };
}

// ---------- tela da visita ----------
const ABAS = [['dados', 'Dados'], ['checklist', 'Checklist'], ['fotos', 'Fotos'], ['audios', 'Áudios'], ['acoes', 'Ações'], ['pdf', 'Relatório']];

function renderVisita() {
  const v = estado.visita;
  setTopo(`${v.fazenda || 'Nova visita'} · ${fmtData(v.data)}`, true);
  const fotos = estado.midias.filter(m => m.tipo === 'foto').length;
  const auds = estado.midias.filter(m => m.tipo === 'audio').length;
  const extra = { fotos: fotos ? ` (${fotos})` : '', audios: auds ? ` (${auds})` : '', acoes: v.acoes.length ? ` (${v.acoes.length})` : '' };
  const div = divergencias(v);
  app.innerHTML = `<nav class="tabs">${ABAS.map(([k, n]) => `<button class="tab ${estado.aba === k ? 'on' : ''}" data-a="${k}">${n}${extra[k] || ''}</button>`).join('')}</nav>
    ${div.length ? `<div class="aviso">⚠️ O GPS indica <b>${esc(div.join(', '))}</b>, mas a visita está como <b>${esc(v.fazenda)}</b>.
      ${div.length === 1 ? `<button class="btn peq" id="bTrocaFaz">Mudar para ${esc(div[0])}</button>` : ''}</div>` : ''}
    <datalist id="dlTalhoes">${GEO.talhoesDa(v.fazenda).map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <section id="corpo"></section>`;
  if ($('#bTrocaFaz')) $('#bTrocaFaz').onclick = async () => { v.fazenda = div[0]; await salvarAgora(); estado.anterior = await visitaAnterior(v); renderVisita(); };
  app.querySelectorAll('.tab').forEach(b => b.onclick = async () => { await salvarAgora(); estado.aba = b.dataset.a; renderVisita(); window.scrollTo(0, 0); });
  const corpo = $('#corpo');
  ({ dados: abaDados, checklist: abaChecklist, fotos: abaFotos, audios: abaAudios, acoes: abaAcoes, pdf: abaPdf })[estado.aba](corpo, v);
  const ativa = app.querySelector('.tab.on'); if (ativa) ativa.scrollIntoView({ inline: 'center', block: 'nearest' });
}

// liga um campo a uma propriedade do objeto, com salvamento automático
function ligar(el, obj, campo, aoMudar) {
  el.addEventListener('input', () => { obj[campo] = el.value; salvarDepois(); if (aoMudar) aoMudar(); });
}

function abaDados(c, v) {
  c.innerHTML = `<div class="card">
    <label>Fazenda</label>
    <div class="chips" style="flex-wrap:wrap">${FAZENDAS.map(f => `<button class="chip ${v.fazenda === f ? 'on' : ''}" data-f="${esc(f)}">${esc(f)}</button>`).join('')}</div>
    <label for="fData">Data e hora</label><input type="datetime-local" id="fData" value="${esc(v.data)}">
    <label for="fTalhao">Talhão / setor (opcional)</label><input type="text" id="fTalhao" list="dlTalhoes" value="${esc(v.talhao)}" placeholder="Toque para escolher ou use o GPS">
    <label for="fPart">Participantes</label><input type="text" id="fPart" value="${esc(v.participantes)}" placeholder="Nomes, separados por vírgula">
    <label for="fObj">Objetivo da visita</label><input type="text" id="fObj" value="${esc(v.objetivo)}" placeholder="Ex.: acompanhamento mensal">
  </div>
  <div class="card">
    <h3>Localização</h3>
    <div class="mini" id="gpsTxt">${v.gps ? `GPS da visita: ${v.gps.lat}, ${v.gps.lng} (±${v.gps.acc} m)${v.gpsLocal ? ' · ' + esc(v.gpsLocal.fazenda ? v.gpsLocal.fazenda + ' – ' : '') + esc(v.gpsLocal.texto) : ''}` : 'GPS da visita não registrado.'}</div>
    <button class="btn sec" id="bGps">📍 Registrar GPS da visita</button>
    <label style="display:flex;align-items:center;gap:10px;font-weight:600"><input type="checkbox" id="fGpsFotos" ${v.gpsFotos ? 'checked' : ''} style="width:26px;height:26px"> Gravar GPS em cada foto</label>
  </div>
  ${estado.anterior ? `<div class="card"><h3>Visita anterior</h3><div class="mini">${esc(estado.anterior.fazenda)} · ${fmtDataHora(estado.anterior.data)} — a comparação aparece no checklist.</div><button class="btn sec peq" id="bAnt">Abrir visita anterior</button></div>` : ''}
  <button class="btn" id="bIrCheck">Ir para o checklist ›</button>
  <button class="btn perigo" id="bExcluir">Excluir visita</button>`;

  c.querySelectorAll('.chip').forEach(b => b.onclick = async () => {
    v.fazenda = b.dataset.f; await salvarAgora();
    estado.anterior = await visitaAnterior(v); renderVisita();
  });
  const fData = $('#fData');
  fData.addEventListener('change', async () => { if (fData.value) { v.data = fData.value; await salvarAgora(); estado.anterior = await visitaAnterior(v); setTopo(`${v.fazenda || 'Nova visita'} · ${fmtData(v.data)}`, true); } });
  ligar($('#fTalhao'), v, 'talhao'); ligar($('#fPart'), v, 'participantes'); ligar($('#fObj'), v, 'objetivo');
  $('#fGpsFotos').onchange = e => { v.gpsFotos = e.target.checked; salvarDepois(); };
  $('#bGps').onclick = async () => {
    $('#gpsTxt').textContent = 'Buscando GPS...';
    const g = await pegarGPS(15000);
    if (!g) { $('#gpsTxt').textContent = 'Não foi possível pegar o GPS (verifique a permissão de localização).'; return; }
    v.gps = g; v.gpsLocal = GEO.localizar(g.lat, g.lng);
    if (!v.fazenda && v.gpsLocal.fazenda) v.fazenda = v.gpsLocal.fazenda;
    if (!v.talhao.trim() && v.gpsLocal.tipo === 'talhao' && v.gpsLocal.fazenda === v.fazenda) v.talhao = v.gpsLocal.talhao;
    await salvarAgora(); estado.anterior = await visitaAnterior(v); renderVisita();
  };
  if ($('#bAnt')) $('#bAnt').onclick = async () => { await salvarAgora(); abrirVisita(estado.anterior.id); };
  $('#bIrCheck').onclick = () => { estado.aba = 'checklist'; renderVisita(); window.scrollTo(0, 0); };
  $('#bExcluir').onclick = async () => {
    if (!confirm('Excluir esta visita, com fotos e áudios? Não dá para desfazer.')) return;
    await DB.delVisita(v.id); estado.visita = null; toast('Visita excluída'); irInicio();
  };
}

function abaChecklist(c, v) {
  const ant = estado.anterior;
  const fotosDo = id => estado.midias.filter(m => m.tipo === 'foto' && m.itemId === id);
  c.innerHTML = TEMAS.map(tema => {
    const itens = v.checklist.filter(i => i.tema === tema);
    return `<div class="card"><h3>${esc(tema)}</h3>
      ${itens.map(i => {
        const a = ant && ant.checklist.find(x => x.tema === i.tema && x.nome.trim().toLowerCase() === i.nome.trim().toLowerCase() && x.status);
        const fs = fotosDo(i.id);
        return `<div class="item" data-id="${i.id}">
          <div class="item-nome"><input type="text" class="nome" value="${esc(i.nome)}" style="font-weight:700;border:0;padding:4px 0;font-size:18px"><button class="lixo del">Remover</button></div>
          <div class="status">${Object.entries(STATUS).map(([k, n]) => `<button class="st ${k} ${i.status === k ? 'on' : ''}" data-s="${k}">${n}</button>`).join('')}</div>
          ${a ? `<div class="anterior">Visita anterior (${fmtData(ant.data)}): <b>${STATUS[a.status]}</b>${a.obs ? ' – ' + esc(a.obs) : ''}</div>` : ''}
          <textarea class="obs" placeholder="Observação">${esc(i.obs)}</textarea>
          <input type="text" class="tal" list="dlTalhoes" value="${esc(i.talhao)}" placeholder="Talhão deste item (preenche pela foto)" style="margin-top:6px;font-size:16px;padding:10px">
          <div><button class="btn sec peq foto">📷 Foto</button><button class="btn sec peq acao">＋ Ação</button></div>
          ${fs.length ? `<div class="thumbs">${fs.map(f => `<img src="${blobURL(f.blob)}" alt="">`).join('')}</div>` : ''}
        </div>`;
      }).join('')}
      <button class="btn sec peq add" data-t="${esc(tema)}">＋ Item em ${esc(tema)}</button>
    </div>`;
  }).join('');

  c.querySelectorAll('.item').forEach(el => {
    const it = v.checklist.find(i => i.id === el.dataset.id);
    ligar(el.querySelector('.nome'), it, 'nome');
    ligar(el.querySelector('.obs'), it, 'obs');
    ligar(el.querySelector('.tal'), it, 'talhao');
    el.querySelectorAll('.st').forEach(b => b.onclick = () => {
      it.status = it.status === b.dataset.s ? '' : b.dataset.s;
      el.querySelectorAll('.st').forEach(x => x.classList.toggle('on', x.dataset.s === it.status));
      salvarDepois();
    });
    el.querySelector('.del').onclick = async () => {
      if (!confirm(`Remover o item "${it.nome}"?`)) return;
      v.checklist = v.checklist.filter(i => i.id !== it.id);
      for (const m of estado.midias.filter(m => m.itemId === it.id)) { m.itemId = ''; await DB.putMidia(m); }
      await salvarAgora(); renderVisita();
    };
    el.querySelector('.foto').onclick = () => tirarFoto(it.id);
    el.querySelector('.acao').onclick = async () => {
      v.acoes.push({ id: uid(), acao: `${it.nome !== 'Avaliação geral' ? it.nome : it.tema}: `, itemId: it.id, responsavel: '', prazo: '', prioridade: it.status === 'critico' ? 'Alta' : 'Média', status: 'Pendente' });
      await salvarAgora(); estado.aba = 'acoes'; renderVisita(); window.scrollTo(0, document.body.scrollHeight);
    };
  });
  c.querySelectorAll('.add').forEach(b => b.onclick = async () => {
    const nome = prompt(`Nome do item (${b.dataset.t}):`, '');
    if (!nome) return;
    v.checklist.push({ id: uid(), tema: b.dataset.t, nome: nome.trim(), talhao: '', status: '', obs: '' });
    await salvarAgora(); renderVisita();
  });
}

// ---------- fotos ----------
let itemDaFoto = '';
function tirarFoto(itemId = '') { itemDaFoto = itemId; $('#inFoto').value = ''; $('#inFoto').click(); }
async function receberFotos(files) {
  const v = estado.visita; if (!v || !files.length) return;
  toast('Salvando foto...');
  const gps = v.gpsFotos ? pegarGPS(10000) : Promise.resolve(null);
  const novas = [];
  for (const f of files) {
    const { blob, w, h } = await comprimirImagem(f);
    const m = { id: uid(), visitId: v.id, tipo: 'foto', blob, mime: 'image/jpeg', w, h, legenda: '', itemId: itemDaFoto, takenAt: Date.now(), gps: null };
    await DB.putMidia(m); estado.midias.push(m); novas.push(m);
  }
  toast(`Foto salva (${novas.length})`);
  renderVisita();
  const g = await gps;
  if (g) {
    const loc = GEO.localizar(g.lat, g.lng);
    for (const m of novas) { m.gps = g; m.local = loc; await DB.putMidia(m); }
    if (estado.visita && estado.visita.id === v.id) { await aplicarLocal(loc, novas[0].itemId); renderVisita(); }
  }
}

// preenche fazenda e talhão a partir do GPS, sem sobrescrever o que já foi digitado
async function aplicarLocal(loc, itemId) {
  const v = estado.visita; if (!v || !loc) return;
  let mudou = false;
  if (!v.fazenda && loc.fazenda) { v.fazenda = loc.fazenda; mudou = true; estado.anterior = await visitaAnterior(v); }
  const it = itemId && v.checklist.find(i => i.id === itemId);
  if (it && !it.talhao.trim() && loc.tipo === 'talhao' && loc.fazenda === v.fazenda) { it.talhao = loc.talhao; mudou = true; }
  if (mudou) await salvarAgora();
}

// fazendas indicadas pelo GPS que não batem com a fazenda da visita
function divergencias(v) {
  const locs = estado.midias.filter(m => m.local && m.local.fazenda).map(m => m.local.fazenda);
  if (v.gpsLocal && v.gpsLocal.fazenda) locs.push(v.gpsLocal.fazenda);
  return [...new Set(locs.filter(f => v.fazenda && f !== v.fazenda))];
}
$('#inFoto').onchange = e => receberFotos([...e.target.files]);
$('#inFotoGaleria').onchange = e => receberFotos([...e.target.files]);

function nomeItem(id) {
  const i = estado.visita.checklist.find(x => x.id === id);
  return i ? `${i.tema} – ${i.nome}` : '';
}

function abaFotos(c, v) {
  const fotos = estado.midias.filter(m => m.tipo === 'foto').sort((a, b) => a.takenAt - b.takenAt);
  const opcoes = id => `<option value="">— Sem item (registro geral) —</option>` +
    TEMAS.map(t => `<optgroup label="${esc(t)}">${v.checklist.filter(i => i.tema === t).map(i => `<option value="${i.id}" ${i.id === id ? 'selected' : ''}>${esc(i.nome === 'Avaliação geral' ? t : t + ' – ' + i.nome)}</option>`).join('')}</optgroup>`).join('');
  c.innerHTML = `<div class="row"><button class="btn" id="bCam">📷 Tirar foto</button><button class="btn sec" id="bGal">🖼 Da galeria</button></div>
    <div class="card">${fotos.length ? fotos.map((f, n) => `<div class="foto" data-id="${f.id}">
      <img src="${blobURL(f.blob)}" alt="Foto ${n + 1}">
      <div><input type="text" class="leg" value="${esc(f.legenda)}" placeholder="Legenda da foto ${n + 1}">
      <select class="it">${opcoes(f.itemId)}</select>
      <div class="mini">${fmtTs(f.takenAt)}${f.gps ? ` · ${f.local ? '<b>' + esc((f.local.fazenda && f.local.fazenda !== v.fazenda ? f.local.fazenda + ' – ' : '') + f.local.texto) + '</b> · ' : ''}${f.gps.lat}, ${f.gps.lng}` : ' · sem GPS'}</div>
      <button class="lixo del">Excluir foto</button></div></div>`).join('') : '<div class="vazio">Nenhuma foto. Use o botão acima ou o 📷 de cada item do checklist.</div>'}</div>`;
  $('#bCam').onclick = () => tirarFoto('');
  $('#bGal').onclick = () => { itemDaFoto = ''; $('#inFotoGaleria').value = ''; $('#inFotoGaleria').click(); };
  c.querySelectorAll('.foto').forEach(el => {
    const m = estado.midias.find(x => x.id === el.dataset.id);
    let t; el.querySelector('.leg').oninput = e => { m.legenda = e.target.value; clearTimeout(t); t = setTimeout(() => DB.putMidia(m).then(() => { ultimoSalvo = new Date().toTimeString().slice(0, 8); atualizaPill(); }), 300); };
    el.querySelector('.it').onchange = e => { m.itemId = e.target.value; DB.putMidia(m); };
    el.querySelector('.del').onclick = async () => {
      if (!confirm('Excluir esta foto?')) return;
      await DB.delMidia(m.id); estado.midias = estado.midias.filter(x => x.id !== m.id); renderVisita();
    };
  });
}

// ---------- áudios ----------
let gravador = null, pedacos = [], inicioGrav = 0, timerGrav = null;
function tipoAudio() {
  const tipos = ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm'];
  return tipos.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
}
async function alternarGravacao() {
  const btn = $('#bRec');
  if (gravador && gravador.state === 'recording') { gravador.stop(); return; }
  if (!window.MediaRecorder) { alert('Este aparelho não permite gravar áudio pelo app.'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { alert('Sem permissão para o microfone. Libere em Ajustes > Safari > Microfone.'); return; }
  const mime = tipoAudio();
  gravador = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  pedacos = [];
  gravador.ondataavailable = e => { if (e.data.size) pedacos.push(e.data); };
  gravador.onstop = async () => {
    clearInterval(timerGrav);
    stream.getTracks().forEach(t => t.stop());
    const tipo = gravador.mimeType || mime || 'audio/mp4';
    const blob = new Blob(pedacos, { type: tipo });
    const m = { id: uid(), visitId: estado.visita.id, tipo: 'audio', blob, mime: tipo, legenda: '', takenAt: inicioGrav, duracao: Math.round((Date.now() - inicioGrav) / 1000) };
    await DB.putMidia(m); estado.midias.push(m); gravador = null;
    toast('Áudio salvo'); renderVisita();
  };
  inicioGrav = Date.now();
  gravador.start(1000);
  btn.classList.add('gravando');
  timerGrav = setInterval(() => { const s = Math.round((Date.now() - inicioGrav) / 1000); btn.textContent = `■ Parar  ${Math.floor(s / 60)}:${pad(s % 60)}`; }, 500);
  btn.textContent = '■ Parar  0:00';
}

function abaAudios(c) {
  const auds = estado.midias.filter(m => m.tipo === 'audio').sort((a, b) => a.takenAt - b.takenAt);
  c.innerHTML = `<button class="rec" id="bRec">● Gravar áudio</button>
    <div class="mini" style="margin:8px 4px">Os áudios ficam guardados na visita. A transcrição é feita depois, enviando o arquivo exportado no projeto do Claude.</div>
    <div class="card">${auds.length ? auds.map((a, n) => `<div class="item" data-id="${a.id}">
      <div class="item-nome">Áudio ${n + 1} <span class="mini">${fmtTs(a.takenAt)} · ${Math.floor((a.duracao || 0) / 60)}:${pad((a.duracao || 0) % 60)}</span></div>
      <audio controls preload="metadata" src="${blobURL(a.blob)}"></audio>
      <input type="text" class="leg" value="${esc(a.legenda)}" placeholder="Assunto do áudio (ex.: oficina, irrigação)">
      <button class="lixo del">Excluir áudio</button></div>`).join('') : '<div class="vazio">Nenhum áudio gravado.</div>'}</div>`;
  $('#bRec').onclick = alternarGravacao;
  c.querySelectorAll('.item').forEach(el => {
    const m = estado.midias.find(x => x.id === el.dataset.id);
    let t; el.querySelector('.leg').oninput = e => { m.legenda = e.target.value; clearTimeout(t); t = setTimeout(() => DB.putMidia(m), 300); };
    el.querySelector('.del').onclick = async () => {
      if (!confirm('Excluir este áudio?')) return;
      await DB.delMidia(m.id); estado.midias = estado.midias.filter(x => x.id !== m.id); renderVisita();
    };
  });
}

// ---------- ações ----------
function abaAcoes(c, v) {
  c.innerHTML = `${v.acoes.map((a, n) => `<div class="card" data-id="${a.id}">
      <div class="item-nome">Ação ${n + 1}<button class="lixo del">Remover</button></div>
      <label>O que fazer</label><textarea class="f" data-c="acao">${esc(a.acao)}</textarea>
      <div class="row"><div><label>Responsável</label><input type="text" class="f" data-c="responsavel" value="${esc(a.responsavel)}"></div>
      <div><label>Prazo</label><input type="date" class="f" data-c="prazo" value="${esc(a.prazo)}"></div></div>
      <div class="row"><div><label>Prioridade</label><select class="f" data-c="prioridade">${['Alta', 'Média', 'Baixa'].map(p => `<option ${a.prioridade === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      <div><label>Status</label><select class="f" data-c="status">${['Pendente', 'Em andamento', 'Concluída'].map(p => `<option ${a.status === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div></div>
    </div>`).join('') || '<div class="card vazio">Nenhuma ação registrada.</div>'}
    <button class="btn" id="bNovaAcao">＋ Nova ação</button>`;
  c.querySelectorAll('.card[data-id]').forEach(el => {
    const a = v.acoes.find(x => x.id === el.dataset.id);
    el.querySelectorAll('.f').forEach(f => { f.addEventListener(f.tagName === 'SELECT' ? 'change' : 'input', () => { a[f.dataset.c] = f.value; salvarDepois(); }); });
    el.querySelector('.del').onclick = async () => { if (!confirm('Remover esta ação?')) return; v.acoes = v.acoes.filter(x => x.id !== a.id); await salvarAgora(); renderVisita(); };
  });
  $('#bNovaAcao').onclick = async () => {
    v.acoes.push({ id: uid(), acao: '', itemId: '', responsavel: '', prazo: '', prioridade: 'Média', status: 'Pendente' });
    await salvarAgora(); renderVisita(); window.scrollTo(0, document.body.scrollHeight);
  };
}

// ---------- relatório ----------
let ultimoPdf = null;
function abaPdf(c, v) {
  const k = contagem(v);
  const pend = [];
  if (!v.fazenda) pend.push('fazenda');
  if (!v.participantes.trim()) pend.push('participantes');
  if (!v.objetivo.trim()) pend.push('objetivo');
  c.innerHTML = `<div class="card">
      <div class="resumo-num"><span class="b critico">${k.critico} crítico(s)</span><span class="b atencao">${k.atencao} atenção</span><span class="b ok">${k.ok} OK</span><span class="b rasc">${v.acoes.length} ação(ões)</span></div>
      ${pend.length ? `<div class="mini" style="color:var(--atencao);margin-top:8px">Sem preencher: ${pend.join(', ')} — sai como "Não informado".</div>` : ''}
      <label for="rRes">Resumo da visita (opcional)</label>
      <textarea id="rRes" placeholder="3 a 5 linhas. Os itens críticos já entram automaticamente.">${esc(v.resumo)}</textarea>
      <label for="rPos">Pontos positivos (opcional)</label>
      <textarea id="rPos">${esc(v.positivos)}</textarea>
      <label for="rCons">Considerações finais / próxima visita (opcional)</label>
      <textarea id="rCons">${esc(v.consideracoes)}</textarea>
    </div>
    <button class="btn" id="bPdf" style="min-height:64px;font-size:20px">📄 Gerar PDF</button>
    <button class="btn sec hidden" id="bShare">Compartilhar PDF (WhatsApp / e-mail)</button>
    <button class="btn sec hidden" id="bAbrir">Abrir PDF</button>
    <h2>Enviar para o Claude</h2>
    <div class="card"><div class="mini">Gera um arquivo único com dados, fotos e áudios desta visita. Envie no projeto "Visitas Técnicas" para transcrever os áudios e revisar o relatório.</div>
    <button class="btn sec" id="bExpVis">⬆︎ Exportar esta visita</button></div>`;
  ligar($('#rRes'), v, 'resumo'); ligar($('#rPos'), v, 'positivos'); ligar($('#rCons'), v, 'consideracoes');
  $('#bPdf').onclick = async () => {
    await salvarAgora();
    const b = $('#bPdf'); b.disabled = true; b.textContent = 'Gerando...';
    try {
      ultimoPdf = await gerarPDF(v, estado.midias, config.responsavel);
      $('#bShare').classList.remove('hidden'); $('#bAbrir').classList.remove('hidden');
      toast('PDF pronto');
    } catch (e) { console.error(e); alert('Erro ao gerar o PDF: ' + e.message); }
    b.disabled = false; b.textContent = '📄 Gerar PDF de novo';
  };
  $('#bShare').onclick = () => compartilhar(ultimoPdf.blob, ultimoPdf.nome, 'application/pdf');
  $('#bAbrir').onclick = () => { const u = URL.createObjectURL(ultimoPdf.blob); window.open(u, '_blank') || baixar(ultimoPdf.blob, ultimoPdf.nome); };
  $('#bExpVis').onclick = () => exportar(v.id);
}

function baixar(blob, nome) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function compartilhar(blob, nome, tipo) {
  const file = new File([blob], nome, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: nome }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  baixar(blob, nome);
}

// ---------- backup ----------
const blobParaB64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); });
const b64ParaBlob = (s, t) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: t }); };
const nomeArq = s => s.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/\s+/g, '_');

async function exportar(visitId) {
  toast('Preparando arquivo...', 4000);
  if (estado.visita) await salvarAgora();
  const visitas = visitId ? [await DB.getVisita(visitId)] : await DB.listVisitas();
  const midias = visitId ? await DB.midiasDaVisita(visitId) : await DB.allMidias();
  const pacote = {
    app: 'visitas-tecnicas-vivir', versao: 1, exportadoEm: new Date().toISOString(),
    config: { responsavel: config.responsavel }, visitas,
    midias: await Promise.all(midias.map(async m => { const { blob, ...meta } = m; return { ...meta, base64: await blobParaB64(blob) }; }))
  };
  const blob = new Blob([JSON.stringify(pacote)], { type: 'application/json' });
  const hoje = agoraLocal().slice(0, 10);
  const nome = visitId ? nomeArq(`Visita_${visitas[0].fazenda || 'SemFazenda'}_${visitas[0].data.slice(0, 10)}`) + '.json' : `Backup_Visitas_${hoje}.json`;
  await compartilhar(blob, nome, 'application/json');
}

$('#inImport').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const p = JSON.parse(await f.text());
    if (p.app !== 'visitas-tecnicas-vivir') throw new Error('arquivo não é um backup deste app');
    const existentes = new Set((await DB.listVisitas()).map(v => v.id));
    const sobrepor = p.visitas.filter(v => existentes.has(v.id)).length;
    if (sobrepor && !confirm(`${sobrepor} visita(s) do arquivo já existem no aparelho e serão substituídas. Continuar?`)) return;
    for (const v of p.visitas) {
      await DB.putVisita(v);
      for (const m of await DB.midiasDaVisita(v.id)) await DB.delMidia(m.id);
    }
    for (const m of p.midias) { const { base64, ...meta } = m; await DB.putMidia({ ...meta, blob: b64ParaBlob(base64, m.mime) }); }
    toast(`Importado: ${p.visitas.length} visita(s), ${p.midias.length} mídia(s)`, 3500);
    irInicio();
  } catch (err) { alert('Não foi possível importar: ' + err.message); }
  e.target.value = '';
};

// ---------- início ----------
window.addEventListener('pagehide', () => { salvarAgora(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) salvarAgora(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
atualizaPill();
irInicio();
