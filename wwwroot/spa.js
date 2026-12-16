const view = document.getElementById('view');
const audio = document.getElementById('audio');
const player = document.getElementById('player');
const dlg = document.getElementById('dlg');
const addForm = document.getElementById('add-song');
const msg = document.getElementById('msg');
const seek = document.getElementById('pl-seek');
const cache = new Map();           // id -> chanson
const wordCache = new Map();       // id -> mot (avec prononciation)
let current = null, freshWord = null, token = 0;

const DISC = `<svg class="disc" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="49" fill="#241B4B"/>
  <circle cx="50" cy="50" r="40" fill="none" stroke="#3A2F6B"/><circle cx="50" cy="50" r="30" fill="none" stroke="#3A2F6B"/>
  <circle cx="50" cy="50" r="18" fill="#FFD93D"/><circle cx="50" cy="50" r="3" fill="#F2EEFA"/></svg>`;
const PLAYBTN = id => `<button class="playbtn" data-play="${id}" aria-label="Écouter l’extrait"><svg class="i-play" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg><svg class="i-pause" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button>`;
const SAYBTN = id => `<button class="say" data-say="${id}" aria-label="Écouter la prononciation en anglais" title="Prononciation"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path class="w1" d="M16 9a4 4 0 0 1 0 6"/><path class="w2" d="M19 6a8 8 0 0 1 0 12"/></svg></button>`;
const EQ = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
const HEADPHONES = '<svg viewBox="0 0 120 110" fill="none" stroke="#241B4B" stroke-width="5" stroke-linecap="round" aria-hidden="true"><path d="M18 70V58a42 42 0 0 1 84 0v12"/><rect x="8" y="64" width="26" height="40" rx="10" fill="#FFD93D"/><rect x="86" y="64" width="26" height="40" rx="10" fill="#5B3FD0"/></svg>';

function hue(str) { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function gradient(title) { const h = hue(title); return `linear-gradient(135deg,hsl(${h} 70% 55%),hsl(${(h + 60) % 360} 70% 32%))`; }
function bg(s) { const c = safeUrl(s.cover); return c ? `url('${c}')` : gradient(s.title); }
function ini(s) { return safeUrl(s.cover) ? '' : `<span class="ini">${esc(s.title.trim().charAt(0).toUpperCase())}</span>`; }
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

// ---------------- Lecteur permanent ----------------
function syncPlaying() {
  const on = !!current && !audio.paused;
  document.body.classList.toggle('is-playing', on);
  document.querySelectorAll('[data-id]').forEach(el => el.classList.toggle('playing', on && Number(el.dataset.id) === current?.id));
}
function playSong(id) {
  const s = cache.get(id);
  if (!s || !s.preview) { toast('Pas d’extrait audio pour cette chanson.', true); return; }
  if (current?.id === id) { audio.paused ? audio.play() : audio.pause(); return; }
  stopVoice(); current = s; audio.src = /^https:\/\//.test(s.preview) ? s.preview : '';
  audio.play().catch(() => toast('Lecture impossible. Vérifiez votre connexion.', true));
  document.getElementById('pl-title').textContent = s.title;
  document.getElementById('pl-artist').textContent = s.artist || '';
  document.getElementById('pl-cover').style.backgroundImage = bg(s);
  document.getElementById('pl-open').href = '#/song/' + s.id;
  player.hidden = false; document.body.classList.add('has-player');
}
function closePlayer() {
  audio.pause(); audio.removeAttribute('src'); current = null; seek.value = 0;
  player.hidden = true; document.body.classList.remove('has-player'); syncPlaying();
}
['play', 'pause', 'ended'].forEach(ev => audio.addEventListener(ev, syncPlaying));
audio.addEventListener('timeupdate', () => { if (audio.duration) seek.value = audio.currentTime / audio.duration * 1000; });
seek.addEventListener('input', () => { if (audio.duration) audio.currentTime = seek.value / 1000 * audio.duration; });
document.getElementById('pl-toggle').addEventListener('click', () => audio.paused ? audio.play() : audio.pause());
document.getElementById('pl-close').addEventListener('click', closePlayer);

// ---------------- Prononciation des mots ----------------
let voice = null;   // { audio, btn } pendant qu'un mot est prononcé
function stopVoice() {
  if (voice) { voice.audio?.pause(); voice.btn.classList.remove('speaking'); voice = null; }
  window.speechSynthesis?.cancel();
}
function tts(text, btn) {            // secours : voix du navigateur, hors ligne
  if (!('speechSynthesis' in window)) { toast('Prononciation indisponible sur ce navigateur.', true); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = .9;
  btn.classList.add('speaking'); voice = { audio: null, btn };
  u.onend = u.onerror = () => { btn.classList.remove('speaking'); if (voice?.btn === btn) voice = null; };
  speechSynthesis.speak(u);
}
async function pronounce(btn) {
  const id = Number(btn.dataset.say), w = wordCache.get(id); if (!w) return;
  if (btn.classList.contains('speaking')) { stopVoice(); return; }
  stopVoice(); if (!audio.paused) audio.pause();
  if (!w.audio && !w.looked) {
    btn.classList.add('busy');
    try { const r = await api(`/api/words/${id}/pronunciation`); w.audio = r.audio; w.phonetic = r.phonetic; } catch { /* secours voix */ }
    w.looked = true; btn.classList.remove('busy');
    const ipa = document.getElementById('ipa-' + id); if (ipa && w.phonetic) ipa.textContent = w.phonetic;
  }
  if (/^https:\/\//.test(w.audio || '')) {
    const a = new Audio(w.audio); voice = { audio: a, btn }; btn.classList.add('speaking');
    const fail = () => { stopVoice(); tts(w.word, btn); };
    a.onended = () => { btn.classList.remove('speaking'); if (voice?.btn === btn) voice = null; };
    a.onerror = fail; a.play().catch(fail);
  } else tts(w.word, btn);
}

// ---------------- Pages ----------------
async function homeView() {
  view.replaceChildren(document.getElementById('t-home').content.cloneNode(true));
  initTilt();
  const count = document.getElementById('count'), list = document.getElementById('recent');
  const [songs, words] = await Promise.all([api('/api/songs'), api('/api/words?limit=8')]);
  songs.forEach(s => cache.set(s.id, s)); words.forEach(w => wordCache.set(w.id, w));
  const total = songs.reduce((n, s) => n + s.wordCount, 0);
  count.textContent = `Votre carnet contient ${plural(songs.length, 'chanson')} et ${plural(total, 'mot')}.`;
  list.innerHTML = words.length
    ? words.map((w, i) => `<li class="entry rv" style="--d:${i * 60}ms"><span class="w"><mark>${esc(w.word)}</mark>${SAYBTN(w.id)}</span>
        <a class="src" href="#/song/${w.songId}">${esc(w.song)}</a><span class="m">${esc(w.meaning)}</span></li>`).join('')
    : '<li class="empty">Aucun mot pour l’instant. Ajoutez une chanson, puis vos premiers mots.</li>';
}

async function songsView() {
  view.innerHTML = '<div class="wrap songs-page"><div class="grid"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div></div>';
  const songs = await api('/api/songs');
  songs.forEach(s => cache.set(s.id, s));
  view.innerHTML = `<section class="wrap songs-page">
    <div class="pagehead"><div>
      <h1 style="font-size:clamp(2rem,5vw,3.2rem)">Mes chansons</h1>
      <p class="count">${songs.length ? 'Cliquez sur une chanson pour voir tous ses mots.' : 'Ajoutez votre première chanson.'}</p>
    </div>${HEADPHONES}</div>
    <div class="toolbar"><button class="btn" data-open-add>Ajouter une chanson</button></div>
    ${songs.length ? `<div class="grid">${songs.map((s, i) => `
      <article class="card rv" data-id="${s.id}" style="--d:${Math.min(i, 8) * 70}ms">
        <div class="cover-wrap">${DISC}
          <div class="cover" style="background-image:${bg(s)}">${ini(s)}</div>
          ${s.preview ? PLAYBTN(s.id) : ''}
        </div>
        <a class="stretch" href="#/song/${s.id}"><h3>${esc(s.title)}</h3></a>${EQ}
      </article>`).join('')}</div>`
    : '<p class="empty">Aucune chanson pour l’instant. Cliquez sur « Ajouter une chanson ».</p>'}
  </section>`;
}

async function songView(id) {
  view.innerHTML = '<div class="wrap song-page"><div class="skel" style="margin-top:3rem"></div></div>';
  const [songs, words] = await Promise.all([api('/api/songs'), api(`/api/words?songId=${id}&limit=5000`)]);
  songs.forEach(s => cache.set(s.id, s)); words.forEach(w => wordCache.set(w.id, w));
  const s = cache.get(id);
  if (!s) { view.innerHTML = '<div class="wrap"><a class="back" href="#/songs">Mes chansons</a><p class="empty">Cette chanson n’existe plus.</p></div>'; return; }
  const face = safeUrl(s.artistImage);
  view.innerHTML = `<section class="wrap song-page">
    <a class="back" href="#/songs">Mes chansons</a>
    <div class="song-hero" data-id="${s.id}" style="--cover:${bg(s)}">
      <div class="cover-wrap">${DISC}
        <div class="cover" style="background-image:${bg(s)}">${ini(s)}</div>
        ${face ? `<div class="face" style="background-image:url('${face}')" title="${esc(s.artist)}"></div>` : ''}
      </div>
      <div>
        <h1>${esc(s.title)}${EQ}</h1>
        ${s.artist ? `<p class="artist">${esc(s.artist)}</p>` : ''}
        <div class="actions">
          ${s.preview ? `<button class="btn" data-play="${s.id}"><span class="t-play">Écouter l’extrait</span><span class="t-pause">Mettre en pause</span></button>` : ''}
          <button class="btn ghost" data-quiz aria-pressed="false">Mode révision</button>
        </div>
      </div>
    </div>

    <div class="wordhead"><h2>${plural(words.length, 'mot')}</h2></div>
    ${words.length ? `<ul class="wordlist">${words.map((w, i) => `
      <li class="wcard rv ${w.id === freshWord ? 'fresh' : ''}" style="--d:${Math.min(i, 8) * 50}ms">
        <div class="whead"><b class="w"><mark>${esc(w.word)}</mark></b>${SAYBTN(w.id)}</div>
        <span class="ipa" id="ipa-${w.id}">${esc(w.phonetic || '')}</span>
        <span class="m">${esc(w.meaning)}</span>
        <button class="linkbtn x" data-del-word="${w.id}" aria-label="Supprimer le mot ${esc(w.word)}">Supprimer</button>
      </li>`).join('')}</ul>` : '<p class="empty">Aucun mot pour cette chanson. Ajoutez le premier ci-dessous.</p>'}

    <form class="addword card-form" data-song="${s.id}">
      <label>Mot en anglais<input type="text" name="word" required autocomplete="off"></label>
      <label>Signification<input type="text" name="meaning" required autocomplete="off"></label>
      <button class="btn small" type="submit">Ajouter le mot</button>
    </form>
    <p style="margin-top:2.5rem"><button class="linkbtn" data-del-song="${s.id}">Supprimer cette chanson</button></p>
  </section>`;
  freshWord = null;
}

async function route(keep = false) {
  const tk = ++token, h = location.hash, m = h.match(/^#\/song\/(\d+)$/);
  const section = m || h === '#/songs' ? '#/songs' : '#/';
  document.querySelectorAll('header nav a').forEach(a =>
    a.getAttribute('href') === section ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const render = async () => {
    try {
      if (m) await songView(Number(m[1])); else if (h === '#/songs') await songsView(); else await homeView();
    } catch (e) {
      view.innerHTML = '<div class="wrap"><p class="empty" style="margin-top:3rem">Impossible de joindre le serveur. Lancez le site avec « dotnet run ».</p></div>';
    }
    if (tk !== token) return;
    syncPlaying(); reveal(view);
    if (!keep) scrollTo(0, 0);
  };
  if (document.startViewTransition && !reduce && !keep) document.startViewTransition(render); else render();
}
addEventListener('hashchange', () => route());

// ---------------- Actions ----------------
document.addEventListener('click', async e => {
  const t = e.target;
  const play = t.closest('[data-play]');
  if (play) { e.preventDefault(); playSong(Number(play.dataset.play)); return; }
  if (t.closest('[data-open-add]')) { dlg.showModal(); document.getElementById('title').focus(); return; }
  if (t.closest('[data-close-dlg]')) { dlg.close(); return; }
  if (t === dlg) { dlg.close(); return; }
  const say = t.closest('[data-say]');
  if (say) { e.preventDefault(); pronounce(say); return; }
  const q = t.closest('[data-quiz]');
  if (q) {
    const list = document.querySelector('.wordlist'); if (!list) return;
    const on = list.classList.toggle('quiz');
    q.setAttribute('aria-pressed', on); q.textContent = on ? 'Quitter la révision' : 'Mode révision';
    if (!on) list.querySelectorAll('.show').forEach(x => x.classList.remove('show'));
    return;
  }
  const card = t.closest('.wcard');
  if (card && card.parentElement.classList.contains('quiz') && !t.closest('button')) { card.classList.toggle('show'); return; }
  const dw = t.closest('[data-del-word]'), ds = t.closest('[data-del-song]');
  if (dw) { await api('/api/words/' + dw.dataset.delWord, { method: 'DELETE' }); route(true); }
  if (ds && confirm('Supprimer cette chanson et tous ses mots ?')) {
    const id = Number(ds.dataset.delSong);
    await api('/api/songs/' + id, { method: 'DELETE' });
    if (current?.id === id) closePlayer();
    toast('Chanson supprimée.'); location.hash = '#/songs';
  }
});

addForm.addEventListener('submit', async e => {
  e.preventDefault();
  const title = document.getElementById('title').value.trim();
  const artist = document.getElementById('artist').value.trim();
  msg.className = ''; msg.textContent = 'Recherche de la chanson…';
  let found = null;
  try { found = await api('/api/lookup?q=' + encodeURIComponent((title + ' ' + artist).trim())); } catch { /* pas trouvée */ }
  try {
    await post('/api/songs', {
      title, artist: artist || found?.artist || null,
      cover: found?.cover || null, artistImage: found?.artistImage || null, preview: found?.preview || null
    });
    msg.textContent = ''; addForm.reset(); dlg.close();
    toast(found ? `Chanson ajoutée : ${found.title}, ${found.artist}.`
                : 'Chanson ajoutée sans pochette : introuvable sur Deezer ou pas de connexion internet.');
    location.hash === '#/songs' ? route(true) : (location.hash = '#/songs');
  } catch (err) { msg.className = 'err'; msg.textContent = 'Ajout impossible : ' + err.message; }
});

view.addEventListener('submit', async e => {
  const f = e.target.closest('form.addword'); if (!f) return;
  e.preventDefault();
  const r = f.querySelector('button').getBoundingClientRect();
  try {
    const res = await post('/api/words', { songId: Number(f.dataset.song), word: f.word.value, meaning: f.meaning.value });
    freshWord = res.id; burst(r.left + r.width / 2, r.top); toast('Mot ajouté.'); route(true);
  } catch (err) { toast('Ajout impossible : ' + err.message, true); }
});

// Halo qui suit la souris sur les cartes
view.addEventListener('pointermove', e => {
  const c = e.target.closest('.card'); if (!c) return;
  const r = c.getBoundingClientRect();
  c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
});

route();
