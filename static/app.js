const SHIKI_HOST = "https://shikimori.one";
let heroSlides = [];
let heroIndex = 0;
let activeAnime = null;
let currentDub = "AniLibria";
let currentEp = 1;
let calendarData = [];
let authMode = "login";

function getUser() {
  return JSON.parse(localStorage.getItem("tsukitv_user") || "null");
}

function renderAuthHeader() {
  const area = document.getElementById("authArea");
  const u = getUser();
  area.innerHTML = "";
  if (u) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;align-items:center;gap:10px;";
    const badge = document.createElement("div");
    badge.style.cssText = "background:#101624;border:1px solid rgba(56,189,248,0.25);padding:7px 14px;border-radius:10px;font-size:13px;font-weight:700;color:#38bdf8;";
    badge.textContent = u.username;
    const outBtn = document.createElement("button");
    outBtn.className = "btn-glass";
    outBtn.style.padding = "7px 12px";
    outBtn.textContent = "Выйти";
    outBtn.onclick = function() {
      localStorage.removeItem("tsukitv_user");
      renderAuthHeader();
    };
    wrap.appendChild(badge);
    wrap.appendChild(outBtn);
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
  document.getElementById("authModalSub").textContent = isReg ? "Заполни поля для регистрации на TsukiTV" : "Введи свои данные для доступа";
  document.getElementById("authSubmitBtn").textContent = isReg ? "Зарегистрироваться" : "Войти";
  document.getElementById("authSwitchText").textContent = isReg ? "Уже есть аккаунт?" : "Впервые здесь?";
  document.getElementById("authSwitchBtn").textContent = isReg ? "Войти" : "Создать аккаунт";
  document.getElementById("authModal").classList.remove("hidden");
}

function closeAuthModal() {
  document.getElementById("authModal").classList.add("hidden");
}

function toggleAuthMode() {
  openAuthModal(authMode === "login" ? "register" : "login");
}

async function submitAuth() {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value.trim();
  const username = document.getElementById("authUsername").value.trim();
  const errEl = document.getElementById("authError");
  errEl.textContent = "";

  if (!email || !password) {
    errEl.textContent = "Введите Email и пароль";
    return;
  }

  const endpoint = authMode === "register" ? "/api/register" : "/api/login";
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username, email: email, password: password })
    });
    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.detail || "Ошибка авторизации";
      return;
    }
    localStorage.setItem("tsukitv_user", JSON.stringify(data));
    renderAuthHeader();
    closeAuthModal();
  } catch (e) {
    errEl.textContent = "Ошибка соединения с сервером";
  }
}

function getImg(item) {
  if (!item || !item.image) return "";
  const u = item.image.original || item.image.preview || "";
  return u.startsWith("http") ? u : SHIKI_HOST + u;
}

function cleanText(t) {
  return t ? t.replace(/\[.*?\]/g, "").trim() : "Описание для этого аниме пока не добавлено.";
}

function getBookmarks() {
  return JSON.parse(localStorage.getItem("tsukitv_bookmarks") || "{}");
}

function updateBmBadge() {
  document.getElementById("bmBadge").textContent = Object.keys(getBookmarks()).length;
}

function toggleNavMenu(e) {
  e.stopPropagation();
  document.getElementById("navDropdown").classList.toggle("hidden");
}

function closeDropdownOutside() {
  const menu = document.getElementById("navDropdown");
  if (menu && !menu.classList.contains("hidden")) {
    menu.classList.add("hidden");
  }
}

document.addEventListener("keydown", function(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    document.getElementById("searchInput").focus();
  }
});

function showView(id) {
  ["viewHome", "viewSchedule", "viewWatch", "viewCatalog"].forEach(function(v) {
    const el = document.getElementById(v);
    if (el) el.classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function goHome() { showView("viewHome"); }
function showScheduleView() { showView("viewSchedule"); }
function scrollRow(rowId, dx) {
  const el = document.getElementById(rowId);
  if (el) el.scrollBy({ left: dx, behavior: "smooth" });
}

function formatKind(k) {
  const map = { tv: "ТВ Сериал", movie: "Фильм", ova: "OVA", ona: "ONA", special: "Спешл" };
  return map[k] || "ТВ Сериал";
}

function createCard(item) {
  const card = document.createElement("div");
  card.className = "anime-card";
  card.onclick = function() { openWatch(item.id); };

  const thumb = document.createElement("div");
  thumb.className = "card-poster";

  const img = document.createElement("img");
  img.src = getImg(item);
  img.loading = "lazy";
  thumb.appendChild(img);

  const play = document.createElement("div");
  play.className = "play-circle";
  const svgNS = "http://w3.org";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "20");
  svg.setAttribute("height", "20");
  svg.setAttribute("fill", "currentColor");
  const poly = document.createElementNS(svgNS, "polygon");
  poly.setAttribute("points", "6 4 20 12 6 20 6 4");
  svg.appendChild(poly);
  play.appendChild(svg);
  thumb.appendChild(play);

  if (item.score && item.score !== "0.0") {
    const pill = document.createElement("div");
    pill.className = "rating-pill";
    const star = document.createElement("span");
    star.className = "rating-star";
    star.textContent = "★";
    const val = document.createElement("span");
    val.textContent = item.score;
    pill.appendChild(star);
    pill.appendChild(val);
    thumb.appendChild(pill);
  }

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = item.russian || item.name;

  const meta = document.createElement("div");
  meta.className = "card-meta";
  const yrSpan = document.createElement("span");
  yrSpan.className = "meta-year";
  yrSpan.textContent = item.aired_on ? item.aired_on.slice(0, 4) : "2026";
  const kindSpan = document.createElement("span");
  kindSpan.textContent = " • " + formatKind(item.kind);

  meta.appendChild(yrSpan);
  meta.appendChild(kindSpan);
  card.appendChild(thumb);
  card.appendChild(title);
  card.appendChild(meta);
  return card;
}
async function renderHeroSlide(idx) {
  if (!heroSlides.length) return;
  heroIndex = (idx + heroSlides.length) % heroSlides.length;

  const dotsBox = document.getElementById("sliderDots");
  dotsBox.innerHTML = "";
  heroSlides.forEach(function(_, i) {
    const d = document.createElement("div");
    d.className = "dot" + (i === heroIndex ? " active" : "");
    d.onclick = function() { renderHeroSlide(i); };
    dotsBox.appendChild(d);
  });

  const base = heroSlides[heroIndex];
  const full = await (await fetch("/api/animes/" + base.id)).json();

  document.getElementById("heroArt").style.backgroundImage = "url('" + getImg(full) + "')";
  document.getElementById("heroTitle").textContent = full.russian || full.name;
  document.getElementById("heroDesc").textContent = cleanText(full.description);

  const gBox = document.getElementById("heroGenres");
  gBox.innerHTML = "";
  (full.genres || []).slice(0, 4).forEach(function(g) {
    const tag = document.createElement("span");
    tag.className = "genre-tag";
    tag.textContent = g.russian || g.name;
    gBox.appendChild(tag);
  });

  document.getElementById("heroWatchBtn").onclick = function() { openWatch(full.id); };
  document.getElementById("heroMoreBtn").onclick = function() { openWatch(full.id); };
}

async function initPortal() {
  renderAuthHeader();
  updateBmBadge();
  try {
    const ongoings = await (await fetch("/api/animes?status=ongoing&order=popularity&limit=15")).json();
    if (ongoings && ongoings.length) {
      heroSlides = ongoings.slice(0, 5);
      renderHeroSlide(0);

      const r1 = document.getElementById("rowOngoing");
      r1.innerHTML = "";
      ongoings.forEach(function(a) { r1.appendChild(createCard(a)); });

      const r2 = document.getElementById("rowNewPop");
      r2.innerHTML = "";
      ongoings.slice().reverse().forEach(function(a) { r2.appendChild(createCard(a)); });
    }

    const recent = await (await fetch("/api/animes?order=aired_on&limit=15")).json();
    const r3 = document.getElementById("rowEpisodes");
    r3.innerHTML = "";
    recent.forEach(function(a) { r3.appendChild(createCard(a)); });

    const allTime = await (await fetch("/api/animes?order=popularity&limit=15")).json();
    const r4 = document.getElementById("rowAllTime");
    r4.innerHTML = "";
    allTime.forEach(function(a) { r4.appendChild(createCard(a)); });

    const tops = await (await fetch("/api/animes?order=ranked&limit=12")).json();
    const r5 = document.getElementById("rowTop100");
    r5.innerHTML = "";
    tops.forEach(function(a, i) {
      const wrap = document.createElement("div");
      wrap.className = "top-item-wrap";
      const num = document.createElement("div");
      num.className = "big-rank-num";
      num.textContent = i + 1;
      wrap.appendChild(num);
      wrap.appendChild(createCard(a));
      r5.appendChild(wrap);
    });

    calendarData = await (await fetch("/api/calendar")).json();
    setupCalendar();
  } catch (err) {
    console.error("Ошибка загрузки:", err);
  }
}

function setupCalendar() {
  const names = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const weekOrder = new Array(1, 2, 3, 4, 5, 6, 0);
  const today = new Date().getDay();
  const box = document.getElementById("dayTabs");
  box.innerHTML = "";
  weekOrder.forEach(function(d) {
    const btn = document.createElement("button");
    btn.className = "day-btn" + (d === today ? " active" : "");
    btn.textContent = names[d];
    btn.onclick = function() {
      Array.from(box.children).forEach(function(b) { b.classList.remove("active"); });
      btn.classList.add("active");
      renderDay(d);
    };
    box.appendChild(btn);
  });
  renderDay(today);
}

function renderDay(dayIdx) {
  const list = document.getElementById("scheduleList");
  list.innerHTML = "";
  const items = calendarData.filter(function(x) {
    return new Date(x.next_episode_at).getDay() === dayIdx;
  }).slice(0, 12);

  if (!items.length) {
    list.textContent = "На этот день релизов нет.";
    return;
  }

  items.forEach(function(x) {
    const a = x.anime;
    const t = new Date(x.next_episode_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    const el = document.createElement("div");
    el.className = "sched-item";
    el.onclick = function() { openWatch(a.id); };

    const img = document.createElement("img");
    img.src = getImg(a);

    const info = document.createElement("div");
    info.style.cssText = "min-width:0;flex:1;";
    const title = document.createElement("div");
    title.style.cssText = "font-size:13.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
    title.textContent = a.russian || a.name;

    const epTime = document.createElement("div");
    epTime.style.cssText = "font-size:12px;color:#38bdf8;font-weight:700;margin-top:2px;";
    epTime.textContent = x.next_episode + " серия • в " + t;

    info.appendChild(title);
    info.appendChild(epTime);
    el.appendChild(img);
    el.appendChild(info);
    list.appendChild(el);
  });
}
async function openWatch(id) {
  showView("viewWatch");
  const item = await (await fetch("/api/animes/" + id)).json();
  activeAnime = item;
  currentEp = 1;

  document.getElementById("watchPoster").src = getImg(item);
  document.getElementById("watchTitle").textContent = item.russian || item.name;
  document.getElementById("watchOrig").textContent = item.name;
  document.getElementById("watchScore").textContent = "★ " + (item.score || "—");
  document.getElementById("watchStatus").textContent = item.status === "ongoing" ? "Онгоинг" : "Вышел";
  document.getElementById("watchEps").textContent = "Серий: " + (item.episodes_aired || item.episodes || 1);
  document.getElementById("watchDesc").textContent = cleanText(item.description);

  const gBox = document.getElementById("watchGenres");
  gBox.innerHTML = "";
  (item.genres || []).forEach(function(g) {
    const sp = document.createElement("span");
    sp.className = "genre-tag";
    sp.textContent = g.russian || g.name;
    gBox.appendChild(sp);
  });

  const bm = getBookmarks();
  document.getElementById("watchSelect").value = (bm[item.id] && bm[item.id].status) || "";

  renderPlayer(item);
  loadServerComments(item.id);
}

function renderPlayer(item) {
  const dubs = ["AniLibria", "AniDUB", "Студийная Банда", "Субтитры"];
  const dBox = document.getElementById("dubTabs");
  dBox.innerHTML = "";
  dubs.forEach(function(d) {
    const b = document.createElement("button");
    b.className = "day-btn" + (d === currentDub ? " active" : "");
    b.textContent = d;
    b.onclick = function() { currentDub = d; renderPlayer(item); };
    dBox.appendChild(b);
  });

  const total = Math.max(1, item.episodes_aired || item.episodes || 12);
  const eBox = document.getElementById("epTabs");
  eBox.innerHTML = "";
  for (let i = 1; i <= Math.min(total, 100); i++) {
    const eb = document.createElement("button");
    eb.className = "ep-btn" + (i === currentEp ? " active" : "");
    eb.textContent = i + " серия";
    eb.onclick = (function(epNum) {
      return function() { currentEp = epNum; renderPlayer(item); };
    })(i);
    eBox.appendChild(eb);
  }

  document.getElementById("epStatusText").textContent = "Сейчас выбрано: " + currentEp + " серия • Озвучка: " + currentDub;
  const pBox = document.getElementById("playerBox");
  pBox.innerHTML = "";

  if (item.videos && item.videos.length && item.videos[0].player_url) {
    let url = item.videos[0].player_url;
    if (url.startsWith("//")) url = "https:" + url;
    const ifr = document.createElement("iframe");
    ifr.src = url;
    ifr.style.cssText = "width:100%;height:100%;border:0;";
    ifr.allowFullscreen = true;
    pBox.appendChild(ifr);
  } else {
    const msg = document.createElement("div");
    msg.style.cssText = "text-align:center;padding:20px;color:#f1f5f9;font-weight:700;";
    msg.textContent = (item.russian || item.name) + " — " + currentEp + " серия (" + currentDub + ")";
    pBox.appendChild(msg);
  }
}

function saveBookmark() {
  if (!activeAnime) return;
  const val = document.getElementById("watchSelect").value;
  const bm = getBookmarks();
  if (!val) delete bm[activeAnime.id];
  else bm[activeAnime.id] = { status: val, anime: activeAnime };
  localStorage.setItem("tsukitv_bookmarks", JSON.stringify(bm));
  updateBmBadge();
}

async function loadServerComments(id) {
  const box = document.getElementById("commentsBox");
  box.innerHTML = "";
  try {
    const list = await (await fetch("/api/comments/" + id)).json();
    if (!list.length) {
      box.textContent = "Комментариев пока нет. Будьте первым.";
      return;
    }
    list.forEach(function(c) {
      const item = document.createElement("div");
      item.style.cssText = "background:#141c2e;padding:12px 14px;border-radius:12px;margin-bottom:8px;border:1px solid rgba(56,189,248,0.12);";
      const head = document.createElement("div");
      head.style.cssText = "font-size:12px;font-weight:700;color:#38bdf8;margin-bottom:4px;";
      head.textContent = c.username + " • " + c.date;
      const body = document.createElement("div");
      body.style.cssText = "font-size:13.5px;color:#e2e8f0;";
      body.textContent = c.text;
      item.appendChild(head);
      item.appendChild(body);
      box.appendChild(item);
    });
  } catch (e) {}
}

async function postComment() {
  if (!activeAnime) return;
  const u = getUser();
  if (!u) {
    openAuthModal("login");
    return;
  }
  const inp = document.getElementById("commentInput");
  const txt = inp.value.trim();
  if (!txt) return;

  await fetch("/api/comments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      anime_id: activeAnime.id,
      username: u.username,
      text: txt,
      created_at: new Date().toLocaleString("ru-RU")
    })
  });
  inp.value = "";
  loadServerComments(activeAnime.id);
}

async function openCatalog(order, title) {
  showView("viewCatalog");
  document.getElementById("listTabs").classList.add("hidden");
  document.getElementById("catTitle").textContent = title;
  const grid = document.getElementById("catalogGrid");
  grid.textContent = "Загрузка...";
  const url = order === "ongoing"
    ? "/api/animes?status=ongoing&order=popularity&limit=30"
    : "/api/animes?order=" + order + "&limit=30";
  const data = await (await fetch(url)).json();
  grid.innerHTML = "";
  data.forEach(function(a) { grid.appendChild(createCard(a)); });
}

async function doSearch() {
  const q = document.getElementById("searchInput").value.trim();
  if (!q) return;
  showView("viewCatalog");
  document.getElementById("listTabs").classList.add("hidden");
  document.getElementById("catTitle").textContent = "Поиск: «" + q + "»";
  const grid = document.getElementById("catalogGrid");
  grid.textContent = "Ищем...";
  const data = await (await fetch("/api/animes?search=" + encodeURIComponent(q) + "&limit=30")).json();
  grid.innerHTML = "";
  data.forEach(function(a) { grid.appendChild(createCard(a)); });
}

function openMyLists() {
  showView("viewCatalog");
  document.getElementById("catTitle").textContent = "Мои списки аниме";
  document.getElementById("listTabs").classList.remove("hidden");
  renderMyLists("all");
}

function renderMyLists(status) {
  const bm = getBookmarks();
  const grid = document.getElementById("catalogGrid");
  grid.innerHTML = "";
  const list = Object.values(bm).filter(function(x) {
    return status === "all" || x.status === status;
  });
  if (!list.length) {
    grid.textContent = "В этом списке пока пусто.";
    return;
  }
  list.forEach(function(x) { grid.appendChild(createCard(x.anime)); });
}

async function openRandom() {
  const data = await (await fetch("/api/animes?order=random&limit=1")).json();
  if (data && data.length) openWatch(data[0].id);
}

initPortal();
