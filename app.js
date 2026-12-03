/* Yudiahorro — finanzas del hogar. Todos los datos viven SOLO en este navegador (localStorage). */
(() => {
'use strict';
const KEY = 'yudiahorro_v1';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const monthOf = s => (s || '').slice(0, 7);
const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

/* ---------- Catálogos ---------- */
const GASTO_CATS = {
  luz:['⚡','Luz (EDENORTE/EDESUR/EDEESTE)'], agua:['💧','Agua (INAPA/CAASD/CORAASAN)'], internet:['🌐','Internet / Cable'], celular:['📱','Celular / Recargas'],
  colmado:['🛒','Colmado / Supermercado'], combustible:['⛽','Combustible'], transporte:['🚕','Transporte / Uber / Motoconcho'], gas:['🔥','Gas propano'],
  alquiler:['🏠','Alquiler / Casa'], prestamos:['🏦','Préstamos'], tarjetas:['💳','Tarjetas de crédito'], escuela:['🎓','Escuela / Estudios'],
  salud:['🩺','Salud / ARS / Farmacia'], hosting:['🖥️','Hosting / Servidores'], suscripciones:['📺','Suscripciones'], salidas:['🍻','Salidas / Diversión'],
  ropa:['👕','Ropa / Cuidado personal'], hogar:['🛋️','Hogar / Mantenimiento'], regalos:['🎁','Regalos / Familia'], rifas:['🎟️','Premios de rifas'],
  negocio:['💼','Negocio / Publicidad'], otros:['📦','Otros']
};
const INGRESO_SRCS = {
  salario:['💼','Salario / Sueldo'], fluye:['🌊','Fluye (suscripciones PayPal)'], conquer:['⚔️','Servidor Conquer'], youtube:['▶️','YouTube / Facebook / Redes'],
  rifas:['🎟️','Rifas de Yudith'], inversiones:['📈','Inversiones / Retornos'], megaclientes:['💎','MegaClientes'], ventas:['🛍️','Ventas / Negocio'], remesas:['💌','Remesas'], freelance:['🧑‍💻','Trabajos / Freelance'], otros:['✨','Otros']
};
const INV_TIPOS = {coop:'🤝 Cooperativa', certificado:'🏛️ Certificado financiero / Banco', acciones:'📈 Acciones / Bolsa', cripto:'🪙 Cripto', negocio:'💼 Negocio propio', inmueble:'🏡 Inmueble / Solar', otro:'✨ Otro'};
const DEUDA_TIPOS = {prestamo:'🏦 Préstamo', tarjeta:'💳 Tarjeta de crédito', san:'🤝 San / Sociedad', personal:'🙋 Préstamo personal', medeben:'💰 Me deben (yo presté)'};
const QUIEN = {warmi:'Warmi', yudith:'Yudith', ambos:'Ambos'};
const MONTHS = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

/* ---------- Estado ---------- */
const blank = () => ({
  version: 1,
  settings: { nombre1: 'Warmi', nombre2: 'Yudith', moneda: 'DOP', tasa: 63, theme: 'dark', pin: '', efectivo: 0, fondoMeses: 6, fondoAhorrado: 0, ejemplo: false },
  ingresos: [], gastos: [], presupuestos: {}, inversiones: [], rifas: [], metas: [], deudas: [], pagos: [], modelos: [], mcPagos: [], avisos: []
});
let S;
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); S.settings = Object.assign(blank().settings, S.settings); }
catch { S = blank(); }
let prevSnap = JSON.parse(JSON.stringify(S));
const save = () => {
  stamp(prevSnap, S); prevSnap = JSON.parse(JSON.stringify(S));
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('⚠️ No se pudo guardar: ' + e.message); }
  if (Sync.on) { Sync.conf.dirty = true; Sync.saveConf(); Sync.schedule(); }
  if (typeof Push !== 'undefined') Push.syncSchedule();
};

let view = (location.hash.slice(1).startsWith('sync=') ? '' : location.hash.slice(1)) || 'resumen';
let curMonth = todayStr().slice(0, 7);
let charts = [];
let openRifa = null;

/* ---------- Dinero ---------- */
const toDOP = (m, cur) => cur === 'USD' ? num(m) * num(S.settings.tasa || 1) : num(m);
const toView = dop => S.settings.moneda === 'USD' ? dop / num(S.settings.tasa || 1) : dop;
const fmt = (dop, opts = {}) => {
  const v = toView(dop); const usd = S.settings.moneda === 'USD';
  const s = Math.abs(v).toLocaleString('es-DO', { minimumFractionDigits: usd ? 2 : 0, maximumFractionDigits: usd ? 2 : 0 });
  return (v < 0 ? '-' : (opts.sign && v > 0 ? '+' : '')) + (usd ? 'US$' : 'RD$') + s;
};
const fmtRaw = (m, cur) => (cur === 'USD' ? 'US$' : 'RD$') + num(m).toLocaleString('es-DO', { maximumFractionDigits: 2 });
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;

/* ---------- Cálculos ---------- */
const inMonth = (arr, m) => arr.filter(x => monthOf(x.fecha) === m);
const sumDOP = arr => arr.reduce((t, x) => t + toDOP(x.monto, x.moneda), 0);
const addMonths = (m, k) => { let [y, mo] = m.split('-').map(Number); mo += k; while (mo > 12) { mo -= 12; y++; } while (mo < 1) { mo += 12; y--; } return `${y}-${pad(mo)}`; };
const monthName = m => { const [y, mo] = m.split('-'); return `${MONTHS[+mo - 1]} ${y}`; };
const totals = m => { const i = sumDOP(inMonth(S.ingresos, m)), g = sumDOP(inMonth(S.gastos, m)); return { i, g, b: i - g, rate: i ? (i - g) / i * 100 : 0 }; };
const avgGastos = () => { const ms = [1, 2, 3].map(k => totals(addMonths(todayStr().slice(0, 7), -k)).g).filter(x => x > 0); const fijos = S.pagos.filter(p => p.activo !== false).reduce((t, p) => t + toDOP(p.monto, p.moneda), 0); return ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : (fijos || totals(curMonth).g); };
const deudaPend = d => Math.max(0, num(d.total) - num(d.pagado));
const netWorth = () => {
  const inv = S.inversiones.filter(x => !x.cerrada).reduce((t, x) => t + toDOP(x.actual, x.moneda), 0);
  const metas = S.metas.reduce((t, x) => t + toDOP(x.ahorrado, x.moneda), 0);
  const deb = S.deudas.filter(d => d.tipo !== 'medeben').reduce((t, d) => t + toDOP(deudaPend(d), d.moneda), 0);
  const meDeben = S.deudas.filter(d => d.tipo === 'medeben').reduce((t, d) => t + toDOP(deudaPend(d), d.moneda), 0);
  const ef = num(S.settings.efectivo), fondo = num(S.settings.fondoAhorrado);
  return { inv, metas, deb, meDeben, ef, fondo, total: inv + metas + ef + fondo + meDeben - deb };
};
const daysInMonth = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
const dueDate = (dia, m) => `${m}-${pad(Math.min(num(dia) || 1, daysInMonth(m)))}`;
const daysUntil = s => Math.round((new Date(s + 'T00:00:00') - new Date(todayStr() + 'T00:00:00')) / 864e5);
const upcoming = () => {
  const m = todayStr().slice(0, 7), list = [];
  S.pagos.filter(p => p.activo !== false).forEach(p => {
    let mm = m; if ((p.pagados || []).includes(m)) mm = addMonths(m, 1);
    const f = dueDate(p.dia, mm); list.push({ kind: 'pago', id: p.id, nombre: p.nombre, ic: (GASTO_CATS[p.categoria] || GASTO_CATS.otros)[0], monto: toDOP(p.monto, p.moneda), fecha: f, d: daysUntil(f), tipo: p.tipo });
  });
  S.deudas.filter(d => d.tipo !== 'medeben' && deudaPend(d) > 0 && num(d.dia) > 0 && num(d.cuota) > 0).forEach(d => {
    let mm = m; if ((d.pagosMes || []).includes(m)) mm = addMonths(m, 1);
    const f = dueDate(d.dia, mm); list.push({ kind: 'deuda', id: d.id, nombre: d.nombre, ic: DEUDA_TIPOS[d.tipo].split(' ')[0], monto: toDOP(d.cuota, d.moneda), fecha: f, d: daysUntil(f) });
  });
  S.rifas.filter(r => !r.ganador && r.fecha).forEach(r => list.push({ kind: 'rifa', id: r.id, nombre: 'Sorteo: ' + r.nombre, ic: '🎟️', monto: 0, fecha: r.fecha, d: daysUntil(r.fecha) }));
  return list.sort((a, b) => a.fecha.localeCompare(b.fecha));
};
const budgetAlerts = m => Object.entries(S.presupuestos).filter(([, v]) => num(v) > 0).map(([c, v]) => { const g = sumDOP(inMonth(S.gastos, m).filter(x => x.categoria === c)); return { c, v: num(v), g, p: pct(g, num(v)) }; }).filter(x => x.p >= 80).sort((a, b) => b.p - a.p);

/* ---------- UI helpers ---------- */
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400); };
const closeModal = () => { $('#modalBg').classList.add('hidden'); $('#modal').className = 'modal'; };
const modal = (html, wide) => { $('#modal').innerHTML = html; $('#modal').className = 'modal' + (wide ? ' wide' : ''); $('#modalBg').classList.remove('hidden'); };
$('#modalBg').addEventListener('click', e => { if (e.target.id === 'modalBg') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
const confirmDo = (msg, fn) => { modal(`<h2>¿Seguro?</h2><p>${esc(msg)}</p><div class="modal-actions"><button class="btn" data-x>Cancelar</button><button class="btn danger" data-ok>Sí, dale</button></div>`); $('#modal [data-x]').onclick = closeModal; $('#modal [data-ok]').onclick = () => { closeModal(); fn(); }; };
const opts = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${Array.isArray(v) ? v[0] + ' ' + v[1] : v}</option>`).join('');

/* Formulario genérico */
function form(title, fields, vals = {}, onSave, extraBtns = '') {
  const f = fields.map(fd => {
    const v = vals[fd.k] ?? fd.def ?? '';
    const cls = fd.full ? 'full' : '';
    if (fd.type === 'select') return `<label class="${cls}">${fd.label}<select name="${fd.k}">${opts(fd.options, v)}</select></label>`;
    if (fd.type === 'check') return `<label class="check ${cls}"><input type="checkbox" name="${fd.k}" ${v ? 'checked' : ''}> ${fd.label}</label>`;
    if (fd.type === 'textarea') return `<label class="full">${fd.label}<textarea name="${fd.k}" rows="2" ${fd.req ? 'required' : ''} placeholder="${esc(fd.ph || '')}">${esc(v)}</textarea></label>`;
    return `<label class="${cls}">${fd.label}<input name="${fd.k}" type="${fd.type || 'text'}" ${fd.type === 'number' ? 'step="any" inputmode="decimal"' : ''} value="${esc(v)}" ${fd.req ? 'required' : ''} placeholder="${esc(fd.ph || '')}"></label>`;
  }).join('');
  modal(`<h2>${title}</h2><form class="form" id="gform">${f}</form><div class="modal-actions">${extraBtns}<button class="btn" data-x>Cancelar</button><button class="btn primary" data-ok>Guardar ✓</button></div>`);
  $('#modal [data-x]').onclick = closeModal;
  const submit = () => {
    const fm = $('#gform'); if (!fm.reportValidity()) return;
    const out = {}; fields.forEach(fd => { const el = fm.elements[fd.k]; out[fd.k] = fd.type === 'check' ? el.checked : fd.type === 'number' ? num(el.value) : el.value.trim(); });
    if (onSave(out) === false) return; save(); closeModal(); render();
  };
  $('#modal [data-ok]').onclick = submit;
  $('#gform').addEventListener('submit', e => { e.preventDefault(); submit(); });
  const first = $('#gform input,#gform select'); if (first && matchMedia('(min-width:820px)').matches) first.focus();
}
const monedaF = { k: 'moneda', label: 'Moneda', type: 'select', options: { DOP: 'RD$ Pesos', USD: 'US$ Dólares' }, def: 'DOP' };

/* ---------- Navegación ---------- */
const GROUPS = {
  inicio:   { em: '🏠', label: 'Inicio',   tabs: [['resumen', '🏠', 'Inicio']] },
  dinero:   { em: '💵', label: 'Dinero',   tabs: [['ingresos', '💰', 'Ingresos'], ['gastos', '🧾', 'Gastos'], ['presupuesto', '🎯', 'Presupuesto'], ['pagos', '📅', 'Pagos']] },
  negocios: { em: '💼', label: 'Negocios', tabs: [['megaclientes', '💎', 'MegaClientes'], ['rifas', '🎟️', 'Rifas'], ['inversiones', '📈', 'Inversiones']] },
  ahorro:   { em: '🐷', label: 'Ahorro',   tabs: [['metas', '🐷', 'Metas'], ['deudas', '🤝', 'Deudas']] }
};
const VIEW_GROUP = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, x]) => x.tabs.map(t => [t[0], g])));
const TAB_KEY = 'yudiahorro_tabs';
const tabMem = () => { try { return JSON.parse(localStorage.getItem(TAB_KEY) || '{}'); } catch { return {}; } };
const rememberTab = v => { const g = VIEW_GROUP[v]; if (!g || g === 'inicio') return; const t = tabMem(); t[g] = v; localStorage.setItem(TAB_KEY, JSON.stringify(t)); };
const defaultTab = g => (tabMem()[g] && GROUPS[g].tabs.some(t => t[0] === tabMem()[g])) ? tabMem()[g] : GROUPS[g].tabs[0][0];
function groupTabs() {
  const g = VIEW_GROUP[view];
  if (!g || GROUPS[g].tabs.length < 2) return '';
  return `<div class="subtabs">${GROUPS[g].tabs.map(([k, e, l]) => `<button class="subtab ${view === k ? 'active' : ''}" data-v="${k}">${e} ${l}</button>`).join('')}</div>`;
}
function renderNav() {
  const due = upcoming().filter(x => x.kind !== 'rifa' && x.d <= 3).length;
  const gNow = VIEW_GROUP[view];
  $('#sidebar').innerHTML = Object.entries(GROUPS).map(([g, x]) =>
    `<div class="nav-group-label">${x.em} ${x.label}</div>` +
    x.tabs.map(([k, e, l]) => `<button class="nav-item ${view === k ? 'active' : ''}" data-v="${k}"><span class="em">${e}</span>${l}${k === 'pagos' && due ? `<span class="badge">${due}</span>` : ''}</button>`).join('')
  ).join('') + `<p class="muted small" style="padding:14px">🔐 Tus datos se guardan en este dispositivo${Sync.on ? ' y se sincronizan cifrados ☁️' : '. Activa la sincronización en Ajustes'}.</p>`;
  $('#bottomNav').innerHTML = Object.entries(GROUPS).map(([g, x]) => `<button class="${gNow === g ? 'active' : ''}" data-g="${g}"><span class="em">${x.em}</span>${x.label}${g === 'dinero' && due ? `<span class="badge">${due}</span>` : ''}</button>`).join('');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-v]'); if (b && (b.closest('#sidebar') || b.closest('#bottomNav') || b.closest('.subtabs') || b.dataset.go !== undefined)) { go(b.dataset.v); }
  const g = e.target.closest('[data-g]'); if (g) go(defaultTab(g.dataset.g));
  if (e.target.closest('#settingsBtn')) go('ajustes');
  if (!e.target.closest('#sidebar')) $('#sidebar').classList.remove('open');
});
function go(v) {
  if (GROUPS[v]) v = defaultTab(v);
  if (!V[v]) v = 'resumen';
  view = v; rememberTab(v); openRifa = null; openInv = null; location.hash = v; $('#sidebar').classList.remove('open'); render(); scrollTo({ top: 0, behavior: 'smooth' });
}
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v.startsWith('sync=')) { initSyncLink(); return; } if (GROUPS[v]) { go(v); return; } if (v && v !== view) { view = V[v] ? v : 'resumen'; rememberTab(view); openRifa = null; openInv = null; render(); } });
$('#prevMonth').onclick = () => { curMonth = addMonths(curMonth, -1); render(); };
$('#nextMonth').onclick = () => { curMonth = addMonths(curMonth, 1); render(); };
function applyTheme() { document.documentElement.dataset.theme = S.settings.theme; const m = $('meta[name=theme-color]'); if (m) m.content = S.settings.theme === 'dark' ? '#0b1020' : '#f4f6fc'; }


/* ---------- Gráficos ---------- */
const PALETTE = ['#7c5cff', '#22d3ee', '#f43f5e', '#f59e0b', '#22c55e', '#ec4899', '#3b82f6', '#a855f7', '#14b8a6', '#f97316', '#84cc16', '#eab308', '#06b6d4', '#8b5cf6'];
function chart(id, cfg) {
  if (typeof Chart === 'undefined') { const el = document.getElementById(id); if (el) el.parentElement.innerHTML = '<p class="muted small">Gráfico no disponible (sin conexión).</p>'; return; }
  const el = document.getElementById(id); if (!el) return;
  const css = getComputedStyle(document.documentElement);
  Chart.defaults.color = css.getPropertyValue('--muted').trim(); Chart.defaults.font.family = "'Plus Jakarta Sans',system-ui"; Chart.defaults.borderColor = css.getPropertyValue('--line').trim();
  charts.push(new Chart(el, cfg));
}
const moneyTick = v => fmt(v);

/* ---------- Vistas ---------- */
const V = {};
const empty = (emoji, txt, btn = '') => `<div class="empty"><span class="big">${emoji}</span>${txt}${btn ? `<div style="margin-top:12px">${btn}</div>` : ''}</div>`;
const stat = (label, value, sub = '', cls = '') => `<div class="card stat ${cls}"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
const isEmpty = () => !S.ingresos.length && !S.gastos.length && !S.rifas.length && !S.inversiones.length && !S.metas.length && !S.deudas.length && !S.pagos.length && !S.modelos.length && !S.mcPagos.length;

V.resumen = () => {
  const t = totals(curMonth), prev = totals(addMonths(curMonth, -1)), nw = netWorth();
  const diffG = prev.g ? Math.round((t.g - prev.g) / prev.g * 100) : null;
  const up = upcoming().filter(x => x.d >= -5 && x.d <= 15).slice(0, 6);
  const alerts = budgetAlerts(curMonth);
  const byWho = { warmi: 0, yudith: 0, ambos: 0 }; inMonth(S.gastos, curMonth).forEach(g => byWho[g.quien || 'ambos'] += toDOP(g.monto, g.moneda));
  const fondoObj = avgGastos() * num(S.settings.fondoMeses || 6);
  const subs = S.pagos.filter(p => p.tipo === 'suscripcion' && p.activo !== false).reduce((a, p) => a + toDOP(p.monto, p.moneda), 0);
  const tips = [];
  if (t.i && t.rate < 10) tips.push(['😬', `Este mes estás ahorrando solo el ${t.rate.toFixed(0)}%. La meta sana es 20% o más.`]);
  if (t.i && t.rate >= 20) tips.push(['🔥', `¡Vacano! Estás ahorrando el ${t.rate.toFixed(0)}% de lo que entra.`]);
  if (t.g > t.i && t.i) tips.push(['🚨', `Gastaste ${fmt(t.g - t.i)} más de lo que entró este mes.`]);
  if (fondoObj && num(S.settings.fondoAhorrado) < fondoObj) tips.push(['🛟', `Tu fondo de emergencia cubre ${(num(S.settings.fondoAhorrado) / (avgGastos() || 1)).toFixed(1)} meses. Meta: ${S.settings.fondoMeses} meses.`]);
  if (subs) tips.push(['📺', `Pagas ${fmt(subs)} al mes en suscripciones (${fmt(subs * 12)} al año). ¿Usas todas?`]);
  if (diffG !== null && diffG > 15) tips.push(['📈', `Tus gastos subieron ${diffG}% vs el mes pasado.`]);
  const fluye = sumDOP(inMonth(S.ingresos, curMonth).filter(x => x.fuente === 'fluye')); if (fluye) tips.push(['🌊', `Fluye te dejó ${fmt(fluye)} este mes. ¡A seguir creciendo!`]);
  const rifasAct = S.rifas.filter(r => !r.ganador).length; if (rifasAct) tips.push(['🎟️', `Yudith tiene ${rifasAct} rifa(s) activa(s).`]);
  return `
  ${isEmpty() ? `<div class="welcome"><div><h2>¡Klk, ${esc(S.settings.nombre1)}! 👋 Bienvenido a Yudiahorro</h2><p>Aquí llevas los cuartos de la casa: lo que entra, lo que sale, las rifas de ${esc(S.settings.nombre2)}, inversiones y metas. Todo se guarda solo en tu navegador.</p></div><div class="btn-row"><button class="btn" id="addFirst">➕ Empezar</button><button class="btn" id="loadDemo">🧪 Cargar datos de ejemplo</button></div></div>` : ''}
  ${S.settings.ejemplo ? `<div class="tip alert-row"><span class="e">🧪</span><div><b>Estás viendo datos de EJEMPLO.</b> Cuando quieras empezar con lo tuyo, ve a Ajustes → "Borrar todo".</div></div>` : ''}
  <div class="page-head"><div><h1 class="page-title">Resumen de ${monthName(curMonth)}</h1><p class="muted">Así va la casa este mes</p></div>
  <div class="btn-row"><button class="btn success" data-quick="ingreso">➕ Ingreso</button><button class="btn danger" data-quick="gasto">➖ Gasto</button></div></div>
  <div class="grid g4 stats-row">
    ${stat('💵 Balance del mes', fmt(t.b, { sign: true }), t.b >= 0 ? 'Te sobró 😎' : 'Te pasaste 😬', 'hero')}
    ${stat('💰 Ingresos', `<span class="green">${fmt(t.i)}</span>`, prev.i ? `Mes pasado: ${fmt(prev.i)}` : '')}
    ${stat('🧾 Gastos', `<span class="red">${fmt(t.g)}</span>`, diffG !== null ? `${diffG >= 0 ? '▲' : '▼'} ${Math.abs(diffG)}% vs mes pasado` : '')}
    ${stat('🐷 Tasa de ahorro', `${t.i ? t.rate.toFixed(0) : 0}%`, `<div class="progress ${t.rate >= 20 ? 'ok' : t.rate >= 10 ? 'warn' : 'bad'}" style="margin-top:6px"><div style="width:${Math.max(0, Math.min(100, t.rate))}%"></div></div>`)}
  </div>
  <div class="grid g3 section-gap">
    <div class="card"><h3>🍩 Gastos por categoría</h3>${t.g ? `<div class="chart-box" style="height:180px"><canvas id="cCat"></canvas></div><div class="section-gap">${catTop(curMonth)}</div>` : empty('🧾', 'Sin gastos este mes')}</div>
    <div class="card" style="grid-column:span 2"><h3>📊 Tendencia (últimos 6 meses)</h3><div class="chart-box"><canvas id="cTrend"></canvas></div></div>
  </div>
  <div class="grid g3 section-gap">
    <div class="card"><h3>🏦 Patrimonio neto</h3>
      <div class="stat"><div class="value ${nw.total >= 0 ? 'green' : 'red'}">${fmt(nw.total)}</div></div>
      <div class="kv"><span>📈 Inversiones (valor actual)</span><b>${fmt(nw.inv)}</b></div>
      <div class="kv"><span>🐷 Metas de ahorro</span><b>${fmt(nw.metas)}</b></div>
      <div class="kv"><span>🛟 Fondo de emergencia</span><b>${fmt(nw.fondo)}</b></div>
      <div class="kv"><span>💵 Efectivo / cuentas</span><b>${fmt(nw.ef)}</b></div>
      <div class="kv"><span>💰 Me deben</span><b>${fmt(nw.meDeben)}</b></div>
      <div class="kv"><span>🤝 Deudas</span><b class="red">-${fmt(nw.deb)}</b></div>
    </div>
    <div class="card"><h3>⏰ Próximos pagos <button class="btn sm" data-v="pagos" data-go>Ver todo</button></h3>
      ${up.length ? `<div class="list">${up.map(u => `<div class="row ${u.d < 0 ? 'alert-row bad' : u.d <= 3 ? 'alert-row' : ''}"><div class="ic">${u.ic}</div><div class="info"><b>${esc(u.nombre)}</b><small>${u.d < 0 ? `Vencido hace ${-u.d} día(s)` : u.d === 0 ? '¡Hoy!' : `En ${u.d} día(s)`} · ${u.fecha.slice(8)}/${u.fecha.slice(5, 7)}</small></div>${u.monto ? `<div class="amt">${fmt(u.monto)}</div>` : ''}</div>`).join('')}</div>` : empty('😌', 'Nada pendiente pronto')}
    </div>
    <div class="card"><h3>💡 Ojo con esto</h3>
      ${alerts.map(a => `<div class="tip alert-row ${a.p > 100 ? 'bad' : ''}"><span class="e">${GASTO_CATS[a.c][0]}</span><div>${GASTO_CATS[a.c][1]}: <b>${a.p}%</b> del presupuesto (${fmt(a.g)} de ${fmt(a.v)})</div></div>`).join('')}
      ${tips.map(([e, x]) => `<div class="tip"><span class="e">${e}</span><div>${x}</div></div>`).join('') || (!alerts.length ? empty('✨', 'Agrega movimientos y aquí te doy consejos') : '')}
      ${t.g ? `<div class="section-gap"><b class="small muted">¿Quién pagó este mes?</b>${Object.entries(byWho).filter(([, v]) => v).map(([k, v]) => `<div class="kv"><span>${k === 'warmi' ? '🧔 ' + esc(S.settings.nombre1) : k === 'yudith' ? '👩 ' + esc(S.settings.nombre2) : '👫 Ambos'}</span><b>${fmt(v)} · ${pct(v, t.g)}%</b></div>`).join('')}</div>` : ''}
    </div>
  </div>
  ${mcWidget()}
  ${invWidget()}`;
};
function invWidget() {
  if (!S.inversiones.length) return '';
  const cs = S.inversiones.map(x => ({ x, c: invCalc(x) }));
  const recs = cs.filter(({ c }) => c.estado === 'recuperada' || c.estado === 'cerrada-gan'), enRec = cs.filter(({ c }) => c.estado === 'recuperando');
  const neta = cs.reduce((a, { x, c }) => a + toDOP(c.gananciaTotal, x.moneda), 0), falta = enRec.reduce((a, { x, c }) => a + toDOP(c.falta, x.moneda), 0);
  const next = enRec.filter(({ c }) => c.fechaEst).sort((a, b) => a.c.fechaEst.localeCompare(b.c.fechaEst))[0];
  return `<div class="card section-gap"><h3>📈 Tus inversiones <button class="btn sm" data-v="inversiones" data-go>Ver todo</button></h3>
    <div class="grid g4">
      <div class="stat"><div class="label">✅ Recuperadas</div><div class="value green">${recs.length}</div><div class="sub">de ${cs.length} inversiones</div></div>
      <div class="stat"><div class="label">⏳ En recuperación</div><div class="value">${enRec.length}</div><div class="sub">Faltan ${fmt(falta)}</div></div>
      <div class="stat"><div class="label">🏆 Ganancia neta total</div><div class="value ${neta >= 0 ? 'green' : 'red'}">${fmt(neta, { sign: true })}</div><div class="sub">Lo cobrado + valor actual − lo invertido</div></div>
      <div class="stat"><div class="label">🔜 Próxima en recuperarse</div><div class="value" style="font-size:1.05rem">${next ? esc(next.x.nombre) : '—'}</div><div class="sub">${next ? `~${fmtDate(next.c.fechaEst)} · ${Math.round(next.c.p)}% listo` : 'Anota ganancias para proyectar'}</div></div>
    </div>
    ${enRec.slice(0, 3).map(({ x, c }) => `<div class="budget-item"><div class="budget-top"><span>${INV_TIPOS[x.tipo].split(' ')[0]} ${esc(x.nombre)}</span><span>${fmtRaw(c.recuperado, x.moneda)} / ${fmtRaw(c.capital, x.moneda)} · <b>${Math.round(c.p)}%</b></span></div><div class="progress warn"><div style="width:${Math.min(100, Math.max(0, c.p))}%"></div></div></div>`).join('')}
  </div>`;
}
function catTop(m) {
  const cats = {}; inMonth(S.gastos, m).forEach(g => cats[g.categoria] = (cats[g.categoria] || 0) + toDOP(g.monto, g.moneda));
  const tot = Object.values(cats).reduce((a, b) => a + b, 0);
  return Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v], i) => `<div class="kv"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${PALETTE[i]};margin-right:6px"></i>${(GASTO_CATS[k] || GASTO_CATS.otros).join(' ')}</span><b>${pct(v, tot)}%</b></div>`).join('');
}
V.resumen.after = () => {
  const cats = {}; inMonth(S.gastos, curMonth).forEach(g => cats[g.categoria] = (cats[g.categoria] || 0) + toDOP(g.monto, g.moneda));
  const ents = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  if (ents.length) chart('cCat', { type: 'doughnut', data: { labels: ents.map(([k]) => (GASTO_CATS[k] || GASTO_CATS.otros).join(' ')), datasets: [{ data: ents.map(e => toView(e[1])), backgroundColor: PALETTE, borderWidth: 0 }] }, options: { maintainAspectRatio: false, cutout: '65%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + fmt(ents[c.dataIndex][1]) } } } } });
  const ms = [-5, -4, -3, -2, -1, 0].map(k => addMonths(curMonth, k)), tt = ms.map(totals);
  chart('cTrend', { type: 'bar', data: { labels: ms.map(m => MONTHS[+m.slice(5) - 1].slice(0, 3)), datasets: [
    { label: 'Ingresos', data: tt.map(t => toView(t.i)), backgroundColor: '#22c55e', borderRadius: 8 },
    { label: 'Gastos', data: tt.map(t => toView(t.g)), backgroundColor: '#f43f5e', borderRadius: 8 },
    { label: 'Balance', type: 'line', order: -1, data: tt.map(t => toView(t.b)), borderColor: '#7c5cff', backgroundColor: '#7c5cff', tension: .35, pointRadius: 4 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + fmt(S.settings.moneda === 'USD' ? c.raw * S.settings.tasa : c.raw) } } }, scales: { y: { ticks: { callback: v => (S.settings.moneda === 'USD' ? 'US$' : 'RD$') + Number(v).toLocaleString('es-DO', { notation: 'compact' }) } } } } });
  const a = $('#addFirst'); if (a) a.onclick = () => editGasto();
  const d = $('#loadDemo'); if (d) d.onclick = loadDemo;
};

/* Ingresos / Gastos */
function editIngreso(x = null) {
  form(x ? '✏️ Editar ingreso' : '💰 Nuevo ingreso', [
    { k: 'fuente', label: 'Fuente', type: 'select', options: INGRESO_SRCS, full: true },
    { k: 'desc', label: 'Descripción', ph: 'Ej: Pago quincena, suscripciones de Fluye…', full: true },
    { k: 'monto', label: 'Monto', type: 'number', req: true }, monedaF,
    { k: 'fecha', label: 'Fecha', type: 'date', def: curMonth === todayStr().slice(0, 7) ? todayStr() : curMonth + '-01', req: true },
    { k: 'quien', label: '¿De quién?', type: 'select', options: QUIEN, def: 'warmi' },
    { k: 'recurrente', label: '🔁 Se repite cada mes', type: 'check', full: true }
  ], x || {}, v => { if (x) Object.assign(x, v); else S.ingresos.push({ id: uid(), ...v }); toast('💰 Ingreso guardado'); });
}
function editGasto(x = null) {
  form(x ? '✏️ Editar gasto' : '🧾 Nuevo gasto', [
    { k: 'categoria', label: 'Categoría', type: 'select', options: GASTO_CATS, full: true },
    { k: 'desc', label: 'Descripción', ph: 'Ej: Compra del colmado, factura de luz…', full: true },
    { k: 'monto', label: 'Monto', type: 'number', req: true }, monedaF,
    { k: 'fecha', label: 'Fecha', type: 'date', def: curMonth === todayStr().slice(0, 7) ? todayStr() : curMonth + '-01', req: true },
    { k: 'quien', label: '¿Quién pagó?', type: 'select', options: QUIEN, def: 'ambos' },
    { k: 'recurrente', label: '🔁 Gasto fijo que se repite cada mes', type: 'check', full: true }
  ], x || {}, v => { if (x) Object.assign(x, v); else S.gastos.push({ id: uid(), ...v }); toast('🧾 Gasto guardado'); });
}
let filt = { q: '', cat: '', quien: '' };
function movView(kind) {
  const isI = kind === 'ingresos', arr = S[kind], cats = isI ? INGRESO_SRCS : GASTO_CATS, ck = isI ? 'fuente' : 'categoria';
  let items = inMonth(arr, curMonth).filter(x => (!filt.cat || x[ck] === filt.cat) && (!filt.quien || x.quien === filt.quien) && (!filt.q || (x.desc || '').toLowerCase().includes(filt.q.toLowerCase())));
  items.sort((a, b) => b.fecha.localeCompare(a.fecha));
  const tot = sumDOP(items), all = sumDOP(inMonth(arr, curMonth));
  const groups = {}; inMonth(arr, curMonth).forEach(x => groups[x[ck]] = (groups[x[ck]] || 0) + toDOP(x.monto, x.moneda));
  const recPrev = inMonth(arr, addMonths(curMonth, -1)).filter(x => x.recurrente).length;
  return `<div class="page-head"><div><h1 class="page-title">${isI ? '💰 Ingresos' : '🧾 Gastos'}</h1><p class="muted">${monthName(curMonth)} · Total: <b class="${isI ? 'green' : 'red'}">${fmt(all)}</b></p></div>
    <div class="btn-row">${recPrev ? `<button class="btn" id="copyRec">🔁 Copiar ${recPrev} fijo(s) del mes pasado</button>` : ''}<button class="btn primary" id="addMov">➕ ${isI ? 'Nuevo ingreso' : 'Nuevo gasto'}</button></div></div>
  <div class="grid g3">
    <div class="card" style="grid-column:span 2">
      <div class="filters"><input id="fq" placeholder="🔎 Buscar…" value="${esc(filt.q)}"><select id="fcat"><option value="">Todas las ${isI ? 'fuentes' : 'categorías'}</option>${opts(cats, filt.cat)}</select><select id="fquien"><option value="">Todos</option>${opts(QUIEN, filt.quien)}</select></div>
      ${items.length ? `<div class="list">${items.map(x => { const c = cats[x[ck]] || cats.otros; return `<div class="row"><div class="ic">${c[0]}</div><div class="info"><b>${esc(x.desc || c[1])}</b><small>${x.fecha.slice(8)}/${x.fecha.slice(5, 7)} · ${c[1]} · ${QUIEN[x.quien] || ''} ${x.recurrente ? '· 🔁' : ''}</small></div><div class="amt ${isI ? 'green' : 'red'}">${isI ? '+' : '-'}${fmt(toDOP(x.monto, x.moneda))}${x.moneda === 'USD' ? `<br><small class="muted">${fmtRaw(x.monto, 'USD')}</small>` : ''}</div><div class="acts"><button data-ed="${x.id}" title="Editar">✏️</button><button data-del="${x.id}" title="Borrar">🗑️</button></div></div>`; }).join('')}</div>${filt.q || filt.cat || filt.quien ? `<p class="muted small">Filtrado: ${fmt(tot)}</p>` : ''}` : empty(isI ? '💸' : '🧾', `No hay ${kind} en ${monthName(curMonth)}`, `<button class="btn primary" id="addMov2">➕ Agregar</button>`)}
    </div>
    <div class="card"><h3>${isI ? '🌊 Por fuente' : '📂 Por categoría'}</h3>
      ${Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="budget-item"><div class="budget-top"><span>${(cats[k] || cats.otros)[0]} ${(cats[k] || cats.otros)[1]}</span><b>${fmt(v)}</b></div><div class="progress"><div style="width:${pct(v, all)}%"></div></div></div>`).join('') || empty('📊', 'Sin datos')}
    </div>
  </div>`;
}
function movAfter(kind) {
  const isI = kind === 'ingresos', ed = isI ? editIngreso : editGasto;
  ['#addMov', '#addMov2'].forEach(s => { const b = $(s); if (b) b.onclick = () => ed(); });
  $('#fq').oninput = e => { filt.q = e.target.value; render(); const el = $('#fq'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); };
  $('#fcat').onchange = e => { filt.cat = e.target.value; render(); };
  $('#fquien').onchange = e => { filt.quien = e.target.value; render(); };
  document.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => ed(S[kind].find(x => x.id === b.dataset.ed)));
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => confirmDo('Se borrará este movimiento.', () => { S[kind] = S[kind].filter(x => x.id !== b.dataset.del); save(); render(); toast('🗑️ Borrado'); }));
  const c = $('#copyRec'); if (c) c.onclick = () => {
    const prev = inMonth(S[kind], addMonths(curMonth, -1)).filter(x => x.recurrente); let n = 0;
    prev.forEach(x => { const exists = inMonth(S[kind], curMonth).some(y => y.desc === x.desc && (y.categoria || y.fuente) === (x.categoria || x.fuente)); if (!exists) { S[kind].push({ ...x, id: uid(), fecha: dueDate(x.fecha.slice(8), curMonth) }); n++; } });
    save(); render(); toast(n ? `🔁 ${n} copiado(s)` : 'Ya estaban copiados');
  };
}
V.ingresos = () => movView('ingresos'); V.ingresos.after = () => movAfter('ingresos');
V.gastos = () => movView('gastos'); V.gastos.after = () => movAfter('gastos');

/* Presupuesto */
V.presupuesto = () => {
  const g = {}; inMonth(S.gastos, curMonth).forEach(x => g[x.categoria] = (g[x.categoria] || 0) + toDOP(x.monto, x.moneda));
  const totB = Object.values(S.presupuestos).reduce((a, b) => a + num(b), 0), totG = Object.entries(g).filter(([k]) => num(S.presupuestos[k])).reduce((a, [, v]) => a + v, 0);
  const t = totals(curMonth);
  const rows = Object.keys(GASTO_CATS).map(k => ({ k, b: num(S.presupuestos[k]), g: g[k] || 0 })).filter(r => r.b || r.g).sort((a, b) => (b.b ? b.g / b.b : 9) - (a.b ? a.g / a.b : 9));
  return `<div class="page-head"><div><h1 class="page-title">🎯 Presupuesto mensual</h1><p class="muted">Ponle un tope a cada categoría y te aviso cuando te estés pasando</p></div><div class="btn-row"><button class="btn" id="b503020">🧮 Sugerir 50/30/20</button><button class="btn primary" id="editB">✏️ Editar presupuesto</button></div></div>
  <div class="grid g3 stats-row">${stat('🎯 Presupuestado', fmt(totB))}${stat('🧾 Gastado (en categorías con tope)', fmt(totG), `${pct(totG, totB)}% usado`)}${stat('💵 Queda disponible', `<span class="${totB - totG >= 0 ? 'green' : 'red'}">${fmt(totB - totG)}</span>`, t.i ? `Ingresos del mes: ${fmt(t.i)}` : '')}</div>
  <div class="card section-gap">${rows.length ? rows.map(r => { const p = r.b ? pct(r.g, r.b) : 0, c = !r.b ? '' : p > 100 ? 'bad' : p >= 80 ? 'warn' : 'ok'; return `<div class="budget-item"><div class="budget-top"><span>${GASTO_CATS[r.k][0]} <b>${GASTO_CATS[r.k][1]}</b> ${!r.b ? '<span class="chip">sin tope</span>' : p > 100 ? '<span class="chip bad">¡Te pasaste!</span>' : p >= 80 ? '<span class="chip warn">Cuidado</span>' : '<span class="chip ok">Bien</span>'}</span><span>${fmt(r.g)} ${r.b ? `/ ${fmt(r.b)} · <b>${p}%</b>` : ''}</span></div><div class="progress ${c}"><div style="width:${Math.min(100, r.b ? p : 100)}%"></div></div>${r.b ? `<small class="muted">${r.b - r.g >= 0 ? `Te quedan ${fmt(r.b - r.g)}` : `Pasado por ${fmt(r.g - r.b)}`}</small>` : ''}</div>`; }).join('') : empty('🎯', 'Aún no tienes presupuesto. ¡Ponle tope a tus gastos!', '<button class="btn primary" id="editB2">✏️ Crear presupuesto</button>')}</div>`;
};
V.presupuesto.after = () => {
  const ed = () => form('🎯 Presupuesto mensual (en RD$)', Object.entries(GASTO_CATS).map(([k, [e, l]]) => ({ k, label: `${e} ${l}`, type: 'number', ph: '0' })), Object.fromEntries(Object.entries(S.presupuestos).map(([k, v]) => [k, v || ''])), v => { S.presupuestos = Object.fromEntries(Object.entries(v).filter(([, x]) => x > 0)); toast('🎯 Presupuesto guardado'); });
  $('#editB').onclick = ed; const b2 = $('#editB2'); if (b2) b2.onclick = ed;
  $('#b503020').onclick = () => {
    const i = totals(curMonth).i || totals(addMonths(curMonth, -1)).i;
    if (!i) return toast('Primero registra tus ingresos del mes');
    modal(`<h2>🧮 Regla 50/30/20</h2><p>Con ingresos de <b>${fmt(i)}</b>:</p><div class="kv"><span>🏠 50% Necesidades (luz, agua, comida, alquiler…)</span><b>${fmt(i * .5)}</b></div><div class="kv"><span>🎉 30% Gustos (salidas, suscripciones, ropa…)</span><b>${fmt(i * .3)}</b></div><div class="kv"><span>🐷 20% Ahorro e inversión</span><b class="green">${fmt(i * .2)}</b></div><p class="muted small">Úsalo como guía para repartir tu presupuesto por categoría.</p><div class="modal-actions"><button class="btn primary" data-x>Entendido</button></div>`);
    $('#modal [data-x]').onclick = closeModal;
  };
};

/* Pagos fijos, suscripciones y calendario */
function editPago(x = null) {
  form(x ? '✏️ Editar pago fijo' : '📅 Nuevo pago fijo / suscripción', [
    { k: 'nombre', label: 'Nombre', req: true, ph: 'Ej: EDESUR, Claro, Netflix, VPS…', full: true },
    { k: 'tipo', label: 'Tipo', type: 'select', options: { fijo: '📌 Pago fijo mensual', suscripcion: '📺 Suscripción' } },
    { k: 'categoria', label: 'Categoría', type: 'select', options: GASTO_CATS },
    { k: 'monto', label: 'Monto', type: 'number', req: true }, monedaF,
    { k: 'dia', label: 'Día de pago (1-31)', type: 'number', req: true, def: 1 },
    { k: 'quien', label: '¿Quién lo paga?', type: 'select', options: QUIEN, def: 'ambos' },
    { k: 'activo', label: '✅ Activo', type: 'check', def: true, full: true }
  ], x || {}, v => { if (x) Object.assign(x, v); else S.pagos.push({ id: uid(), pagados: [], ...v }); toast('📅 Guardado'); },
  x ? '<button class="btn danger" id="delPago" style="margin-right:auto">🗑️ Borrar</button>' : '');
  const d = $('#delPago'); if (d) d.onclick = () => confirmDo('Se borrará este pago fijo.', () => { S.pagos = S.pagos.filter(p => p.id !== x.id); save(); render(); });
}
V.pagos = () => {
  const m = curMonth, act = S.pagos.filter(p => p.activo !== false);
  const totFijo = act.reduce((a, p) => a + toDOP(p.monto, p.moneda), 0), subs = act.filter(p => p.tipo === 'suscripcion');
  const pagadoMes = act.filter(p => (p.pagados || []).includes(m)).reduce((a, p) => a + toDOP(p.monto, p.moneda), 0);
  const row = p => { const paid = (p.pagados || []).includes(m), f = dueDate(p.dia, m), d = daysUntil(f), c = GASTO_CATS[p.categoria] || GASTO_CATS.otros;
    const st = paid ? '<span class="chip ok">✓ Pagado</span>' : d < 0 ? `<span class="chip bad">Vencido ${-d}d</span>` : d <= 3 ? `<span class="chip warn">${d === 0 ? 'Hoy' : `En ${d}d`}</span>` : `<span class="chip">Día ${p.dia}</span>`;
    return `<div class="row ${p.activo === false ? 'muted' : ''}"><div class="ic">${c[0]}</div><div class="info"><b>${esc(p.nombre)}</b><small>${p.tipo === 'suscripcion' ? '📺 Suscripción' : '📌 Fijo'} · día ${p.dia} · ${QUIEN[p.quien] || ''} ${p.activo === false ? '· pausado' : ''}</small><div>${st}</div></div><div class="amt">${fmtRaw(p.monto, p.moneda)}</div><div class="acts" style="flex-direction:column">${p.activo !== false ? `<button data-pay="${p.id}" title="${paid ? 'Desmarcar' : 'Marcar pagado'}">${paid ? '↩️' : '✅'}</button>` : ''}<button data-edp="${p.id}" title="Editar">✏️</button></div></div>`; };
  return `<div class="page-head"><div><h1 class="page-title">📅 Pagos fijos, suscripciones y calendario</h1><p class="muted">Que no se te pase ninguna factura en ${monthName(m)}</p></div><button class="btn primary" id="addPago">➕ Nuevo pago fijo</button></div>
  <div class="grid g4 stats-row">${stat('📌 Total fijo al mes', fmt(totFijo))}${stat('✅ Pagado este mes', `<span class="green">${fmt(pagadoMes)}</span>`, `${pct(pagadoMes, totFijo)}%`)}${stat('⏳ Falta por pagar', `<span class="red">${fmt(totFijo - pagadoMes)}</span>`)}${stat('📺 Suscripciones', fmt(subs.reduce((a, p) => a + toDOP(p.monto, p.moneda), 0)), `${subs.length} activas · ${fmt(subs.reduce((a, p) => a + toDOP(p.monto, p.moneda), 0) * 12)}/año`)}</div>
  <div class="grid g2 section-gap">
    <div class="card"><h3>📌 Pagos del mes</h3>${S.pagos.filter(p => p.tipo !== 'suscripcion').length ? `<div class="list">${S.pagos.filter(p => p.tipo !== 'suscripcion').sort((a, b) => a.dia - b.dia).map(row).join('')}</div>` : empty('📌', 'Agrega la luz, agua, internet, alquiler…')}</div>
    <div class="card"><h3>📺 Suscripciones</h3>${subs.length || S.pagos.some(p => p.tipo === 'suscripcion') ? `<div class="list">${S.pagos.filter(p => p.tipo === 'suscripcion').sort((a, b) => a.dia - b.dia).map(row).join('')}</div>` : empty('📺', 'Netflix, Spotify, hosting, dominios, ChatGPT…')}</div>
  </div>
  <div class="card section-gap"><h3>🗓️ Calendario de ${monthName(m)}</h3>${calendar(m)}<div class="legend"><span><i style="background:rgba(124,92,255,.5)"></i>Pago fijo</span><span><i style="background:rgba(34,197,94,.5)"></i>Pagado</span><span><i style="background:rgba(244,63,94,.5)"></i>Cuota de deuda</span><span><i style="background:rgba(236,72,153,.5)"></i>Sorteo de rifa</span></div></div>`;
};
function calendar(m) {
  const [y, mo] = m.split('-').map(Number), first = new Date(y, mo - 1, 1).getDay(), dim = daysInMonth(m), ev = {};
  const add = (d, h) => (ev[d] = ev[d] || []).push(h);
  S.pagos.filter(p => p.activo !== false).forEach(p => add(Math.min(num(p.dia), dim), `<div class="ev ${(p.pagados || []).includes(m) ? 'paid' : ''}" title="${esc(p.nombre)}">${esc(p.nombre)}</div>`));
  S.deudas.filter(d => d.tipo !== 'medeben' && num(d.dia) && deudaPend(d) > 0).forEach(d => add(Math.min(num(d.dia), dim), `<div class="ev deuda ${(d.pagosMes || []).includes(m) ? 'paid' : ''}">${esc(d.nombre)}</div>`));
  S.rifas.filter(r => monthOf(r.fecha) === m).forEach(r => add(+r.fecha.slice(8), `<div class="ev rifa">🎟️ ${esc(r.nombre)}</div>`));
  let h = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < first; i++) h += '<div class="day out"></div>';
  for (let d = 1; d <= dim; d++) h += `<div class="day ${`${m}-${pad(d)}` === todayStr() ? 'today' : ''}"><div class="d">${d}</div>${(ev[d] || []).join('')}</div>`;
  return `<div class="cal">${h}</div>`;
}
V.pagos.after = () => {
  $('#addPago').onclick = () => editPago();
  document.querySelectorAll('[data-edp]').forEach(b => b.onclick = () => editPago(S.pagos.find(p => p.id === b.dataset.edp)));
  document.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => {
    const p = S.pagos.find(x => x.id === b.dataset.pay); p.pagados = p.pagados || [];
    if (p.pagados.includes(curMonth)) { p.pagados = p.pagados.filter(x => x !== curMonth); S.gastos = S.gastos.filter(g => !(g.pagoId === p.id && monthOf(g.fecha) === curMonth)); toast('↩️ Desmarcado'); }
    else { p.pagados.push(curMonth); S.gastos.push({ id: uid(), pagoId: p.id, categoria: p.categoria, desc: p.nombre, monto: p.monto, moneda: p.moneda, fecha: dueDate(p.dia, curMonth), quien: p.quien || 'ambos', recurrente: false }); toast('✅ Pagado y anotado en gastos'); }
    save(); render();
  });
};

/* Rifas */
function editRifa(x = null) {
  form(x ? '✏️ Editar rifa' : '🎟️ Nueva rifa', [
    { k: 'nombre', label: 'Nombre de la rifa', req: true, ph: 'Ej: Rifa del Air Fryer', full: true },
    { k: 'premio', label: 'Premio', req: true, ph: 'Ej: Air Fryer Ninja 5.5L', full: true },
    { k: 'costoPremio', label: 'Costo del premio (RD$)', type: 'number', req: true },
    { k: 'precio', label: 'Precio por número (RD$)', type: 'number', req: true },
    { k: 'cantidad', label: 'Cantidad de números', type: 'number', req: true, def: 100 },
    { k: 'inicio', label: 'Empieza en el número', type: 'select', options: { 0: '00 (00-99)', 1: '1' }, def: '0' },
    { k: 'fecha', label: 'Fecha del sorteo', type: 'date', req: true },
    { k: 'loteria', label: 'Juega con (opcional)', ph: 'Ej: Lotería Nacional, Leidsa…' },
    { k: 'notas', label: 'Notas', type: 'textarea' }
  ], x || {}, v => { v.cantidad = Math.max(1, Math.min(1000, Math.round(v.cantidad))); if (x) Object.assign(x, v); else { const r = { id: uid(), numeros: {}, ganador: null, ...v }; S.rifas.push(r); openRifa = r.id; } toast('🎟️ Rifa guardada'); },
  x ? '<button class="btn danger" id="delRifa" style="margin-right:auto">🗑️ Borrar</button>' : '');
  const d = $('#delRifa'); if (d) d.onclick = () => confirmDo('Se borrará la rifa y todos sus números.', () => { S.rifas = S.rifas.filter(r => r.id !== x.id); openRifa = null; save(); render(); });
}
const rifaNums = r => { const st = +(r.inicio || 0), w = String(st + r.cantidad - 1).length; return Array.from({ length: r.cantidad }, (_, i) => String(st + i).padStart(Math.max(2, w), '0')); };
const rifaStats = r => { const ns = Object.values(r.numeros || {}); const vend = ns.length, pag = ns.filter(n => n.pagado).length, p = num(r.precio), c = num(r.costoPremio);
  return { vend, pag, libres: r.cantidad - vend, recaudado: pag * p, pendiente: (vend - pag) * p, proy: r.cantidad * p - c, real: pag * p - c, punto: p ? Math.ceil(c / p) : 0 }; };
V.rifas = () => {
  if (openRifa) { const r = S.rifas.find(x => x.id === openRifa); if (r) return rifaDetail(r); openRifa = null; }
  const tot = S.rifas.reduce((a, r) => { const s = rifaStats(r); a.g += r.ganador ? s.real : 0; a.r += s.recaudado; return a; }, { g: 0, r: 0 });
  return `<div class="page-head"><div><h1 class="page-title">🎟️ Rifas de ${esc(S.settings.nombre2)}</h1><p class="muted">Controla números vendidos, quién pagó y saca el ganador</p></div><button class="btn primary" id="addRifa">➕ Nueva rifa</button></div>
  <div class="grid g3 stats-row">${stat('🎟️ Rifas', S.rifas.length, `${S.rifas.filter(r => !r.ganador).length} activas`)}${stat('💵 Total cobrado', fmt(tot.r))}${stat('🏆 Ganancia (rifas terminadas)', `<span class="${tot.g >= 0 ? 'green' : 'red'}">${fmt(tot.g)}</span>`, '', 'hero')}</div>
  <div class="grid g3 section-gap">${S.rifas.length ? S.rifas.slice().reverse().map(r => { const s = rifaStats(r), d = daysUntil(r.fecha || todayStr()); return `<div class="card rifa-card" data-rifa="${r.id}"><h3>🎁 ${esc(r.nombre)} ${r.ganador ? '<span class="chip ok">🏆 Terminada</span>' : d < 0 ? '<span class="chip bad">Pendiente sorteo</span>' : `<span class="chip brand">${d === 0 ? '¡Hoy!' : `En ${d} días`}</span>`}</h3><p class="muted small" style="margin:0 0 10px">${esc(r.premio)} · ${fmtRaw(r.precio, 'DOP')} c/u · sorteo ${r.fecha ? r.fecha.split('-').reverse().join('/') : '—'}</p><div class="budget-top"><span>${s.vend}/${r.cantidad} vendidos</span><b>${pct(s.vend, r.cantidad)}%</b></div><div class="progress ${s.vend >= s.punto ? 'ok' : 'warn'}"><div style="width:${pct(s.vend, r.cantidad)}%"></div></div><div class="kv section-gap"><span>Cobrado</span><b class="green">${fmt(s.recaudado)}</b></div><div class="kv"><span>Ganancia real hoy</span><b class="${s.real >= 0 ? 'green' : 'red'}">${fmt(s.real)}</b></div>${r.ganador ? `<div class="kv"><span>🏆 Ganó</span><b>#${esc(r.ganador)} ${esc((r.numeros[r.ganador] || {}).nombre || '')}</b></div>` : ''}</div>`; }).join('') : `<div class="card" style="grid-column:1/-1">${empty('🎟️', `${esc(S.settings.nombre2)} todavía no tiene rifas aquí. ¡Crea la primera!`, '<button class="btn primary" id="addRifa2">➕ Crear rifa</button>')}</div>`}</div>`;
};
function rifaDetail(r) {
  const s = rifaStats(r), f = r._f || 'todos';
  const nums = rifaNums(r);
  const buyers = {}; Object.entries(r.numeros).forEach(([n, v]) => { const k = (v.nombre || '¿?').trim().toLowerCase(); (buyers[k] = buyers[k] || { nombre: v.nombre || '¿?', tel: v.tel, nums: [], debe: 0 }).nums.push(n); if (!v.pagado) buyers[k].debe += num(r.precio); });
  return `<div class="page-head"><div><button class="btn sm" id="backRifas">‹ Rifas</button><h1 class="page-title" style="margin-top:8px">🎁 ${esc(r.nombre)}</h1><p class="muted">${esc(r.premio)} · ${fmtRaw(r.precio, 'DOP')} por número · Sorteo: ${r.fecha ? r.fecha.split('-').reverse().join('/') : '—'} ${r.loteria ? '· ' + esc(r.loteria) : ''}</p></div>
  <div class="btn-row"><button class="btn" id="shareRifa">📋 Copiar números libres</button><button class="btn" id="editRifa">✏️ Editar</button><button class="btn primary" id="drawRifa">🎲 Sacar ganador</button></div></div>
  <div class="grid g4 stats-row">${stat('🎟️ Vendidos', `${s.vend}/${r.cantidad}`, `${s.libres} libres · ${s.pag} pagados`)}${stat('💵 Cobrado', `<span class="green">${fmt(s.recaudado)}</span>`, `Por cobrar: ${fmt(s.pendiente)}`)}${stat('📊 Ganancia proyectada', fmt(s.proy), `Si se venden todos · premio cuesta ${fmtRaw(r.costoPremio, 'DOP')}`)}${stat('🏆 Ganancia real', fmt(s.real), s.vend >= s.punto ? '✅ Ya pasaste el punto de equilibrio' : `Necesitas vender ${s.punto - s.pag} pagados más para cubrir el premio`, 'hero')}</div>
  ${r.ganador ? `<div class="winner-box"><div>🏆 ¡Número ganador!</div><div class="n">#${esc(r.ganador)}</div><div>${esc((r.numeros[r.ganador] || {}).nombre || 'Número no vendido')} ${(r.numeros[r.ganador] || {}).tel ? '· 📞 ' + esc(r.numeros[r.ganador].tel) : ''}</div>${!r.ingresoRegistrado ? `<button class="btn section-gap" id="regRifa" style="background:rgba(255,255,255,.2);color:#fff;border-color:rgba(255,255,255,.4)">💰 Anotar ganancia en ingresos</button>` : '<small>✓ Ganancia anotada en ingresos</small>'}</div>` : ''}
  <div class="grid g3 section-gap">
    <div class="card" style="grid-column:span 2"><h3>🔢 Números <span class="filters" style="margin:0"><select id="rifaF"><option value="todos">Todos</option><option value="libres" ${f === 'libres' ? 'selected' : ''}>Libres</option><option value="apartados" ${f === 'apartados' ? 'selected' : ''}>Apartados (sin pagar)</option><option value="pagados" ${f === 'pagados' ? 'selected' : ''}>Pagados</option></select></span></h3>
      <div class="legend"><span><i style="background:var(--card2);border:1px solid var(--line)"></i>Libre</span><span><i style="background:var(--yellow)"></i>Apartado</span><span><i style="background:var(--green)"></i>Pagado</span><span>👆 Toca un número para venderlo</span></div>
      <div class="num-grid" id="numGrid">${nums.filter(n => { const v = r.numeros[n]; return f === 'todos' || (f === 'libres' && !v) || (f === 'apartados' && v && !v.pagado) || (f === 'pagados' && v && v.pagado); }).map(n => { const v = r.numeros[n]; return `<div class="num ${v ? (v.pagado ? 'paid' : 'sold') : ''} ${r.ganador === n ? 'winner' : ''}" data-n="${n}" title="${v ? esc(v.nombre) : 'Libre'}">${n}</div>`; }).join('')}</div>
    </div>
    <div class="card"><h3>👥 Compradores (${Object.keys(buyers).length})</h3>${Object.values(buyers).length ? `<div class="list">${Object.values(buyers).sort((a, b) => b.debe - a.debe).map(b => `<div class="row"><div class="ic">${b.debe ? '⏳' : '✅'}</div><div class="info"><b>${esc(b.nombre)}</b><small>#${b.nums.join(', #')} ${b.tel ? `· <a href="https://wa.me/${esc(b.tel.replace(/\D/g, '').replace(/^(?=[89]\d{9}$)/, '1'))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</small></div><div class="amt ${b.debe ? 'red' : 'green'}">${b.debe ? 'Debe ' + fmtRaw(b.debe, 'DOP') : 'Pagó'}</div></div>`).join('')}</div>` : empty('👥', 'Nadie ha comprado todavía')}</div>
  </div>`;
}
function sellNumber(r, n) {
  const v = r.numeros[n] || {};
  form(`🎟️ Número #${n}`, [
    { k: 'nombre', label: 'Nombre del comprador', req: true, full: true, ph: 'Ej: Doña Carmen' },
    { k: 'tel', label: 'Teléfono / WhatsApp', type: 'tel', ph: '809-555-0000', full: true },
    { k: 'pagado', label: '💵 Ya pagó', type: 'check', full: true }
  ], v, out => { r.numeros[n] = out; toast(out.pagado ? `✅ #${n} pagado` : `⏳ #${n} apartado`); },
  r.numeros[n] ? '<button class="btn danger" id="freeNum" style="margin-right:auto">🔓 Liberar</button>' : '');
  const fr = $('#freeNum'); if (fr) fr.onclick = () => { delete r.numeros[n]; save(); closeModal(); render(); toast(`🔓 #${n} liberado`); };
}
function drawWinner(r) {
  const sold = Object.entries(r.numeros); const paid = sold.filter(([, v]) => v.pagado);
  if (!sold.length) return toast('No hay números vendidos todavía');
  modal(`<h2>🎲 Sacar ganador</h2><p>¿De dónde sacamos el número?</p><div class="list"><button class="btn primary" data-pool="paid" ${paid.length ? '' : 'disabled'}>✅ Solo números pagados (${paid.length})</button><button class="btn" data-pool="sold">🎟️ Todos los vendidos (${sold.length})</button><button class="btn" data-pool="all">🔢 Cualquier número (${r.cantidad}) — simular lotería</button></div><p class="muted small">Si la rifa juega con la lotería, mejor anota el número que salió con "Anotar ganador manual".</p><div class="modal-actions"><button class="btn" data-manual>✍️ Anotar ganador manual</button><button class="btn" data-x>Cancelar</button></div>`);
  $('#modal [data-x]').onclick = closeModal;
  $('#modal [data-manual]').onclick = () => form('✍️ Número ganador', [{ k: 'n', label: 'Número que salió', req: true }], {}, v => { const n = rifaNums(r).find(x => +x === +v.n) || v.n; r.ganador = n; setTimeout(confetti, 200); });
  document.querySelectorAll('#modal [data-pool]').forEach(b => b.onclick = () => {
    const pool = b.dataset.pool === 'paid' ? paid.map(x => x[0]) : b.dataset.pool === 'sold' ? sold.map(x => x[0]) : rifaNums(r);
    closeModal(); r._f = 'todos'; render();
    const winner = pool[Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * pool.length)];
    let i = 0, delay = 50; const cells = [...document.querySelectorAll('#numGrid .num')];
    const step = () => {
      cells.forEach(c => c.classList.remove('flash'));
      if (delay > 380) { r.ganador = winner; save(); render(); confetti(); toast(`🏆 ¡Ganó el #${winner}!`); return; }
      const pick = pool[Math.floor(Math.random() * pool.length)]; const el = cells.find(c => c.dataset.n === pick); if (el) el.classList.add('flash');
      i++; delay *= 1.07; setTimeout(step, delay);
    };
    step();
  });
}
V.rifas.after = () => {
  ['#addRifa', '#addRifa2'].forEach(s => { const b = $(s); if (b) b.onclick = () => editRifa(); });
  document.querySelectorAll('[data-rifa]').forEach(c => c.onclick = () => { openRifa = c.dataset.rifa; render(); scrollTo({ top: 0 }); });
  if (!openRifa) return;
  const r = S.rifas.find(x => x.id === openRifa); if (!r) return;
  $('#backRifas').onclick = () => { openRifa = null; render(); };
  $('#editRifa').onclick = () => editRifa(r);
  $('#drawRifa').onclick = () => r.ganador ? confirmDo(`Ya hay ganador (#${r.ganador}). ¿Sortear de nuevo?`, () => { r.ganador = null; save(); drawWinner(r); }) : drawWinner(r);
  $('#rifaF').onchange = e => { r._f = e.target.value; render(); };
  $('#numGrid').onclick = e => { const n = e.target.closest('[data-n]'); if (n) sellNumber(r, n.dataset.n); };
  $('#shareRifa').onclick = () => {
    const libres = rifaNums(r).filter(n => !r.numeros[n]);
    const txt = `🎟️ *${r.nombre}*\n🎁 Premio: ${r.premio}\n💵 ${fmtRaw(r.precio, 'DOP')} por número\n📅 Sorteo: ${r.fecha ? r.fecha.split('-').reverse().join('/') : ''}${r.loteria ? ' con ' + r.loteria : ''}\n\n✅ Números disponibles (${libres.length}):\n${libres.join(' · ')}`;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('📋 Copiado, pégalo en WhatsApp')).catch(() => { modal(`<h2>📋 Copia este texto</h2><textarea style="width:100%;height:240px" class="form">${esc(txt)}</textarea><div class="modal-actions"><button class="btn primary" data-x>Listo</button></div>`); $('#modal [data-x]').onclick = closeModal; });
  };
  const rg = $('#regRifa'); if (rg) rg.onclick = () => { const s = rifaStats(r); S.ingresos.push({ id: uid(), fuente: 'rifas', desc: `Ganancia rifa: ${r.nombre}`, monto: s.real, moneda: 'DOP', fecha: r.fecha || todayStr(), quien: 'yudith' }); r.ingresoRegistrado = true; save(); render(); toast('💰 Anotado en ingresos'); };
};

/* Inversiones */
const MODO_MERCADO = ['certificado', 'acciones', 'cripto', 'coop'];
const invModo = x => x.modo || (MODO_MERCADO.includes(x.tipo) ? 'mercado' : 'retornos');
const MOV_TIPOS = { retorno: ['💵', 'Ganancia / retorno'], aporte: ['➕', 'Aporte adicional'], gasto: ['🧾', 'Gasto de la inversión'] };
const monthsBetween = (a, b) => Math.max(0, (new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / (864e5 * 30.44));
const addDays = (s, d) => { const t = new Date(s + 'T00:00:00'); t.setDate(t.getDate() + Math.round(d)); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const fmtDate = s => s ? s.split('-').reverse().join('/') : '—';
const durTxt = days => days < 45 ? `${Math.round(days)} días` : `${(days / 30.44).toFixed(1).replace('.0', '')} meses`;
function invCalc(x) {
  const mov = (x.mov || []).slice().sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
  const inicial = num(x.invertido), aportes = mov.filter(m => m.tipo === 'aporte').reduce((a, m) => a + num(m.monto), 0);
  const retornos = mov.filter(m => m.tipo === 'retorno').reduce((a, m) => a + num(m.monto), 0), gastos = mov.filter(m => m.tipo === 'gasto').reduce((a, m) => a + num(m.monto), 0);
  const capital = inicial + aportes, cerrada = !!x.cerrada, final = cerrada ? num(x.cerrada.valor) : 0;
  const recuperado = retornos - gastos + final, modo = invModo(x), actual = cerrada ? 0 : num(x.actual);
  // fecha de recuperación: primer momento en que lo recuperado >= lo invertido
  let cap = inicial, rec = 0, fechaRec = null;
  const evs = mov.map(m => ({ f: m.fecha, t: m.tipo, v: num(m.monto) })); if (cerrada) evs.push({ f: x.cerrada.fecha, t: 'cierre', v: final });
  evs.sort((a, b) => (a.f || '').localeCompare(b.f || '')).forEach(e => { if (e.t === 'aporte') cap += e.v; else if (e.t === 'gasto') rec -= e.v; else rec += e.v; if (!fechaRec && cap > 0 && rec >= cap && (e.t === 'retorno' || e.t === 'cierre')) fechaRec = e.f; });
  if (fechaRec && rec < cap) fechaRec = null;
  const recuperada = capital > 0 && recuperado >= capital;
  const falta = Math.max(0, capital - recuperado), p = capital ? recuperado / capital * 100 : 0;
  const inicio = x.fecha || (mov[0] && mov[0].fecha) || todayStr();
  const mesesTransc = monthsBetween(inicio, cerrada ? x.cerrada.fecha : todayStr());
  const promMes = retornos > 0 ? Math.round((retornos - gastos) / Math.max(1, mesesTransc)) : 0, esperado = num(x.esperadoMes);
  const ritmo = promMes > 0 ? promMes : esperado, mesesFalta = !recuperada && !cerrada && ritmo > 0 ? falta / ritmo : null;
  const valorTotal = recuperado + actual, gananciaTotal = valorTotal - capital;
  let estado; if (cerrada) estado = recuperada ? 'cerrada-gan' : 'perdida'; else if (modo === 'mercado') estado = valorTotal >= capital ? 'mercado-gan' : 'mercado-per'; else estado = recuperada ? 'recuperada' : 'recuperando';
  return { mov, inicial, aportes, retornos, gastos, capital, recuperado, falta, p, recuperada, fechaRec, diasRec: fechaRec ? monthsBetween(inicio, fechaRec) * 30.44 : null, inicio, mesesTransc, promMes, esperado, ritmo, mesesFalta, fechaEst: mesesFalta != null ? addDays(todayStr(), mesesFalta * 30.44) : null, actual, valorTotal, gananciaTotal, gananciaNeta: recuperado - capital, roi: capital ? (recuperado - capital) / capital * 100 : 0, roiTotal: capital ? gananciaTotal / capital * 100 : 0, modo, cerrada, estado };
}
const EST_CHIP = { recuperando: '<span class="chip warn">⏳ En recuperación</span>', recuperada: '<span class="chip ok">✅ Inversión recuperada</span>', 'cerrada-gan': '<span class="chip ok">🏁 Cerrada con ganancia</span>', perdida: '<span class="chip bad">📉 Con pérdida</span>', 'mercado-gan': '<span class="chip ok">📈 En ganancia</span>', 'mercado-per': '<span class="chip bad">📉 En pérdida</span>' };
let openInv = null;
function editInv(x = null) {
  form(x ? '✏️ Editar inversión' : '📈 Nueva inversión', [
    { k: 'nombre', label: 'Nombre', req: true, full: true, ph: 'Ej: Motor para delivery, Certificado, Servidor…' },
    { k: 'tipo', label: 'Tipo', type: 'select', options: INV_TIPOS }, monedaF,
    { k: 'modo', label: '¿Cómo te da dinero?', type: 'select', full: true, options: { retornos: '💵 Me va dejando ganancias (negocio, motor, préstamo…) → mido cuándo recupero', mercado: '📈 Sube o baja de valor (certificado, acciones, cripto…)' }, def: x ? invModo(x) : 'retornos' },
    { k: 'invertido', label: 'Monto invertido al inicio', type: 'number', req: true },
    { k: 'fecha', label: 'Fecha de inicio', type: 'date', def: todayStr() },
    { k: 'esperadoMes', label: 'Ganancia esperada al mes (opcional)', type: 'number', ph: 'Para proyectar antes de tener ganancias' },
    { k: 'actual', label: 'Valor actual del activo (si lo vendes hoy)', type: 'number', ph: '0 si no aplica' },
    { k: 'tasa', label: 'Tasa anual % (opcional)', type: 'number' },
    { k: 'notas', label: 'Notas', type: 'textarea' }
  ], x || {}, v => { if (x) Object.assign(x, v); else { const n = { id: uid(), mov: [], ...v }; S.inversiones.push(n); openInv = n.id; } toast('📈 Guardado'); },
  x ? '<button class="btn danger" id="delInv" style="margin-right:auto">🗑️ Borrar</button>' : '');
  const d = $('#delInv'); if (d) d.onclick = () => confirmDo('Se borrará esta inversión con todo su historial.', () => { S.inversiones = S.inversiones.filter(i => i.id !== x.id); openInv = null; save(); render(); });
}
function editMov(x, m = null, tipo = 'retorno') {
  const was = invCalc(x).recuperada;
  form(m ? '✏️ Editar movimiento' : `${MOV_TIPOS[tipo][0]} ${MOV_TIPOS[tipo][1]}`, [
    { k: 'tipo', label: 'Tipo', type: 'select', options: MOV_TIPOS, def: tipo, full: true },
    { k: 'monto', label: `Monto (${x.moneda === 'USD' ? 'US$' : 'RD$'})`, type: 'number', req: true },
    { k: 'fecha', label: 'Fecha', type: 'date', def: todayStr(), req: true },
    { k: 'nota', label: 'Nota', ph: 'Ej: Semana del motor, pago de cliente…', full: true },
    ...(m ? [] : [{ k: 'ingreso', label: '💰 Anotarlo también en Ingresos del mes (solo ganancias)', type: 'check', full: true }])
  ], m || {}, v => {
    const addIng = v.ingreso; delete v.ingreso;
    x.mov = x.mov || [];
    if (m) { Object.assign(m, v); const ing = S.ingresos.find(i => i.invMovId === m.id); if (ing) { if (m.tipo === 'retorno') Object.assign(ing, { monto: m.monto, fecha: m.fecha, moneda: x.moneda }); else S.ingresos = S.ingresos.filter(i => i !== ing); } }
    else { const nm = { id: uid(), ...v }; x.mov.push(nm); if (addIng && v.tipo === 'retorno') S.ingresos.push({ id: uid(), invMovId: nm.id, fuente: 'inversiones', desc: `${x.nombre}${v.nota ? ' — ' + v.nota : ''}`, monto: v.monto, moneda: x.moneda, fecha: v.fecha, quien: 'warmi' }); }
    const c = invCalc(x);
    if (!was && c.recuperada && c.modo === 'retornos') { setTimeout(() => { confetti(); toast('✅ ¡Inversión recuperada! Lo que entre ahora es ganancia 🎉'); }, 250); }
    else toast(v.tipo === 'retorno' ? `💵 Anotado. ${c.falta > 0 ? 'Faltan ' + fmtRaw(c.falta, x.moneda) : ''}` : '✓ Anotado');
  }, m ? '<button class="btn danger" id="delMov" style="margin-right:auto">🗑️ Borrar</button>' : '');
  const d = $('#delMov'); if (d) d.onclick = () => confirmDo('Se borrará este movimiento.', () => { x.mov = x.mov.filter(y => y.id !== m.id); S.ingresos = S.ingresos.filter(i => i.invMovId !== m.id); save(); render(); });
}
function closeInv(x) {
  const c = invCalc(x);
  form('🏁 Cerrar inversión', [
    { k: 'valor', label: `Valor final que recibiste al cerrar/vender (${x.moneda})`, type: 'number', req: true, def: c.actual || 0 },
    { k: 'fecha', label: 'Fecha de cierre', type: 'date', req: true, def: todayStr() },
    { k: 'nota', label: 'Nota', full: true }
  ], x.cerrada || {}, v => { const was = c.recuperada; x.cerrada = v; const n = invCalc(x); if (!was && n.recuperada) setTimeout(confetti, 250); toast(n.gananciaNeta >= 0 ? `🏁 Cerrada con ganancia de ${fmtRaw(n.gananciaNeta, x.moneda)}` : `📉 Cerrada con pérdida de ${fmtRaw(-n.gananciaNeta, x.moneda)}`); });
}
function invCard(x) {
  const c = invCalc(x), cur = x.moneda, ret = c.modo === 'retornos' || c.cerrada;
  const pp = ret ? c.p : (c.capital ? c.valorTotal / c.capital * 100 : 0);
  return `<div class="card rifa-card" data-inv="${x.id}"><h3><span>${INV_TIPOS[x.tipo].split(' ')[0]} ${esc(x.nombre)}</span>${EST_CHIP[c.estado]}</h3>
    <p class="muted small" style="margin:0 0 10px">${INV_TIPOS[x.tipo].slice(2)} · desde ${fmtDate(c.inicio)}${x.tasa ? ` · ${x.tasa}% anual` : ''}</p>
    <div class="budget-top"><span>${ret ? `Recuperado ${fmtRaw(c.recuperado, cur)} de ${fmtRaw(c.capital, cur)}` : `Vale ${fmtRaw(c.valorTotal, cur)} de ${fmtRaw(c.capital, cur)}`}</span><b>${Math.round(pp)}%</b></div>
    <div class="progress ${c.estado === 'perdida' || c.estado === 'mercado-per' ? 'bad' : pp >= 100 ? 'ok' : 'warn'}"><div style="width:${Math.min(100, Math.max(0, pp))}%"></div></div>
    ${ret && !c.recuperada && !c.cerrada ? `<div class="kv section-gap"><span>Falta por recuperar</span><b class="red">${fmtRaw(c.falta, cur)}</b></div>${c.mesesFalta != null ? `<div class="kv"><span>A este ritmo</span><b>~${durTxt(c.mesesFalta * 30.44)} (${fmtDate(c.fechaEst)})</b></div>` : ''}` : ''}
    ${ret && (c.recuperada || c.cerrada) ? `<div class="kv section-gap"><span>Ganancia neta</span><b class="${c.gananciaNeta >= 0 ? 'green' : 'red'}">${fmtRaw(c.gananciaNeta, cur)} · ${c.roi.toFixed(0)}%</b></div>${c.fechaRec ? `<div class="kv"><span>Recuperada el</span><b>${fmtDate(c.fechaRec)} (${durTxt(c.diasRec)})</b></div>` : ''}` : ''}
    ${!ret ? `<div class="kv section-gap"><span>Ganancia</span><b class="${c.gananciaTotal >= 0 ? 'green' : 'red'}">${fmtRaw(c.gananciaTotal, cur)} · ${c.roiTotal.toFixed(1)}%</b></div>` : ''}
    <div class="btn-row section-gap">${!c.cerrada ? `<button class="btn sm success" data-ret="${x.id}">💵 Anotar ganancia</button>` : ''}<button class="btn sm" data-inv-open="${x.id}">Ver detalle ›</button></div></div>`;
}
function invDetail(x) {
  const c = invCalc(x), cur = x.moneda, ret = c.modo === 'retornos' || c.cerrada;
  const big = ret ? c.p : (c.capital ? c.valorTotal / c.capital * 100 : 0);
  return `<div class="page-head"><div><button class="btn sm" id="backInv">‹ Inversiones</button><h1 class="page-title" style="margin-top:8px">${INV_TIPOS[x.tipo].split(' ')[0]} ${esc(x.nombre)} ${EST_CHIP[c.estado]}</h1><p class="muted">${INV_TIPOS[x.tipo].slice(2)} · desde ${fmtDate(c.inicio)} (${durTxt(c.mesesTransc * 30.44)})${x.notas ? ' · ' + esc(x.notas) : ''}</p></div>
  <div class="btn-row">${!c.cerrada ? `<button class="btn success" data-addmov="retorno">💵 Anotar ganancia</button><button class="btn" data-addmov="aporte">➕ Aporte</button><button class="btn" data-addmov="gasto">🧾 Gasto</button>${c.modo === 'mercado' ? '<button class="btn" id="updVal">🔄 Valor actual</button>' : ''}<button class="btn" id="closeInv">🏁 Cerrar</button>` : '<button class="btn" id="reopenInv">↩️ Reabrir</button>'}<button class="btn" id="editInvBtn">✏️</button></div></div>
  <div class="card stat ${c.recuperada ? 'hero' : ''}">
    <div class="label">${ret ? (c.recuperada ? '✅ ¡Inversión recuperada!' : c.cerrada ? '📉 Cerrada sin recuperar todo' : '⏳ Recuperando lo invertido') : '📈 Valor de la inversión'}</div>
    <div class="value">${ret ? (c.recuperada ? `+${fmtRaw(c.gananciaNeta, cur)} de ganancia` : c.cerrada ? `Perdiste ${fmtRaw(-c.gananciaNeta, cur)}` : `Faltan ${fmtRaw(c.falta, cur)}`) : `${fmtRaw(c.valorTotal, cur)}`}</div>
    <div class="progress ${c.estado === 'perdida' || c.estado === 'mercado-per' ? 'bad' : big >= 100 ? 'ok' : 'warn'}" style="height:18px;margin:10px 0;${c.recuperada ? 'background:rgba(255,255,255,.25);border:none' : ''}"><div style="width:${Math.min(100, Math.max(0, big))}%;${c.recuperada ? 'background:#fff' : ''}"></div></div>
    <div class="sub"><b>${Math.round(big)}%</b> ${ret ? `recuperado (${fmtRaw(c.recuperado, cur)} de ${fmtRaw(c.capital, cur)})` : `del capital (${fmtRaw(c.capital, cur)})`}
    ${ret && !c.recuperada && !c.cerrada ? (c.mesesFalta != null ? ` · ${c.promMes > 0 ? 'a este ritmo' : 'con la ganancia esperada'} recuperas en <b>~${durTxt(c.mesesFalta * 30.44)}</b>, aprox. el <b>${fmtDate(c.fechaEst)}</b>` : ' · Anota ganancias (o una ganancia esperada al mes) para calcular cuándo recuperas') : ''}
    ${c.recuperada && c.fechaRec ? ` · Recuperada el <b>${fmtDate(c.fechaRec)}</b>, tomó <b>${durTxt(c.diasRec)}</b>` : ''}</div>
  </div>
  <div class="grid g4 stats-row section-gap">
    ${stat('💸 Total invertido', fmtRaw(c.capital, cur), `Inicial ${fmtRaw(c.inicial, cur)}${c.aportes ? ` + aportes ${fmtRaw(c.aportes, cur)}` : ''}`)}
    ${stat('💵 Ganancias cobradas', `<span class="green">${fmtRaw(c.retornos, cur)}</span>`, c.gastos ? `Gastos: -${fmtRaw(c.gastos, cur)}` : 'Sin gastos')}
    ${stat('📊 Promedio al mes', fmtRaw(c.promMes, cur), c.esperado ? `Esperado: ${fmtRaw(c.esperado, cur)}/mes` : '')}
    ${ret && !c.recuperada && !c.cerrada ? stat('💼 Si lo vendes hoy', `<span class="${c.gananciaTotal >= 0 ? 'green' : 'red'}">${fmtRaw(c.gananciaTotal, cur)}</span>`, c.actual ? `Cobrado ${fmtRaw(c.recuperado, cur)} + activo ${fmtRaw(c.actual, cur)} − invertido` : 'Pon el valor del activo en ✏️ para calcularlo') : stat(ret ? '🏆 ROI' : '🏆 Rendimiento', `<span class="${(ret ? c.roi : c.roiTotal) >= 0 ? 'green' : 'red'}">${(ret ? c.roi : c.roiTotal).toFixed(1)}%</span>`, c.actual ? `Valor del activo hoy: ${fmtRaw(c.actual, cur)} · total ${fmtRaw(c.gananciaTotal, cur)}` : '')}
  </div>
  ${c.cerrada ? `<div class="tip section-gap"><span class="e">🏁</span><div>Cerrada el <b>${fmtDate(x.cerrada.fecha)}</b> con valor final de <b>${fmtRaw(x.cerrada.valor, cur)}</b>${x.cerrada.nota ? ' · ' + esc(x.cerrada.nota) : ''}.</div></div>` : ''}
  <div class="grid g3 section-gap">
    <div class="card" style="grid-column:span 2"><h3>📒 Historial de movimientos</h3>${c.mov.length ? `<div class="list">${c.mov.slice().reverse().map(m => `<div class="row"><div class="ic">${MOV_TIPOS[m.tipo][0]}</div><div class="info"><b>${esc(m.nota || MOV_TIPOS[m.tipo][1])}</b><small>${fmtDate(m.fecha)} · ${MOV_TIPOS[m.tipo][1]}${S.ingresos.some(i => i.invMovId === m.id) ? ' · 💰 en ingresos' : ''}</small></div><div class="amt ${m.tipo === 'retorno' ? 'green' : m.tipo === 'gasto' ? 'red' : ''}">${m.tipo === 'gasto' ? '-' : '+'}${fmtRaw(m.monto, cur)}</div><div class="acts"><button data-edmov="${m.id}" title="Editar">✏️</button></div></div>`).join('')}</div>` : empty('📒', 'Aquí van las ganancias que te va dejando, los aportes extra y los gastos.', !c.cerrada ? '<button class="btn success" data-addmov="retorno">💵 Anotar primera ganancia</button>' : '')}</div>
    <div class="card"><h3>📈 Recuperación en el tiempo</h3><div class="chart-box">${c.mov.length ? '<canvas id="cInvRec"></canvas>' : empty('📈', 'Sin movimientos')}</div></div>
  </div>`;
}
V.inversiones = () => {
  if (openInv) { const x = S.inversiones.find(i => i.id === openInv); if (x) return invDetail(x); openInv = null; }
  const cs = S.inversiones.map(x => ({ x, c: invCalc(x) }));
  const cap = cs.reduce((a, { x, c }) => a + toDOP(c.capital, x.moneda), 0), val = cs.reduce((a, { x, c }) => a + toDOP(c.valorTotal, x.moneda), 0);
  const falta = cs.filter(({ c }) => c.estado === 'recuperando').reduce((a, { x, c }) => a + toDOP(c.falta, x.moneda), 0);
  const rec = cs.filter(({ c }) => c.estado === 'recuperada' || c.estado === 'cerrada-gan').length;
  const order = { recuperando: 0, 'mercado-per': 1, 'mercado-gan': 2, recuperada: 3, 'cerrada-gan': 4, perdida: 5 };
  return `<div class="page-head"><div><h1 class="page-title">📈 Inversiones</h1><p class="muted">Anota lo que te va dejando cada inversión y te digo cuándo la recuperas</p></div><button class="btn primary" id="addInv">➕ Nueva inversión</button></div>
  <div class="grid g4 stats-row">${stat('💸 Total invertido', fmt(cap))}${stat('💎 Recuperado + valor actual', fmt(val), '', 'hero')}${stat('📊 Ganancia / pérdida total', `<span class="${val - cap >= 0 ? 'green' : 'red'}">${fmt(val - cap, { sign: true })}</span>`, `${cap ? ((val - cap) / cap * 100).toFixed(1) : 0}%`)}${stat('⏳ Falta por recuperar', `<span class="red">${fmt(falta)}</span>`, `${rec} recuperada(s) · ${cs.filter(({ c }) => c.estado === 'recuperando').length} en recuperación`)}</div>
  <div class="grid g3 section-gap">${cs.length ? cs.sort((a, b) => order[a.c.estado] - order[b.c.estado]).map(({ x }) => invCard(x)).join('') : `<div class="card" style="grid-column:1/-1">${empty('📈', 'Agrega tu negocio, motor, certificado, cooperativa o cripto. Luego anota lo que te va dejando.', '<button class="btn primary" id="addInv2">➕ Nueva inversión</button>')}</div>`}</div>
  ${cs.length ? `<div class="grid g3 section-gap"><div class="card"><h3>🥧 Distribución</h3><div class="chart-box"><canvas id="cInv"></canvas></div></div></div>` : ''}`;
};
V.inversiones.after = () => {
  ['#addInv', '#addInv2'].forEach(s => { const b = $(s); if (b) b.onclick = () => editInv(); });
  document.querySelectorAll('[data-ret]').forEach(b => b.onclick = e => { e.stopPropagation(); editMov(S.inversiones.find(x => x.id === b.dataset.ret), null, 'retorno'); });
  document.querySelectorAll('[data-inv]').forEach(c => c.onclick = () => { openInv = c.dataset.inv; render(); scrollTo({ top: 0 }); });
  if (!openInv) {
    if (S.inversiones.length) { const by = {}; S.inversiones.forEach(x => by[x.tipo] = (by[x.tipo] || 0) + toDOP(invCalc(x).capital, x.moneda)); const e = Object.entries(by); chart('cInv', { type: 'doughnut', data: { labels: e.map(([k]) => INV_TIPOS[k]), datasets: [{ data: e.map(x => toView(x[1])), backgroundColor: PALETTE, borderWidth: 0 }] }, options: { maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: c => ' ' + fmt(e[c.dataIndex][1]) } } } } }); }
    return;
  }
  const x = S.inversiones.find(i => i.id === openInv); if (!x) return;
  const c = invCalc(x);
  $('#backInv').onclick = () => { openInv = null; render(); };
  $('#editInvBtn').onclick = () => editInv(x);
  document.querySelectorAll('[data-addmov]').forEach(b => b.onclick = () => editMov(x, null, b.dataset.addmov));
  document.querySelectorAll('[data-edmov]').forEach(b => b.onclick = () => editMov(x, x.mov.find(m => m.id === b.dataset.edmov)));
  const cl = $('#closeInv'); if (cl) cl.onclick = () => closeInv(x);
  const ro = $('#reopenInv'); if (ro) ro.onclick = () => confirmDo('La inversión vuelve a estar activa (se quita el valor final).', () => { delete x.cerrada; save(); render(); });
  const uv = $('#updVal'); if (uv) uv.onclick = () => form(`🔄 Valor actual de ${esc(x.nombre)}`, [{ k: 'actual', label: `Valor actual (${x.moneda})`, type: 'number', req: true }], x, v => { x.actual = v.actual; toast('🔄 Actualizado'); });
  if (c.mov.length) {
    let cap = c.inicial, r = 0; const pts = [{ f: c.inicio, cap, r }];
    c.mov.forEach(m => { if (m.tipo === 'aporte') cap += num(m.monto); else if (m.tipo === 'gasto') r -= num(m.monto); else r += num(m.monto); pts.push({ f: m.fecha, cap, r }); });
    if (c.cerrada) pts.push({ f: x.cerrada.fecha, cap, r: r + num(x.cerrada.valor) });
    chart('cInvRec', { type: 'line', data: { labels: pts.map(p => fmtDate(p.f).slice(0, 5)), datasets: [{ label: 'Recuperado', data: pts.map(p => p.r), borderColor: '#22c55e', backgroundColor: 'rgba(34,197,94,.15)', fill: true, tension: .3 }, { label: 'Invertido', data: pts.map(p => p.cap), borderColor: '#f43f5e', borderDash: [6, 4], pointRadius: 0, stepped: true }] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { ticks: { callback: v => Number(v).toLocaleString('es-DO', { notation: 'compact' }) } } } } });
  }
};

/* MegaClientes: el cliente paga el 100%, a mí me toca un % (por defecto 40) */
const mcMine = p => Math.round(num(p.monto) * num(p.pct) / 100 * 100) / 100;
const mcModelo = id => S.modelos.find(m => m.id === id);
const mcModeloName = p => (mcModelo(p.modeloId) || {}).nombre || p.modeloNombre || 'Sin modelo';
const weekStart = () => { const d = new Date(); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const mcSum = arr => arr.reduce((a, p) => { a.total += toDOP(p.monto, p.moneda); a.mio += toDOP(mcMine(p), p.moneda); a.n++; return a; }, { total: 0, mio: 0, n: 0 });
let mcTab = 'pagos', mcFilt = { modelo: '', q: '' };
function editModelo(x = null) {
  form(x ? '✏️ Editar modelo' : '👤 Nueva modelo', [
    { k: 'nombre', label: 'Nombre', req: true, full: true, ph: 'Nombre o apodo' },
    { k: 'pct', label: 'Mi parte (%) por defecto', type: 'number', req: true, def: 40 },
    { k: 'tel', label: 'Teléfono (opcional)', type: 'tel' },
    { k: 'notas', label: 'Notas', type: 'textarea' },
    { k: 'activa', label: '✅ Activa', type: 'check', def: true, full: true }
  ], x || {}, v => { v.pct = Math.max(0, Math.min(100, v.pct)); if (x) Object.assign(x, v); else S.modelos.push({ id: uid(), ...v }); toast('👤 Guardado'); },
  x ? '<button class="btn danger" id="delModelo" style="margin-right:auto">🗑️ Borrar</button>' : '');
  const d = $('#delModelo'); if (d) d.onclick = () => confirmDo('Se borra la modelo de la lista. Los pagos ya anotados se quedan con su nombre.', () => { S.mcPagos.forEach(p => { if (p.modeloId === x.id) p.modeloNombre = x.nombre; }); S.modelos = S.modelos.filter(m => m.id !== x.id); save(); render(); });
}
function editMcPago(x = null) {
  const mods = S.modelos.filter(m => m.activa !== false || (x && m.id === x.modeloId));
  const first = mods[0];
  const linked = x ? S.ingresos.find(i => i.mcId === x.id) : null;
  form(x ? '✏️ Editar pago' : '💎 Nuevo pago de cliente', [
    { k: 'monto', label: 'Lo que pagó el cliente (100%)', type: 'number', req: true },
    { k: 'moneda', label: 'Moneda', type: 'select', options: { DOP: 'RD$ Pesos', USD: 'US$ Dólares' }, def: 'DOP' },
    { k: 'modeloId', label: 'Modelo', type: 'select', options: Object.assign({ '': '— Sin modelo —' }, Object.fromEntries(mods.map(m => [m.id, `${m.nombre} (${m.pct}%)`]))), def: first ? first.id : '' },
    { k: 'pct', label: 'Mi parte (%)', type: 'number', req: true, def: first ? first.pct : 40 },
    { k: 'fecha', label: 'Fecha', type: 'date', req: true, def: todayStr() },
    { k: 'cliente', label: 'Cliente (opcional)', ph: 'Nombre o apodo' },
    { k: 'ubicacion', label: 'Ubicación (opcional)', full: true, ph: 'Ej: Santo Domingo, Piantini…' },
    { k: 'nota', label: 'Nota', full: true },
    { k: 'ingreso', label: '💰 Sumar mi parte a Ingresos del mes', type: 'check', full: true, def: x ? !!linked : false }
  ], x || {}, v => {
    const addIng = v.ingreso; delete v.ingreso;
    v.pct = Math.max(0, Math.min(100, v.pct)); const m = mcModelo(v.modeloId); v.modeloNombre = m ? m.nombre : '';
    let p = x; if (x) Object.assign(x, v); else { p = { id: uid(), ...v }; S.mcPagos.push(p); }
    const ing = S.ingresos.find(i => i.mcId === p.id);
    const ingData = { fuente: 'megaclientes', desc: `MegaClientes${p.cliente ? ' · ' + p.cliente : ''}${p.modeloNombre ? ' · ' + p.modeloNombre : ''}`, monto: mcMine(p), moneda: p.moneda || 'DOP', fecha: p.fecha, quien: 'warmi' };
    if (addIng && ing) Object.assign(ing, ingData); else if (addIng) S.ingresos.push({ id: uid(), mcId: p.id, ...ingData }); else if (ing) S.ingresos = S.ingresos.filter(i => i !== ing);
    toast(`💎 Anotado · me tocan ${fmtRaw(mcMine(p), p.moneda)}`);
  }, x ? '<button class="btn danger" id="delMc" style="margin-right:auto">🗑️ Borrar</button>' : '');
  // calculadora en vivo
  const f = $('#gform'); const calc = document.createElement('div'); calc.className = 'full mc-calc'; f.insertBefore(calc, f.children[2]);
  const upd = () => { const mt = num(f.elements.monto.value), pc = num(f.elements.pct.value), cur = f.elements.moneda.value, mine = Math.round(mt * pc) / 100;
    calc.innerHTML = `<div class="mc-calc-main"><span>Me toca</span><b>${fmtRaw(mine, cur)}</b></div><small class="muted">${pc}% de ${fmtRaw(mt, cur)} · parte de la modelo: ${fmtRaw(mt - mine, cur)} (solo informativo)</small>`; };
  f.elements.modeloId.onchange = () => { const m = mcModelo(f.elements.modeloId.value); if (m) f.elements.pct.value = m.pct; upd(); };
  ['monto', 'pct', 'moneda'].forEach(k => f.elements[k].addEventListener('input', upd)); upd();
  if (!x) setTimeout(() => f.elements.monto.focus(), 50);
  const d = $('#delMc'); if (d) d.onclick = () => confirmDo('Se borrará este pago.', () => { S.mcPagos = S.mcPagos.filter(p => p.id !== x.id); S.ingresos = S.ingresos.filter(i => i.mcId !== x.id); save(); render(); });
}
V.megaclientes = () => {
  const all = S.mcPagos, hoy = todayStr(), ws = weekStart();
  const mes = inMonth(all, curMonth), prev = mcSum(inMonth(all, addMonths(curMonth, -1)));
  const sHoy = mcSum(all.filter(p => p.fecha === hoy)), sSem = mcSum(all.filter(p => p.fecha >= ws && p.fecha <= hoy)), sMes = mcSum(mes);
  const diff = prev.mio ? Math.round((sMes.mio - prev.mio) / prev.mio * 100) : null;
  const byMod = {}, byUb = {}; mes.forEach(p => { const k = mcModeloName(p); (byMod[k] = byMod[k] || { mio: 0, total: 0, n: 0 }); byMod[k].mio += toDOP(mcMine(p), p.moneda); byMod[k].total += toDOP(p.monto, p.moneda); byMod[k].n++; if (p.ubicacion) { const u = p.ubicacion.trim(); byUb[u] = (byUb[u] || 0) + toDOP(mcMine(p), p.moneda); } });
  const q = mcFilt.q.toLowerCase();
  const list = mes.filter(p => (!mcFilt.modelo || p.modeloId === mcFilt.modelo) && (!q || [p.cliente, p.ubicacion, p.nota, mcModeloName(p)].some(t => (t || '').toLowerCase().includes(q)))).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.u || 0) - (a.u || 0));
  const fl = mcSum(list);
  const tabs = `<div class="btn-row" style="margin-bottom:14px"><button class="btn ${mcTab === 'pagos' ? 'primary' : ''}" data-mctab="pagos">💎 Pagos</button><button class="btn ${mcTab === 'modelos' ? 'primary' : ''}" data-mctab="modelos">👤 Modelos (${S.modelos.length})</button></div>`;
  const head = `<div class="page-head"><div><h1 class="page-title">💎 MegaClientes</h1><p class="muted">El cliente paga el 100% · aquí ves lo que te toca a ti</p></div><div class="btn-row"><button class="btn primary" id="addMc">➕ Nuevo pago</button></div></div>`;
  if (mcTab === 'modelos') return head + tabs + `<div class="card"><h3>👤 Modelos <button class="btn sm primary" id="addModelo">➕ Agregar</button></h3>${S.modelos.length ? `<div class="list">${S.modelos.map(m => { const s = mcSum(all.filter(p => p.modeloId === m.id)), sm = mcSum(mes.filter(p => p.modeloId === m.id)); return `<div class="row ${m.activa === false ? 'muted' : ''}"><div class="ic">👤</div><div class="info"><b>${esc(m.nombre)} <span class="chip brand">${m.pct}% mío</span> ${m.activa === false ? '<span class="chip">inactiva</span>' : ''}</b><small>Este mes: ${sm.n} pago(s) · me tocó ${fmt(sm.mio)} · Total histórico: ${fmt(s.mio)}${m.tel ? ` · <a href="https://wa.me/${esc(m.tel.replace(/\D/g, '').replace(/^(?=[89]\d{9}$)/, '1'))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</small></div><div class="acts"><button data-edmodelo="${m.id}" title="Editar">✏️</button></div></div>`; }).join('')}</div>` : empty('👤', 'Agrega las modelos con el % que te toca de cada una (ej: 40% o 25%).', '<button class="btn primary" id="addModelo2">➕ Agregar modelo</button>')}</div>`;
  return head + tabs + `
  <div class="grid g4 stats-row">
    ${stat('📅 Hoy', fmt(sHoy.mio), `${sHoy.n} pago(s) · cobrado ${fmt(sHoy.total)}`)}
    ${stat('🗓️ Esta semana', fmt(sSem.mio), `${sSem.n} pago(s) · cobrado ${fmt(sSem.total)}`)}
    ${stat(`💎 Mi ganancia · ${MONTHS[+curMonth.slice(5) - 1]}`, fmt(sMes.mio), diff !== null ? `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff)}% vs mes pasado (${fmt(prev.mio)})` : `${sMes.n} pago(s)`, 'hero')}
    ${stat('💵 Cobrado a clientes (mes)', fmt(sMes.total), `${sMes.n} pago(s) · promedio mío ${sMes.n ? fmt(sMes.mio / sMes.n) : fmt(0)}`)}
  </div>
  <div class="grid g3 section-gap">
    <div class="card" style="grid-column:span 2"><h3>📒 Pagos de ${monthName(curMonth)}</h3>
      <div class="filters"><input id="mcq" placeholder="🔎 Cliente, ubicación, nota…" value="${esc(mcFilt.q)}"><select id="mcmod"><option value="">Todas las modelos</option>${S.modelos.map(m => `<option value="${m.id}" ${mcFilt.modelo === m.id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select></div>
      ${list.length ? `<div class="list">${list.map(p => `<div class="row"><div class="ic">💎</div><div class="info"><b>${esc(p.cliente || 'Cliente')} · ${esc(mcModeloName(p))}</b><small>${fmtDate(p.fecha).slice(0, 5)} · ${fmtRaw(p.monto, p.moneda)} × ${p.pct}%${p.ubicacion ? ' · 📍 ' + esc(p.ubicacion) : ''}${S.ingresos.some(i => i.mcId === p.id) ? ' · 💰 en ingresos' : ''}${p.nota ? ' · ' + esc(p.nota) : ''}</small></div><div class="amt green">+${fmtRaw(mcMine(p), p.moneda)}<br><small class="muted">de ${fmtRaw(p.monto, p.moneda)}</small></div><div class="acts"><button data-edmc="${p.id}" title="Editar">✏️</button></div></div>`).join('')}</div>${mcFilt.q || mcFilt.modelo ? `<p class="muted small">Filtrado: me toca ${fmt(fl.mio)} de ${fmt(fl.total)}</p>` : ''}` : empty('💎', `Sin pagos en ${monthName(curMonth)}`, '<button class="btn primary" id="addMc2">➕ Anotar pago</button>')}
    </div>
    <div class="card"><h3>🏆 Por modelo (mes)</h3>${Object.keys(byMod).length ? Object.entries(byMod).sort((a, b) => b[1].mio - a[1].mio).map(([k, v], i) => `<div class="budget-item"><div class="budget-top"><span>${['🥇', '🥈', '🥉'][i] || '•'} ${esc(k)} <small class="muted">(${v.n})</small></span><b>${fmt(v.mio)}</b></div><div class="progress"><div style="width:${pct(v.mio, sMes.mio)}%"></div></div></div>`).join('') : empty('🏆', 'Sin datos')}
      ${Object.keys(byUb).length ? `<h3 class="section-gap">📍 Por ubicación</h3>${Object.entries(byUb).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><b>${fmt(v)}</b></div>`).join('')}` : ''}
    </div>
  </div>
  <div class="card section-gap"><h3>📊 Mi ganancia por mes</h3><div class="chart-box"><canvas id="cMc"></canvas></div></div>`;
};
V.megaclientes.after = () => {
  ['#addMc', '#addMc2'].forEach(s => { const b = $(s); if (b) b.onclick = () => editMcPago(); });
  ['#addModelo', '#addModelo2'].forEach(s => { const b = $(s); if (b) b.onclick = () => editModelo(); });
  document.querySelectorAll('[data-mctab]').forEach(b => b.onclick = () => { mcTab = b.dataset.mctab; render(); });
  document.querySelectorAll('[data-edmodelo]').forEach(b => b.onclick = () => editModelo(S.modelos.find(m => m.id === b.dataset.edmodelo)));
  document.querySelectorAll('[data-edmc]').forEach(b => b.onclick = () => editMcPago(S.mcPagos.find(p => p.id === b.dataset.edmc)));
  const q = $('#mcq'); if (q) q.oninput = e => { mcFilt.q = e.target.value; render(); const el = $('#mcq'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); };
  const ms = $('#mcmod'); if (ms) ms.onchange = e => { mcFilt.modelo = e.target.value; render(); };
  if ($('#cMc')) { const months = [-5, -4, -3, -2, -1, 0].map(k => addMonths(curMonth, k)), ss = months.map(m => mcSum(inMonth(S.mcPagos, m)));
    chart('cMc', { type: 'bar', data: { labels: months.map(m => MONTHS[+m.slice(5) - 1].slice(0, 3)), datasets: [{ label: 'Mi ganancia', data: ss.map(s => toView(s.mio)), backgroundColor: '#7c5cff', borderRadius: 8 }, { label: 'Cobrado a clientes', data: ss.map(s => toView(s.total)), backgroundColor: 'rgba(34,211,238,.35)', borderRadius: 8 }] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { ticks: { callback: v => Number(v).toLocaleString('es-DO', { notation: 'compact' }) } } } } }); }
};
function mcWidget() {
  if (!S.mcPagos.length) return '';
  const mes = inMonth(S.mcPagos, curMonth), s = mcSum(mes), h = mcSum(S.mcPagos.filter(p => p.fecha === todayStr()));
  const by = {}; mes.forEach(p => { const k = mcModeloName(p); by[k] = (by[k] || 0) + toDOP(mcMine(p), p.moneda); }); const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  return `<div class="card section-gap"><h3>💎 MegaClientes <button class="btn sm" data-v="megaclientes" data-go>Ver todo</button></h3><div class="grid g4">
    <div class="stat"><div class="label">💎 Mi ganancia del mes</div><div class="value green">${fmt(s.mio)}</div><div class="sub">${s.n} pago(s)</div></div>
    <div class="stat"><div class="label">📅 Hoy</div><div class="value">${fmt(h.mio)}</div><div class="sub">${h.n} pago(s)</div></div>
    <div class="stat"><div class="label">💵 Cobrado a clientes</div><div class="value">${fmt(s.total)}</div><div class="sub">este mes</div></div>
    <div class="stat"><div class="label">🏆 Top del mes</div><div class="value" style="font-size:1.05rem">${top ? esc(top[0]) : '—'}</div><div class="sub">${top ? fmt(top[1]) : ''}</div></div></div></div>`;
}

/* Metas + fondo de emergencia */
function editMeta(x = null) {
  form(x ? '✏️ Editar meta' : '🐷 Nueva meta de ahorro', [
    { k: 'emoji', label: 'Emoji', def: '🎯', ph: '🏠 🚗 ✈️ 🎓 💍' }, { k: 'nombre', label: 'Meta', req: true, ph: 'Ej: Inicial de la casa' },
    { k: 'objetivo', label: 'Cuánto necesitas', type: 'number', req: true }, monedaF,
    { k: 'ahorrado', label: 'Ya ahorrado', type: 'number', def: 0 }, { k: 'fecha', label: 'Para cuándo', type: 'date' }
  ], x || {}, v => { if (x) Object.assign(x, v); else S.metas.push({ id: uid(), ...v }); toast('🐷 Meta guardada'); },
  x ? '<button class="btn danger" id="delMeta" style="margin-right:auto">🗑️ Borrar</button>' : '');
  const d = $('#delMeta'); if (d) d.onclick = () => confirmDo('Se borrará esta meta.', () => { S.metas = S.metas.filter(i => i.id !== x.id); save(); render(); });
}
V.metas = () => {
  const avg = avgGastos(), meses = num(S.settings.fondoMeses) || 6, obj = avg * meses, ah = num(S.settings.fondoAhorrado), cub = avg ? ah / avg : 0;
  return `<div class="page-head"><div><h1 class="page-title">🐷 Metas y fondo de emergencia</h1><p class="muted">Ahorra con propósito</p></div><button class="btn primary" id="addMeta">➕ Nueva meta</button></div>
  <div class="card stat hero"><div class="label">🛟 Fondo de emergencia</div><div class="value">${fmt(ah)} <small style="font-size:.9rem;opacity:.85">de ${fmt(obj)}</small></div><div class="progress" style="background:rgba(255,255,255,.25);border:none;margin:10px 0"><div style="width:${Math.min(100, pct(ah, obj))}%;background:#fff"></div></div><div class="sub">Cubre <b>${cub.toFixed(1)} de ${meses} meses</b> de gastos (promedio ${fmt(avg)}/mes). Si mañana no entra nada, aguantas ${Math.floor(cub * 30)} días.</div><div class="btn-row section-gap"><button class="btn" id="fondoAdd" style="background:rgba(255,255,255,.2);color:#fff;border-color:rgba(255,255,255,.4)">➕ Aportar / retirar</button><button class="btn" id="fondoCfg" style="background:rgba(255,255,255,.2);color:#fff;border-color:rgba(255,255,255,.4)">⚙️ Meses objetivo</button></div></div>
  <div class="grid g3 section-gap">${S.metas.length ? S.metas.map(m => { const p = pct(num(m.ahorrado), num(m.objetivo)), falta = num(m.objetivo) - num(m.ahorrado); let mens = ''; if (m.fecha && falta > 0) { const mm = Math.max(1, Math.ceil(daysUntil(m.fecha) / 30)); mens = `Ahorra ${fmtRaw(Math.ceil(falta / mm), m.moneda)}/mes para llegar a tiempo`; } return `<div class="card"><h3><span>${esc(m.emoji || '🎯')} ${esc(m.nombre)}</span>${p >= 100 ? '<span class="chip ok">🎉 ¡Lograda!</span>' : `<span class="chip brand">${p}%</span>`}</h3><div class="progress ${p >= 100 ? 'ok' : ''}"><div style="width:${Math.min(100, p)}%"></div></div><div class="kv section-gap"><span>Ahorrado</span><b>${fmtRaw(m.ahorrado, m.moneda)}</b></div><div class="kv"><span>Meta</span><b>${fmtRaw(m.objetivo, m.moneda)}</b></div>${m.fecha ? `<div class="kv"><span>Fecha</span><b>${m.fecha.split('-').reverse().join('/')}</b></div>` : ''}${mens ? `<p class="muted small">💡 ${mens}</p>` : ''}<div class="btn-row"><button class="btn sm success" data-apm="${m.id}">➕ Aportar</button><button class="btn sm" data-edm="${m.id}">✏️ Editar</button></div></div>`; }).join('') : `<div class="card" style="grid-column:1/-1">${empty('🐷', 'Crea metas: la casa, el carro, un viaje, la boda, el colegio de los niños…', '<button class="btn primary" id="addMeta2">➕ Crear meta</button>')}</div>`}</div>`;
};
V.metas.after = () => {
  ['#addMeta', '#addMeta2'].forEach(s => { const b = $(s); if (b) b.onclick = () => editMeta(); });
  document.querySelectorAll('[data-edm]').forEach(b => b.onclick = () => editMeta(S.metas.find(x => x.id === b.dataset.edm)));
  document.querySelectorAll('[data-apm]').forEach(b => b.onclick = () => { const m = S.metas.find(x => x.id === b.dataset.apm); form(`➕ Aportar a ${esc(m.nombre)}`, [{ k: 'm', label: `Monto (${m.moneda}) — negativo para retirar`, type: 'number', req: true }], {}, v => { const before = num(m.ahorrado); m.ahorrado = before + v.m; if (before < num(m.objetivo) && m.ahorrado >= num(m.objetivo)) setTimeout(confetti, 300); toast('🐷 ¡Así se hace!'); }); });
  $('#fondoAdd').onclick = () => form('🛟 Fondo de emergencia', [{ k: 'm', label: 'Monto RD$ (negativo para retirar)', type: 'number', req: true }], {}, v => { S.settings.fondoAhorrado = num(S.settings.fondoAhorrado) + v.m; toast('🛟 Actualizado'); });
  $('#fondoCfg').onclick = () => form('⚙️ Fondo de emergencia', [{ k: 'fondoMeses', label: 'Meses de gastos a cubrir (recomendado 3-6)', type: 'number', req: true }, { k: 'fondoAhorrado', label: 'Ahorrado actualmente (RD$)', type: 'number' }], S.settings, v => Object.assign(S.settings, v));
};

/* Deudas */
function editDeuda(x = null) {
  form(x ? '✏️ Editar' : '🤝 Nueva deuda / san', [
    { k: 'tipo', label: 'Tipo', type: 'select', options: DEUDA_TIPOS, full: true },
    { k: 'nombre', label: 'Nombre', req: true, ph: 'Ej: Préstamo Popular, San de la oficina', full: true },
    { k: 'acreedor', label: 'Con quién / banco', ph: 'Ej: Banco Popular, Doña Rosa' }, monedaF,
    { k: 'total', label: 'Monto total', type: 'number', req: true }, { k: 'pagado', label: 'Ya pagado / cobrado', type: 'number', def: 0 },
    { k: 'cuota', label: 'Cuota mensual', type: 'number' }, { k: 'dia', label: 'Día de pago (1-31)', type: 'number' },
    { k: 'tasa', label: 'Tasa de interés anual %', type: 'number' }, { k: 'turno', label: 'Mi turno del san (fecha)', type: 'date' },
    { k: 'notas', label: 'Notas', type: 'textarea' }
  ], x || {}, v => { if (x) Object.assign(x, v); else S.deudas.push({ id: uid(), pagosMes: [], ...v }); toast('🤝 Guardado'); },
  x ? '<button class="btn danger" id="delDeuda" style="margin-right:auto">🗑️ Borrar</button>' : '');
  const d = $('#delDeuda'); if (d) d.onclick = () => confirmDo('Se borrará este registro.', () => { S.deudas = S.deudas.filter(i => i.id !== x.id); save(); render(); });
}
V.deudas = () => {
  const debo = S.deudas.filter(d => d.tipo !== 'medeben'), meDeben = S.deudas.filter(d => d.tipo === 'medeben');
  const totDebo = debo.reduce((a, d) => a + toDOP(deudaPend(d), d.moneda), 0), cuotas = debo.filter(d => deudaPend(d) > 0).reduce((a, d) => a + toDOP(d.cuota, d.moneda), 0);
  const t = totals(curMonth), ratio = t.i ? cuotas / t.i * 100 : 0;
  const card = d => { const p = pct(num(d.pagado), num(d.total)), pend = deudaPend(d), mesesF = num(d.cuota) ? Math.ceil(pend / num(d.cuota)) : null, paidM = (d.pagosMes || []).includes(curMonth);
    return `<div class="card"><h3><span>${DEUDA_TIPOS[d.tipo].split(' ')[0]} ${esc(d.nombre)}</span>${pend <= 0 ? '<span class="chip ok">🎉 Saldada</span>' : paidM ? '<span class="chip ok">✓ Cuota del mes</span>' : d.dia ? `<span class="chip">día ${d.dia}</span>` : ''}</h3><p class="muted small" style="margin:0 0 8px">${DEUDA_TIPOS[d.tipo].slice(2)} ${d.acreedor ? '· ' + esc(d.acreedor) : ''} ${d.tasa ? `· ${d.tasa}%` : ''}</p><div class="progress ${p >= 100 ? 'ok' : ''}"><div style="width:${Math.min(100, p)}%"></div></div><div class="kv section-gap"><span>${d.tipo === 'medeben' ? 'Me falta cobrar' : d.tipo === 'san' ? 'Me falta aportar' : 'Pendiente'}</span><b class="${d.tipo === 'medeben' ? 'green' : 'red'}">${fmtRaw(pend, d.moneda)}</b></div><div class="kv"><span>Total</span><b>${fmtRaw(d.total, d.moneda)}</b></div>${d.cuota ? `<div class="kv"><span>Cuota</span><b>${fmtRaw(d.cuota, d.moneda)}${mesesF ? ` · faltan ${mesesF}` : ''}</b></div>` : ''}${d.turno ? `<div class="kv"><span>🎉 Mi turno</span><b>${d.turno.split('-').reverse().join('/')} ${daysUntil(d.turno) >= 0 ? `(en ${daysUntil(d.turno)} días)` : ''}</b></div>` : ''}${d.notas ? `<p class="muted small">${esc(d.notas)}</p>` : ''}<div class="btn-row">${pend > 0 ? `<button class="btn sm success" data-abo="${d.id}">${d.tipo === 'medeben' ? '💰 Me pagaron' : '💸 Abonar'}</button>` : ''}<button class="btn sm" data-edd="${d.id}">✏️ Editar</button></div></div>`; };
  return `<div class="page-head"><div><h1 class="page-title">🤝 Deudas, préstamos y sanes</h1><p class="muted">Lo que debes, lo que te deben y tus sanes</p></div><button class="btn primary" id="addDeuda">➕ Agregar</button></div>
  <div class="grid g3 stats-row">${stat('🔻 Debo en total', `<span class="red">${fmt(totDebo)}</span>`)}${stat('📆 Cuotas al mes', fmt(cuotas), t.i ? `${ratio.toFixed(0)}% de tus ingresos ${ratio > 35 ? '⚠️ alto' : '👍'}` : '')}${stat('💰 Me deben', `<span class="green">${fmt(meDeben.reduce((a, d) => a + toDOP(deudaPend(d), d.moneda), 0))}</span>`)}</div>
  ${debo.length > 1 ? `<div class="tip section-gap"><span class="e">❄️</span><div><b>Método bola de nieve:</b> paga primero <b>${esc(debo.filter(d => deudaPend(d) > 0).sort((a, b) => toDOP(deudaPend(a), a.moneda) - toDOP(deudaPend(b), b.moneda))[0]?.nombre || '—')}</b> (la más pequeña) y luego pasa esa cuota a la siguiente. O la de mayor interés primero (método avalancha): <b>${esc(debo.filter(d => deudaPend(d) > 0).sort((a, b) => num(b.tasa) - num(a.tasa))[0]?.nombre || '—')}</b>.</div></div>` : ''}
  <h3 class="section-gap">🔻 Lo que debo</h3><div class="grid g3">${debo.length ? debo.map(card).join('') : `<div class="card" style="grid-column:1/-1">${empty('🙌', 'Sin deudas registradas. ¡Bendición!')}</div>`}</div>
  <h3 class="section-gap">💰 Lo que me deben</h3><div class="grid g3">${meDeben.length ? meDeben.map(card).join('') : `<div class="card" style="grid-column:1/-1">${empty('💰', 'Anota a quién le prestaste para que no se te olvide')}</div>`}</div>`;
};
V.deudas.after = () => {
  $('#addDeuda').onclick = () => editDeuda();
  document.querySelectorAll('[data-edd]').forEach(b => b.onclick = () => editDeuda(S.deudas.find(x => x.id === b.dataset.edd)));
  document.querySelectorAll('[data-abo]').forEach(b => b.onclick = () => { const d = S.deudas.find(x => x.id === b.dataset.abo);
    form(d.tipo === 'medeben' ? `💰 Cobro de ${esc(d.nombre)}` : `💸 Abono a ${esc(d.nombre)}`, [{ k: 'm', label: `Monto (${d.moneda})`, type: 'number', req: true, def: d.cuota || '' }, { k: 'reg', label: d.tipo === 'medeben' ? 'Anotar como ingreso' : 'Anotar como gasto del mes', type: 'check', def: true }], {}, v => {
      d.pagado = num(d.pagado) + v.m; d.pagosMes = d.pagosMes || []; if (!d.pagosMes.includes(todayStr().slice(0, 7))) d.pagosMes.push(todayStr().slice(0, 7));
      if (v.reg) { if (d.tipo === 'medeben') S.ingresos.push({ id: uid(), fuente: 'otros', desc: `Cobro: ${d.nombre}`, monto: v.m, moneda: d.moneda, fecha: todayStr(), quien: 'ambos' }); else S.gastos.push({ id: uid(), categoria: d.tipo === 'tarjeta' ? 'tarjetas' : 'prestamos', desc: `Abono: ${d.nombre}`, monto: v.m, moneda: d.moneda, fecha: todayStr(), quien: 'ambos' }); }
      if (deudaPend(d) <= 0) setTimeout(confetti, 300); toast('✅ Registrado'); }); });
};

/* Ajustes */
V.ajustes = () => `<div class="page-head"><div><h1 class="page-title">⚙️ Ajustes y respaldo</h1><p class="muted">Tus datos, tus reglas</p></div></div>
  <div class="grid g2">
    ${syncCardHtml()}
    ${pushCardHtml()}
    <div class="card"><h3>👫 General</h3><form class="form" id="setForm">
      <label>Nombre 1<input name="nombre1" value="${esc(S.settings.nombre1)}"></label><label>Nombre 2<input name="nombre2" value="${esc(S.settings.nombre2)}"></label>
      <label>Mostrar montos en<select name="moneda">${opts({ DOP: 'RD$ Pesos dominicanos', USD: 'US$ Dólares' }, S.settings.moneda)}</select></label>
      <label>Tasa del dólar (RD$ por US$1)<input name="tasa" type="number" step="any" value="${esc(S.settings.tasa)}"></label>
      <label class="full">💵 Efectivo + cuentas de banco (RD$, para patrimonio)<input name="efectivo" type="number" step="any" value="${esc(S.settings.efectivo)}"></label>
    </form><div class="modal-actions"><button class="btn primary" id="saveSet">Guardar ✓</button></div></div>
    <div class="card"><h3>🔒 PIN de bloqueo</h3><p class="muted small">Pide un PIN de 4 dígitos al abrir la página en este dispositivo. Es una comodidad para que nadie vea tus números de pasada, <b>no es seguridad real</b>.</p>
      <div class="btn-row"><button class="btn primary" id="setPin">${S.settings.pin ? '🔁 Cambiar PIN' : '🔒 Poner PIN'}</button>${S.settings.pin ? '<button class="btn danger" id="rmPin">Quitar PIN</button>' : ''}</div>
      <h3 class="section-gap">🎨 Tema</h3><div class="btn-row"><button class="btn" data-theme-set="dark">🌙 Oscuro</button><button class="btn" data-theme-set="light">☀️ Claro</button></div></div>
    <div class="card"><h3>💾 Respaldo</h3><p class="muted small">Además de la sincronización, descarga un respaldo de vez en cuando: es tu copia de seguridad por si algo pasa.</p>
      <div class="btn-row"><button class="btn primary" id="expJson">⬇️ Descargar respaldo (JSON)</button><label class="btn">⬆️ Importar respaldo<input type="file" id="impJson" accept=".json,application/json" hidden></label></div>
      <h3 class="section-gap">📊 Exportar a Excel</h3><div class="btn-row"><button class="btn" id="expCsv">⬇️ Movimientos (CSV)</button><button class="btn" id="expCsvR">⬇️ Rifas (CSV)</button><button class="btn" id="expCsvMc">⬇️ MegaClientes (CSV)</button></div></div>
    <div class="card"><h3>🧪 Datos</h3><p class="muted small">Carga datos de ejemplo para ver cómo funciona todo (no son tus datos reales). Luego bórralos y empieza con lo tuyo.</p>
      <div class="btn-row"><button class="btn" id="demo">🧪 Cargar datos de ejemplo</button><button class="btn danger" id="wipe">🗑️ Borrar todo</button></div>
      <p class="muted small section-gap">Yudiahorro · hecho con 💜 para la casa de ${esc(S.settings.nombre1)} & ${esc(S.settings.nombre2)}</p></div>
  </div>`;
const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
const csv = rows => '\ufeff' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
V.ajustes.after = () => {
  syncCardAfter();
  pushCardAfter();
  $('#saveSet').onclick = () => { const f = $('#setForm').elements; S.settings.nombre1 = f.nombre1.value.trim() || 'Warmi'; S.settings.nombre2 = f.nombre2.value.trim() || 'Yudith'; S.settings.moneda = f.moneda.value; S.settings.tasa = num(f.tasa.value) || 1; S.settings.efectivo = num(f.efectivo.value); save(); render(); toast('✓ Ajustes guardados'); };
  document.querySelectorAll('[data-theme-set]').forEach(b => b.onclick = () => { S.settings.theme = b.dataset.themeSet; save(); applyTheme(); render(); });
  $('#setPin').onclick = () => form('🔒 Nuevo PIN', [{ k: 'p', label: 'PIN de 4 dígitos', type: 'password', req: true }], {}, v => { if (!/^\d{4}$/.test(v.p)) { toast('El PIN debe ser de 4 números'); return; } S.settings.pin = hash(v.p); toast('🔒 PIN activado'); });
  const rp = $('#rmPin'); if (rp) rp.onclick = () => { S.settings.pin = ''; save(); render(); toast('🔓 PIN quitado'); };
  $('#expJson').onclick = () => download(`yudiahorro-respaldo-${todayStr()}.json`, JSON.stringify(S, null, 2), 'application/json');
  $('#impJson').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { try { const d = JSON.parse(rd.result); if (!d.settings || !Array.isArray(d.gastos)) throw new Error('formato'); confirmDo('Esto reemplaza los datos actuales con el respaldo.', () => { S = Object.assign(blank(), d); S.settings = Object.assign(blank().settings, d.settings); save(); applyTheme(); render(); toast('✅ Respaldo importado'); }); } catch { toast('⚠️ Archivo no válido'); } }; rd.readAsText(f); };
  $('#expCsv').onclick = () => { const rows = [['Tipo', 'Fecha', 'Categoría/Fuente', 'Descripción', 'Monto', 'Moneda', 'Monto RD$', 'Quién', 'Recurrente']];
    S.ingresos.forEach(x => rows.push(['Ingreso', x.fecha, (INGRESO_SRCS[x.fuente] || [])[1], x.desc, x.monto, x.moneda, toDOP(x.monto, x.moneda).toFixed(2), QUIEN[x.quien], x.recurrente ? 'Sí' : 'No']));
    S.gastos.forEach(x => rows.push(['Gasto', x.fecha, (GASTO_CATS[x.categoria] || [])[1], x.desc, x.monto, x.moneda, toDOP(x.monto, x.moneda).toFixed(2), QUIEN[x.quien], x.recurrente ? 'Sí' : 'No']));
    rows.splice(1, rows.length, ...rows.slice(1).sort((a, b) => a[1].localeCompare(b[1])));
    download(`yudiahorro-movimientos-${todayStr()}.csv`, csv(rows), 'text/csv;charset=utf-8'); };
  $('#expCsvMc').onclick = () => { const rows = [['Fecha', 'Cliente', 'Modelo', 'Ubicación', 'Pagó el cliente', 'Moneda', 'Mi %', 'Me toca', 'Nota']]; S.mcPagos.slice().sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(p => rows.push([p.fecha, p.cliente, mcModeloName(p), p.ubicacion, p.monto, p.moneda || 'DOP', p.pct, mcMine(p), p.nota])); download(`yudiahorro-megaclientes-${todayStr()}.csv`, csv(rows), 'text/csv;charset=utf-8'); };
  $('#expCsvR').onclick = () => { const rows = [['Rifa', 'Premio', 'Fecha sorteo', 'Número', 'Comprador', 'Teléfono', 'Pagado', 'Precio']]; S.rifas.forEach(r => Object.entries(r.numeros).forEach(([n, v]) => rows.push([r.nombre, r.premio, r.fecha, n, v.nombre, v.tel, v.pagado ? 'Sí' : 'No', r.precio]))); download(`yudiahorro-rifas-${todayStr()}.csv`, csv(rows), 'text/csv;charset=utf-8'); };
  $('#demo').onclick = () => isEmpty() ? loadDemo() : confirmDo('Esto reemplaza tus datos actuales con datos de EJEMPLO. Descarga un respaldo antes si tienes datos reales.', loadDemo);
  $('#wipe').onclick = () => confirmDo(Sync.on ? 'Se borrará TODO, también en los otros dispositivos sincronizados. Descarga un respaldo antes si lo necesitas.' : 'Se borrará TODO de este navegador. Descarga un respaldo antes si lo necesitas.', () => { const keep = { theme: S.settings.theme, pin: S.settings.pin }; S = blank(); Object.assign(S.settings, keep); save(); render(); toast('🗑️ Todo borrado'); });
};

/* ---------- Datos de ejemplo (ficticios) ---------- */
function loadDemo() {
  const d = blank(); d.settings = Object.assign(d.settings, { theme: S.settings.theme, ejemplo: true, efectivo: 18500, fondoAhorrado: 42000 });
  const m0 = todayStr().slice(0, 7), dd = (k, day) => dueDate(day, addMonths(m0, k));
  const rnd = (a, b) => Math.round(a + Math.random() * (b - a));
  for (let k = -5; k <= 0; k++) {
    d.ingresos.push({ id: uid(), fuente: 'salario', desc: 'Sueldo (ejemplo)', monto: 45000, moneda: 'DOP', fecha: dd(k, 15), quien: 'warmi', recurrente: true });
    d.ingresos.push({ id: uid(), fuente: 'fluye', desc: 'Suscripciones Fluye (ejemplo)', monto: rnd(80, 260), moneda: 'USD', fecha: dd(k, 2), quien: 'warmi', recurrente: true });
    d.ingresos.push({ id: uid(), fuente: 'conquer', desc: 'Donaciones servidor (ejemplo)', monto: rnd(3000, 9000), moneda: 'DOP', fecha: dd(k, 10), quien: 'warmi' });
    if (k % 2 === 0) d.ingresos.push({ id: uid(), fuente: 'youtube', desc: 'Monetización redes (ejemplo)', monto: rnd(20, 70), moneda: 'USD', fecha: dd(k, 21), quien: 'warmi' });
    d.ingresos.push({ id: uid(), fuente: 'ventas', desc: 'Ventas de Yudith (ejemplo)', monto: rnd(4000, 8000), moneda: 'DOP', fecha: dd(k, 18), quien: 'yudith' });
    [['luz', 'EDESUR (ejemplo)', rnd(2800, 4200), 5, 'warmi'], ['agua', 'Agua (ejemplo)', 450, 8, 'ambos'], ['internet', 'Internet Claro (ejemplo)', 2190, 12, 'warmi'], ['celular', 'Recargas (ejemplo)', rnd(800, 1400), 20, 'yudith'], ['alquiler', 'Alquiler (ejemplo)', 18000, 1, 'ambos'], ['colmado', 'Compra supermercado (ejemplo)', rnd(9000, 14000), 7, 'yudith'], ['colmado', 'Colmado (ejemplo)', rnd(2500, 4500), 22, 'yudith'], ['combustible', 'Gasolina (ejemplo)', rnd(3000, 5000), 14, 'warmi'], ['hosting', 'VPS servidor (ejemplo)', 25, 3, 'warmi'], ['salidas', 'Salida en familia (ejemplo)', rnd(1500, 4500), 25, 'ambos'], ['gas', 'Gas propano (ejemplo)', 1300, 16, 'ambos'], ['salud', 'ARS / farmacia (ejemplo)', rnd(900, 2500), 19, 'yudith']]
      .forEach(([c, ds, m, day, q]) => d.gastos.push({ id: uid(), categoria: c, desc: ds, monto: m, moneda: c === 'hosting' ? 'USD' : 'DOP', fecha: dd(k, day), quien: q, recurrente: ['alquiler', 'internet', 'hosting'].includes(c) }));
  }
  d.presupuestos = { luz: 4000, colmado: 15000, combustible: 4500, salidas: 3000, celular: 1200, salud: 2000, alquiler: 18000 };
  d.pagos = [
    { id: uid(), nombre: 'Alquiler (ejemplo)', tipo: 'fijo', categoria: 'alquiler', monto: 18000, moneda: 'DOP', dia: 1, quien: 'ambos', activo: true, pagados: [m0] },
    { id: uid(), nombre: 'EDESUR (ejemplo)', tipo: 'fijo', categoria: 'luz', monto: 3500, moneda: 'DOP', dia: 5, quien: 'warmi', activo: true, pagados: [] },
    { id: uid(), nombre: 'Internet Claro (ejemplo)', tipo: 'fijo', categoria: 'internet', monto: 2190, moneda: 'DOP', dia: 12, quien: 'warmi', activo: true, pagados: [] },
    { id: uid(), nombre: 'Colegio (ejemplo)', tipo: 'fijo', categoria: 'escuela', monto: 6500, moneda: 'DOP', dia: 28, quien: 'ambos', activo: true, pagados: [] },
    { id: uid(), nombre: 'Netflix (ejemplo)', tipo: 'suscripcion', categoria: 'suscripciones', monto: 9.99, moneda: 'USD', dia: 9, quien: 'warmi', activo: true, pagados: [] },
    { id: uid(), nombre: 'Spotify (ejemplo)', tipo: 'suscripcion', categoria: 'suscripciones', monto: 5.99, moneda: 'USD', dia: 17, quien: 'yudith', activo: true, pagados: [] },
    { id: uid(), nombre: 'VPS servidor (ejemplo)', tipo: 'suscripcion', categoria: 'hosting', monto: 25, moneda: 'USD', dia: 3, quien: 'warmi', activo: true, pagados: [m0] },
    { id: uid(), nombre: 'Dominio web (ejemplo)', tipo: 'suscripcion', categoria: 'hosting', monto: 1.5, moneda: 'USD', dia: 24, quien: 'warmi', activo: true, pagados: [] }
  ];
  const mv = (tipo, k, day, monto, nota) => ({ id: uid(), tipo, fecha: dd(k, day), monto, nota });
  d.inversiones = [
    { id: uid(), nombre: 'Motor para delivery (ejemplo)', tipo: 'negocio', modo: 'retornos', invertido: 85000, actual: 60000, moneda: 'DOP', fecha: dd(-4, 3), esperadoMes: 8000, notas: 'Lo trabaja un muchacho y me deja la cuota semanal',
      mov: [mv('retorno', -3, 5, 7500, 'Cuotas del mes'), mv('retorno', -2, 5, 8200, 'Cuotas del mes'), mv('gasto', -2, 18, 2500, 'Gomas nuevas'), mv('retorno', -1, 5, 7800, 'Cuotas del mes'), mv('retorno', 0, 5, 8000, 'Cuotas del mes')] },
    { id: uid(), nombre: 'Servidor Conquer (ejemplo)', tipo: 'negocio', modo: 'retornos', invertido: 30000, actual: 0, moneda: 'DOP', fecha: dd(-8, 1), esperadoMes: 5000,
      mov: [mv('retorno', -7, 1, 4500, 'Donaciones'), mv('retorno', -6, 1, 6200, 'Donaciones'), mv('aporte', -6, 10, 5000, 'VPS más grande'), mv('retorno', -5, 1, 7000, 'Donaciones'), mv('retorno', -4, 1, 8300, 'Donaciones'), mv('retorno', -3, 1, 9100, 'Donaciones'), mv('retorno', -2, 1, 7600, 'Donaciones'), mv('retorno', -1, 1, 8800, 'Donaciones')] },
    { id: uid(), nombre: 'Certificado financiero (ejemplo)', tipo: 'certificado', modo: 'mercado', invertido: 100000, actual: 104500, moneda: 'DOP', tasa: 9, fecha: dd(-10, 1), mov: [mv('retorno', -4, 1, 2200, 'Intereses pagados')] },
    { id: uid(), nombre: 'Cooperativa (ejemplo)', tipo: 'coop', modo: 'mercado', invertido: 35000, actual: 37800, moneda: 'DOP', tasa: 8, fecha: dd(-8, 1), mov: [] },
    { id: uid(), nombre: 'Bitcoin (ejemplo)', tipo: 'cripto', modo: 'mercado', invertido: 300, actual: 0, moneda: 'USD', fecha: dd(-9, 1), mov: [], cerrada: { valor: 240, fecha: dd(-2, 12), nota: 'Vendí para salir' } }
  ];
  const mods = [['Modelo A (ejemplo)', 40], ['Modelo B (ejemplo)', 40], ['Modelo C (ejemplo)', 25]].map(([nombre, pct]) => ({ id: uid(), nombre, pct, activa: true }));
  d.modelos = mods;
  const ubs = ['Zona Colonial (ejemplo)', 'Piantini (ejemplo)', '', 'Santiago (ejemplo)'];
  for (let k = -3; k <= 0; k++) { const days = k === 0 ? Math.max(1, +todayStr().slice(8)) : 28; for (let j = 0; j < (k === 0 ? Math.min(9, days) : 12); j++) { const m = mods[j % 3]; d.mcPagos.push({ id: uid(), fecha: dd(k, 1 + Math.floor(Math.random() * days)), cliente: `Cliente ${j + 1} (ejemplo)`, modeloId: m.id, modeloNombre: m.nombre, ubicacion: ubs[j % 4], monto: [2000, 2500, 3000, 4000, 5000][rnd(0, 4)], moneda: 'DOP', pct: m.pct, nota: '' }); } }
  d.mcPagos.push({ id: uid(), fecha: todayStr(), cliente: 'Cliente de hoy (ejemplo)', modeloId: mods[0].id, modeloNombre: mods[0].nombre, ubicacion: 'Piantini (ejemplo)', monto: 3000, moneda: 'DOP', pct: 40, nota: '' });
  d.metas = [
    { id: uid(), emoji: '🏠', nombre: 'Inicial de la casa (ejemplo)', objetivo: 600000, ahorrado: 145000, moneda: 'DOP', fecha: `${+m0.slice(0, 4) + 2}-12-31` },
    { id: uid(), emoji: '✈️', nombre: 'Viaje a Punta Cana (ejemplo)', objetivo: 40000, ahorrado: 31000, moneda: 'DOP', fecha: dd(4, 15) },
    { id: uid(), emoji: '🎄', nombre: 'Navidad y regalos (ejemplo)', objetivo: 25000, ahorrado: 25000, moneda: 'DOP' }
  ];
  d.deudas = [
    { id: uid(), tipo: 'prestamo', nombre: 'Préstamo del motor (ejemplo)', acreedor: 'Banco (ejemplo)', total: 120000, pagado: 70000, cuota: 5500, dia: 20, tasa: 18, moneda: 'DOP', pagosMes: [] },
    { id: uid(), tipo: 'tarjeta', nombre: 'Tarjeta de crédito (ejemplo)', acreedor: 'Banco (ejemplo)', total: 28000, pagado: 6000, cuota: 3000, dia: 26, tasa: 60, moneda: 'DOP', pagosMes: [] },
    { id: uid(), tipo: 'san', nombre: 'San del barrio (ejemplo)', acreedor: 'Doña (ejemplo)', total: 50000, pagado: 20000, cuota: 5000, dia: 30, moneda: 'DOP', turno: dd(3, 30), pagosMes: [], notas: '10 personas × RD$5,000. Me toca el turno 7.' },
    { id: uid(), tipo: 'medeben', nombre: 'Préstamo a un primo (ejemplo)', acreedor: 'Primo (ejemplo)', total: 8000, pagado: 3000, moneda: 'DOP', pagosMes: [] }
  ];
  const names = ['María (ejemplo)', 'José (ejemplo)', 'Carmen (ejemplo)', 'Luis (ejemplo)', 'Ana (ejemplo)', 'Pedro (ejemplo)', 'Rosa (ejemplo)', 'Juan (ejemplo)'];
  const mkRifa = (nombre, premio, costo, precio, cant, fecha, vend, ganador) => { const r = { id: uid(), nombre, premio, costoPremio: costo, precio, cantidad: cant, inicio: '0', fecha, loteria: 'Lotería Nacional', numeros: {}, ganador: null };
    const nums = rifaNums(r).sort(() => Math.random() - .5).slice(0, vend); nums.forEach((n, i) => r.numeros[n] = { nombre: names[i % names.length], tel: '809-555-01' + pad(i % 100), pagado: Math.random() < .75 || !!ganador });
    if (ganador) { r.ganador = nums[0]; r.ingresoRegistrado = true; } return r; };
  d.rifas = [mkRifa('Rifa del Air Fryer (ejemplo)', 'Air Fryer 5L', 4500, 100, 100, dd(0, 28), 63), mkRifa('Rifa del celular (ejemplo)', 'Celular nuevo', 15000, 300, 100, dd(-1, 25), 92, true)];
  d.ingresos.push({ id: uid(), fuente: 'rifas', desc: 'Ganancia rifa del celular (ejemplo)', monto: 92 * 300 - 15000, moneda: 'DOP', fecha: dd(-1, 25), quien: 'yudith' });
  S = d; save(); applyTheme(); render(); toast('🧪 Datos de ejemplo cargados');
}

/* ---------- Confetti ---------- */
function confetti() {
  const cv = $('#confetti'), ctx = cv.getContext('2d'); cv.width = innerWidth; cv.height = innerHeight;
  const ps = Array.from({ length: 160 }, () => ({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - .5) * 16, vy: Math.random() * -14 - 4, s: 4 + Math.random() * 6, c: PALETTE[Math.floor(Math.random() * PALETTE.length)], r: Math.random() * 6 }));
  let f = 0; (function tick() { ctx.clearRect(0, 0, cv.width, cv.height); ps.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .35; p.vx *= .99; p.r += .1; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore(); }); if (++f < 160) requestAnimationFrame(tick); else ctx.clearRect(0, 0, cv.width, cv.height); })();
}

/* ---------- PIN ---------- */
function hash(s) { let h = 5381; for (const c of 'yudi:' + s) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); }
function lockScreen() {
  if (!S.settings.pin || sessionStorage.getItem('yudi_unlocked') === '1') return;
  const lock = $('#lock'); lock.classList.remove('hidden'); let entry = '';
  const dots = () => $('#pinDots').innerHTML = [0, 1, 2, 3].map(i => `<span class="${i < entry.length ? 'f' : ''}"></span>`).join('');
  $('#pinPad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-k="${k}">${k}</button>`).join('');
  dots();
  const press = k => { if (k === '⌫') entry = entry.slice(0, -1); else if (entry.length < 4) entry += k; dots();
    if (entry.length === 4) { if (hash(entry) === S.settings.pin) { sessionStorage.setItem('yudi_unlocked', '1'); lock.classList.add('hidden'); } else { const c = $('.lock-card'); c.classList.add('shake'); setTimeout(() => c.classList.remove('shake'), 400); entry = ''; setTimeout(dots, 300); } } };
  $('#pinPad').onclick = e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); };
  document.addEventListener('keydown', e => { if (lock.classList.contains('hidden')) return; if (/^\d$/.test(e.key)) press(e.key); if (e.key === 'Backspace') press('⌫'); });
}

/* ---------- Sincronización en la nube (cifrada de punta a punta) ---------- */
const SYNC_URL = 'https://yudiahorro-sync.santiagowarmi8.workers.dev';
const SYNC_KEY = 'yudiahorro_sync';
const COLS = ['ingresos', 'gastos', 'inversiones', 'rifas', 'metas', 'deudas', 'pagos', 'modelos', 'mcPagos', 'avisos'];
const LOCAL_ONLY = ['theme', 'pin'];
const clone = o => JSON.parse(JSON.stringify(o));
const sigItem = x => JSON.stringify(x, (k, v) => (k === 'u' || k === '_f') ? undefined : v);
const sigSettings = s => JSON.stringify(s, (k, v) => (k === '_u' || LOCAL_ONLY.includes(k)) ? undefined : v);
/* Marca con fecha (u) lo que cambió desde el último guardado y deja "lápidas" de lo borrado */
function stamp(prev, cur) {
  const now = Date.now();
  cur.deleted = Object.assign({}, prev.deleted || {}, cur.deleted || {});
  COLS.forEach(c => {
    const pm = new Map((prev[c] || []).map(x => [x.id, x])), ids = new Set();
    (cur[c] || []).forEach(x => {
      ids.add(x.id); const p = pm.get(x.id);
      if (!p || sigItem(p) !== sigItem(x)) x.u = now;
      if (c === 'rifas') {
        x.numeros = x.numeros || {}; x.numDel = Object.assign({}, (p && p.numDel) || {}, x.numDel || {});
        const pn = (p && p.numeros) || {};
        Object.entries(x.numeros).forEach(([n, v]) => { if (!pn[n] || sigItem(pn[n]) !== sigItem(v)) v.u = now; });
        Object.keys(pn).forEach(n => { if (!x.numeros[n]) x.numDel[n] = now; });
      }
      if (c === 'inversiones') {
        x.mov = x.mov || []; x.movDel = Object.assign({}, (p && p.movDel) || {}, x.movDel || {});
        const pmv = new Map(((p && p.mov) || []).map(m => [m.id, m])), mids = new Set();
        x.mov.forEach(m => { mids.add(m.id); const q = pmv.get(m.id); if (!q || sigItem(q) !== sigItem(m)) m.u = now; });
        pmv.forEach((_, id) => { if (!mids.has(id)) x.movDel[id] = now; });
      }
    });
    pm.forEach((_, id) => { if (!ids.has(id)) cur.deleted[id] = now; });
  });
  if (sigSettings(prev.settings || {}) !== sigSettings(cur.settings)) cur.settings._u = now; else cur.settings._u = cur.settings._u ?? (prev.settings || {})._u;
  if (JSON.stringify(prev.presupuestos || {}) !== JSON.stringify(cur.presupuestos || {})) cur.presU = now; else cur.presU = cur.presU ?? prev.presU;
}
/* Combina dos versiones: gana el registro editado más recientemente; los borrados se respetan */
function mergeStates(a, b) {
  const out = clone(a), del = Object.assign({}, b.deleted || {});
  Object.entries(a.deleted || {}).forEach(([k, v]) => del[k] = Math.max(v, del[k] || 0));
  out.deleted = del;
  COLS.forEach(c => {
    const map = new Map(); (a[c] || []).forEach(x => map.set(x.id, clone(x)));
    (b[c] || []).forEach(y => {
      const x = map.get(y.id); if (!x) { map.set(y.id, clone(y)); return; }
      const w = clone((y.u || 0) > (x.u || 0) ? y : x);
      if (c === 'rifas') {
        const nd = Object.assign({}, y.numDel || {}); Object.entries(x.numDel || {}).forEach(([k, v]) => nd[k] = Math.max(v, nd[k] || 0));
        const nums = {}; new Set([...Object.keys(x.numeros || {}), ...Object.keys(y.numeros || {})]).forEach(n => {
          const p = (x.numeros || {})[n], q = (y.numeros || {})[n]; const win = !p ? q : !q ? p : ((q.u || 0) > (p.u || 0) ? q : p);
          if (!(nd[n] && nd[n] >= (win.u || 0))) nums[n] = clone(win);
        });
        w.numeros = nums; w.numDel = nd;
      }
      if (c === 'inversiones') {
        const md = Object.assign({}, y.movDel || {}); Object.entries(x.movDel || {}).forEach(([k, v]) => md[k] = Math.max(v, md[k] || 0));
        const mm = new Map(); [...(x.mov || []), ...(y.mov || [])].forEach(m => { const o = mm.get(m.id); if (!o || (m.u || 0) > (o.u || 0)) mm.set(m.id, clone(m)); });
        w.mov = [...mm.values()].filter(m => !(md[m.id] && md[m.id] >= (m.u || 0))).sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || (a.u || 0) - (b.u || 0));
        w.movDel = md;
      }
      map.set(y.id, w);
    });
    out[c] = [...map.values()].filter(x => !(del[x.id] && del[x.id] >= (x.u || 0)));
  });
  if (((b.settings || {})._u || 0) > ((a.settings || {})._u || 0)) { out.settings = Object.assign(blank().settings, clone(b.settings)); LOCAL_ONLY.forEach(k => out.settings[k] = a.settings[k]); }
  if ((b.presU || 0) > (a.presU || 0)) { out.presupuestos = clone(b.presupuestos || {}); out.presU = b.presU; }
  return out;
}
const forCloud = st => { const o = clone(st); LOCAL_ONLY.forEach(k => delete o.settings[k]); (o.rifas || []).forEach(r => delete r._f); return o; };
const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const te = new TextEncoder(), td = new TextDecoder();
const streamBytes = async (bytes, T) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new T('gzip'))).arrayBuffer());
const normCode = c => String(c || '').trim().toLowerCase().replace(/\s+/g, '-');
const Sync = {
  conf: (() => { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || 'null') || {}; } catch { return {}; } })(),
  id: null, key: null, status: 'off', timer: null, running: false, again: false, last: 0, err: '',
  saveConf() { localStorage.setItem(SYNC_KEY, JSON.stringify(this.conf)); },
  get on() { return !!this.conf.code; },
  async derive(code) {
    const base = await crypto.subtle.importKey('raw', te.encode(normCode(code)), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: te.encode('yudiahorro-sync-v1'), iterations: 250000, hash: 'SHA-256' }, base, 512));
    const idh = new Uint8Array(await crypto.subtle.digest('SHA-256', bits.slice(0, 32)));
    this.id = [...idh].map(x => x.toString(16).padStart(2, '0')).join('');
    this.key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  },
  async encrypt(obj) {
    let bytes = te.encode(JSON.stringify(obj)), fmt = 'p1';
    if (typeof CompressionStream !== 'undefined') { bytes = await streamBytes(bytes, CompressionStream); fmt = 'g1'; }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return `${fmt}.${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, bytes))}`;
  },
  async decrypt(s) {
    const [fmt, iv, ct] = s.split('.');
    let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, this.key, unb64(ct)));
    if (fmt === 'g1') bytes = await streamBytes(bytes, DecompressionStream);
    return JSON.parse(td.decode(bytes));
  },
  setStatus(s, err = '') { this.status = s; this.err = err; paintSync(); },
  schedule(ms = 1200) { if (!this.on) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), ms); },
  async run(mode) {
    if (!this.on) return;
    if (this.running) { this.again = true; return; }
    if (!$('#modalBg').classList.contains('hidden') && mode !== 'force') { this.schedule(3000); return; }
    if (!navigator.onLine) { this.setStatus('offline'); return; }
    this.running = true; this.setStatus('syncing');
    try {
      if (!this.key) await this.derive(this.conf.code);
      for (let attempt = 0; attempt < 4; attempt++) {
        const have = this.conf.ver || 0;
        const res = await fetch(`${SYNC_URL}/v1/blob/${this.id}?have=${have}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const g = await res.json();
        if (g.same && !this.conf.dirty) break;
        let remote = null, merged;
        if (g.same) merged = clone(S); // la nube no cambió: solo subimos lo local
        else {
          if (g.data) remote = await this.decrypt(g.data);
          merged = remote ? mergeStates(S, remote) : clone(S);
          if (mode === 'replace' && remote) { merged = clone(remote); merged.settings = Object.assign(blank().settings, remote.settings); LOCAL_ONLY.forEach(k => merged.settings[k] = S.settings[k]); }
        }
        if (JSON.stringify(forCloud(merged)) !== JSON.stringify(forCloud(S))) applyRemote(merged);
        const needPush = g.same || !remote || JSON.stringify(forCloud(merged)) !== JSON.stringify(forCloud(remote));
        if (needPush) {
          const put = await fetch(`${SYNC_URL}/v1/blob/${this.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ver: g.ver, data: await this.encrypt(forCloud(merged)) }) });
          if (put.status === 409) { this.conf.ver = -1; continue; } // otro dispositivo guardó primero: volver a bajar y combinar
          if (put.status === 413) throw new Error('Datos demasiado grandes para sincronizar');
          if (!put.ok) throw new Error('HTTP ' + put.status);
          this.conf.ver = (await put.json()).ver;
        } else this.conf.ver = g.ver;
        mode = undefined;
        break;
      }
      this.conf.dirty = false; this.last = Date.now(); this.conf.last = this.last; this.saveConf(); this.setStatus('ok');
    } catch (e) {
      this.saveConf(); this.setStatus(navigator.onLine ? 'error' : 'offline', e.message || String(e));
    } finally {
      this.running = false;
      if (this.again) { this.again = false; this.schedule(300); }
    }
  },
  async connect(code, mode) {
    code = normCode(code); if (code.length < 8) { toast('El código debe tener al menos 8 caracteres'); return; }
    this.conf = { code, ver: 0, dirty: true }; this.id = null; this.key = null; this.saveConf();
    await this.run(mode || 'force'); if (typeof Push !== 'undefined') Push.onFamily(this.id); render();
    if (this.status === 'ok') toast('☁️ ¡Dispositivo conectado!');
  },
  disconnect() { const old = this.id; this.conf = {}; this.id = null; this.key = null; this.saveConf(); this.setStatus('off'); if (typeof Push !== 'undefined') Push.onFamilyGone(old); render(); toast('Este dispositivo ya no se sincroniza'); }
};
function applyRemote(merged) {
  S = merged; S.settings = Object.assign(blank().settings, S.settings);
  prevSnap = clone(S);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { }
  const ae = document.activeElement;
  if ($('#modalBg').classList.contains('hidden') && !(ae && ae.closest && ae.closest('#main') && /INPUT|SELECT|TEXTAREA/.test(ae.tagName))) { applyTheme(); render(); }
}
const newCode = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(16)); return 'yudi-' + [0, 1, 2, 3].map(g => [...r.slice(g * 4, g * 4 + 4)].map(x => a[x % a.length]).join('')).join('-'); };
const linkFor = code => `${location.origin}${location.pathname}#sync=${encodeURIComponent(code)}`;
function paintSync() {
  const b = $('#syncBtn'); if (!b) return;
  const m = { off: ['☁️', 'Sincronización apagada'], ok: ['✅', 'Sincronizado'], syncing: ['🔄', 'Sincronizando…'], offline: ['📴', 'Sin conexión: se sincroniza al volver el internet'], error: ['⚠️', 'Error al sincronizar'] }[Sync.status] || ['☁️', ''];
  b.innerHTML = `<span class="${Sync.status === 'syncing' ? 'spin' : ''}">${m[0]}</span><span class="sync-txt">${Sync.status === 'off' ? 'Sincronizar' : Sync.status === 'ok' ? 'Sincronizado' : Sync.status === 'syncing' ? 'Sincronizando' : Sync.status === 'offline' ? 'Sin conexión' : 'Error'}</span>`;
  b.title = m[1] + (Sync.err ? ' — ' + Sync.err : '');
  b.className = 'sync-pill ' + Sync.status;
  const st = $('#syncState'); if (st) st.innerHTML = syncStateHtml();
}
const syncStateHtml = () => `${{ ok: '✅ Sincronizado', syncing: '🔄 Sincronizando…', offline: '📴 Sin conexión (se guardan los cambios y se suben al volver)', error: '⚠️ Error: ' + esc(Sync.err), off: '☁️ Apagada' }[Sync.status]}${Sync.conf.last ? ` · última vez ${new Date(Sync.conf.last).toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit' })}` : ''}`;
function syncCardHtml() {
  if (!Sync.on) return `<div class="card" id="syncCard"><h3>☁️ Sincronización entre teléfonos y PC</h3>
    <p class="muted small">Conecta todos tus dispositivos con un <b>código familiar</b> y los datos se mantienen iguales en todos, automáticamente. Se guardan <b>cifrados</b> en la nube: sin el código nadie puede leerlos (ni siquiera el servidor).</p>
    <div class="btn-row"><button class="btn primary" id="syncNew">✨ Crear código familiar</button><button class="btn" id="syncHave">🔑 Ya tengo un código</button></div></div>`;
  return `<div class="card" id="syncCard"><h3>☁️ Sincronización activada</h3>
    <p class="small" id="syncState">${syncStateHtml()}</p>
    <div class="grid g2" style="align-items:center"><div id="qrBox" class="qr-box"></div>
    <div><p class="small"><b>Conectar otro teléfono:</b> abre la cámara y escanea este código QR. O comparte el enlace / escribe el código en Ajustes → "Ya tengo un código".</p>
    <p class="small">Código familiar:<br><code class="code-box" id="codeBox">••••-••••-••••</code> <button class="btn sm" id="showCode">👁️</button></p></div></div>
    <p class="muted small">⚠️ Guarda este código en un lugar seguro. Si lo pierdes, los datos siguen en tus dispositivos, pero no podrás conectar uno nuevo. Quien tenga el código puede ver y cambiar las finanzas.</p>
    <div class="btn-row"><button class="btn primary" id="syncNow">🔄 Sincronizar ahora</button><button class="btn" id="copyLink">🔗 Copiar enlace</button><button class="btn danger" id="syncOff">Desconectar este dispositivo</button></div></div>`;
}
function syncCardAfter() {
  const askConnect = code => {
    if (isEmpty()) return Sync.connect(code);
    modal(`<h2>☁️ Conectar este dispositivo</h2><p>Este dispositivo ya tiene datos. ¿Qué hacemos con ellos?</p><div class="list"><button class="btn primary" data-m="merge">🤝 Combinarlos con los de la nube</button><button class="btn" data-m="replace">☁️ Usar solo los de la nube (borra los de aquí)</button></div><p class="muted small">Si aquí solo tienes datos de ejemplo, elige "Usar solo los de la nube".</p><div class="modal-actions"><button class="btn" data-x>Cancelar</button></div>`);
    $('#modal [data-x]').onclick = closeModal;
    document.querySelectorAll('#modal [data-m]').forEach(b => b.onclick = () => { closeModal(); Sync.connect(code, b.dataset.m === 'replace' ? 'replace' : 'force'); });
  };
  syncCardAfter.ask = askConnect;
  const n = $('#syncNew'); if (n) n.onclick = () => { const c = newCode(); modal(`<h2>✨ Tu código familiar</h2><p class="code-box big">${c}</p><p class="muted small">Guárdalo (captura de pantalla o en tus notas). Lo vas a usar para conectar el teléfono de ${esc(S.settings.nombre2)} y la PC. Luego te muestro un QR para hacerlo más fácil.</p><div class="modal-actions"><button class="btn" data-x>Cancelar</button><button class="btn primary" data-ok>Activar sincronización ✓</button></div>`); $('#modal [data-x]').onclick = closeModal; $('#modal [data-ok]').onclick = () => { closeModal(); Sync.connect(c); }; };
  const h = $('#syncHave'); if (h) h.onclick = () => form('🔑 Entrar código familiar', [{ k: 'c', label: 'Código', req: true, full: true, ph: 'yudi-xxxx-xxxx-xxxx-xxxx' }], {}, v => setTimeout(() => askConnect(v.c), 50));
  if (!Sync.on) return;
  const qb = $('#qrBox');
  if (qb) { if (typeof qrcode !== 'undefined') { const q = qrcode(0, 'M'); q.addData(linkFor(Sync.conf.code)); q.make(); qb.innerHTML = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } else qb.innerHTML = '<p class="muted small">QR no disponible sin conexión</p>'; }
  $('#showCode').onclick = () => { const cb = $('#codeBox'); cb.textContent = cb.textContent.includes('•') ? Sync.conf.code : '••••-••••-••••'; };
  $('#syncNow').onclick = () => Sync.run('force');
  $('#copyLink').onclick = () => (navigator.clipboard ? navigator.clipboard.writeText(linkFor(Sync.conf.code)) : Promise.reject()).then(() => toast('🔗 Enlace copiado. Ábrelo en el otro teléfono')).catch(() => toast(linkFor(Sync.conf.code)));
  $('#syncOff').onclick = () => confirmDo('Este dispositivo dejará de sincronizar (los datos se quedan aquí y en la nube).', () => Sync.disconnect());
}
function initSync() {
  // Enlace de conexión: #sync=CODIGO (va en el "hash", nunca se envía a ningún servidor)
  const m = location.hash.match(/^#sync=(.+)$/);
  if (m) {
    const code = normCode(decodeURIComponent(m[1]));
    history.replaceState(null, '', location.pathname + '#ajustes'); view = 'ajustes'; render();
    if (Sync.on && Sync.conf.code === code) toast('Este dispositivo ya está conectado ✅');
    else setTimeout(() => { modal(`<h2>☁️ ¿Conectar este dispositivo?</h2><p>Se van a sincronizar las finanzas de la casa con el código <b>${esc(code.slice(0, 9))}…</b></p><div class="modal-actions"><button class="btn" data-x>No</button><button class="btn primary" data-ok>Sí, conectar ✓</button></div>`); $('#modal [data-x]').onclick = closeModal; $('#modal [data-ok]').onclick = () => { closeModal(); syncCardAfter.ask ? syncCardAfter.ask(code) : Sync.connect(code); }; }, 100);
  }
  if (Sync.on) { Sync.setStatus(navigator.onLine ? 'syncing' : 'offline'); Sync.run(); } else paintSync();
  window.addEventListener('online', () => Sync.run());
  window.addEventListener('offline', () => Sync.on && Sync.setStatus('offline'));
  window.addEventListener('focus', () => Sync.run());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Sync.run(); });
  setInterval(() => { if (document.visibilityState === 'visible') Sync.run(); }, 30000);
  $('#syncBtn').onclick = () => { go('ajustes'); setTimeout(() => { const c = $('#syncCard'); if (c) c.scrollIntoView({ behavior: 'smooth' }); }, 50); };
  window.yudiSync = Sync; // para pruebas desde la consola
}


/* ---------- PWA y notificaciones (sin montos) ---------- */
const PUSH_KEY = 'yudiahorro_push';
const VAPID_PUBLIC = 'BKQ8Fz_4dYBhtQ79MNBFQG8mmWa-rDyVFVHkA3BiR06RS0cV1rLK-1if3gWRQW2ha3hWwYiMnP6xIvRrGTPQhIo';
const urlB64 = s => { const p = '='.repeat((4 - s.length % 4) % 4); const b = (s + p).replace(/-/g, '+').replace(/_/g, '/'); const raw = atob(b); const o = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) o[i] = raw.charCodeAt(i); return o; };
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;

const AVISO_REP = { una: 'Una sola vez', diario: 'Todos los días', semana: 'Cada semana', mes: 'Cada mes' };
function normTime(t) {
  const [h, m] = String(t || '08:00').split(':').map(Number);
  let mm = Math.round((m || 0) / 15) * 15, hh = Math.max(0, Math.min(23, h || 0));
  if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
  return pad(hh) + ':' + pad(mm);
}
function nextQuarter() {
  const d = new Date(); let h = d.getHours(), m = Math.ceil((d.getMinutes() + 1) / 15) * 15;
  if (m === 60) { h = (h + 1) % 24; m = 0; }
  return pad(h) + ':' + pad(m);
}
function expandAvisos(avisos, today, nowMin, horizon = 60) {
  const end = addDays(today, horizon), items = [];
  (avisos || []).forEach(a => {
    if (!a || a.activa === false || !a.fecha) return;
    const msg = String(a.mensaje || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!msg) return;
    const time = normTime(a.hora), [h, m] = time.split(':').map(Number), tMin = h * 60 + m, start = a.fecha, rep = a.repetir || 'una';
    const ok = d => d >= start && d <= end && d >= today && !(d === today && nowMin >= tMin + 15);
    const push = d => { if (ok(d)) items.push({ key: 'custom:' + a.id + ':' + d + ':' + time, date: d, time, kind: 'custom', label: msg, path: 'ajustes', avisoId: a.id }); };
    if (rep === 'diario') { for (let d = start > today ? start : today; d <= end; d = addDays(d, 1)) push(d); }
    else if (rep === 'semana') { let d = start; while (d < today) d = addDays(d, 7); for (; d <= end; d = addDays(d, 7)) push(d); }
    else if (rep === 'mes') {
      const day = +start.slice(8);
      let mo = (start < today ? today : start).slice(0, 7);
      for (let i = 0; i < 5; i++) { push(dueDate(day, mo)); mo = addMonths(mo, 1); }
    } else push(start);
  });
  return items;
}
function nextAviso(a, today, nowMin) { return (expandAvisos([{ ...a, activa: true }], today, nowMin, 400)[0]) || null; }

function editAviso(x = null) {
  const defHora = x ? normTime(x.hora) : nextQuarter();
  form(x ? '✏️ Editar aviso' : '📝 Nueva notificación', [
    { k: 'mensaje', label: 'Mensaje', type: 'textarea', req: true, full: true, ph: 'Ej: Renovar el dominio, llamar a mamá…' },
    { k: 'fecha', label: 'Fecha', type: 'date', req: true, def: todayStr() },
    { k: 'hora', label: 'Hora (Rep. Dominicana)', type: 'select', options: Object.fromEntries(Array.from({ length: 96 }, (_, i) => { const v = pad(Math.floor(i / 4)) + ':' + pad((i % 4) * 15); return [v, v]; })), def: defHora },
    { k: 'repetir', label: 'Repetir', type: 'select', options: AVISO_REP, def: 'una', full: true },
    { k: 'activa', label: '✅ Activa', type: 'check', def: true, full: true }
  ], x || {}, v => {
    v.hora = normTime(v.hora); v.mensaje = v.mensaje.trim(); if (!v.mensaje) { toast('Escribe un mensaje'); return false; }
    if (x) Object.assign(x, v); else { S.avisos = S.avisos || []; S.avisos.push({ id: uid(), ...v }); }
    toast('📝 Aviso guardado');
  }, x ? '<button class="btn danger" id="delAviso" style="margin-right:auto">🗑️ Borrar</button>' : '');
  const d = $('#delAviso'); if (d) d.onclick = () => confirmDo('Se borrará este aviso.', () => { S.avisos = S.avisos.filter(a => a.id !== x.id); save(); render(); toast('🗑️ Borrado'); });
}

function reminderList() {
  const items = [], today = todayStr(), end = addDays(today, 60);
  const months = [today.slice(0, 7), addMonths(today.slice(0, 7), 1), addMonths(today.slice(0, 7), 2)];
  S.pagos.filter(p => p.activo !== false).forEach(p => months.forEach(m => {
    if ((p.pagados || []).includes(m)) return;
    const f = dueDate(p.dia, m);
    if (f >= today && f <= end) items.push({ key: 'pago:' + p.id + ':' + f, date: f, kind: 'pago', label: String(p.nombre || 'Pago').slice(0, 80), path: 'pagos' });
  }));
  S.deudas.filter(d => d.tipo !== 'medeben' && deudaPend(d) > 0 && num(d.dia) > 0).forEach(d => months.forEach(m => {
    if ((d.pagosMes || []).includes(m)) return;
    const f = dueDate(d.dia, m);
    if (f >= today && f <= end) items.push({ key: 'deuda:' + d.id + ':' + f, date: f, kind: 'deuda', label: String(d.nombre || 'Cuota').slice(0, 80), path: 'deudas' });
  }));
  S.rifas.filter(r => !r.ganador && r.fecha && r.fecha >= today && r.fecha <= end).forEach(r => items.push({ key: 'rifa:' + r.id + ':' + r.fecha, date: r.fecha, kind: 'rifa', label: String(r.nombre || 'Rifa').slice(0, 80), path: 'rifas' }));
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  items.push(...expandAvisos(S.avisos || [], today, nowMin, 60));
  return items;
}
const Push = {
  conf: (() => { try { return Object.assign({ kinds: { pago: true, deuda: true, rifa: true }, early: 1, hour: 8, enabled: false, family: '', endpoint: '' }, JSON.parse(localStorage.getItem(PUSH_KEY) || '{}')); } catch { return { kinds: { pago: true, deuda: true, rifa: true }, early: 1, hour: 8, enabled: false, family: '', endpoint: '' }; } })(),
  save() { localStorage.setItem(PUSH_KEY, JSON.stringify(this.conf)); },
  family() { return (Sync.on && Sync.id) || this.conf.family || ''; },
  async ensureFamily() {
    if (this.family()) return this.family();
    const id = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join('');
    this.conf.family = id; this.save(); return id;
  },
  statusText() {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'Este navegador no admite notificaciones tipo app.';
    if (isIOS() && !isStandalone()) return 'En el iPhone, las notificaciones solo llegan si abres Yudiahorro desde el ícono en la pantalla de inicio (no desde Safari).';
    if (Notification.permission === 'denied') return 'Las notificaciones están bloqueadas para este sitio. Actívalas en Ajustes del teléfono.';
    if (this.conf.enabled && Notification.permission === 'granted') return '✅ Notificaciones activas en este dispositivo.';
    return 'Aún no están activadas en este dispositivo.';
  },
  async registerSW() {
    if (!('serviceWorker' in navigator)) return null;
    try { return await navigator.serviceWorker.register('./sw.js'); } catch (e) { console.warn('SW', e); return null; }
  },
  async subscribe() {
    const reg = await this.registerSW();
    if (!reg || !reg.pushManager) throw new Error('Este dispositivo no admite notificaciones push');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('No se dio permiso');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(VAPID_PUBLIC) });
    const family = await this.ensureFamily();
    const json = sub.toJSON();
    const body = { family, subscription: json, enabled: true, kinds: this.conf.kinds, early: this.conf.early, hour: this.conf.hour };
    const res = await fetch(SYNC_URL + '/v1/push/subscribe', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error('No se pudo registrar (' + res.status + ')');
    this.conf.enabled = true; this.conf.endpoint = json.endpoint; this.conf.family = family; this.save();
    await this.syncSchedule(true);
  },
  async unsubscribe() {
    const family = this.family();
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
      if (family && this.conf.endpoint) await fetch(SYNC_URL + '/v1/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ family, endpoint: this.conf.endpoint }) });
    } catch { /* ignore */ }
    this.conf.enabled = false; this.conf.endpoint = ''; this.save();
  },
  async updatePrefs() {
    this.save();
    if (!this.conf.enabled || !this.conf.endpoint) return;
    const family = this.family(); if (!family) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    const json = sub ? sub.toJSON() : { endpoint: this.conf.endpoint, keys: {} };
    if (!json.keys || !json.keys.p256dh) return;
    await fetch(SYNC_URL + '/v1/push/subscribe', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ family, subscription: json, enabled: true, kinds: this.conf.kinds, early: this.conf.early, hour: this.conf.hour }) });
  },
  _t: null,
  syncSchedule(force) {
    clearTimeout(this._t);
    this._t = setTimeout(() => this._upload().catch(() => {}), force ? 0 : 1500);
  },
  async _upload() {
    if (!this.conf.enabled) return;
    const family = this.family(); if (!family || !navigator.onLine) return;
    await fetch(SYNC_URL + '/v1/push/schedule', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ family, items: reminderList() }) });
  },
  async onFamily(id) {
    if (!id) return;
    const prev = this.conf.family;
    this.conf.family = id; this.save();
    if (this.conf.enabled) {
      if (prev && prev !== id && this.conf.endpoint) {
        try { await fetch(SYNC_URL + '/v1/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ family: prev, endpoint: this.conf.endpoint }) }); } catch { /* ignore */ }
      }
      try { await this.subscribe(); } catch { await this.updatePrefs(); await this.syncSchedule(true); }
    }
  },
  async onFamilyGone(oldId) {
    if (this.conf.enabled && oldId && this.conf.endpoint) {
      try { await fetch(SYNC_URL + '/v1/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ family: oldId, endpoint: this.conf.endpoint }) }); } catch { /* ignore */ }
    }
    const id = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join('');
    this.conf.family = id; this.save();
    if (this.conf.enabled) { try { await this.subscribe(); } catch { /* ignore */ } }
  },
  async test() {
    if (!this.conf.enabled || !this.conf.endpoint) throw new Error('Activa las notificaciones primero');
    const res = await fetch(SYNC_URL + '/v1/push/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ family: this.family(), endpoint: this.conf.endpoint }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || ('HTTP ' + res.status));
  }
};
window.yudiPush = Push;


function avisosBlock(c) {
  const today = todayStr(), nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const list = (S.avisos || []).slice().sort((a, b) => {
    const na = nextAviso(a, today, nowMin), nb = nextAviso(b, today, nowMin);
    const ka = (a.activa === false ? '2' : '1') + (na ? na.date + na.time : '9');
    const kb = (b.activa === false ? '2' : '1') + (nb ? nb.date + nb.time : '9');
    return ka.localeCompare(kb);
  });
  const rows = list.map(a => {
    const n = nextAviso(a, today, nowMin);
    const when = n ? `${fmtDate(n.date)} · ${n.time}` : (a.repetir === 'una' ? 'Ya pasó' : '—');
    return `<div class="row ${a.activa === false ? 'muted' : ''}"><div class="ic">📝</div><div class="info"><b>${esc(a.mensaje)}</b><small>${when} · ${AVISO_REP[a.repetir] || 'Una vez'}${a.activa === false ? ' · pausada' : ''}</small></div><div class="acts"><button data-togaviso="${a.id}" title="${a.activa === false ? 'Activar' : 'Pausar'}">${a.activa === false ? '▶️' : '⏸️'}</button><button data-edaviso="${a.id}" title="Editar">✏️</button></div></div>`;
  }).join('');
  return `<div class="section-gap" id="avisosCard"><h3>📝 Notificaciones personalizadas <button class="btn sm primary" id="addAviso">➕ Nueva notificación</button></h3>
    <p class="muted small">Escribes el mensaje, eliges fecha y hora, y si se repite. El texto de estos avisos sí llega al servidor para poder enviártelos (nunca montos de tus finanzas). La hora es de Santo Domingo y el aviso sale en un margen de 15 minutos.</p>
    ${!c.enabled ? `<div class="tip alert-row"><span class="e">🔔</span><div>Puedes guardar el aviso, pero en <b>este dispositivo</b> no te llegará hasta que actives las notificaciones arriba.</div></div>` : ''}
    ${list.length ? `<div class="list">${rows}</div>` : empty('📝', 'Aún no tienes avisos tuyos. Crea uno para recordarte lo que quieras.')}
  </div>`;
}

function pushCardHtml() {
  const c = Push.conf, st = Push.statusText();
  const iosWarn = isIOS() && !isStandalone();
  const hourOpts = Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${+c.hour === h ? 'selected' : ''}>${pad(h)}:00</option>`).join('');
  return `<div class="card" id="pushCard"><h3>🔔 Notificaciones</h3>
    <p class="muted small">${esc(st)}</p>
    ${iosWarn ? `<div class="tip alert-row"><span class="e">📱</span><div>Para que te lleguen al centro de notificaciones como una app, agrégala a la pantalla de inicio: toca <b>Compartir</b> → <b>Agregar a inicio</b>, ábrela desde ahí y entonces activa las notificaciones.</div></div>` : ''}
    <div class="btn-row">${c.enabled && Notification.permission === 'granted' ? `<button class="btn success" id="pushOff">🔕 Desactivar en este dispositivo</button><button class="btn primary" id="pushTest">🔔 Enviar prueba</button>` : `<button class="btn primary" id="pushOn" ${iosWarn ? 'disabled' : ''}>🔔 Activar notificaciones</button>`}</div>
    ${c.enabled ? `<div class="section-gap">
      <p class="small" style="margin:0 0 8px"><b>¿De qué te aviso?</b> (el aviso lleva el nombre, nunca montos)</p>
      <label class="check"><input type="checkbox" data-pk="pago" ${c.kinds.pago !== false ? 'checked' : ''}> 📅 Pagos fijos y suscripciones</label>
      <label class="check"><input type="checkbox" data-pk="deuda" ${c.kinds.deuda !== false ? 'checked' : ''}> 🤝 Cuotas de deudas y sanes</label>
      <label class="check"><input type="checkbox" data-pk="rifa" ${c.kinds.rifa !== false ? 'checked' : ''}> 🎟️ Sorteos de rifas</label>
      <div class="form section-gap" style="margin-top:12px">
        <label>¿Cuándo?<select id="pushEarly"><option value="1" ${+c.early !== 0 ? 'selected' : ''}>1 día antes</option><option value="0" ${+c.early === 0 ? 'selected' : ''}>El mismo día</option></select></label>
        <label>Hora (Rep. Dominicana)<select id="pushHour">${hourOpts}</select></label>
      </div>
    </div>` : `<p class="muted small">Por defecto te avisamos a las 8:00 a.m. (hora de Santo Domingo), un día antes. Puedes cambiarlo cuando las actives.</p>`}
    ${avisosBlock(c)}
  </div>`;
}
function pushCardAfter() {
  const on = $('#pushOn'); if (on) on.onclick = async () => { try { on.disabled = true; await Push.subscribe(); toast('🔔 Notificaciones activadas'); render(); } catch (e) { toast('⚠️ ' + (e.message || e)); on.disabled = false; } };
  const off = $('#pushOff'); if (off) off.onclick = () => confirmDo('Este dispositivo dejará de recibir avisos. Los demás no cambian.', async () => { await Push.unsubscribe(); toast('🔕 Desactivadas aquí'); render(); });
  const te = $('#pushTest'); if (te) te.onclick = async () => { try { te.disabled = true; await Push.test(); toast('🔔 Prueba enviada. Revisa las notificaciones'); } catch (e) { toast('⚠️ ' + (e.message || e)); } finally { te.disabled = false; } };
  document.querySelectorAll('[data-pk]').forEach(b => b.onchange = () => { Push.conf.kinds[b.dataset.pk] = b.checked; Push.updatePrefs(); Push.syncSchedule(); });
  const e = $('#pushEarly'); if (e) e.onchange = () => { Push.conf.early = +e.value; Push.updatePrefs(); };
  const h = $('#pushHour'); if (h) h.onchange = () => { Push.conf.hour = +h.value; Push.updatePrefs(); };
  const ad = $('#addAviso'); if (ad) ad.onclick = () => editAviso();
  document.querySelectorAll('[data-edaviso]').forEach(b => b.onclick = () => editAviso((S.avisos || []).find(a => a.id === b.dataset.edaviso)));
  document.querySelectorAll('[data-togaviso]').forEach(b => b.onclick = () => { const a = (S.avisos || []).find(x => x.id === b.dataset.togaviso); if (!a) return; a.activa = a.activa === false; save(); render(); toast(a.activa !== false ? '▶️ Aviso activado' : '⏸️ Aviso pausado'); });
}
async function initPwa() {
  await Push.registerSW();
  if (Push.conf.enabled) Push.syncSchedule();
}

/* ---------- Render ---------- */
function render() {
  charts.forEach(c => c.destroy()); charts = [];
  if (!V[view]) view = 'resumen';
  $('#monthLabel').textContent = monthName(curMonth);
  $('#hello').textContent = `${S.settings.nombre1} & ${S.settings.nombre2}`;
  renderNav();
  $('#main').innerHTML = groupTabs() + V[view]();
  if (V[view].after) V[view].after();
  document.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => b.dataset.quick === 'ingreso' ? editIngreso() : editGasto());
}
if (GROUPS[view]) view = defaultTab(view); if (!V[view]) view = 'resumen'; rememberTab(view);
applyTheme(); render(); lockScreen(); initSync(); initPwa();

function initSyncLink() { const m = location.hash.match(/^#sync=(.+)$/); if (m) { const code = normCode(decodeURIComponent(m[1])); history.replaceState(null, '', location.pathname + '#ajustes'); view = 'ajustes'; render(); if (!(Sync.on && Sync.conf.code === code)) syncCardAfter.ask(code); } }
window.addEventListener('load', () => { if (view === 'resumen') render(); }); // re-dibuja gráficos cuando Chart.js cargue
})();
