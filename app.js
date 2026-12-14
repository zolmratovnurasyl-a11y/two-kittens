import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ---------- время: прогресс считается только по реальной дате (Алматы, UTC+5) ---------- */
const START = Date.parse('2026-12-14T00:00:00+05:00');
const END = Date.parse('2027-01-25T00:00:00+05:00');
const DAY = 864e5, TOTAL = Math.round((END - START) / DAY);
const T0 = performance.now();
const FAKE = Date.parse(new URLSearchParams(location.search).get('at') || ''); // для проверки: ?at=2027-01-24T19:00:00Z
const now = () => (isNaN(FAKE) ? Date.now() : FAKE + (performance.now() - T0));
const progress = () => Math.min(1, Math.max(0, (now() - START) / (END - START)));
const STAGES = [
  [0, 'Котики замечают друг друга'], [.07, 'Иногда смотрят друг на друга'], [.22, 'Начинают играть вместе'],
  [.45, 'Садятся рядом'], [.68, 'Касаются лапками'], [.85, 'Сидят вплотную и ждут встречи'], [1, 'Наконец вместе'],
];
const stageOf = p => STAGES.reduce((s, [t], i) => (p >= t ? i : s), 0);
const dateFmt = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' });
const timeFmt = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' });

/* ---------- состояние ---------- */
let me, other, world;
const names = { a: 'Котик', b: 'Котик' };
const events = [], seen = new Set();
let lastId = 0, finalRunning = false, finalShown = false;
const lastPet = { a: 0, b: 0 };
const hugs = { a: 0, b: 0 };
let hugPlayed = 0, hugTimer = 0;
const HUG_WINDOW = 20000;

/* ---------- утилиты UI ---------- */
function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3200); }
function setNet(ok) { $('#net').hidden = ok; }
const catEl = r => $('#cat' + r.toUpperCase());

/* ---------- котик (SVG) ---------- */
const CAT = `<div class="mover"><div class="label"></div>
<svg class="cat" viewBox="0 0 120 124" aria-hidden="true">
 <g class="tail"><path d="M92 96C120 94 118 60 100 56" stroke="var(--fur)" stroke-width="10" fill="none" stroke-linecap="round"/></g>
 <g class="body">
  <ellipse cx="60" cy="96" rx="30" ry="22" fill="var(--fur)"/>
  <ellipse cx="60" cy="102" rx="16" ry="12" fill="var(--belly)"/>
  <ellipse class="pawL" cx="47" cy="116" rx="9" ry="6" fill="var(--fur)"/>
  <ellipse class="pawR" cx="73" cy="116" rx="9" ry="6" fill="var(--fur)"/>
  <g class="head">
   <g class="earL"><polygon points="31,46 35,14 57,35" fill="var(--fur)"/><polygon points="37,40 39,25 49,35" fill="#f7b6c8"/></g>
   <g class="earR"><polygon points="89,46 85,14 63,35" fill="var(--fur)"/><polygon points="83,40 81,25 71,35" fill="#f7b6c8"/></g>
   <circle cx="60" cy="56" r="30" fill="var(--fur)"/>
   <ellipse cx="41" cy="64" rx="6" ry="3.5" fill="#f7b6c8" opacity=".6"/><ellipse cx="79" cy="64" rx="6" ry="3.5" fill="#f7b6c8" opacity=".6"/>
   <ellipse class="eye" cx="49" cy="56" rx="3.4" ry="4.8" fill="#4a3b52"/><ellipse class="eye" cx="71" cy="56" rx="3.4" ry="4.8" fill="#4a3b52"/>
   <path d="M57 63q3 3 6 0z" fill="#f08db0"/><path d="M54 67q6 5 12 0" stroke="#4a3b52" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  </g>
 </g></svg></div>`;

function buildWorld() {
  world = $('#world');
  ['a', 'b'].forEach(r => {
    const el = catEl(r); el.innerHTML = CAT; $('.label', el).textContent = names[r];
    el.addEventListener('click', () => pet(r));
  });
  for (let i = 0; i < 22; i++) {
    const m = h('i', 'mote'); m.style.cssText = `left:${Math.random() * 100}%;animation-duration:${9 + Math.random() * 12}s;animation-delay:${-Math.random() * 15}s;transform:scale(${.6 + Math.random()})`;
    $('#motes').append(m);
  }
}

const setX = x => { world.style.setProperty('--x', x + '%'); };
function layout() {
  if (finalRunning) return;
  const hug = world.classList.contains('hugging');
  const x = hug ? 43 : 14 + 26 * progress();
  catEl('a').style.setProperty('--x', x + '%');
  catEl('b').style.setProperty('--x', 100 - x + '%');
}
function pos(el, fy = .3) {
  const w = world.getBoundingClientRect(), r = el.getBoundingClientRect();
  return { x: r.left - w.left + r.width / 2, y: r.top - w.top + r.height * fy };
}
function hearts(el, n = 5) {
  const { x, y } = pos(el);
  for (let i = 0; i < n; i++) {
    const s = h('span', 'heart', ['💗', '💖', '💕', '🩷'][i % 4]);
    s.style.left = x + (Math.random() - .5) * 70 + 'px'; s.style.top = y + 'px'; s.style.setProperty('--dx', (Math.random() - .5) * 60 + 'px');
    s.style.animationDelay = i * 90 + 'ms'; $('#fx').append(s); setTimeout(() => s.remove(), 2400);
  }
}
function purr(role) {
  const m = $('.mover', catEl(role)); m.classList.add('pet'); setTimeout(() => m.classList.remove('pet'), 1500);
  hearts(catEl(role), 4); navigator.vibrate?.(25);
}
function flyHeart(from, to) {
  const a = pos(catEl(from)), b = pos(catEl(to));
  const s = h('span', 'heart', '💌'); s.style.cssText = `left:${a.x}px;top:${a.y}px;animation:none;font-size:26px`;
  $('#fx').append(s);
  s.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${(b.x - a.x) / 2}px,-70px) scale(1.4)`, offset: .5 }, { transform: `translate(${b.x - a.x}px,${b.y - a.y}px) scale(1)` }],
    { duration: 1600, easing: 'ease-in-out', fill: 'forwards' }).finished.then(() => { s.remove(); hearts(catEl(to), 6); });
}

/* ---------- отправка и приём событий ---------- */
async function send(row) {
  const { data, error } = await sb.from('events').insert({ role: me.role, ...row }).select().single();
  if (error) { if (error.code !== '23505') toast('Не получилось отправить. Проверь соединение.'); return null; }
  ingest([data], true); return data;
}
function ingest(rows, live) {
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id); events.push(r); lastId = Math.max(lastId, r.id);
    if (live) react(r); else if (r.kind === 'hug') hugs[r.role] = Date.parse(r.created_at);
  }
  events.sort((x, y) => x.id - y.id); renderLists();
}
function react(r) {
  const mine = r.role === me.role;
  if (r.kind === 'pet' && !mine) purr(r.target);
  if (r.kind === 'heart') flyHeart(r.role, r.target);
  if (r.kind === 'note' && !mine) toast(`Новая записка от ${names[r.role]}`);
  if (r.kind === 'photo' && !mine) toast(`${names[r.role]} добавил(а) фото`);
  if (r.kind === 'hug') onHug(r);
}
function onHug(r) {
  hugs[r.role] = Date.parse(r.created_at);
  const last = Math.max(hugs.a, hugs.b);
  if (hugs.a && hugs.b && Math.abs(hugs.a - hugs.b) <= HUG_WINDOW && last > hugPlayed) {
    hugPlayed = last; playHug();
    send({ kind: 'milestone', event_key: 'hug_' + last, body: 'Вы нажали «Обнять» одновременно, и котики обнялись 🤗' });
  }
}
function playHug() {
  if (finalRunning) return;
  world.classList.add('hugging'); layout(); setTimeout(() => hearts(catEl('a'), 6), 2200); setTimeout(() => hearts(catEl('b'), 6), 2500);
  clearTimeout(hugTimer);
  hugTimer = setTimeout(() => { if (!finalShown || finalRunning) { world.classList.remove('hugging'); layout(); } }, 7000);
}
async function pollNew() {
  const { data, error } = await sb.from('events').select('*').gt('id', lastId).order('id');
  if (error) throw error; if (data.length) ingest(data, true);
}
async function poll() { try { await pollNew(); setNet(true); } catch { setNet(false); } }

async function loadEvents() {
  const { data, error } = await sb.from('events').select('*').order('id', { ascending: false }).limit(1000);
  if (error) throw error;
  ingest(data.reverse(), false);
  if (hugs.a && hugs.b && Math.abs(hugs.a - hugs.b) <= HUG_WINDOW) hugPlayed = Math.max(hugs.a, hugs.b);
}
async function ensureMilestones() {
  const st = stageOf(progress());
  const rows = STAGES.slice(0, st + 1).map(([t, body], i) => ({ kind: 'milestone', event_key: 'stage_' + i, role: me.role, body, target: String(Math.ceil(t * TOTAL)) }));
  const { error } = await sb.from('events').upsert(rows, { onConflict: 'event_key', ignoreDuplicates: true });
  if (error) throw error;
  await pollNew();
}

/* ---------- действия ---------- */
function pet(role) {
  purr(role);
  if (Date.now() - lastPet[role] > 3000) { lastPet[role] = Date.now(); send({ kind: 'pet', target: role }); }
}
$('#heartBtn').onclick = () => send({ kind: 'heart', target: other });
$('#hugBtn').onclick = async () => {
  const b = $('#hugBtn'); b.disabled = true;
  const r = await send({ kind: 'hug' });
  if (!r) { b.disabled = false; return; }
  const left = Date.parse(r.created_at) + HUG_WINDOW;
  const t = setInterval(() => {
    const s = Math.ceil((left - Date.now()) / 1000);
    if (s <= 0 || world.classList.contains('hugging')) { clearInterval(t); b.disabled = false; b.textContent = 'Обнять'; $('#hugHint').textContent = 'Нажми на котика, чтобы погладить.'; }
    else { b.textContent = `Ждём ${names[other]}… ${s}`; }
  }, 500);
};
$('#noteForm').onsubmit = async e => {
  e.preventDefault(); const body = $('#noteText').value.trim(); if (!body) return;
  if (await send({ kind: 'note', body })) $('#noteText').value = '';
};
async function resize(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .85));
}
$('#photoInput').onchange = async e => {
  for (const f of e.target.files) {
    try {
      const path = `${me.role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await sb.storage.from('gallery').upload(path, await resize(f), { contentType: 'image/jpeg' });
      if (error) throw error; await send({ kind: 'photo', body: path });
    } catch { toast('Фото не загрузилось. Попробуй ещё раз.'); }
  }
  e.target.value = '';
};

/* ---------- списки ---------- */
function renderLists() {
  const tl = $('#timeline'); tl.replaceChildren();
  const ms = events.filter(e => e.kind === 'milestone').reverse();
  ms.forEach(e => {
    const li = h('li'); const when = e.target != null && e.event_key?.startsWith('stage_') ? dateFmt.format(START + (+e.target) * DAY + DAY / 2) : timeFmt.format(Date.parse(e.created_at));
    li.append(h('time', '', when), h('span', '', e.body)); tl.append(li);
  });
  if (!ms.length) tl.append(h('li', 'empty', 'История начнётся с первого дня.'));

  const nl = $('#notes'); nl.replaceChildren();
  const ns = events.filter(e => e.kind === 'note').reverse();
  ns.forEach(e => { const li = h('li', e.role === me.role ? 'mine' : ''); li.append(h('small', '', names[e.role]), h('p', '', e.body), h('small', '', timeFmt.format(Date.parse(e.created_at)))); nl.append(li); });
  if (!ns.length) nl.append(h('li', 'empty', 'Пока нет записок. Напиши первую.'));

  const pg = $('#photos'); pg.replaceChildren();
  events.filter(e => e.kind === 'photo').reverse().forEach(e => {
    const fig = h('figure'), img = h('img'); img.loading = 'lazy'; img.alt = 'Фото';
    img.src = sb.storage.from('gallery').getPublicUrl(e.body).data.publicUrl;
    fig.append(img, h('figcaption', '', `${names[e.role]}, ${timeFmt.format(Date.parse(e.created_at))}`)); pg.append(fig);
  });
}

/* ---------- такт: мир, счётчик, финал ---------- */
function renderCountdown() {
  const ms = Math.max(0, END - now());
  const v = [Math.floor(ms / DAY), Math.floor(ms % DAY / 36e5), Math.floor(ms % 36e5 / 6e4), Math.floor(ms % 6e4 / 1e3)];
  ['d', 'h', 'm', 's'].forEach((k, i) => {
    const el = $('#cd-' + k), s = String(v[i]).padStart(2, '0');
    if (el.textContent !== s) { el.textContent = s; el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
  });
}
let flowerCount = -1;
function tick() {
  const p = progress(), st = stageOf(p);
  world.style.setProperty('--p', p); world.dataset.stage = st;
  const day = Math.min(TOTAL, Math.floor((now() - START) / DAY)) + 1;
  $('#stageText').textContent = now() >= END ? STAGES[6][1] : `День ${day} из ${TOTAL + 1}. ${STAGES[st][1]}`;
  const fc = Math.floor(p * 9);
  if (fc !== flowerCount) {
    flowerCount = fc; const f = $('#flowers'); f.replaceChildren();
    for (let i = 0; i < fc; i++) { const s = h('span', '', ['🌸', '🌷', '🌼', '🪻'][i % 4]); s.style.left = 6 + (i * 37 % 88) + '%'; s.style.animationDelay = (i % 3) * .5 + 's,0s'; f.append(s); }
  }
  layout(); renderCountdown();
  const over = now() >= END; $('#replay').hidden = !over || finalRunning;
  if (over && !finalShown) playFinal();
}

async function playFinal() {
  if (finalRunning) return; finalRunning = true; finalShown = true;
  $('#replay').hidden = true; $('#finalMsg').hidden = true;
  world.classList.remove('joy', 'hugging', 'walking');
  const cats = [catEl('a'), catEl('b')];
  cats.forEach(c => c.classList.add('snap')); setX(0);
  catEl('a').style.setProperty('--x', '14%'); catEl('b').style.setProperty('--x', '86%');
  void world.offsetWidth; cats.forEach(c => c.classList.remove('snap'));
  swell(); await sleep(2200);                         // замечают друг друга
  world.classList.add('slow', 'walking');             // идут навстречу
  catEl('a').style.setProperty('--x', '43%'); catEl('b').style.setProperty('--x', '57%');
  await sleep(5300);
  world.classList.remove('walking', 'slow'); world.classList.add('hugging', 'joy'); // обнимаются
  for (let i = 0; i < 6; i++) { hearts(catEl('a'), 4); hearts(catEl('b'), 4); await sleep(450); }
  $('#finalMsg').hidden = false; finalRunning = false; $('#replay').hidden = false;
}
$('#replay').onclick = playFinal;

/* ---------- музыка (WebAudio, без внешних файлов) ---------- */
const CH = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]];
let ac, master, mi = 0, musicOn = false, bright = false, mTimer;
function note(f, t, d, v) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 1.2); g.gain.linearRampToValueAtTime(0, t + d);
  o.connect(g).connect(master); o.start(t); o.stop(t + d + .1);
}
function chord() { const t = ac.currentTime; CH[mi++ % 4].forEach(f => { note(f, t, 4.6, .05); if (bright) { note(f * 2, t + .4, 4, .035); note(f * 1.5, t + 1, 3.4, .02); } }); }
function swell() { bright = true; }
$('#musicBtn').onclick = () => {
  if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .7; master.connect(ac.destination); }
  musicOn = !musicOn;
  if (musicOn) { ac.resume(); chord(); mTimer = setInterval(chord, 4000); } else clearInterval(mTimer);
  $('#musicBtn').classList.toggle('on', musicOn);
};

/* ---------- вкладки ---------- */
$$('#nav button').forEach(b => b.onclick = () => {
  $$('#nav button').forEach(x => x.classList.toggle('on', x === b));
  $$('.tab').forEach(t => t.hidden = t.id !== 'tab-' + b.dataset.tab);
  scrollTo(0, 0);
});

/* ---------- вход ---------- */
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); $('#authErr').textContent = '';
  const { data, error } = await sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#password').value });
  if (error) { $('#authErr').textContent = 'Не получилось войти. Проверь email, пароль и соединение.'; return; }
  enter(data.user);
};
$('#logout').onclick = async () => { await sb.auth.signOut(); location.reload(); };

async function enter(user) {
  try {
    const { data: members, error } = await sb.from('members').select('user_id,role,name');
    if (error) throw error;
    const mine = members.find(m => m.user_id === user.id);
    if (!mine) { await sb.auth.signOut(); $('#authErr').textContent = 'Этот аккаунт не добавлен в мир. Проверь таблицу members.'; return; }
    members.forEach(m => names[m.role] = m.name);
    me = { uid: user.id, role: mine.role, name: mine.name }; other = me.role === 'a' ? 'b' : 'a';
    $('#auth').hidden = true; $('#app').hidden = false;
    buildWorld(); await loadEvents(); await ensureMilestones(); renderLists();
    sb.channel('events').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events' }, p => ingest([p.new], true))
      .subscribe(s => { if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setNet(false); });
    setInterval(poll, 10000); addEventListener('online', poll); addEventListener('offline', () => setNet(false));
    tick(); setInterval(tick, 1000);
  } catch (err) {
    console.error(err); $('#auth').hidden = false; $('#app').hidden = true;
    $('#authErr').textContent = 'Не удалось загрузить мир. Проверь интернет и что schema.sql выполнен.';
  }
}
(async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (session) enter(session.user);
})();
