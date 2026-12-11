'use strict';
const PLANS = [
  { days: 3,  name: '3 дня',    rub: 149, uah: 74,  note: 'Попробовать клиент' },
  { days: 30, name: '30 дней',  rub: 549, uah: 274, note: 'Месяц без ограничений', best: true },
  { days: 0,  name: 'Навсегда', rub: 799, uah: 399, note: 'Платите один раз' },
];
const HWID_RESET = { name: 'Сброс HWID', rub: 199, uah: 99 };
const ROLE_NAMES = { admin: 'Админ', media: 'Медиа', subscriber: 'Подписка', user: 'Обычный' };

const $ = (id) => document.getElementById(id);
let me = null;

/* ---------- утилиты ---------- */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'on') for (const [e, f] of Object.entries(v)) n.addEventListener(e, f);
    else n.setAttribute(k, v);
  }
  for (const c of kids.flat()) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return n;
}
async function api(path, body) {
  const options = body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sun-Request': '1' },
    body: JSON.stringify(body)
  };
  let response;
  try { response = await fetch(path, options); }
  catch { throw new Error('Нет связи с сервером'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Ошибка сервера');
  return data;
}
function safeLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) {
      return el('a', { href: url.href, target: '_blank', rel: 'noopener noreferrer' }, value);
    }
  } catch { /* Показываем некорректный адрес как текст. */ }
  return value;
}
function say(node, text, kind) { node.textContent = text || ''; node.className = 'msg' + (kind ? ' ' + kind : ''); }
let toastT;
function toast(t) { const n = $('toast'); n.textContent = t; n.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => n.classList.remove('show'), 2600); }
const fmtDate = (ms) => new Date(ms).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
function busy(btn, on) { btn.disabled = on; btn.style.opacity = on ? .6 : ''; }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Скопировано'); }
  catch { toast('Выделите текст и скопируйте вручную'); }
}

/* ---------- меню клиента на главной ---------- */
const MODULES = {
  Combat: ['KillAura', 'Reach', 'Criticals', 'AutoClicker'],
  Movement: ['Sprint', 'Speed', 'Fly', 'Step'],
  Render: ['ESP', 'Tracers', 'Fullbright', 'NameTags'],
  Player: ['AutoTool', 'FastPlace', 'Scaffold', 'NoFall'],
};
const ON_BY_DEFAULT = new Set(['Sprint', 'ESP', 'Fullbright', 'AutoTool']);
document.querySelectorAll('.gui-col').forEach((col) => {
  col.append(el('h4', {}, col.dataset.cat));
  for (const name of MODULES[col.dataset.cat]) {
    const b = el('button', { class: 'mod' + (ON_BY_DEFAULT.has(name) ? ' on' : ''), type: 'button', 'aria-pressed': ON_BY_DEFAULT.has(name) }, name, el('i'));
    b.addEventListener('click', () => { const on = b.classList.toggle('on'); b.setAttribute('aria-pressed', on); });
    col.append(b);
  }
});

/* ---------- тарифы и оплата ---------- */
async function openPay(item) {
  try {
    const { rub, uah } = await api('/api/quote', { product: item === HWID_RESET ? 'hwid' : String(item.days) });
    toast(`Цена: ${rub} ₽ / ${uah} ₴. Оплата временно недоступна.`);
  } catch (err) { toast(err.message); }
}
PLANS.forEach((p) => {
  $('plans').append(el('article', { class: 'plan' + (p.best ? ' best' : '') },
    p.best ? el('span', { class: 'tag' }, 'Популярный') : '',
    el('small', {}, p.name),
    el('div', { class: 'price' }, String(p.rub), el('span', {}, '₽')),
    el('p', { class: 'uah' }, `или ${p.uah} ₴ картой Украины`),
    el('p', {}, p.note),
    el('button', { class: 'btn btn-sun', type: 'button', on: { click: () => openPay(p) } }, 'Купить')));
});
$('services').append(el('article', { class: 'card service' },
  el('div', {}, el('small', {}, 'Услуга'), el('h3', {}, HWID_RESET.name),
    el('p', { class: 'sub small' }, 'Сменили компьютер? Привязка подписки к ПК будет сброшена, и клиент привяжется заново при следующем запуске.')),
  el('div', { class: 'service-buy' },
    el('div', { class: 'price' }, String(HWID_RESET.rub), el('span', {}, '₽')),
    el('p', { class: 'uah' }, `или ${HWID_RESET.uah} ₴ картой Украины`),
    el('button', { class: 'btn btn-sun', type: 'button', on: { click: () => openPay(HWID_RESET) } }, 'Купить'))));
/* ---------- роутинг ---------- */
const VIEWS = ['home', 'pricing', 'partner', 'profile', 'admin'];
function route() {
  let r = location.hash.replace('#', '') || 'home';
  if (!VIEWS.includes(r)) r = 'home';
  if (r === 'admin' && !(me && me.role === 'admin')) r = me ? 'profile' : 'home'; // вкладка только для админа
  document.querySelectorAll('.view').forEach((v) => (v.hidden = v.dataset.view !== r));
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === r));
  $('nav').classList.remove('open'); $('burger').setAttribute('aria-expanded', 'false');
  window.scrollTo(0, 0);
  if (r === 'profile') renderProfile();
  if (r === 'partner') renderPartner();
  if (r === 'admin') loadAdmin();
}
window.addEventListener('hashchange', route);
$('burger').addEventListener('click', () => {
  const open = $('nav').classList.toggle('open');
  $('burger').setAttribute('aria-expanded', open);
});

/* ---------- сессия ---------- */
function applyUser(u) {
  me = u;
  $('nav-admin').hidden = !(u && u.role === 'admin');
  $('nav-profile').textContent = u ? u.username : 'Войти';
}
async function loadMe() {
  try {
    const data = await api('/api/me');
    if (!Object.hasOwn(data, 'user')) throw new Error('Сервер аккаунтов недоступен');
    applyUser(data.user);
    for (const control of document.querySelectorAll('#login-form input, #login-form button, #reg-form input, #reg-form button')) {
      control.disabled = false;
    }
  } catch {
    applyUser(null);
    say($('l-msg'), 'Сервер аккаунтов недоступен', 'err');
    say($('r-msg'), 'Сервер аккаунтов недоступен', 'err');
  }
}

/* ---------- профиль ---------- */
function renderProfile() {
  $('auth').hidden = !!me; $('me').hidden = !me;
  if (!me) return;
  $('me-name').textContent = me.username;
  const r = $('me-role'); r.textContent = ROLE_NAMES[me.role]; r.className = 'role ' + me.role;
  $('me-uid').textContent = me.uid;
  $('me-email').textContent = me.email;
  $('me-sub').textContent = me.subscription === 'forever' ? 'Навсегда' : me.subscription ? 'до ' + fmtDate(me.subscription) : 'Нет подписки';
  $('me-hwid').textContent = me.hwid || 'Не привязан';
  $('hwid-text').textContent = me.hwidBound
    ? 'Подписка привязана к вашему ПК. Если вы сменили компьютер, HWID можно сбросить за 199 ₽ (99 ₴).'
    : 'HWID привяжется автоматически при первом запуске клиента на вашем ПК.';
  
}
function setAuthTab(reg) {
  $('tab-login').classList.toggle('on', !reg); $('tab-reg').classList.toggle('on', reg);
  $('login-form').hidden = reg; $('reg-form').hidden = !reg;
  $('auth-title').textContent = reg ? 'Регистрация' : 'Вход';
}
$('tab-login').addEventListener('click', () => setAuthTab(false));
$('tab-reg').addEventListener('click', () => setAuthTab(true));

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const btn = e.submitter, m = $('l-msg'); say(m, '');
  busy(btn, true);
  try { applyUser((await api('/api/login', { login: $('l-login').value, password: $('l-pass').value, otp: $('l-otp').value })).user); $('l-pass').value = ''; route(); }
  catch (err) { say(m, err.message, 'err'); }
  finally { $('l-pass').value = ''; $('l-otp').value = ''; busy(btn, false); }
});
$('reg-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const btn = e.submitter, m = $('r-msg'); say(m, '');
  busy(btn, true);
  try {
    applyUser((await api('/api/register', { email: $('r-email').value, username: $('r-user').value, password: $('r-pass').value })).user);
    $('r-pass').value = ''; toast('Аккаунт создан. Ваш UID: ' + me.uid); route();
  } catch (err) { say(m, err.message, 'err'); }
  busy(btn, false);
});
$('key-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const btn = e.submitter, m = $('k-msg'); say(m, '');
  busy(btn, true);
  try { applyUser((await api('/api/redeem', { key: $('k-key').value })).user); $('k-key').value = ''; renderProfile(); say(m, 'Ключ активирован. Подписка включена.', 'ok'); }
  catch (err) { say(m, err.message, 'err'); }
  busy(btn, false);
});
$('hwid-reset').addEventListener('click', () => openPay(HWID_RESET));
$('logout').addEventListener('click', async () => { try { await api('/api/logout', {}); applyUser(null); location.hash = '#home'; route(); } catch (err) { toast(err.message); } });

/* ---------- партнёрство ---------- */
function setPartnerTab(t) {
  document.querySelectorAll('#partner-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
  $('pt-app').hidden = t !== 'app'; $('pt-press').hidden = t !== 'press'; $('pt-videos').hidden = t !== 'videos';
  if (t === 'videos') loadMyVideos();
}
document.querySelectorAll('#partner-tabs button').forEach((b) => b.addEventListener('click', () => setPartnerTab(b.dataset.t)));
let partnerTabInit = false;
async function renderPartner() {
  const gate = $('partner-gate'), form = $('partner-form');
  // вкладки «Пресс-кит» и «Ролики» есть только у роли «Медиа» (и у админа)
  const isMedia = !!(me && (me.isMedia || me.role === 'admin'));
  $('partner-tabs').hidden = !isMedia;
  if (!isMedia) setPartnerTab('app');
  else if (!partnerTabInit) { setPartnerTab('press'); partnerTabInit = true; }
  gate.textContent = ''; form.hidden = false;
  if (!me) {
    form.hidden = true;
    gate.append(el('div', { class: 'card form' }, el('p', { class: 'sub' }, 'Чтобы подать заявку, войдите в аккаунт. Роль «Медиа» выдаётся именно ему.'), el('a', { class: 'btn btn-sun', href: '#profile' }, 'Войти или зарегистрироваться')));
    return;
  }
  try {
    const { status } = await api('/api/partner/status');
    const text = { accepted: 'Вы медиа-партнёр. Роль «Медиа» уже выдана.', pending: 'Ваша заявка на рассмотрении. Мы свяжемся с вами в Telegram.', rejected: 'Прошлая заявка отклонена. Можете подать новую.' }[status];
    if (text) gate.append(el('div', { class: 'card form' }, el('p', { class: 'sub' }, text)));
    if (status === 'accepted' || status === 'pending') form.hidden = true;
  } catch { /* форма останется доступной */ }
}
$('partner-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const btn = e.submitter, m = $('p-msg'); say(m, '');
  busy(btn, true);
  try {
    await api('/api/partner', { description: $('p-desc').value, channel: $('p-channel').value, telegram: $('p-tg').value, promo: $('p-promo').value });
    ['p-desc', 'p-channel', 'p-tg', 'p-promo'].forEach((i) => ($(i).value = ''));
    toast('Заявка отправлена'); renderPartner();
  } catch (err) { say(m, err.message, 'err'); }
  busy(btn, false);
});

/* ---------- ролики ---------- */
const VSTATUS = { approved: 'засчитан', rejected: 'не засчитан', review: 'на проверке' };
function videoRow(v, extra) {
  return el('div', { class: 'row' },
    el('div', {},
      el('p', {}, extra ? el('b', {}, v.username + ' · ') : '', el('span', { class: 'pill ' + (v.status === 'approved' ? 'accepted' : v.status === 'rejected' ? 'rejected' : 'review') }, VSTATUS[v.status] || v.status),
        ` ${v.platform === 'tiktok' ? 'TikTok' : 'YouTube'} · просмотры: ${v.views ?? 'не удалось прочитать'}`),
      el('p', {}, safeLink(v.url)),
      v.reason ? el('p', {}, v.reason[0].toUpperCase() + v.reason.slice(1)) : '',
      el('p', {}, fmtDate(v.created_at))),
    extra && v.status !== 'approved' ? el('div', { class: 'acts' }, el('button', { class: 'btn btn-sun sm', type: 'button', on: { click: () => decideVideo(v.id, 'approve') } }, 'Засчитать'), v.status === 'review' ? el('button', { class: 'btn btn-ghost sm', type: 'button', on: { click: () => decideVideo(v.id, 'reject') } }, 'Отклонить') : '') : '');
}
async function loadMyVideos() {
  const box = $('v-list'); box.textContent = '';
  try {
    const { videos, domain } = await api('/api/media/videos');
    $('v-dom').textContent = domain ? `ссылка на сайт (${domain})` : 'ссылка на сайт';
    if (!videos.length) return box.append(el('div', { class: 'empty' }, 'Роликов пока нет. Вставьте ссылку выше.'));
    videos.forEach((v) => box.append(videoRow(v, false)));
  } catch (err) { box.append(el('div', { class: 'empty' }, err.message)); }
}
$('v-send').addEventListener('click', async (e) => {
  const m = $('v-msg'), btn = e.currentTarget; say(m, 'Проверяем ролик…'); busy(btn, true);
  try {
    const r = await api('/api/media/video', { url: $('v-url').value });
    if (r.status === 'approved') say(m, `Ролик засчитан. Просмотров: ${r.views}.`, 'ok');
    else if (r.status === 'review') say(m, r.reason, 'ok');
    else say(m, `Ролик не засчитан: ${r.reason}. Исправьте и отправьте снова.`, 'err');
    if (r.status !== 'rejected') $('v-url').value = '';
    loadMyVideos();
  } catch (err) { say(m, err.message, 'err'); }
  busy(btn, false);
});
async function decideVideo(id, action) {
  try { await api('/api/admin/videos/decide', { id, action }); toast('Готово'); loadVids(); }
  catch (err) { toast(err.message); }
}
async function loadVids() {
  const box = $('vids'); box.textContent = '';
  try {
    const { videos } = await api('/api/admin/videos');
    if (!videos.length) return box.append(el('div', { class: 'empty' }, 'Роликов пока нет'));
    videos.forEach((v) => box.append(videoRow(v, true)));
  } catch (err) { box.append(el('div', { class: 'empty' }, err.message)); }
}

/* ---------- админ-панель ---------- */
const dayLabel = (d) => ({ 3: '3 дня', 7: '7 дней', 30: '30 дней', 365: '1 год', 0: 'Навсегда' }[d] || d + ' дн.');
$('gen-key').addEventListener('click', async (e) => {
  const btn = e.currentTarget; const m = $('a-msg'); say(m, ''); busy(btn, true);
  try {
    const { key } = await api('/api/admin/keys', { days: Number($('a-days').value) });
    $('new-key').textContent = key; $('keybox').hidden = false; loadKeys();
  } catch (err) { say(m, err.message, 'err'); }
  busy(btn, false);
});
$('copy-key').addEventListener('click', () => copy($('new-key').textContent));
$('grant-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const btn = e.submitter, m = $('g-msg'); say(m, ''); busy(btn, true);
  try { const r = await api('/api/admin/grant', { username: $('g-user').value, days: Number($('g-days').value) }); say(m, `Подписка выдана: ${r.username}`, 'ok'); }
  catch (err) { say(m, err.message, 'err'); }
  busy(btn, false);
});
$('x-btn').addEventListener('click', async (e) => {
  const btn = e.currentTarget; busy(btn, true);
  try { const r = await api('/api/admin/hwid-reset', { username: $('x-user').value }); toast('HWID сброшен: ' + r.username); }
  catch (err) { toast(err.message); }
  busy(btn, false);
});
async function loadApps() {
  const box = $('apps'); box.textContent = '';
  try {
    const { applications } = await api('/api/admin/applications');
    if (!applications.length) return box.append(el('div', { class: 'empty' }, 'Заявок пока нет'));
    for (const a of applications) {
      box.append(el('div', { class: 'row' },
        el('div', {},
          el('p', {}, el('b', {}, a.username), ` · UID ${a.uid} · `, el('span', { class: 'pill ' + a.status }, { pending: 'ожидает', accepted: 'принята', rejected: 'отклонена' }[a.status])),
          el('p', {}, a.description),
          el('p', {}, 'Канал: ', safeLink(a.channel)),
          el('p', {}, 'Telegram: ', a.telegram, ' · Промокод: ', el('b', {}, a.promo)),
          el('p', {}, fmtDate(a.created_at))),
        a.status === 'pending' ? el('div', { class: 'acts' },
          el('button', { class: 'btn btn-sun sm', type: 'button', on: { click: () => decide(a.id, 'accept') } }, 'Принять'),
          el('button', { class: 'btn btn-ghost sm', type: 'button', on: { click: () => decide(a.id, 'reject') } }, 'Отклонить')) : ''));
    }
  } catch (err) { box.append(el('div', { class: 'empty' }, err.message)); }
}
async function decide(id, action) {
  try { await api('/api/admin/applications/decide', { id, action }); toast(action === 'accept' ? 'Принято. Роль «Медиа» выдана.' : 'Отклонено'); loadApps(); }
  catch (err) { toast(err.message); }
}
async function loadKeys() {
  const box = $('keys'); box.textContent = '';
  try {
    const { keys } = await api('/api/admin/keys');
    if (!keys.length) return box.append(el('div', { class: 'empty' }, 'Ключей пока нет. Создайте первый выше.'));
    for (const k of keys) {
      box.append(el('div', { class: 'row' },
        el('p', {}, `${dayLabel(k.days)} · создан ${fmtDate(k.created_at)}`),
        el('span', { class: 'pill' }, k.used_by ? 'активирован: ' + k.used_by : 'не активирован')));
    }
  } catch (err) { box.append(el('div', { class: 'empty' }, err.message)); }
}
function loadAdmin() { loadApps(); loadKeys(); loadVids(); }

/* ---------- лаунчер ---------- */
async function checkLauncher() {
  let ok = false;
  try { ok = (await api('/api/launcher')).available; } catch { /* оставим выключенным */ }
  for (const id of ['dl-hero', 'dl-profile']) {
    const a = $(id);
    a.classList.toggle('off', !ok);
    if (!ok) { a.removeAttribute('href'); a.textContent = 'Лаунчер скоро'; a.setAttribute('aria-disabled', 'true'); }
  }
}

/* ---------- солнце в шапке главной ---------- */
(function () {
  const cv = $('sky'), ctx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLORS = ['255,176,46', '255,106,43', '181,140,255'];
  let W = 0, H = 0, blocks = [], t0 = performance.now(), raf = 0;
  function resize() {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    blocks = Array.from({ length: Math.round(W / 28) }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, s: 6 + Math.random() * 16, v: 6 + Math.random() * 16, c: COLORS[i % 3], a: .12 + Math.random() * .3 }));
  }
  function frame(now) {
    if (!W || cv.offsetParent === null) { raf = requestAnimationFrame(frame); return; } // вкладка скрыта
    const t = (now - t0) / 1000; ctx.clearRect(0, 0, W, H);
    const narrow = W < 700, cx = narrow ? W * .8 : W * .74, cy = narrow ? H * .26 : H * .5, R = Math.min(W, H) * (narrow ? .26 : .34);
    const g = ctx.createRadialGradient(cx, cy, R * .2, cx, cy, R * 2.6);
    g.addColorStop(0, 'rgba(255,140,40,.35)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * .08);
    for (let i = 0; i < 28; i++) {
      ctx.rotate(Math.PI * 2 / 28);
      const len = R * (1.35 + .25 * Math.sin(t * 1.2 + i * 1.7));
      ctx.fillStyle = `rgba(255,176,46,${i % 2 ? .5 : .28})`;
      ctx.fillRect(R * 1.08, -R * .035, len - R * 1.08, R * .07);
    }
    ctx.restore();
    const sg = ctx.createRadialGradient(cx - R * .3, cy - R * .3, R * .1, cx, cy, R);
    sg.addColorStop(0, '#fff3c4'); sg.addColorStop(.45, '#ffb02e'); sg.addColorStop(1, '#ff6a2b');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    for (const b of blocks) {
      const y = reduce ? b.y : (((b.y - t * b.v) % (H + 40)) + (H + 40)) % (H + 40) - 20;
      ctx.fillStyle = `rgba(${b.c},${b.a})`; ctx.fillRect(b.x, y, b.s, b.s);
    }
    if (!reduce) raf = requestAnimationFrame(frame);
  }
  resize(); raf = requestAnimationFrame(frame);
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { resize(); if (reduce) requestAnimationFrame(frame); }, 120); });
  addEventListener('hashchange', () => { if (reduce) setTimeout(() => { resize(); requestAnimationFrame(frame); }, 50); else setTimeout(resize, 50); });
})();

/* ---------- старт ---------- */
(async () => { await loadMe(); route(); checkLauncher(); })();

