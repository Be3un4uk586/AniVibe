const SHIKI_HOST = "https://shikimori.one";
let activeAnime = null;
let currentDub = "AniLibria";
let currentEp = 1;
let calendarData = [];

function getImg(item) {
  if (!item || !item.image) return "";
  const u = item.image.original || item.image.preview || "";
  return u.startsWith("http") ? u : SHIKI_HOST + u;
}

function cleanText(t) {
  return t ? t.replace(/\[.*?\]/g, "").trim() : "Описание пока не добавлено.";
}

function getBookmarks() {
  return JSON.parse(localStorage.getItem("anivibe_server_bm") || "{}");
}

function updateBmBadge() {
  document.getElementById("bmBadge").textContent = Object.keys(getBookmarks()).length;
}

function showView(id) {
  ["viewHome", "viewWatch", "viewCatalog"].forEach(function(v) {
    document.getElementById(v).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function goHome() {
  showView("viewHome");
}

function createCard(item) {
  const card = document.createElement("div");
  card.className = "anime-card";
  card.onclick = function() { openWatch(item.id); };

  const thumb = document.createElement("div");
  thumb.className = "card-thumb";

  const img = document.createElement("img");
  img.src = getImg(item);
  img.loading = "lazy";
  thumb.appendChild(img);

  const score = document.createElement("span");
  score.className = "badge-score";
  score.textContent = "★ " + (item.score || "—");
  thumb.appendChild(score);

  const ep = document.createElement("span");
  ep.className = "badge-ep";
  ep.textContent = item.status === "ongoing"
    ? item.episodes_aired + "/" + (item.episodes || "?") + " эп."
    : (item.episodes || "?") + " эп.";
  thumb.appendChild(ep);

  const body = document.createElement("div");
  body.className = "card-body";

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = item.russian || item.name;

  const meta = document.createElement("div");
  meta.className = "card-meta";
  const yr = item.aired_on ? item.aired_on.slice(0, 4) : "";
  meta.textContent = (item.kind || "TV").toUpperCase() + " • " + yr;

  body.appendChild(title);
  body.appendChild(meta);
  card.appendChild(thumb);
  card.appendChild(body);
  return card;
}

async function initPortal() {
  updateBmBadge();
  try {
    const ongoings = await (await fetch("/api/animes?status=ongoing&order=popularity&limit=14")).json();
    if (ongoings && ongoings.length) {
      const hero = await (await fetch("/api/animes/" + ongoings[0].id)).json();
      document.getElementById("heroBg").style.backgroundImage = "url('" + getImg(hero) + "')";
      document.getElementById("heroPoster").src = getImg(hero);
      document.getElementById("heroTitle").textContent = hero.russian || hero.name;
      document.getElementById("heroScore").textContent = "★ " + (hero.score || "8.5");
      document.getElementById("heroMeta").textContent = (hero.kind || "TV").toUpperCase() + " • Онгоинг • Вышло: " + (hero.episodes_aired || 1);
      document.getElementById("heroDesc").textContent = cleanText(hero.description);
      document.getElementById("heroWatchBtn").onclick = function() { openWatch(hero.id); };

      const car = document.getElementById("ongoingCarousel");
      car.innerHTML = "";
      ongoings.forEach(function(a) { car.appendChild(createCard(a)); });
    }

    const recs = await (await fetch("/api/animes?order=popularity&limit=16")).json();
    const grid = document.getElementById("mainGrid");
    grid.innerHTML = "";
    recs.forEach(function(a) { grid.appendChild(createCard(a)); });

    const tops = await (await fetch("/api/animes?order=ranked&limit=8")).json();
    const topBox = document.getElementById("topSidebar");
    topBox.innerHTML = "";
    tops.forEach(function(a, idx) {
      const row = document.createElement("div");
      row.className = "top-row";
      row.onclick = function() { openWatch(a.id); };

      const num = document.createElement("div");
      num.className = "top-num" + (idx < 3 ? " hot" : "");
      num.textContent = idx + 1;

      const img = document.createElement("img");
      img.src = getImg(a);

      const info = document.createElement("div");
      info.style.cssText = "min-width:0;flex:1;";

      const t = document.createElement("div");
      t.style.cssText = "font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
      t.textContent = a.russian || a.name;

      const sub = document.createElement("div");
      sub.style.cssText = "font-size:11.5px;color:#a1a1aa;";
      sub.textContent = "★ " + a.score + " • " + (a.episodes || "?") + " эп.";

      info.appendChild(t);
      info.appendChild(sub);
      row.appendChild(num);
      row.appendChild(img);
      row.appendChild(info);
      topBox.appendChild(row);
    });

    calendarData = await (await fetch("/api/calendar")).json();
    setupCalendar();
  } catch (err) {
    console.error("Ошибка загрузки:", err);
  }
}

function setupCalendar() {
  const names = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const order =;
  const today = new Date().getDay();
  const box = document.getElementById("dayTabs");
  box.innerHTML = "";
  order.forEach(function(d) {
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
  }).slice(0, 8);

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
    title.style.cssText = "font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
    title.textContent = a.russian || a.name;

    const epTime = document.createElement("div");
    epTime.style.cssText = "font-size:11.5px;color:#f43f5e;font-weight:600;";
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
    sp.className = "genre-pill";
    sp.textContent = g.russian || g.name;
    gBox.appendChild(sp);
  });

  const bm = getBookmarks();
  document.getElementById("watchSelect").value = (bm[item.id] && bm[item.id].status) || "";

  renderPlayer(item);
  renderComments(item.id);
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
    msg.style.cssText = "text-align:center;padding:20px;";
    msg.textContent = "▶ " + (item.russian || item.name) + " — " + currentEp + " серия (" + currentDub + ")";
    pBox.appendChild(msg);
  }
}

function saveBookmark() {
  if (!activeAnime) return;
  const val = document.getElementById("watchSelect").value;
  const bm = getBookmarks();
  if (!val) delete bm[activeAnime.id];
  else bm[activeAnime.id] = { status: val, anime: activeAnime };
  localStorage.setItem("anivibe_server_bm", JSON.stringify(bm));
  updateBmBadge();
}

function renderComments(id) {
  const all = JSON.parse(localStorage.getItem("anivibe_server_comments") || "{}");
  const list = all[id] || [];
  const box = document.getElementById("commentsBox");
  box.innerHTML = "";
  if (!list.length) {
    box.textContent = "Комментариев пока нет.";
    return;
  }
  list.forEach(function(c) {
    const item = document.createElement("div");
    item.style.cssText = "background:#1a1d26;padding:12px;border-radius:10px;margin-bottom:8px;border:1px solid #262a38;";
    item.textContent = "Зритель (" + c.date + "): " + c.text;
    box.appendChild(item);
  });
}

function postComment() {
  if (!activeAnime) return;
  const inp = document.getElementById("commentInput");
  const txt = inp.value.trim();
  if (!txt) return;
  const all = JSON.parse(localStorage.getItem("anivibe_server_comments") || "{}");
  if (!all[activeAnime.id]) all[activeAnime.id] = [];
  all[activeAnime.id].unshift({ text: txt, date: new Date().toLocaleString("ru-RU") });
  localStorage.setItem("anivibe_server_comments", JSON.stringify(all));
  inp.value = "";
  renderComments(activeAnime.id);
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

async function filterGenre(genreId, name) {
  showView("viewCatalog");
  document.getElementById("listTabs").classList.add("hidden");
  document.getElementById("catTitle").textContent = "Жанр: " + name;
  const grid = document.getElementById("catalogGrid");
  grid.textContent = "Загрузка...";
  const data = await (await fetch("/api/animes?genre=" + genreId + "&order=popularity&limit=30")).json();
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
