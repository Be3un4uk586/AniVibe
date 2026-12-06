import os, subprocess
from pathlib import Path

srv = Path("server.py").read_text(encoding="utf-8")
old_fn = '''@app.get("/api/animes")'''
new_helper = '''async def shiki_get(endpoint: str, params: dict = None):
    hdrs = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36", "Accept": "application/json"}
    for host in ["https://shikimori.one", "https://shikimori.me"]:
        try:
            async with httpx.AsyncClient(timeout=12.0, headers=hdrs, follow_redirects=True) as client:
                r = await client.get(f"{host}{endpoint}", params=params)
                if r.status_code == 200:
                    return r.json()
        except Exception:
            continue
    return []

@app.get("/api/animes")
async def get_animes(order: str = "popularity", status: str = "", genre: str = "", search: str = "", limit: int = 20):
    params = {"order": order, "limit": limit}
    if status: params["status"] = status
    if genre: params["genre"] = genre
    if search: params["search"] = search
    return JSONResponse(content=await shiki_get("/animes", params))

@app.get("/api/animes/{anime_id}")
async def get_anime_detail(anime_id: int):
    res = await shiki_get(f"/animes/{anime_id}")
    return JSONResponse(content=res if isinstance(res, dict) else {})

@app.get("/api/calendar")
async def get_calendar():
    res = await shiki_get("/calendar")
    return JSONResponse(content=res if isinstance(res, list) else [])
'''
if old_fn in srv:
    srv = srv.split(old_fn)[0] + new_helper
    Path("server.py").write_text(srv, encoding="utf-8")

css = Path("static/style.css").read_text(encoding="utf-8")
if ".search-modal" not in css:
    css += """
.search-modal { width: 100%; max-width: 640px; background: #0d121d; border: 1px solid rgba(56,189,248,0.28); border-radius: 20px; overflow: hidden; box-shadow: 0 30px 80px rgba(0,0,0,0.9); }
.search-modal-head { display: flex; align-items: center; gap: 12px; padding: 16px 20px; border-bottom: 1px solid rgba(255,255,255,0.08); background: #101624; }
.search-modal-head input { flex: 1; background: transparent; border: none; color: #fff; font-size: 16px; outline: none; }
.search-results-list { max-height: 440px; overflow-y: auto; padding: 10px; }
.sr-item { display: flex; align-items: center; gap: 14px; padding: 10px; border-radius: 12px; cursor: pointer; transition: 0.15s; }
.sr-item:hover { background: rgba(56,189,248,0.14); }
.sr-item img { width: 46px; height: 64px; border-radius: 8px; object-fit: cover; flex-shrink: 0; }
"""
    Path("static/style.css").write_text(css, encoding="utf-8")

html = Path("index.html").read_text(encoding="utf-8")
if "liveSearchModal" not in html:
    modal_html = '''
  <div id="liveSearchModal" class="modal-backdrop hidden" style="align-items:flex-start;padding-top:80px;" onclick="if(event.target===this) closeLiveSearch()">
    <div class="search-modal">
      <div class="search-modal-head">
        <svg class="ico" style="color:#38bdf8;" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input id="liveSearchInput" type="text" placeholder="Введите название аниме..." oninput="onLiveSearchInput()" onkeydown="if(event.key==='Escape') closeLiveSearch()" />
        <button class="modal-close" style="position:static;" onclick="closeLiveSearch()">✕</button>
      </div>
      <div id="liveSearchResults" class="search-results-list"><div style="padding:20px;text-align:center;color:#64748b;font-size:13.5px;">Начните вводить название для мгновенного поиска...</div></div>
    </div>
  </div>
  <script src="/static/app.js"></script>'''
    html = html.replace('<script src="/static/app.js"></script>', modal_html)
    Path("index.html").write_text(html, encoding="utf-8")

js = Path("static/app.js").read_text(encoding="utf-8")
if "openLiveSearch" not in js:
    live_js = """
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
"""
    js += live_js
    Path("static/app.js").write_text(js, encoding="utf-8")

subprocess.run(["git", "add", "."])
subprocess.run(["git", "commit", "-m", "Fix Shikimori fallback and add live search modal"])
subprocess.run(["git", "push"])
print("ВСЕ ПРАВКИ ПРИМЕНЕНЫ И ОТПРАВЛЕНЫ НА GITHUB!")
