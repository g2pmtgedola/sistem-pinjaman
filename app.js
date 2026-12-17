/* ===== Sistem Peminjaman Peralatan – Stor Pusat Hospital Baling ===== */
const KEY = 'hb_stor_v2';
localStorage.removeItem('hb_stor_v1');
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayISO = () => new Date().toISOString().slice(0, 10);
const addDays = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const fmt = d => d ? new Date(d).toLocaleDateString('ms-MY', {day:'2-digit', month:'short', year:'numeric'}) : '-';
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

const ROLES = { peminjam:'Peminjam', stor:'Penjaga Stor', pelulus:'Pelulus' };
const CATS = ['Peralatan Perubatan','Mobiliti','IT & Elektronik','Perabot','Lain-lain'];
const ICONS = {'Peralatan Perubatan':'🩺','Mobiliti':'♿','IT & Elektronik':'💻','Perabot':'🪑','Lain-lain':'📦'};

/* ---------- Data ---------- */
function seed() {
  const items = [
    ['Kerusi Roda','Mobiliti',10,'Rak A1'], ['Troli Pesakit (Stretcher)','Mobiliti',4,'Rak A2'],
    ['Tongkat Ketiak','Mobiliti',15,'Rak A3'], ['Monitor Tekanan Darah Digital','Peralatan Perubatan',8,'Rak B1'],
    ['Oksimeter Nadi','Peralatan Perubatan',12,'Rak B2'], ['Pam Infusi','Peralatan Perubatan',6,'Rak B3'],
    ['Nebulizer','Peralatan Perubatan',5,'Rak B4'], ['Projektor LCD','IT & Elektronik',3,'Rak C1'],
    ['Laptop','IT & Elektronik',4,'Rak C2'], ['Kerusi Lipat','Perabot',40,'Rak D1'], ['Meja Lipat','Perabot',12,'Rak D2'],
  ].map(([name,cat,total,loc], i) => ({ id:'I'+(i+1), code:'HB-'+String(i+1).padStart(3,'0'), name, cat, total, borrowed:0, damaged:0, loc, minStock:2 }));
  return {
    items,
    users: [],
    loans: [],
    logs: [{ t:new Date().toISOString(), who:'Sistem', msg:'Sistem dimulakan' }],
  };
}
let db = JSON.parse(localStorage.getItem(KEY) || 'null') || seed();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
save();

const avail = it => it.total - it.borrowed - it.damaged;
const item = id => db.items.find(i => i.id === id) || { name:'(dipadam)', code:'-' };
const user = id => db.users.find(u => u.id === id) || { name:'-', unit:'-' };
const isLate = l => l.status === 'Dipinjam' && l.to < todayISO();
const log = (msg, who) => { db.logs.unshift({ t:new Date().toISOString(), who:who || (me ? me.name : 'Sistem'), msg }); save(); };

/* ---------- UI helpers ---------- */
let me = null, current = null;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600); }
function modal(title, html, onMount) {
  $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#modal').classList.remove('hidden');
  onMount && onMount($('#modalBody'));
}
const closeModal = () => $('#modal').classList.add('hidden');
$('#modalClose').onclick = closeModal;
$('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };

const badge = l => isLate(l) ? `<span class="badge b-Lewat">Lewat</span>` : `<span class="badge b-${l.status}">${l.status}</span>`;
const stat = (label, v, c) => `<div class="stat glass" style="--c:${c}"><span class="muted small">${label}</span><div class="v">${v}</div></div>`;
const initials = n => (n || '?').trim().replace(/^(Dr\.|Encik|Puan|Cik|Tuan)\s+/i,'').split(/\s+/).filter(Boolean).slice(0,2).map(w => w[0].toUpperCase()).join('') || '?';

function loanTable(loans, cols, actions) {
  if (!loans.length) return `<div class="empty">Tiada rekod.</div>`;
  const C = {
    id: ['ID', l => `<span class="muted small">${l.id.slice(-6).toUpperCase()}</span>`],
    user: ['Peminjam', l => `<strong>${esc(user(l.userId).name)}</strong><br><span class="muted small">${esc(user(l.userId).unit)}</span>`],
    item: ['Barang', l => `${esc(item(l.itemId).name)}<br><span class="muted small">${item(l.itemId).code}</span>`],
    qty: ['Kuantiti', l => l.qty],
    date: ['Tempoh', l => `${fmt(l.from)} → ${fmt(l.to)}`],
    purpose: ['Tujuan', l => esc(l.purpose)],
    status: ['Status', l => badge(l) + (l.note ? `<br><span class="muted small">${esc(l.note)}</span>` : '')],
    avail: ['Tersedia', l => { const a = avail(item(l.itemId)); return `<span style="color:${a >= l.qty ? 'var(--ok)' : 'var(--bad)'}">${a}</span>`; }],
  };
  return `<div class="table-wrap"><table><thead><tr>${cols.map(c => `<th>${C[c][0]}</th>`).join('')}${actions ? '<th>Tindakan</th>' : ''}</tr></thead>
  <tbody>${loans.map(l => `<tr>${cols.map(c => `<td>${C[c][1](l)}</td>`).join('')}${actions ? `<td><div class="actions">${actions(l)}</div></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
const sortNew = a => [...a].sort((x, y) => y.createdAt.localeCompare(x.createdAt));

/* ---------- Login & Register ---------- */
function showAuthTab(mode) {
  const isReg = mode === 'register';
  $('#tabLogin').classList.toggle('active', !isReg);
  $('#tabRegister').classList.toggle('active', isReg);
  $('#loginForm').classList.toggle('hidden', isReg);
  $('#registerForm').classList.toggle('hidden', !isReg);
  $('#emptyUserNotice').classList.toggle('hidden', isReg || db.users.length > 0);
}
function renderLogin() {
  $('#loginForm').reset();
  $('#registerForm').reset();
  showAuthTab(db.users.length ? 'login' : 'register');
}
$('#tabLogin').onclick = () => showAuthTab('login');
$('#tabRegister').onclick = () => showAuthTab('register');

$('#loginForm').onsubmit = e => {
  e.preventDefault();
  const username = $('#loginUsername').value.trim().toLowerCase();
  const password = $('#loginPassword').value;
  const found = db.users.find(u => (u.username || '').toLowerCase() === username && u.password === password);
  if (!found) return toast('ID pengguna atau kata laluan tidak sah');
  login(found.id);
};

$('#registerForm').onsubmit = e => {
  e.preventDefault();
  const name = $('#regName').value.trim();
  const username = $('#regUsername').value.trim();
  const role = $('#regRole').value;
  const unit = $('#regUnit').value.trim();
  const password = $('#regPassword').value;
  const confirmPw = $('#regConfirm').value;

  if (!name || !username || !unit) return toast('Sila lengkapkan semua maklumat');
  if (password.length < 4) return toast('Kata laluan mestilah sekurang-kurangnya 4 aksara');
  if (password !== confirmPw) return toast('Pengesahan kata laluan tidak sepadan');
  if (db.users.some(u => (u.username || '').toLowerCase() === username.toLowerCase())) {
    return toast('ID pengguna / e-mel telah digunakan');
  }

  const newUser = {
    id: uid('U'),
    name,
    username,
    password,
    role,
    unit,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  log(`Mendaftar akaun baru (${ROLES[role]} · ${unit})`, name);
  toast('Akaun berjaya didaftarkan ✔');
  login(newUser.id);
};

function login(id) {
  me = db.users.find(u => u.id === id);
  if (!me) return;
  sessionStorage.setItem('hb_me', id);
  $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
  $('#meName').textContent = me.name; $('#meRole').textContent = ROLES[me.role]; $('#meAvatar').textContent = initials(me.name);
  current = PAGES[me.role][0].id; render();
}
$('#logoutBtn').onclick = () => { me = null; sessionStorage.removeItem('hb_me'); $('#appView').classList.add('hidden'); $('#loginView').classList.remove('hidden'); renderLogin(); };
$('#today').textContent = new Date().toLocaleDateString('ms-MY', { weekday:'long', day:'numeric', month:'long', year:'numeric' });

/* ---------- Pages per role ---------- */
const PAGES = {
  peminjam: [
    { id:'katalog', icon:'📦', label:'Katalog Peralatan', render:pgKatalog },
    { id:'baki', icon:'📊', label:'Status Baki Stok', render:pgBaki },
    { id:'mohon', icon:'📝', label:'Mohon Pinjaman', render:pgMohon },
    { id:'saya', icon:'📋', label:'Permohonan Saya', render:pgSaya, count:() => db.loans.filter(l => l.userId === me.id && isLate(l)).length },
  ],
  pelulus: [
    { id:'lulusDash', icon:'📊', label:'Dashboard', render:pgLulusDash },
    { id:'menunggu', icon:'⏳', label:'Menunggu Kelulusan', render:pgMenunggu, count:() => db.loans.filter(l => l.status === 'Menunggu').length },
    { id:'sejarah', icon:'🗂️', label:'Sejarah Keputusan', render:pgSejarah },
    { id:'stokView', icon:'📦', label:'Status Stok', render:pgBaki },
  ],
  stor: [
    { id:'storDash', icon:'📊', label:'Dashboard', render:pgStorDash },
    { id:'inventori', icon:'🗃️', label:'Inventori Barang', render:pgInventori },
    { id:'serah', icon:'📤', label:'Serahan Barang', render:pgSerah, count:() => db.loans.filter(l => l.status === 'Diluluskan').length },
    { id:'pulang', icon:'📥', label:'Terima Pulangan', render:pgPulang, count:() => db.loans.filter(isLate).length },
    { id:'rosak', icon:'🛠️', label:'Barang Rosak', render:pgRosak },
    { id:'log', icon:'🧾', label:'Log Aktiviti', render:pgLog },
  ],
};
function render() {
  const pages = PAGES[me.role];
  $('#nav').innerHTML = pages.map(p => { const c = p.count ? p.count() : 0;
    return `<button class="nav-btn ${p.id === current ? 'active' : ''}" data-id="${p.id}" id="nav-${p.id}"><span>${p.icon}</span>${p.label}${c ? `<span class="badge b-count">${c}</span>` : ''}</button>`; }).join('');
  $('#nav').querySelectorAll('button').forEach(b => b.onclick = () => { current = b.dataset.id; render(); });
  const p = pages.find(x => x.id === current);
  $('#pageTitle').textContent = p.label;
  const pg = $('#page'); pg.style.animation = 'none'; pg.offsetHeight; pg.style.animation = '';
  p.render(pg);
}

/* ===== PEMINJAM ===== */
function pgKatalog(el) {
  el.innerHTML = `<div class="card glass"><div class="card-head"><div class="toolbar">
    <input id="q" placeholder="🔍 Cari barang..."><select id="fc"><option value="">Semua kategori</option>${CATS.map(c => `<option>${c}</option>`).join('')}</select></div></div>
    <div id="grid" class="items-grid"></div></div>`;
  const draw = () => {
    const q = $('#q').value.toLowerCase(), c = $('#fc').value;
    const list = db.items.filter(i => (!c || i.cat === c) && (i.name + i.code).toLowerCase().includes(q));
    $('#grid').innerHTML = list.map(i => { const a = avail(i);
      return `<div class="item glass"><div class="icon">${ICONS[i.cat] || '📦'}</div><div><h4>${esc(i.name)}</h4><span class="muted small">${i.code} · ${esc(i.cat)}</span></div>
      <div class="stockline"><span>Tersedia</span><strong style="color:${a ? 'var(--ok)' : 'var(--bad)'}">${a} / ${i.total}</strong></div>
      <div class="bar"><i style="width:${i.total ? a / i.total * 100 : 0}%"></i></div>
      <div class="stockline muted"><span>Dipinjam: ${i.borrowed}</span><span>Rosak: ${i.damaged}</span></div>
      ${me.role === 'peminjam' ? `<button class="btn small" ${a ? '' : 'disabled'} data-borrow="${i.id}">${a ? 'Mohon Pinjam' : 'Tiada Stok'}</button>` : ''}</div>`; }).join('') || '<div class="empty">Tiada barang dijumpai.</div>';
    $('#grid').querySelectorAll('[data-borrow]').forEach(b => b.onclick = () => { current = 'mohon'; render(); $('#fItem').value = b.dataset.borrow; $('#fItem').onchange(); });
  };
  $('#q').oninput = draw; $('#fc').onchange = draw; draw();
}
function pgBaki(el) {
  const tot = db.items.reduce((s, i) => s + i.total, 0), av = db.items.reduce((s, i) => s + avail(i), 0);
  const bor = db.items.reduce((s, i) => s + i.borrowed, 0), dmg = db.items.reduce((s, i) => s + i.damaged, 0);
  const kind = i => { const a = avail(i); return !a ? 'habis' : a <= i.minStock ? 'rendah' : 'ada'; };
  const COL = { ada:'var(--ok)', rendah:'var(--warn)', habis:'var(--bad)' }, LBL = { ada:'Ada Stok', rendah:'Stok Rendah', habis:'Habis' };
  const cnt = k => db.items.filter(i => kind(i) === k).length;
  const nextReturn = id => { const d = db.loans.filter(l => l.itemId === id && l.status === 'Dipinjam').map(l => l.to).sort()[0]; return d ? fmt(d) : null; };
  const pA = tot ? av / tot * 360 : 0, pB = tot ? bor / tot * 360 : 0;
  let fCat = '', fSt = '';
  el.innerHTML = `
  <div class="dash-top">
    <div class="card glass donut-card">
      <div class="donut" style="background:conic-gradient(var(--ok) 0 ${pA}deg,var(--violet) ${pA}deg ${pA + pB}deg,var(--bad) ${pA + pB}deg 360deg)">
        <div><strong>${tot ? Math.round(av / tot * 100) : 0}%</strong><span class="muted small">tersedia</span></div></div>
      <div class="legend">
        <div><i style="background:var(--ok)"></i>Tersedia <strong>${av}</strong></div>
        <div><i style="background:var(--violet)"></i>Dipinjam <strong>${bor}</strong></div>
        <div><i style="background:var(--bad)"></i>Rosak <strong>${dmg}</strong></div>
        <div class="muted small">Jumlah ${tot} unit · ${db.items.length} jenis</div></div>
    </div>
    <div class="card glass"><h3 style="margin-bottom:14px">Baki mengikut Kategori <span class="muted small">(klik untuk tapis)</span></h3><div id="catBars"></div></div>
  </div>
  <div class="chips" id="chips">
    <button class="chip active" data-s="">Semua <b>${db.items.length}</b></button>
    ${['ada','rendah','habis'].map(k => `<button class="chip" data-s="${k}" style="--cc:${COL[k]}"><i></i>${LBL[k]} <b>${cnt(k)}</b></button>`).join('')}
    <input id="q" placeholder="🔍 Cari barang..." class="chip-search">
  </div>
  <div id="gauges" class="gauge-grid"></div>`;

  const drawCats = () => { $('#catBars').innerHTML = CATS.map(c => {
    const its = db.items.filter(i => i.cat === c); if (!its.length) return '';
    const t = its.reduce((s, i) => s + i.total, 0), a = its.reduce((s, i) => s + avail(i), 0);
    return `<button class="cat-row ${fCat === c ? 'active' : ''}" data-c="${c}"><span>${ICONS[c]} ${c}</span>
      <div class="bar big"><i style="width:${t ? a / t * 100 : 0}%"></i></div><strong>${a}<span class="muted small">/${t}</span></strong></button>`; }).join('');
    $('#catBars').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { fCat = fCat === b.dataset.c ? '' : b.dataset.c; drawCats(); draw(); });
  };
  const draw = () => {
    const q = $('#q').value.toLowerCase();
    const list = db.items.filter(i => (!fCat || i.cat === fCat) && (!fSt || kind(i) === fSt) && (i.name + i.code).toLowerCase().includes(q));
    $('#gauges').innerHTML = list.map((i, n) => { const a = avail(i), k = kind(i), pct = i.total ? a / i.total * 100 : 0;
      return `<div class="gauge glass" data-id="${i.id}" style="animation-delay:${n * 40}ms">
        <span class="g-badge" style="color:${COL[k]};border-color:${COL[k]}">${LBL[k]}</span>
        <div class="ring" style="--p:${pct * 3.6}deg;--rc:${COL[k]}"><div><strong>${a}</strong><span class="muted small">/ ${i.total}</span></div></div>
        <h4>${ICONS[i.cat] || '📦'} ${esc(i.name)}</h4>
        <div class="seg"><i style="flex:${a};background:var(--ok)"></i><i style="flex:${i.borrowed};background:var(--violet)"></i><i style="flex:${i.damaged};background:var(--bad)"></i></div>
        <span class="muted small">${nextReturn(i.id) ? '↩ Pulang seawal ' + nextReturn(i.id) : '&nbsp;'}</span></div>`; }).join('') || '<div class="empty">Tiada barang dijumpai.</div>';
    $('#gauges').querySelectorAll('.gauge').forEach(g => g.onclick = () => detail(db.items.find(i => i.id === g.dataset.id)));
  };
  const detail = i => { const a = avail(i), k = kind(i);
    const loans = db.loans.filter(l => l.itemId === i.id && l.status === 'Dipinjam').sort((x, y) => x.to.localeCompare(y.to));
    modal(`${ICONS[i.cat]} ${i.name}`, `<p class="muted small" style="margin-bottom:14px">${i.code} · ${esc(i.cat)} · ${esc(i.loc || '-')}</p>
      <div class="grid stats" style="grid-template-columns:repeat(3,1fr)">${stat('Tersedia', a, 'var(--ok)')}${stat('Dipinjam', i.borrowed, 'var(--violet)')}${stat('Rosak', i.damaged, 'var(--bad)')}</div>
      <h4 style="margin-bottom:8px">Jangkaan unit dipulangkan</h4>
      ${loans.map(l => `<div class="alert ${isLate(l) ? 'bad' : 'warn'}">${l.qty} unit · ${fmt(l.to)}${isLate(l) ? ' (lewat)' : ''}</div>`).join('') || '<p class="muted small">Tiada unit sedang dipinjam.</p>'}
      <div class="modal-foot"><button class="btn ghost" id="dX">Tutup</button>${me.role === 'peminjam' ? `<button class="btn" id="dMohon" ${a ? '' : 'disabled'}>${a ? 'Mohon Pinjam' : 'Tiada Stok'}</button>` : ''}</div>`, () => {
      $('#dX').onclick = closeModal;
      const m = $('#dMohon'); if (m) m.onclick = () => { closeModal(); current = 'mohon'; render(); $('#fItem').value = i.id; $('#fItem').onchange(); };
    });
  };
  $('#chips').querySelectorAll('[data-s]').forEach(b => b.onclick = () => { fSt = b.dataset.s; $('#chips').querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $('#q').oninput = draw; drawCats(); draw();
}
function pgMohon(el) {
  el.innerHTML = `<div class="card glass" style="max-width:760px"><form id="fm" class="form-grid">
    <div class="full"><label>Barang</label><select id="fItem" required><option value="">-- Pilih barang --</option>${db.items.map(i => `<option value="${i.id}" ${avail(i) ? '' : 'disabled'}>${esc(i.name)} (tersedia: ${avail(i)})</option>`).join('')}</select></div>
    <div><label>Kuantiti</label><input id="fQty" type="number" min="1" value="1" required><span id="fHint" class="muted small"></span></div>
    <div><label>Wad / Unit</label><input id="fUnit" value="${esc(me.unit)}" required></div>
    <div><label>Tarikh Pinjam</label><input id="fFrom" type="date" value="${todayISO()}" min="${todayISO()}" required></div>
    <div><label>Tarikh Pulang</label><input id="fTo" type="date" value="${addDays(3)}" min="${todayISO()}" required></div>
    <div class="full"><label>Tujuan Peminjaman</label><textarea id="fPurpose" rows="3" required placeholder="Nyatakan tujuan..."></textarea></div>
    <div class="full"><button class="btn" id="submitLoan">Hantar Permohonan</button></div></form></div>`;
  $('#fItem').onchange = () => { const i = db.items.find(x => x.id === $('#fItem').value); $('#fQty').max = i ? avail(i) : 1; $('#fHint').textContent = i ? `Maksimum ${avail(i)} unit` : ''; };
  $('#fm').onsubmit = e => {
    e.preventDefault();
    const it = db.items.find(x => x.id === $('#fItem').value), qty = +$('#fQty').value;
    if (qty > avail(it)) return toast('Kuantiti melebihi stok tersedia');
    if ($('#fTo').value < $('#fFrom').value) return toast('Tarikh pulang mesti selepas tarikh pinjam');
    db.loans.push({ id:uid('L'), userId:me.id, itemId:it.id, qty, status:'Menunggu', from:$('#fFrom').value, to:$('#fTo').value, purpose:$('#fPurpose').value + ` [${$('#fUnit').value}]`, createdAt:new Date().toISOString(), note:'' });
    log(`Memohon ${qty} x ${it.name}`); toast('Permohonan dihantar ✔'); current = 'saya'; render();
  };
}
function pgSaya(el) {
  const mine = sortNew(db.loans.filter(l => l.userId === me.id));
  const n = s => mine.filter(l => l.status === s).length;
  el.innerHTML = `<div class="grid stats">${stat('Menunggu', n('Menunggu'), 'var(--warn)')}${stat('Diluluskan', n('Diluluskan'), 'var(--info)')}${stat('Sedang Dipinjam', n('Dipinjam'), 'var(--violet)')}${stat('Selesai', n('Dipulangkan') + n('Rosak'), 'var(--ok)')}</div>
  ${mine.filter(isLate).map(l => `<div class="alert bad">⚠️ <strong>${esc(item(l.itemId).name)}</strong> telah melepasi tarikh pulang (${fmt(l.to)}). Sila pulangkan ke Stor Pusat.</div>`).join('')}
  <div class="card glass">${loanTable(mine, ['id','item','qty','date','status'], l => l.status === 'Menunggu' ? `<button class="btn small ghost" data-cancel="${l.id}">Batal</button>` : '')}</div>`;
  el.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => { db.loans = db.loans.filter(l => l.id !== b.dataset.cancel); log('Membatalkan permohonan'); toast('Permohonan dibatalkan'); render(); });
}

/* ===== PELULUS ===== */
function pgLulusDash(el) {
  const n = s => db.loans.filter(l => l.status === s).length;
  const decided = db.loans.filter(l => l.decidedBy);
  el.innerHTML = `<div class="grid stats">${stat('Menunggu Kelulusan', n('Menunggu'), 'var(--warn)')}${stat('Diluluskan (belum serah)', n('Diluluskan'), 'var(--info)')}${stat('Sedang Dipinjam', n('Dipinjam'), 'var(--violet)')}${stat('Ditolak', n('Ditolak'), 'var(--bad)')}</div>
  <div class="two"><div class="card glass"><div class="card-head"><h3>Permohonan Terkini</h3><button class="btn small" id="goWait">Lihat semua</button></div>${loanTable(sortNew(db.loans.filter(l => l.status === 'Menunggu')).slice(0, 5), ['user','item','qty'])}</div>
  <div class="card glass"><div class="card-head"><h3>Peminjaman Lewat</h3></div>${loanTable(db.loans.filter(isLate), ['user','item','date'])}</div></div>
  <p class="muted small">Jumlah keputusan dibuat: ${decided.length}</p>`;
  $('#goWait').onclick = () => { current = 'menunggu'; render(); };
}
function pgMenunggu(el) {
  const list = sortNew(db.loans.filter(l => l.status === 'Menunggu'));
  el.innerHTML = `<div class="card glass">${loanTable(list, ['user','item','qty','avail','date','purpose'], l => `<button class="btn small ok" data-ok="${l.id}">Lulus</button><button class="btn small bad" data-no="${l.id}">Tolak</button>`)}</div>`;
  const decide = (id, ok) => {
    const l = db.loans.find(x => x.id === id), it = item(l.itemId);
    modal(ok ? 'Luluskan Permohonan' : 'Tolak Permohonan', `
      <p><strong>${esc(user(l.userId).name)}</strong> – ${l.qty} x ${esc(it.name)}</p>
      <p class="muted small" style="margin:6px 0 14px">Stok tersedia sekarang: ${avail(it)}</p>
      ${ok && avail(it) < l.qty ? `<div class="alert warn">⚠️ Stok tidak mencukupi buat masa ini.</div>` : ''}
      <label>Catatan ${ok ? '(pilihan)' : '(sebab penolakan)'}</label><textarea id="mNote" rows="3"></textarea>
      <div class="modal-foot"><button class="btn ghost" id="mCancel">Batal</button><button class="btn ${ok ? 'ok' : 'bad'}" id="mGo">${ok ? 'Luluskan' : 'Tolak'}</button></div>`,
      () => {
        $('#mCancel').onclick = closeModal;
        $('#mGo').onclick = () => {
          if (!ok && !$('#mNote').value.trim()) return toast('Sila nyatakan sebab penolakan');
          l.status = ok ? 'Diluluskan' : 'Ditolak'; l.note = $('#mNote').value; l.decidedBy = me.id; l.decidedAt = new Date().toISOString();
          log(`${ok ? 'Meluluskan' : 'Menolak'} permohonan ${l.qty} x ${it.name} (${user(l.userId).name})`);
          closeModal(); toast(ok ? 'Permohonan diluluskan ✔' : 'Permohonan ditolak'); render();
        };
      });
  };
  el.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => decide(b.dataset.ok, true));
  el.querySelectorAll('[data-no]').forEach(b => b.onclick = () => decide(b.dataset.no, false));
}
function pgSejarah(el) {
  el.innerHTML = `<div class="card glass">${loanTable(sortNew(db.loans.filter(l => l.status !== 'Menunggu')), ['user','item','qty','date','status'])}</div>`;
}

/* ===== PENJAGA STOR ===== */
function pgStorDash(el) {
  const tot = db.items.reduce((s, i) => s + i.total, 0), bor = db.items.reduce((s, i) => s + i.borrowed, 0), dmg = db.items.reduce((s, i) => s + i.damaged, 0);
  const low = db.items.filter(i => avail(i) <= i.minStock), late = db.loans.filter(isLate);
  el.innerHTML = `<div class="grid stats">${stat('Jumlah Unit', tot, 'var(--primary)')}${stat('Tersedia', tot - bor - dmg, 'var(--ok)')}${stat('Dipinjam', bor, 'var(--violet)')}${stat('Rosak', dmg, 'var(--bad)')}${stat('Perlu Diserah', db.loans.filter(l => l.status === 'Diluluskan').length, 'var(--info)')}</div>
  <div class="two"><div class="card glass"><h3 style="margin-bottom:12px">⚠️ Amaran Stok Rendah</h3>${low.map(i => `<div class="alert warn"><strong>${esc(i.name)}</strong> – tersedia ${avail(i)} (minimum ${i.minStock})</div>`).join('') || '<div class="empty">Semua stok mencukupi.</div>'}</div>
  <div class="card glass"><h3 style="margin-bottom:12px">⏰ Lewat Dipulangkan</h3>${late.map(l => `<div class="alert bad"><strong>${esc(item(l.itemId).name)}</strong> x${l.qty} – ${esc(user(l.userId).name)} (sepatutnya ${fmt(l.to)})</div>`).join('') || '<div class="empty">Tiada.</div>'}</div></div>`;
}
function itemForm(it = {}) {
  return `<form id="iForm" class="form-grid">
    <div class="full"><label>Nama Barang</label><input id="iName" required value="${esc(it.name || '')}"></div>
    <div><label>Kod Aset</label><input id="iCode" required value="${esc(it.code || 'HB-' + String(db.items.length + 1).padStart(3, '0'))}"></div>
    <div><label>Kategori</label><select id="iCat">${CATS.map(c => `<option ${c === it.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    <div><label>Jumlah Unit</label><input id="iTotal" type="number" min="${(it.borrowed || 0) + (it.damaged || 0)}" required value="${it.total ?? 1}"></div>
    <div><label>Stok Minimum (amaran)</label><input id="iMin" type="number" min="0" value="${it.minStock ?? 2}"></div>
    <div class="full"><label>Lokasi</label><input id="iLoc" value="${esc(it.loc || '')}" placeholder="cth: Rak A1"></div>
    <div class="full modal-foot"><button type="button" class="btn ghost" id="iCancel">Batal</button><button class="btn" id="iSave">Simpan</button></div></form>`;
}
function pgInventori(el) {
  el.innerHTML = `<div class="card glass"><div class="card-head"><div class="toolbar"><input id="q" placeholder="🔍 Cari..."></div>
    <div class="toolbar"><button class="btn ghost" id="csvBtn">⬇ Eksport CSV</button><button class="btn" id="addItem">＋ Tambah Barang</button></div></div><div id="tbl"></div></div>`;
  const draw = () => {
    const q = $('#q').value.toLowerCase();
    const list = db.items.filter(i => (i.name + i.code + i.cat).toLowerCase().includes(q));
    $('#tbl').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Kod</th><th>Barang</th><th>Kategori</th><th>Lokasi</th><th>Jumlah</th><th>Dipinjam</th><th>Rosak</th><th>Tersedia</th><th>Tindakan</th></tr></thead><tbody>
    ${list.map(i => `<tr><td class="muted">${i.code}</td><td><strong>${esc(i.name)}</strong></td><td>${ICONS[i.cat]} ${esc(i.cat)}</td><td>${esc(i.loc)}</td><td>${i.total}</td>
      <td style="color:var(--violet)">${i.borrowed}</td><td style="color:var(--bad)">${i.damaged}</td>
      <td><strong style="color:${avail(i) <= i.minStock ? 'var(--warn)' : 'var(--ok)'}">${avail(i)}</strong></td>
      <td><div class="actions"><button class="btn small ghost" data-edit="${i.id}">Edit</button><button class="btn small warn" data-dmg="${i.id}" ${avail(i) ? '' : 'disabled'}>Lapor Rosak</button><button class="btn small bad" data-del="${i.id}">Padam</button></div></td></tr>`).join('')}</tbody></table></div>`;
    $('#tbl').querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openItem(db.items.find(i => i.id === b.dataset.edit)));
    $('#tbl').querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const it = db.items.find(i => i.id === b.dataset.del);
      if (it.borrowed) return toast('Tidak boleh padam – barang sedang dipinjam');
      if (confirm(`Padam ${it.name}?`)) { db.items = db.items.filter(i => i !== it); log(`Memadam barang ${it.name}`); toast('Barang dipadam'); render(); }
    });
    $('#tbl').querySelectorAll('[data-dmg]').forEach(b => b.onclick = () => {
      const it = db.items.find(i => i.id === b.dataset.dmg);
      modal('Lapor Barang Rosak', `<p style="margin-bottom:12px">${esc(it.name)} – tersedia ${avail(it)}</p><label>Kuantiti rosak</label><input id="dQty" type="number" min="1" max="${avail(it)}" value="1">
        <div class="modal-foot"><button class="btn ghost" id="dC">Batal</button><button class="btn bad" id="dGo">Sahkan</button></div>`, () => {
        $('#dC').onclick = closeModal;
        $('#dGo').onclick = () => { const q = +$('#dQty').value; if (q < 1 || q > avail(it)) return toast('Kuantiti tidak sah');
          it.damaged += q; log(`Melapor ${q} x ${it.name} rosak (stok ditolak)`); closeModal(); toast('Stok ditolak secara automatik'); render(); };
      });
    });
  };
  const openItem = it => modal(it ? 'Edit Barang' : 'Tambah Barang Baru', itemForm(it), () => {
    $('#iCancel').onclick = closeModal;
    $('#iForm').onsubmit = e => { e.preventDefault();
      const data = { name:$('#iName').value.trim(), code:$('#iCode').value.trim(), cat:$('#iCat').value, total:+$('#iTotal').value, minStock:+$('#iMin').value, loc:$('#iLoc').value };
      if (it) { if (data.total < it.borrowed + it.damaged) return toast('Jumlah tidak boleh kurang daripada dipinjam + rosak'); Object.assign(it, data); log(`Mengemas kini barang ${data.name}`); }
      else { db.items.push({ id:uid('I'), borrowed:0, damaged:0, ...data }); log(`Menambah barang baru: ${data.total} x ${data.name}`); }
      closeModal(); toast('Disimpan ✔'); render(); };
  });
  $('#addItem').onclick = () => openItem(); $('#q').oninput = draw;
  $('#csvBtn').onclick = () => {
    const rows = [['Kod','Barang','Kategori','Lokasi','Jumlah','Dipinjam','Rosak','Tersedia'], ...db.items.map(i => [i.code, i.name, i.cat, i.loc, i.total, i.borrowed, i.damaged, avail(i)])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type:'text/csv' }));
    a.download = `inventori_stor_${todayISO()}.csv`; a.click();
  };
  draw();
}
function pgSerah(el) {
  const list = sortNew(db.loans.filter(l => l.status === 'Diluluskan'));
  el.innerHTML = `<div class="card glass"><p class="muted small" style="margin-bottom:12px">Stok akan ditolak secara automatik apabila barang diserahkan kepada peminjam.</p>
    ${loanTable(list, ['user','item','qty','avail','date'], l => `<button class="btn small" data-give="${l.id}" ${avail(item(l.itemId)) >= l.qty ? '' : 'disabled'}>Serah Barang</button>`)}</div>`;
  el.querySelectorAll('[data-give]').forEach(b => b.onclick = () => {
    const l = db.loans.find(x => x.id === b.dataset.give), it = item(l.itemId);
    if (avail(it) < l.qty) return toast('Stok tidak mencukupi');
    it.borrowed += l.qty; l.status = 'Dipinjam'; l.handedAt = new Date().toISOString();
    log(`Menyerahkan ${l.qty} x ${it.name} kepada ${user(l.userId).name}`); toast(`Diserah ✔ Stok ${it.name}: ${avail(it)} tersedia`); render();
  });
}
function pgPulang(el) {
  const list = db.loans.filter(l => l.status === 'Dipinjam').sort((a, b) => a.to.localeCompare(b.to));
  el.innerHTML = `<div class="card glass">${loanTable(list, ['user','item','qty','date','status'], l => `<button class="btn small ok" data-ret="${l.id}">Terima Pulangan</button>`)}</div>`;
  el.querySelectorAll('[data-ret]').forEach(b => b.onclick = () => {
    const l = db.loans.find(x => x.id === b.dataset.ret), it = item(l.itemId);
    modal('Terima Pulangan', `<p style="margin-bottom:14px"><strong>${l.qty} x ${esc(it.name)}</strong> daripada ${esc(user(l.userId).name)}</p>
      <div class="form-grid"><div><label>Unit dalam keadaan baik</label><input id="rOk" type="number" min="0" max="${l.qty}" value="${l.qty}"></div>
      <div><label>Unit rosak</label><input id="rBad" type="number" min="0" max="${l.qty}" value="0"></div>
      <div class="full"><label>Catatan keadaan</label><textarea id="rNote" rows="2"></textarea></div></div>
      <div class="modal-foot"><button class="btn ghost" id="rC">Batal</button><button class="btn" id="rGo">Sahkan Pulangan</button></div>`, () => {
      $('#rC').onclick = closeModal;
      $('#rOk').oninput = () => $('#rBad').value = l.qty - (+$('#rOk').value || 0);
      $('#rBad').oninput = () => $('#rOk').value = l.qty - (+$('#rBad').value || 0);
      $('#rGo').onclick = () => {
        const bad = +$('#rBad').value, ok = +$('#rOk').value;
        if (bad + ok !== l.qty || bad < 0 || ok < 0) return toast('Jumlah mesti sama dengan kuantiti dipinjam');
        it.borrowed -= l.qty; it.damaged += bad;
        l.status = bad ? 'Rosak' : 'Dipulangkan'; l.returnedAt = new Date().toISOString(); l.note = ($('#rNote').value || '') + (bad ? ` (${bad} unit rosak)` : '');
        log(`Menerima pulangan ${l.qty} x ${it.name}${bad ? `, ${bad} rosak` : ''}`);
        closeModal(); toast(bad ? `${bad} unit ditanda rosak – stok ditolak` : 'Pulangan diterima ✔'); render();
      };
    });
  });
}
function pgRosak(el) {
  const list = db.items.filter(i => i.damaged > 0);
  el.innerHTML = `<div class="card glass">${list.length ? `<div class="table-wrap"><table><thead><tr><th>Kod</th><th>Barang</th><th>Unit Rosak</th><th>Tersedia</th><th>Tindakan</th></tr></thead><tbody>
    ${list.map(i => `<tr><td class="muted">${i.code}</td><td><strong>${esc(i.name)}</strong></td><td><span class="badge b-Rosak">${i.damaged}</span></td><td>${avail(i)}</td>
    <td><div class="actions"><button class="btn small ok" data-fix="${i.id}">✔ Dibaiki (1)</button><button class="btn small bad" data-write="${i.id}">Lupus (1)</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Tiada barang rosak 🎉</div>'}</div>`;
  el.querySelectorAll('[data-fix]').forEach(b => b.onclick = () => { const i = db.items.find(x => x.id === b.dataset.fix); i.damaged--; log(`1 x ${i.name} dibaiki – dikembalikan ke stok`); toast('Dikembalikan ke stok tersedia'); render(); });
  el.querySelectorAll('[data-write]').forEach(b => b.onclick = () => { const i = db.items.find(x => x.id === b.dataset.write); if (!confirm(`Lupus 1 unit ${i.name}? Jumlah stok akan dikurangkan.`)) return; i.damaged--; i.total--; log(`1 x ${i.name} dilupuskan`); toast('Unit dilupuskan'); render(); });
}
function pgLog(el) {
  el.innerHTML = `<div class="card glass"><div class="table-wrap"><table><thead><tr><th>Masa</th><th>Pengguna</th><th>Aktiviti</th></tr></thead><tbody>
    ${db.logs.slice(0, 200).map(g => `<tr><td class="muted small">${new Date(g.t).toLocaleString('ms-MY')}</td><td>${esc(g.who)}</td><td>${esc(g.msg)}</td></tr>`).join('')}</tbody></table></div></div>`;
}

/* ---------- Boot ---------- */
renderLogin();
const saved = sessionStorage.getItem('hb_me');
if (saved && db.users.find(u => u.id === saved)) login(saved);
