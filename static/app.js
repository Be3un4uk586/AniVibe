(function(){
  if (!window.Hls) {
    var s = document.createElement("script");
    s.src = "https://jsdelivr.net";
    document.head.appendChild(s);
  }
})();

const SHIKI_HOST = "https://shikimori.one";
let heroSlides = [], heroIndex = 0, activeAnime = null, calendarData = [], authMode = "login", selectedAv = "1";
const AV_STYLES = {
  "1": "linear-gradient(135deg,#0284c7,#22d3ee)",
  "2": "linear-gradient(135deg,#7c3aed,#c084fc)",
  "3": "linear-gradient(135deg,#e11d48,#fb7185)",
  "4": "linear-gradient(135deg,#059669,#34d399)"
};

function getUser() { return JSON.parse(localStorage.getItem("tsukitv_user") || "null"); }
function pickAv(el) {
  document.querySelectorAll(".av-opt").forEach(function(x) { x.classList.remove("selected"); });
  el.classList.add("selected");
  selectedAv = el.dataset.av;
}

function renderAuthHeader() {
  const area = document.getElementById("authArea");
  const u = getUser();
  area.innerHTML = "";
  if (u) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;align-items:center;gap:10px;";
    const av = document.createElement("div");
    av.style.cssText = "width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;background:" + (AV_STYLES[u.avatar] || AV_STYLES["1"]);
    av.textContent = u.username.charAt(0).toUpperCase();
    const name = document.createElement("span");
    name.style.cssText = "font-size:13.5px;font-weight:700;color:#fff;";
    name.textContent = u.username;
    const out = document.createElement("button");
    out.className = "btn-glass";
    out.style.padding = "7px 12px";
    out.textContent = "Выйти";
    out.onclick = function() { localStorage.removeItem("tsukitv_user"); renderAuthHeader(); };
    wrap.append(av, name, out);
    area.appendChild(wrap);
  } else {
    const btn = document.createElement("button");
    btn.className = "btn-accent";
    btn.textContent = "Войти";
    btn.onclick = function() { openAuthModal("login"); };
    area.appendChild(btn);
  }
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
  localStorage.setItem("tsukitv_user", JSON.stringify(data));
  renderAuthHeader();
  closeAuthModal();
}

function getImg(item) {
  if (!item || !item.image) return "";
  const u = item.image.original || item.image.preview || "";
  return u.startsWith("http") ? u : SHIKI_HOST + u;
}
function cleanText(t) { return t ? t.replace(/\[.*?\]/g, "").trim() : "Описание пока не добавлено."; }
function getBookmarks() { return JSON.parse(localStorage.getItem("tsukitv_bookmarks") || "{}"); }
function updateBmBadge() { document.getElementById("bmBadge").textContent = Object.keys(getBookmarks()).length; }
function toggleNavMenu(e) { e.stopPropagation(); document.getElementById("navDropdown").classList.toggle("hidden"); }
function closeDropdownOutside() { const m = document.getElementById("navDropdown"); if (m) m.classList.add("hidden"); }
document.addEventListener("keydown", function(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    document.getElementById("searchInput").focus();
  }
});

function showView(id) {
  ["viewHome", "viewSchedule", "viewExtra", "viewWatch", "viewCatalog"].forEach(function(v) {
    document.getElementById(v).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function goHome() { showView("viewHome"); }
function showScheduleView() { showView("viewSchedule"); }
function scrollRow(id, dx) { document.getElementById(id).scrollBy({ left: dx, behavior: "smooth" }); }

function createCard(item) {
  const card = document.createElement("div");
  card.className = "anime-card";
  card.onclick = function() { openWatch(item.id); };
  const map = { tv: "ТВ Сериал", movie: "Фильм", ova: "OVA", ona: "ONA", special: "Спешл" };
  const yr = item.aired_on ? item.aired_on.slice(0, 4) : "2026";
  const scoreHtml = (item.score && item.score !== "0.0")
    ? '<div class="rating-pill"><span class="rating-star">★</span><span>' + item.score + '</span></div>'
    : "";
  card.innerHTML =
    '<div class="card-poster">' +
      '<img src="' + getImg(item) + '" loading="lazy" alt="" />' +
      '<div class="play-circle"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg></div>' +
      scoreHtml +
    '</div>' +
    '<div class="card-title">' + (item.russian || item.name) + '</div>' +
    '<div class="card-meta"><span class="meta-year">' + yr + '</span><span> • ' + (map[item.kind] || "ТВ Сериал") + '</span></div>';
  return card;
}

async function renderHeroSlide(idx) {
  if (!heroSlides.length) return;
  heroIndex = (idx + heroSlides.length) % heroSlides.length;
  const dots = document.getElementById("sliderDots");
  dots.innerHTML = "";
  heroSlides.forEach(function(_, i) {
    const d = document.createElement("div");
    d.className = "dot" + (i === heroIndex ? " active" : "");
    d.onclick = function() { renderHeroSlide(i); };
    dots.appendChild(d);
  });
  const full = await (await fetch("/api/animes/" + heroSlides[heroIndex].id)).json();
  document.getElementById("heroArt").style.backgroundImage = "url('" + getImg(full) + "')";
  document.getElementById("heroTitle").textContent = full.russian || full.name;
  document.getElementById("heroDesc").textContent = cleanText(full.description);
  document.getElementById("heroGenres").innerHTML = (full.genres || []).slice(0, 4).map(function(g) {
    return '<span class="genre-tag">' + (g.russian || g.name) + '</span>';
  }).join("");
  document.getElementById("heroWatchBtn").onclick = function() { openWatch(full.id); };
  document.getElementById("heroMoreBtn").onclick = function() { openWatch(full.id); };
}

async function initPortal() {
  renderAuthHeader();
  updateBmBadge();
  const ongoings = await (await fetch("/api/animes?status=ongoing&order=popularity&limit=15")).json();
  if (ongoings.length) {
    heroSlides = ongoings.slice(0, 5);
    renderHeroSlide(0);
    document.getElementById("rowOngoing").innerHTML = "";
    ongoings.forEach(function(a) { document.getElementById("rowOngoing").appendChild(createCard(a)); });
    document.getElementById("rowNewPop").innerHTML = "";
    ongoings.slice().reverse().forEach(function(a) { document.getElementById("rowNewPop").appendChild(createCard(a)); });
  }
  const recent = await (await fetch("/api/animes?order=aired_on&limit=15")).json();
  document.getElementById("rowEpisodes").innerHTML = "";
  recent.forEach(function(a) { document.getElementById("rowEpisodes").appendChild(createCard(a)); });

  const allTime = await (await fetch("/api/animes?order=popularity&limit=15")).json();
  document.getElementById("rowAllTime").innerHTML = "";
  allTime.forEach(function(a) { document.getElementById("rowAllTime").appendChild(createCard(a)); });

  const tops = await (await fetch("/api/animes?order=ranked&limit=12")).json();
  const r5 = document.getElementById("rowTop100");
  r5.innerHTML = "";
  tops.forEach(function(a, i) {
    const w = document.createElement("div");
    w.className = "top-item-wrap";
    w.innerHTML = '<div class="big-rank-num">' + (i + 1) + '</div>';
    w.appendChild(createCard(a));
    r5.appendChild(w);
  });

  calendarData = await (await fetch("/api/calendar")).json();
  setupCalendar();
}

function setupCalendar() {
  const names = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const order = new Array(1, 2, 3, 4, 5, 6, 0);
  const today = new Date().getDay();
  const box = document.getElementById("dayTabs");
  box.innerHTML = "";
  order.forEach(function(d) {
    const b = document.createElement("button");
    b.className = "day-btn" + (d === today ? " active" : "");
    b.textContent = names[d];
    b.onclick = function() {
      Array.from(box.children).forEach(function(x) { x.classList.remove("active"); });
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
  const items = calendarData.filter(function(x) { return new Date(x.next_episode_at).getDay() === dayIdx; }).slice(0, 12);
  if (!items.length) { list.textContent = "На этот день релизов нет."; return; }
  items.forEach(function(x) {
    const a = x.anime;
    const t = new Date(x.next_episode_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    const el = document.createElement("div");
    el.className = "sched-item";
    el.onclick = function() { openWatch(a.id); };
    el.innerHTML = '<img src="' + getImg(a) + '" alt="" /><div style="min-width:0;flex:1;"><div style="font-size:13.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (a.russian || a.name) + '</div><div style="font-size:12px;color:#38bdf8;font-weight:700;">' + x.next_episode + ' серия • в ' + t + '</div></div>';
    list.appendChild(el);
  });
}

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
  colls.forEach(function(c) {
    const card = document.createElement("div");
    card.className = "coll-card";
    card.innerHTML = '<h3 style="font-size:18px;font-weight:800;color:#fff;margin-bottom:6px;">' + c.title + '</h3><p style="font-size:13px;color:#94a3b8;">' + c.desc + '</p>';
    card.onclick = function() { openGenreCatalog(c.id, c.title); };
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
  grid.textContent = "Загрузка...";
  const data = await (await fetch("/api/animes?genre=" + genreId + "&order=popularity&limit=30")).json();
  grid.innerHTML = "";
  data.forEach(function(a) { grid.appendChild(createCard(a)); });
}

async function showLeaderboard() {
  showView("viewExtra");
  document.getElementById("extraTitle").textContent = "Лидерборд сообщества";
  const body = document.getElementById("extraBody");
  const rows = await (await fetch("/api/leaderboard")).json();
  if (!rows.length) {
    body.innerHTML = '<div class="panel">Пока никто не оставил комментариев. Зарегистрируйтесь и станьте первым в рейтинге!</div>';
    return;
  }
  body.innerHTML = '<div class="panel">' + rows.map(function(r, i) {
    return '<div style="display:flex;justify-content:space-between;padding:12px;border-bottom:1px solid rgba(255,255,255,0.06);"><strong>#' + (i + 1) + ' ' + r.username + '</strong><span style="color:#38bdf8;font-weight:700;">' + r.comments + ' комм.</span></div>';
  }).join("") + '</div>';
}

async function openWatch(id) {
  showView("viewWatch");
  const item = await (await fetch("/api/animes/" + id)).json();
  activeAnime = item;
  document.getElementById("watchPoster").src = getImg(item);
  document.getElementById("watchTitle").textContent = item.russian || item.name;
  document.getElementById("watchOrig").textContent = item.name;
  document.getElementById("watchScore").textContent = "★ " + (item.score || "—");
  document.getElementById("watchStatus").textContent = item.status === "ongoing" ? "Онгоинг" : "Вышел";
  document.getElementById("watchEps").textContent = "Серий: " + (item.episodes_aired || item.episodes || 1);
  document.getElementById("watchDesc").textContent = cleanText(item.description);
  document.getElementById("watchGenres").innerHTML = (item.genres || []).map(function(g) {
    return '<span class="genre-tag">' + (g.russian || g.name) + '</span>';
  }).join("");
  const bm = getBookmarks();
  document.getElementById("watchSelect").value = (bm[item.id] && bm[item.id].status) || "";

  const mp = await (await fetch("/api/player/" + id + "?title=" + encodeURIComponent(item.russian || item.name))).json();
  setupMultiplayer(item, mp.sources || []);
  loadServerComments(item.id);
}

function setupMultiplayer(item, sources) {
  const all = sources.slice();
  if (item.videos && item.videos.length && item.videos[0].player_url) {
    let u = item.videos[0].player_url;
    if (u.startsWith("//")) u = "https:" + u;
    all.push({ name: "Трейлер", type: "iframe", url: u, dubs: [] });
  }
  const dBox = document.getElementById("dubTabs"), eBox = document.getElementById("epTabs"), pBox = document.getElementById("playerBox"), st = document.getElementById("epStatusText");
  dBox.innerHTML = ""; eBox.innerHTML = ""; pBox.innerHTML = "";
  if (!all.length) { st.textContent = "Для встроенного плеера добавьте KODIK_TOKEN в Amvera"; return; }

  function activate(idx) {
    Array.from(dBox.children).forEach(function(b, i) { b.classList.toggle("active", i === idx); });
    const s = all[idx];
    eBox.innerHTML = ""; pBox.innerHTML = "";
    if (s.type === "iframe") {
      st.textContent = "Активен: " + s.name;
      pBox.innerHTML = '<iframe src="' + s.url + '" style="width:100%;height:100%;border:0;" allowfullscreen></iframe>';
      (s.dubs || []).forEach(function(d, di) {
        const b = document.createElement("button");
        b.className = "ep-btn" + (di === 0 ? " active" : "");
        b.textContent = d.title;
        b.onclick = function() {
          Array.from(eBox.children).forEach(function(x) { x.classList.remove("active"); });
          b.classList.add("active");
          pBox.querySelector("iframe").src = d.url;
        };
        eBox.appendChild(b);
      });
    } else if (s.type === "hls") {
      st.textContent = "Активен: " + s.name + " • Выберите серию:";
      const v = document.createElement("video");
      v.controls = true; v.style.cssText = "width:100%;height:100%;background:#000;";
      pBox.appendChild(v);
      function playEp(ep, btn) {
        Array.from(eBox.children).forEach(function(x) { x.classList.remove("active"); });
        if (btn) btn.classList.add("active");
        if (window.Hls && Hls.isSupported()) {
          const h = new Hls(); h.loadSource(ep.url); h.attachMedia(v);
        } else { v.src = ep.url; }
      }
      s.episodes.forEach(function(ep, ei) {
        const b = document.createElement("button");
        b.className = "ep-btn" + (ei === 0 ? " active" : "");
        b.textContent = ep.ep + " серия";
        b.onclick = function() { playEp(ep, b); };
        eBox.appendChild(b);
      });
      if (s.episodes.length) playEp(s.episodes[0], eBox.firstChild);
    }
  }
  all.forEach(function(s, idx) {
    const t = document.createElement("button");
    t.className = "day-btn" + (idx === 0 ? " active" : "");
    t.textContent = s.name;
    t.onclick = function() { activate(idx); };
    dBox.appendChild(t);
  });
  activate(0);
}

function saveBookmark() {
  if (!activeAnime) return;
  const val = document.getElementById("watchSelect").value, bm = getBookmarks();
  if (!val) delete bm[activeAnime.id]; else bm[activeAnime.id] = { status: val, anime: activeAnime };
  localStorage.setItem("tsukitv_bookmarks", JSON.stringify(bm));
  updateBmBadge();
}

async function loadServerComments(id) {
  const box = document.getElementById("commentsBox");
  const list = await (await fetch("/api/comments/" + id)).json();
  box.innerHTML = list.length ? list.map(function(c) {
    return '<div style="background:#141c2e;padding:12px 14px;border-radius:12px;margin-bottom:8px;border:1px solid rgba(56,189,248,0.12);"><div style="font-size:12px;font-weight:700;color:#38bdf8;margin-bottom:4px;">' + c.username + ' • ' + c.date + '</div><div style="font-size:13.5px;color:#e2e8f0;">' + c.text + '</div></div>';
  }).join("") : "Комментариев пока нет.";
}

async function postComment() {
  if (!activeAnime) return;
  const u = getUser();
  if (!u) { openAuthModal("login"); return; }
  const inp = document.getElementById("commentInput"), txt = inp.value.trim();
  if (!txt) return;
  await fetch("/api/comments", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ anime_id: activeAnime.id, username: u.username, avatar: u.avatar, text: txt, created_at: new Date().toLocaleString("ru-RU") })
  });
  inp.value = "";
  loadServerComments(activeAnime.id);
}

async function openCatalog(order, title) {
  showView("viewCatalog"); document.getElementById("listTabs").classList.add("hidden"); document.getElementById("catTitle").textContent = title;
  const grid = document.getElementById("catalogGrid"); grid.textContent = "Загрузка...";
  const url = order === "ongoing" ? "/api/animes?status=ongoing&order=popularity&limit=30" : "/api/animes?order=" + order + "&limit=30";
  const data = await (await fetch(url)).json();
  grid.innerHTML = ""; data.forEach(function(a) { grid.appendChild(createCard(a)); });
}

async function doSearch() {
  const q = document.getElementById("searchInput").value.trim();
  if (!q) return;
  showView("viewCatalog"); document.getElementById("listTabs").classList.add("hidden"); document.getElementById("catTitle").textContent = "Поиск: «" + q + "»";
  const grid = document.getElementById("catalogGrid"); grid.textContent = "Ищем...";
  const data = await (await fetch("/api/animes?search=" + encodeURIComponent(q) + "&limit=30")).json();
  grid.innerHTML = ""; data.forEach(function(a) { grid.appendChild(createCard(a)); });
}

function openMyLists() {
  showView("viewCatalog"); document.getElementById("catTitle").textContent = "Мои списки аниме"; document.getElementById("listTabs").classList.remove("hidden"); renderMyLists("all");
}

function renderMyLists(status) {
  const list = Object.values(getBookmarks()).filter(function(x) { return status === "all" || x.status === status; });
  const grid = document.getElementById("catalogGrid"); grid.innerHTML = "";
  if (!list.length) { grid.textContent = "В этом списке пока пусто."; return; }
  list.forEach(function(x) { grid.appendChild(createCard(x.anime)); });
}

async function openRandom() {
  const data = await (await fetch("/api/animes?order=random&limit=1")).json();
  if (data.length) openWatch(data[0].id);
}

initPortal();

let liveTimer = null;
function openLiveSearch() {
  document.getElementById("liveSearchModal").classList.remove("hidden");
  const inp = document.getElementById("liveSearchInput");
  inp.value = document.getElementById("searchInput").value;
  setTimeout(() => inp.focus(), 50);
  if (inp.value.trim()) onLiveSearchInput();
}
function closeLiveSearch() { document.getElementById("liveSearchModal").classList.add("hidden"); }
function onLiveSearchInput() {
  clearTimeout(liveTimer);
  const q = document.getElementById("liveSearchInput").value.trim();
  const box = document.getElementById("liveSearchResults");
  if (!q) { box.innerHTML = '<div style="padding:20px;text-align:center;color:#64748b;font-size:13.5px;">Начните вводить название...</div>'; return; }
  box.innerHTML = '<div style="padding:20px;text-align:center;color:#38bdf8;font-size:13.5px;">Поиск...</div>';
  liveTimer = setTimeout(async () => {
    const data = await (await fetch("/api/animes?search=" + encodeURIComponent(q) + "&limit=12")).json();
    if (!data || !data.length) { box.innerHTML = '<div style="padding:20px;text-align:center;color:#64748b;">Ничего не найдено</div>'; return; }
    box.innerHTML = "";
    data.forEach(a => {
      const el = document.createElement("div");
      el.className = "sr-item";
      el.onclick = () => { closeLiveSearch(); openWatch(a.id); };
      const yr = a.aired_on ? a.aired_on.slice(0, 4) : "2026";
      el.innerHTML = `<img src="${getImg(a)}" alt="" /><div style="min-width:0;flex:1;"><div style="font-size:14.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${a.russian || a.name}</div><div style="font-size:12px;color:#94a3b8;margin-top:3px;"><span style="color:#facc15;">★ ${a.score || "—"}</span> • <span style="color:#38bdf8;">${yr}</span> • ${(a.kind || "TV").toUpperCase()}</div></div>`;
      box.appendChild(el);
    });
  }, 320);
}
document.getElementById("searchInput").addEventListener("focus", openLiveSearch);
document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openLiveSearch(); } });
