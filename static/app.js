(function () {
  if (!window.Hls) {
    var s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js";
    document.head.appendChild(s);
  }
})();

const SHIKI_HOST = "https://shikimori.one";
let heroSlides = [], heroIndex = 0, heroTimer = null, activeAnime = null, calendarData = [];
let authMode = "login", selectedAv = "1", editMode = null, profileData = null, liveTimer = null;

const AV_STYLES = {
  "1": "linear-gradient(135deg,#7c3aed,#22d3ee)",
  "2": "linear-gradient(135deg,#f43f5e,#fb7185)",
  "3": "linear-gradient(135deg,#f59e0b,#fcd34d)",
  "4": "linear-gradient(135deg,#059669,#34d399)"
};

var HTML_ESC = { "&": "\u0026amp;", "<": "\u0026lt;", ">": "\u0026gt;", '"': "\u0026quot;", "'": "\u0026#39;" };
function escapeHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return HTML_ESC[c]; });
}

function getUser() { return JSON.parse(localStorage.getItem("tsukitv_user") || "null"); }
function setUser(u) { localStorage.setItem("tsukitv_user", JSON.stringify(u)); }

function pickAv(el) {
  document.querySelectorAll(".av-opt").forEach(function (x) { x.classList.remove("selected"); });
  el.classList.add("selected");
  selectedAv = el.dataset.av;
}

/* ------------------------------- Авторизация ------------------------------ */
function renderAuthHeader() {
  const area = document.getElementById("authArea");
  const u = getUser();
  area.innerHTML = "";
  if (u) {
    const wrap = document.createElement("div");
    wrap.className = "user-chip";
    const av = document.createElement("div");
    av.className = "user-av";
    av.style.background = AV_STYLES[u.avatar] || AV_STYLES["1"];
    av.textContent = (u.username || "?").charAt(0).toUpperCase();
    const meta = document.createElement("div");
    meta.className = "user-meta";
    meta.innerHTML = '<span class="user-name">' + escapeHtml(u.username) + '</span>' +
      '<span class="user-status">' + (u.status ? escapeHtml(u.status) : "Мой профиль") + '</span>';
    wrap.append(av, meta);
    wrap.onclick = openProfile;

    const out = document.createElement("button");
    out.className = "icon-btn logout-btn";
    out.title = "Выйти";
    out.innerHTML = '<svg class="ico" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';
    out.onclick = function (e) { e.stopPropagation(); logout(); };
    area.append(wrap, out);
  } else {
    const btn = document.createElement("button");
    btn.className = "btn-accent";
    btn.textContent = "Войти";
    btn.onclick = function () { openAuthModal("login"); };
    area.appendChild(btn);
  }
}

function logout() {
  localStorage.removeItem("tsukitv_user");
  renderAuthHeader();
  goHome();
}

function openAuthModal(mode) {
  authMode = mode || "login";
  document.getElementById("authError").textContent = "";
  const isReg = authMode === "register";
  document.getElementById("regNameGroup").classList.toggle("hidden", !isReg);
  document.getElementById("authModalTitle").textContent = isReg ? "Создать аккаунт" : "Вход в аккаунт";
  document.getElementById("authModalSub").textContent = isReg ? "Заполни поля для регистрации" : "Введи свои данные для доступа";
  document.getElementById("authSubmitBtn").textContent = isReg ? "Зарегистрироваться" : "Войти";
  document.getElementById("authSwitchText").textContent = isReg ? "Уже есть аккаунт?" : "Впервые здесь?";
  document.getElementById("authSwitchBtn").textContent = isReg ? "Войти" : "Создать аккаунт";
  document.getElementById("authModal").classList.remove("hidden");
}
function closeAuthModal() { document.getElementById("authModal").classList.add("hidden"); }
function toggleAuthMode() { openAuthModal(authMode === "login" ? "register" : "login"); }

async function submitAuth() {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value.trim();
  const username = document.getElementById("authUsername").value.trim();
  const errEl = document.getElementById("authError");
  if (!email || !password) { errEl.textContent = "Введите Email и пароль"; return; }
  const res = await fetch(authMode === "register" ? "/api/register" : "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: username, email: email, password: password, avatar: selectedAv })
  });
  const data = await res.json();
  if (!res.ok) { errEl.textContent = data.detail || "Ошибка"; return; }
  setUser(data);
  renderAuthHeader();
  closeAuthModal();
  syncLists();
}

/* ---------------------------------- Утилиты -------------------------------- */
function getImg(item) {
  if (!item || !item.image) return "";
  const u = item.image.original || item.image.preview || "";
  if (!u) return "";
  return u.startsWith("http") ? u : SHIKI_HOST + u;
}
function cleanText(t) { return t ? t.replace(/\[.*?\]/g, "").trim() : "Описание пока не добавлено."; }
function getBookmarks() { return JSON.parse(localStorage.getItem("tsukitv_bookmarks") || "{}"); }
function updateBmBadge() { document.getElementById("bmBadge").textContent = Object.keys(getBookmarks()).length; }
function toggleNavMenu(e) { e.stopPropagation(); document.getElementById("navDropdown").classList.toggle("hidden"); }
function closeDropdownOutside() { const m = document.getElementById("navDropdown"); if (m) m.classList.add("hidden"); }

function showView(id) {
  ["viewHome", "viewSchedule", "viewExtra", "viewWatch", "viewCatalog", "viewProfile"].forEach(function (v) {
    document.getElementById(v).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function goHome() { showView("viewHome"); }
function showScheduleView() { showView("viewSchedule"); }
function scrollRow(id, dx) { document.getElementById(id).scrollBy({ left: dx, behavior: "smooth" }); }

/* ---------------------------------- Карточка ------------------------------- */
function createCard(item) {
  const card = document.createElement("div");
  card.className = "anime-card";
  card.onclick = function () { openWatch(item.id, item); };
  const map = { tv: "ТВ Сериал", movie: "Фильм", ova: "OVA", ona: "ONA", special: "Спешл", tv_special: "Спешл" };
  const yr = item.aired_on ? item.aired_on.slice(0, 4) : "2026";
  const scoreHtml = (item.score && item.score !== "0.0" && item.score !== "0")
    ? '<div class="rating-pill"><svg class="ico" style="width:12px;height:12px;fill:#facc15;stroke:none;" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg><span>' + escapeHtml(item.score) + '</span></div>'
    : "";
  card.innerHTML =
    '<div class="card-poster">' +
      '<img src="' + getImg(item) + '" loading="lazy" alt="" />' +
      '<div class="play-circle"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg></div>' +
      scoreHtml +
    '</div>' +
    '<div class="card-title">' + escapeHtml(item.russian || item.name) + '</div>' +
    '<div class="card-meta"><span class="meta-year">' + yr + '</span><span> • ' + (map[item.kind] || "ТВ Сериал") + '</span></div>';
  return card;
}

/* ---------------------------------- Hero ---------------------------------- */
async function renderHeroSlide(idx) {
  if (!heroSlides.length) return;
  heroIndex = (idx + heroSlides.length) % heroSlides.length;
  const dots = document.getElementById("sliderDots");
  dots.innerHTML = "";
  heroSlides.forEach(function (_, i) {
    const d = document.createElement("div");
    d.className = "dot" + (i === heroIndex ? " active" : "");
    d.onclick = function () { renderHeroSlide(i); };
    dots.appendChild(d);
  });
  const base = heroSlides[heroIndex];
  let full = base;
  if (base.source !== "anilibria") {
    const j = await fetchJSON("/api/animes/" + base.id, 8000);
    if (j && j.id) full = j;
  }
  const art = document.getElementById("heroArt");
  art.style.opacity = "0";
  setTimeout(function () {
    art.style.backgroundImage = "url('" + getImg(full) + "')";
    art.style.opacity = "1";
  }, 220);
  document.getElementById("heroTitle").textContent = full.russian || full.name || "TsukiTV";
  document.getElementById("heroDesc").textContent = cleanText(full.description);
  document.getElementById("heroGenres").innerHTML = (full.genres || []).slice(0, 4).map(function (g) {
    return '<span class="genre-tag">' + escapeHtml(g.russian || g.name) + '</span>';
  }).join("");
  document.getElementById("heroWatchBtn").onclick = function () { openWatch(full.id, full); };
  document.getElementById("heroMoreBtn").onclick = function () { openWatch(full.id, full); };
}
function startHeroAutoplay() {
  clearInterval(heroTimer);
  heroTimer = setInterval(function () { renderHeroSlide(heroIndex + 1); }, 7000);
}
function heroNext() { renderHeroSlide(heroIndex + 1); startHeroAutoplay(); }
function heroPrev() { renderHeroSlide(heroIndex - 1); startHeroAutoplay(); }

/* --------------------------------- Инициализация --------------------------- */
async function fetchJSON(url, timeout) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, timeout || 12000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchList(url) {
  const d = await fetchJSON(url, 12000);
  return Array.isArray(d) ? d : [];
}

const GENRES = [
  { id: 1, name: "Экшен" }, { id: 2, name: "Приключения" }, { id: 4, name: "Комедия" },
  { id: 22, name: "Романтика" }, { id: 10, name: "Фэнтези" }, { id: 24, name: "Фантастика" },
  { id: 7, name: "Детектив" }, { id: 8, name: "Драма" }, { id: 30, name: "Спорт" },
  { id: 37, name: "Сверхъестественное" }, { id: 36, name: "Повседневность" }, { id: 27, name: "Сёнен" }
];

function renderGenreFilter() {
  const box = document.getElementById("genreFilter");
  if (!box) return;
  box.innerHTML = "";
  GENRES.forEach(function (g) {
    const b = document.createElement("button");
    b.className = "genre-chip";
    b.textContent = g.name;
    b.onclick = function () { openGenreCatalog(g.id, g.name); };
    box.appendChild(b);
  });
}

function renderHomeSchedule() {
  const box = document.getElementById("homeSchedule");
  if (!box) return;
  const dayNames = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const items = calendarData.filter(function (x) { return x.next_episode_at; })
    .sort(function (a, b) { return new Date(a.next_episode_at) - new Date(b.next_episode_at); })
    .slice(0, 8);
  box.innerHTML = "";
  if (!items.length) { box.innerHTML = '<div class="empty-note">Расписание пока недоступно.</div>'; return; }
  items.forEach(function (x) {
    const a = x.anime || {};
    const d = new Date(x.next_episode_at);
    const time = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    const el = document.createElement("div");
    el.className = "hs-item";
    el.onclick = function () { openWatch(a.id, a); };
    el.innerHTML = '<img src="' + getImg(a) + '" alt="" loading="lazy" />' +
      '<div class="hs-body"><div class="hs-name">' + escapeHtml(a.russian || a.name || "") + '</div>' +
      '<div class="hs-time">' + dayNames[d.getDay()] + ' • ' + time + ' • Серия ' +
      escapeHtml(String(x.next_episode || 1)) + '</div></div>';
    box.appendChild(el);
  });
}

async function initPortal() {
  renderAuthHeader();
  updateBmBadge();
  renderGenreFilter();

  let ongoings = await fetchList("/api/animes?status=ongoing&order=popularity&limit=15");
  if (!ongoings.length) ongoings = await fetchList("/api/animes?order=popularity&limit=15");

  const rowOngoing = document.getElementById("rowOngoing");
  const rowNewPop = document.getElementById("rowNewPop");
  rowOngoing.innerHTML = ""; rowNewPop.innerHTML = "";
  if (ongoings.length) {
    heroSlides = ongoings.slice(0, 5);
    renderHeroSlide(0);
    startHeroAutoplay();
    ongoings.forEach(function (a) { rowOngoing.appendChild(createCard(a)); });
    ongoings.slice().reverse().forEach(function (a) { rowNewPop.appendChild(createCard(a)); });
  } else {
    document.getElementById("heroTitle").textContent = "TsukiTV";
    document.getElementById("heroDesc").textContent = "Каталог временно недоступен — попробуйте обновить страницу.";
    rowOngoing.innerHTML = '<div class="empty-note">Не удалось загрузить данные.</div>';
    rowNewPop.innerHTML = '<div class="empty-note">Не удалось загрузить данные.</div>';
  }

  const recent = await fetchList("/api/animes?order=aired_on&limit=15");
  const rowEpisodes = document.getElementById("rowEpisodes");
  rowEpisodes.innerHTML = "";
  if (recent.length) recent.forEach(function (a) { rowEpisodes.appendChild(createCard(a)); });
  else rowEpisodes.innerHTML = '<div class="empty-note">Не удалось загрузить данные.</div>';

  const allTime = await fetchList("/api/animes?order=popularity&limit=15");
  const rowAllTime = document.getElementById("rowAllTime");
  rowAllTime.innerHTML = "";
  if (allTime.length) allTime.forEach(function (a) { rowAllTime.appendChild(createCard(a)); });
  else rowAllTime.innerHTML = '<div class="empty-note">Не удалось загрузить данные.</div>';

  const tops = await fetchList("/api/animes?order=ranked&limit=12");
  const r5 = document.getElementById("rowTop100");
  r5.innerHTML = "";
  if (tops.length) {
    tops.forEach(function (a, i) {
      const w = document.createElement("div");
      w.className = "top-item-wrap";
      w.innerHTML = '<div class="big-rank-num">' + (i + 1) + '</div>';
      w.appendChild(createCard(a));
      r5.appendChild(w);
    });
  } else r5.innerHTML = '<div class="empty-note">Не удалось загрузить данные.</div>';

  calendarData = await fetchList("/api/calendar");
  setupCalendar();
  renderHomeSchedule();
}

/* --------------------------------- Расписание ------------------------------ */
function setupCalendar() {
  const names = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const today = new Date().getDay();
  const box = document.getElementById("dayTabs");
  box.innerHTML = "";
  order.forEach(function (d) {
    const b = document.createElement("button");
    b.className = "day-btn" + (d === today ? " active" : "");
    b.textContent = names[d];
    b.onclick = function () {
      Array.from(box.children).forEach(function (x) { x.classList.remove("active"); });
      b.classList.add("active");
      renderDay(d);
    };
    box.appendChild(b);
  });
  renderDay(today);
}

function renderDay(dayIdx) {
  const list = document.getElementById("scheduleList");
  list.innerHTML = "";
  const items = calendarData.filter(function (x) {
    if (!x.next_episode_at) return false;
    return new Date(x.next_episode_at).getDay() === dayIdx;
  }).slice(0, 12);
  if (!items.length) { list.innerHTML = '<div class="empty-note">На этот день релизов нет.</div>'; return; }
  items.forEach(function (x) {
    const a = x.anime || {};
    const t = new Date(x.next_episode_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    const el = document.createElement("div");
    el.className = "sched-item";
    el.onclick = function () { openWatch(a.id); };
    el.innerHTML = '<img src="' + getImg(a) + '" alt="" /><div class="sched-info"><div class="sched-name">' +
      escapeHtml(a.russian || a.name) + '</div><div class="sched-time">' + escapeHtml(x.next_episode) +
      ' серия • в ' + t + '</div></div>';
    list.appendChild(el);
  });
}

/* --------------------------------- Подборки -------------------------------- */
function showCollections() {
  showView("viewExtra");
  document.getElementById("extraTitle").textContent = "Тематические подборки";
  const colls = [
    { id: 1, title: "Легендарный Сёнэн", desc: "Эпические битвы и прокачка героев" },
    { id: 10, title: "Миры Фэнтези и Магии", desc: "Приключения в других мирах и гильдии" },
    { id: 22, title: "Лучшая Романтика", desc: "Трогательные истории любви" },
    { id: 7, title: "Детективы и Триллеры", desc: "Запутанные расследования и игры разума" },
    { id: 24, title: "Фантастика и Киберпанк", desc: "Космос и технологии будущего" },
    { id: 4, title: "Отборные Комедии", desc: "Лёгкие тайтлы для хорошего настроения" }
  ];
  const grid = document.createElement("div");
  grid.className = "coll-grid";
  colls.forEach(function (c) {
    const card = document.createElement("div");
    card.className = "coll-card";
    card.innerHTML = '<h3 class="coll-title">' + c.title + '</h3><p class="coll-desc">' + c.desc + '</p>';
    card.onclick = function () { openGenreCatalog(c.id, c.title); };
    grid.appendChild(card);
  });
  const body = document.getElementById("extraBody");
  body.innerHTML = "";
  body.appendChild(grid);
}

async function openGenreCatalog(genreId, title) {
  showView("viewCatalog");
  document.getElementById("listTabs").classList.add("hidden");
  document.getElementById("catTitle").textContent = title;
  const grid = document.getElementById("catalogGrid");
  grid.innerHTML = '<div class="empty-note">Загрузка...</div>';
  const data = await fetchList("/api/animes?genre=" + genreId + "&order=popularity&limit=30");
  grid.innerHTML = "";
  if (!data.length) { grid.innerHTML = '<div class="empty-note">Ничего не найдено.</div>'; return; }
  data.forEach(function (a) { grid.appendChild(createCard(a)); });
}

async function showLeaderboard() {
  showView("viewExtra");
  document.getElementById("extraTitle").textContent = "Лидерборд сообщества";
  const body = document.getElementById("extraBody");
  const rows = await fetchList("/api/leaderboard");
  if (!rows.length) {
    body.innerHTML = '<div class="panel">Пока никто не оставил комментариев. Зарегистрируйтесь и станьте первым в рейтинге!</div>';
    return;
  }
  body.innerHTML = '<div class="panel">' + rows.map(function (r, i) {
    return '<div class="lb-row"><span class="lb-rank">#' + (i + 1) + '</span><span class="lb-name">' +
      escapeHtml(r.username) + '</span><span class="lb-count">' + r.comments + ' комм.</span></div>';
  }).join("") + '</div>';
}

/* --------------------------------- Просмотр -------------------------------- */
async function openWatch(id, preloaded) {
  showView("viewWatch");
  document.getElementById("watchTitle").textContent = "Загрузка...";
  document.getElementById("watchOrig").textContent = "";
  let item = null;
  if (preloaded && preloaded.source === "anilibria") {
    item = preloaded;
  } else {
    const fetched = await fetchJSON("/api/animes/" + id, 12000);
    if (fetched && fetched.id) item = fetched;
    else if (preloaded && preloaded.id) item = preloaded;
  }
  if (!item || !item.id) {
    document.getElementById("watchTitle").textContent = "Не удалось загрузить аниме";
    document.getElementById("watchDesc").textContent = "Проверьте соединение и попробуйте ещё раз.";
    document.getElementById("watchGenres").innerHTML = "";
    document.getElementById("playerBox").innerHTML = '<div class="player-empty"><span>Плеер недоступен</span></div>';
    return;
  }
  activeAnime = item;
  document.getElementById("watchPoster").src = getImg(item);
  document.getElementById("watchTitle").textContent = item.russian || item.name;
  document.getElementById("watchOrig").textContent = item.name;
  document.getElementById("watchScore").querySelector("span").textContent = item.score || "—";
  document.getElementById("watchStatus").textContent = item.status === "ongoing" ? "Онгоинг" : "Вышел";
  document.getElementById("watchEps").textContent = "Серий: " + (item.episodes_aired || item.episodes || 1);
  document.getElementById("watchDesc").textContent = cleanText(item.description);
  document.getElementById("watchGenres").innerHTML = (item.genres || []).map(function (g) {
    return '<span class="genre-tag">' + escapeHtml(g.russian || g.name) + '</span>';
  }).join("");
  const bm = getBookmarks();
  document.getElementById("watchSelect").value = (bm[item.id] && bm[item.id].status) || "";

  const trailer = (item.videos && item.videos[0] && item.videos[0].player_url) || "";
  const malId = item.source === "jikan" ? item.id : 0;
  const url = "/api/player/" + item.id + "?title=" + encodeURIComponent(item.russian || item.name) +
    "&mal_id=" + malId + "&trailer=" + encodeURIComponent(trailer);
  const playerData = await fetchJSON(url, 15000);
  setupMultiplayer(item, (playerData && playerData.sources) || []);
  loadServerComments(item.id);
}

function setupMultiplayer(item, sources) {
  const pTabs = document.getElementById("playerTabs");
  const dubBox = document.getElementById("dubTabs");
  const epBox = document.getElementById("epTabs");
  const pBox = document.getElementById("playerBox");
  const st = document.getElementById("epStatusText");
  pTabs.innerHTML = ""; dubBox.innerHTML = ""; epBox.innerHTML = "";
  let currentSource = null, hlsInstance = null;

  if (!sources.length) {
    pBox.innerHTML = '<div class="player-empty"><svg class="ico" style="width:38px;height:38px;" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg><span>Плееры недоступны. Добавьте KODIK_TOKEN или ALLOHA_TOKEN в переменные окружения.</span></div>';
    st.textContent = "Источники";
    return;
  }

  function clearPlayer() {
    if (hlsInstance) { try { hlsInstance.destroy(); } catch (e) { } hlsInstance = null; }
    pBox.innerHTML = "";
  }
  function playHls(url) {
    clearPlayer();
    const v = document.createElement("video");
    v.controls = true; v.autoplay = true; v.setAttribute("playsinline", "");
    v.style.cssText = "width:100%;height:100%;background:#000;";
    pBox.appendChild(v);
    if (window.Hls && Hls.isSupported()) {
      hlsInstance = new Hls();
      hlsInstance.loadSource(url);
      hlsInstance.attachMedia(v);
    } else { v.src = url; }
  }
  function playIframe(url) {
    clearPlayer();
    const f = document.createElement("iframe");
    f.src = url;
    f.setAttribute("allowfullscreen", "true");
    f.setAttribute("allow", "autoplay; fullscreen; encrypted-media");
    f.style.cssText = "width:100%;height:100%;border:0;";
    pBox.appendChild(f);
  }
  function play(url) {
    if (currentSource && currentSource.type === "hls") playHls(url); else playIframe(url);
  }

  function renderDub(source, dub) {
    epBox.innerHTML = "";
    const eps = (dub && dub.episodes) || [];
    if (eps.length > 1) {
      st.textContent = "Серии";
      eps.forEach(function (ep, ei) {
        const b = document.createElement("button");
        b.className = "ep-btn" + (ei === 0 ? " active" : "");
        b.textContent = "Серия " + ep.ep;
        b.onclick = function () {
          Array.from(epBox.children).forEach(function (x) { x.classList.remove("active"); });
          b.classList.add("active");
          play(ep.url);
        };
        epBox.appendChild(b);
      });
      play(eps[0].url);
    } else if (eps.length === 1) {
      st.textContent = "Серия " + eps[0].ep;
      const b = document.createElement("button");
      b.className = "ep-btn active"; b.textContent = "Серия " + eps[0].ep;
      epBox.appendChild(b);
      play(eps[0].url);
    } else {
      st.textContent = "Серии";
      play((dub && dub.url) || source.url);
    }
  }

  function renderSource(idx) {
    currentSource = sources[idx];
    Array.from(pTabs.children).forEach(function (b, i) { b.classList.toggle("active", i === idx); });
    dubBox.innerHTML = ""; epBox.innerHTML = "";
    const s = currentSource;
    const dubs = (s.dubs && s.dubs.length) ? s.dubs : null;

    if (dubs) {
      dubs.forEach(function (d, di) {
        const b = document.createElement("button");
        b.className = "ep-btn" + (di === 0 ? " active" : "");
        b.textContent = d.title + (d.quality ? " • " + d.quality : "");
        b.onclick = function () {
          Array.from(dubBox.children).forEach(function (x) { x.classList.remove("active"); });
          b.classList.add("active");
          renderDub(s, d);
        };
        dubBox.appendChild(b);
      });
    }

    if (s.type === "hls") {
      const eps = s.episodes || [];
      st.textContent = "Серии";
      eps.forEach(function (ep, ei) {
        const b = document.createElement("button");
        b.className = "ep-btn" + (ei === 0 ? " active" : "");
        b.textContent = "Серия " + ep.ep;
        b.onclick = function () {
          Array.from(epBox.children).forEach(function (x) { x.classList.remove("active"); });
          b.classList.add("active");
          playHls(ep.url);
        };
        epBox.appendChild(b);
      });
      if (eps.length) playHls(eps[0].url);
    } else {
      renderDub(s, dubs ? dubs[0] : { url: s.url, episodes: [] });
    }
  }

  sources.forEach(function (s, idx) {
    const t = document.createElement("button");
    t.className = "day-btn" + (idx === 0 ? " active" : "");
    t.textContent = s.name;
    t.onclick = function () { renderSource(idx); };
    pTabs.appendChild(t);
  });
  renderSource(0);
}

/* --------------------------------- Списки ---------------------------------- */
function saveBookmark() {
  if (!activeAnime) return;
  const val = document.getElementById("watchSelect").value;
  const bm = getBookmarks();
  if (!val) delete bm[activeAnime.id]; else bm[activeAnime.id] = { status: val, anime: activeAnime };
  localStorage.setItem("tsukitv_bookmarks", JSON.stringify(bm));
  updateBmBadge();
  const u = getUser();
  if (u && u.token) {
    fetch("/api/lists", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: u.token, anime_id: activeAnime.id, status: val, anime: activeAnime })
    }).catch(function () { });
  }
}

async function syncLists() {
  const u = getUser();
  if (!u || !u.token) return;
  const bm = getBookmarks();
  const keys = Object.keys(bm);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    try {
      await fetch("/api/lists", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: u.token, anime_id: Number(k), status: bm[k].status, anime: bm[k].anime })
      });
    } catch (e) { }
  }
  try {
    const prof = await (await fetch("/api/profile?token=" + u.token)).json();
    if (prof && prof.lists) {
      const merged = {};
      prof.lists.forEach(function (l) { merged[l.anime_id] = { status: l.status, anime: l.anime }; });
      Object.keys(bm).forEach(function (k) { if (!merged[k]) merged[k] = bm[k]; });
      localStorage.setItem("tsukitv_bookmarks", JSON.stringify(merged));
      updateBmBadge();
    }
  } catch (e) { }
}

function openMyLists() {
  showView("viewCatalog");
  document.getElementById("catTitle").textContent = "Мои списки аниме";
  document.getElementById("listTabs").classList.remove("hidden");
  renderMyLists("all");
}
function renderMyLists(status) {
  const tabs = document.getElementById("listTabs");
  const order = ["all", "watching", "planned", "completed"];
  Array.from(tabs.children).forEach(function (b, i) { b.classList.toggle("active", order[i] === status); });
  const list = Object.values(getBookmarks()).filter(function (x) { return status === "all" || x.status === status; });
  const grid = document.getElementById("catalogGrid");
  grid.innerHTML = "";
  if (!list.length) { grid.innerHTML = '<div class="empty-note">В этом списке пока пусто.</div>'; return; }
  list.forEach(function (x) { grid.appendChild(createCard(x.anime)); });
}

async function openCatalog(order, title) {
  showView("viewCatalog");
  document.getElementById("listTabs").classList.add("hidden");
  document.getElementById("catTitle").textContent = title;
  const grid = document.getElementById("catalogGrid");
  grid.innerHTML = '<div class="empty-note">Загрузка...</div>';
  const url = order === "ongoing"
    ? "/api/animes?status=ongoing&order=popularity&limit=30"
    : "/api/animes?order=" + order + "&limit=30";
  const data = await fetchList(url);
  grid.innerHTML = "";
  if (!data.length) { grid.innerHTML = '<div class="empty-note">Не удалось загрузить. Попробуйте позже.</div>'; return; }
  data.forEach(function (a) { grid.appendChild(createCard(a)); });
}

async function openRandom() {
  const data = await fetchList("/api/animes?order=random&limit=1");
  if (data.length) openWatch(data[0].id);
}

/* ------------------------------- Комментарии ------------------------------- */
async function loadServerComments(id) {
  const box = document.getElementById("commentsBox");
  let list = [];
  try { list = await (await fetch("/api/comments/" + id)).json(); } catch (e) { list = []; }
  box.innerHTML = list.length ? list.map(function (c) {
    const st = AV_STYLES[c.avatar] || AV_STYLES["1"];
    return '<div class="comment-item"><div class="comment-av" style="background:' + st + '">' +
      escapeHtml((c.username || "?").charAt(0).toUpperCase()) + '</div><div><div class="comment-head">' +
      escapeHtml(c.username) + ' • ' + escapeHtml(c.date) + '</div><div class="comment-text">' +
      escapeHtml(c.text) + '</div></div></div>';
  }).join("") : '<div class="empty-note">Комментариев пока нет.</div>';
}

async function postComment() {
  if (!activeAnime) return;
  const u = getUser();
  if (!u) { openAuthModal("login"); return; }
  const inp = document.getElementById("commentInput");
  const txt = inp.value.trim();
  if (!txt) return;
  await fetch("/api/comments", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ anime_id: activeAnime.id, username: u.username, avatar: u.avatar, text: txt, created_at: new Date().toLocaleString("ru-RU") })
  });
  inp.value = "";
  loadServerComments(activeAnime.id);
}

/* --------------------------------- Профиль --------------------------------- */
async function openProfile() {
  const u = getUser();
  if (!u || !u.token) { openAuthModal("login"); return; }
  showView("viewProfile");
  await loadProfile();
}

async function loadProfile() {
  const u = getUser();
  let res;
  try { res = await fetch("/api/profile?token=" + u.token); } catch (e) { res = null; }
  if (!res || !res.ok) {
    localStorage.removeItem("tsukitv_user");
    renderAuthHeader();
    openAuthModal("login");
    return;
  }
  profileData = await res.json();
  renderProfile();
}

function renderProfile() {
  const p = profileData;
  const avStyle = AV_STYLES[p.avatar] || AV_STYLES["1"];
  document.getElementById("profileHead").innerHTML =
    '<div class="profile-avatar" style="background:' + avStyle + '">' + escapeHtml((p.username || "?").charAt(0).toUpperCase()) + '</div>' +
    '<div class="profile-info">' +
      '<h1 class="profile-name">' + escapeHtml(p.username) + '</h1>' +
      '<p class="profile-status">' + (p.status ? escapeHtml(p.status) : "Статус не задан") + '</p>' +
      '<p class="profile-email">' + escapeHtml(p.email || "") + '</p>' +
      '<div class="profile-actions">' +
        '<button class="btn-glass" onclick="openAvatarEditor()">Сменить аватар</button>' +
        '<button class="btn-glass" onclick="openStatusEditor()">Сменить статус</button>' +
      '</div>' +
    '</div>';
  renderProfileLists("all");
  renderFriends();
  renderClan();
}

function renderProfileLists(status) {
  const tabs = document.getElementById("profileListTabs");
  const order = ["all", "watching", "planned", "completed"];
  Array.from(tabs.children).forEach(function (b, i) { b.classList.toggle("active", order[i] === status); });
  const grid = document.getElementById("profileLists");
  const items = (profileData.lists || []).filter(function (x) { return status === "all" || x.status === status; });
  grid.innerHTML = "";
  if (!items.length) { grid.innerHTML = '<div class="empty-note">В этом списке пока пусто.</div>'; return; }
  items.forEach(function (x) { grid.appendChild(createCard(x.anime)); });
}

function miniAvatar(name, avatar) {
  const st = AV_STYLES[avatar] || AV_STYLES["1"];
  return '<span class="mini-av" style="background:' + st + '">' + escapeHtml((name || "?").charAt(0).toUpperCase()) + '</span>';
}

function renderFriends() {
  const p = profileData;
  const inc = document.getElementById("friendIncoming");
  inc.innerHTML = "";
  (p.incoming || []).forEach(function (f) {
    const el = document.createElement("div");
    el.className = "mini-item";
    el.innerHTML = miniAvatar(f.username, f.avatar) + '<span class="mini-name">' + escapeHtml(f.username) + '</span>';
    const ok = document.createElement("button");
    ok.className = "mini-btn"; ok.textContent = "Принять";
    ok.onclick = function () { acceptFriend(f.username); };
    el.appendChild(ok);
    inc.appendChild(el);
  });
  const list = document.getElementById("friendList");
  list.innerHTML = "";
  if (!(p.friends || []).length) { list.innerHTML = '<div class="empty-note">Пока нет друзей.</div>'; return; }
  (p.friends || []).forEach(function (f) {
    const el = document.createElement("div");
    el.className = "mini-item";
    el.innerHTML = miniAvatar(f.username, f.avatar) + '<span class="mini-name">' + escapeHtml(f.username) + '</span>';
    const rm = document.createElement("button");
    rm.className = "mini-btn danger"; rm.textContent = "Удалить";
    rm.onclick = function () { removeFriend(f.username); };
    el.appendChild(rm);
    list.appendChild(el);
  });
}

function renderClan() {
  const area = document.getElementById("clanArea");
  const p = profileData;
  if (p.clan) {
    area.innerHTML =
      '<div class="clan-card"><div class="clan-tag">' + escapeHtml(p.clan.tag) + '</div>' +
      '<div><div class="clan-name">' + escapeHtml(p.clan.name) + '</div>' +
      '<div class="clan-desc">' + escapeHtml(p.clan.description || "") + '</div></div></div>' +
      '<div class="mini-list">' + (p.clan.members || []).map(function (m) {
        return '<div class="mini-item">' + miniAvatar(m.username, "1") +
          '<span class="mini-name">' + escapeHtml(m.username) + '</span>' +
          '<span class="mini-role">' + (m.role === "leader" ? "Лидер" : "Участник") + '</span></div>';
      }).join("") + '</div>' +
      '<button class="btn-glass btn-block" onclick="leaveClan()">Покинуть клан</button>';
    return;
  }
  area.innerHTML =
    '<div class="input-group"><input id="clanName" class="input-field" placeholder="Название клана" autocomplete="off" /></div>' +
    '<div class="input-group"><input id="clanTag" class="input-field" placeholder="Тег (до 4 символов)" autocomplete="off" /></div>' +
    '<button class="btn-accent btn-block" onclick="createClan()">Создать клан</button>' +
    '<div class="divider-text">или присоединиться</div>' +
    '<div id="clanList" class="mini-list"></div>';
  loadClans();
}

async function loadClans() {
  const box = document.getElementById("clanList");
  if (!box) return;
  const clans = await fetchList("/api/clans");
  box.innerHTML = "";
  if (!clans.length) { box.innerHTML = '<div class="empty-note">Кланов пока нет. Создайте первый!</div>'; return; }
  clans.forEach(function (c) {
    const el = document.createElement("div");
    el.className = "mini-item";
    el.innerHTML = '<span class="clan-tag sm">' + escapeHtml(c.tag) + '</span><span class="mini-name">' +
      escapeHtml(c.name) + '</span><span class="mini-role">' + c.members + ' уч.</span>';
    const j = document.createElement("button");
    j.className = "mini-btn"; j.textContent = "Войти";
    j.onclick = function () { joinClan(c.id); };
    el.appendChild(j);
    box.appendChild(el);
  });
}

async function addFriend() {
  const inp = document.getElementById("friendInput");
  const name = inp.value.trim();
  if (!name) return;
  const u = getUser();
  const res = await fetch("/api/friends/request", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: u.token, username: name })
  });
  if (res.ok) { inp.value = ""; loadProfile(); }
  else { const d = await res.json(); alert(d.detail || "Ошибка"); }
}
async function acceptFriend(name) {
  const u = getUser();
  await fetch("/api/friends/accept", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: u.token, username: name })
  });
  loadProfile();
}
async function removeFriend(name) {
  const u = getUser();
  await fetch("/api/friends/remove", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: u.token, username: name })
  });
  loadProfile();
}
async function createClan() {
  const u = getUser();
  const name = document.getElementById("clanName").value.trim();
  const tag = document.getElementById("clanTag").value.trim();
  if (!name) return;
  const res = await fetch("/api/clans/create", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: u.token, name: name, tag: tag })
  });
  if (res.ok) { loadProfile(); }
  else { const d = await res.json(); alert(d.detail || "Ошибка"); }
}
async function joinClan(id) {
  const u = getUser();
  const res = await fetch("/api/clans/join", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: u.token, clan_id: id })
  });
  if (res.ok) { loadProfile(); }
  else { const d = await res.json(); alert(d.detail || "Ошибка"); }
}
async function leaveClan() {
  const u = getUser();
  await fetch("/api/clans/leave", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: u.token })
  });
  loadProfile();
}

/* ------------------------------- Редактор профиля -------------------------- */
function openAvatarEditor() {
  editMode = "avatar";
  selectedAv = profileData.avatar || "1";
  document.getElementById("editTitle").textContent = "Смена аватарки";
  const letters = { "1": "K", "2": "T", "3": "A", "4": "S" };
  document.getElementById("editBody").innerHTML = '<div class="av-grid">' +
    ["1", "2", "3", "4"].map(function (k) {
      return '<div class="av-opt' + (k === selectedAv ? " selected" : "") + '" data-av="' + k +
        '" style="background:' + AV_STYLES[k] + '" onclick="pickAv(this)">' + letters[k] + '</div>';
    }).join("") + '</div>';
  document.getElementById("editModal").classList.remove("hidden");
}
function openStatusEditor() {
  editMode = "status";
  document.getElementById("editTitle").textContent = "Смена статуса";
  document.getElementById("editBody").innerHTML =
    '<div class="input-group"><label class="input-label">Статус</label>' +
    '<input id="editStatus" class="input-field" maxlength="80" placeholder="Например: Смотрю всё подряд" value="' +
    escapeHtml(profileData.status || "") + '" autocomplete="off" /></div>';
  document.getElementById("editModal").classList.remove("hidden");
}
function closeEditModal() { document.getElementById("editModal").classList.add("hidden"); }
async function submitEdit() {
  const u = getUser();
  const body = { token: u.token };
  if (editMode === "avatar") { body.avatar = selectedAv; u.avatar = selectedAv; }
  else if (editMode === "status") {
    const val = document.getElementById("editStatus").value.trim();
    body.status = val; u.status = val;
  }
  await fetch("/api/profile/update", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  setUser(u);
  renderAuthHeader();
  closeEditModal();
  loadProfile();
}

/* ------------------------------- Живой поиск ------------------------------- */
function openLiveSearch() {
  document.getElementById("liveSearchModal").classList.remove("hidden");
  const inp = document.getElementById("liveSearchInput");
  inp.value = "";
  const box = document.getElementById("liveSearchResults");
  box.innerHTML = '<div class="search-hint">Начните вводить название для мгновенного поиска...</div>';
  setTimeout(function () { inp.focus(); }, 50);
}
function closeLiveSearch() { document.getElementById("liveSearchModal").classList.add("hidden"); }

function onLiveSearchInput() {
  clearTimeout(liveTimer);
  const q = document.getElementById("liveSearchInput").value.trim();
  const box = document.getElementById("liveSearchResults");
  if (!q) { box.innerHTML = '<div class="search-hint">Начните вводить название...</div>'; return; }
  box.innerHTML = '<div class="search-hint loading">Поиск...</div>';
  liveTimer = setTimeout(async function () {
    const data = await fetchList("/api/animes?search=" + encodeURIComponent(q) + "&limit=12");
    if (!data.length) { box.innerHTML = '<div class="search-hint">Ничего не найдено</div>'; return; }
    box.innerHTML = "";
    data.forEach(function (a) {
      const el = document.createElement("div");
      el.className = "sr-item";
      el.onclick = function () { closeLiveSearch(); openWatch(a.id); };
      const yr = a.aired_on ? a.aired_on.slice(0, 4) : "2026";
      el.innerHTML = '<img src="' + getImg(a) + '" alt="" />' +
        '<div class="sr-body"><div class="sr-name">' + escapeHtml(a.russian || a.name) + '</div>' +
        '<div class="sr-meta"><span class="sr-score">★ ' + escapeHtml(a.score || "—") + '</span> • ' +
        '<span class="sr-year">' + yr + '</span> • ' + escapeHtml((a.kind || "TV").toUpperCase()) + '</div></div>';
      box.appendChild(el);
    });
  }, 300);
}

/* ------------------------------- Горячие клавиши --------------------------- */
document.addEventListener("keydown", function (e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openLiveSearch();
  }
});

initPortal();
