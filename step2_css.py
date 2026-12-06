from pathlib import Path

Path("static").mkdir(exist_ok=True)

CSS_1 = """@import url('https://googleapis.com');
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #080b12; color: #f1f5f9; font-family: 'Inter', sans-serif; overflow-x: hidden; -webkit-font-smoothing: antialiased; }
h1, h2, h3, .brand-text, .hero-title, .row-title { font-family: 'Montserrat', sans-serif; letter-spacing: -0.02em; }
button { cursor: pointer; border: none; font-family: inherit; }
svg.ico { width: 18px; height: 18px; stroke: currentColor; fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; }
.navbar { position: sticky; top: 0; z-index: 100; background: rgba(8, 11, 18, 0.9); backdrop-filter: blur(18px); border-bottom: 1px solid rgba(56, 189, 248, 0.12); }
.nav-inner { max-width: 1460px; margin: 0 auto; padding: 0 24px; height: 66px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.brand { display: flex; align-items: center; gap: 11px; cursor: pointer; }
.brand-text { font-size: 22px; font-weight: 900; color: #fff; }
.brand-text span { color: #38bdf8; }
.nav-icons { display: flex; align-items: center; gap: 4px; position: relative; }
.icon-btn { background: transparent; color: #94a3b8; padding: 8px 12px; border-radius: 10px; font-size: 13.5px; font-weight: 600; transition: 0.2s; display: flex; align-items: center; gap: 7px; }
.icon-btn:hover { background: rgba(56, 189, 248, 0.12); color: #fff; }
.dropdown-wrap { position: relative; }
.dropdown-menu { position: absolute; top: 46px; left: 0; width: 300px; background: #0e1422; border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 16px; padding: 8px; box-shadow: 0 24px 60px rgba(0,0,0,0.85); z-index: 200; }
.drop-item { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 11px; cursor: pointer; transition: 0.18s; text-align: left; width: 100%; background: transparent; }
.drop-item:hover { background: rgba(56, 189, 248, 0.12); }
.drop-icon { width: 34px; height: 34px; border-radius: 9px; background: #151f33; color: #38bdf8; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.drop-title { font-size: 13.5px; font-weight: 700; color: #f8fafc; }
.drop-sub { font-size: 11.5px; color: #64748b; }
.search-pill { flex: 1; max-width: 460px; display: flex; align-items: center; background: #101624; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 0 12px; height: 40px; }
.search-pill:focus-within { border-color: #06b6d4; }
.search-pill input { flex: 1; background: transparent; border: none; color: #fff; font-size: 13.5px; outline: none; padding: 0 8px; }
.kbd-hint { background: #182236; color: #64748b; font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px; }
.btn-accent { background: linear-gradient(135deg, #0284c7, #06b6d4); color: #fff; font-weight: 700; font-size: 13.5px; padding: 9px 18px; border-radius: 10px; transition: 0.2s; display: inline-flex; align-items: center; gap: 8px; }
.btn-accent:hover { filter: brightness(1.1); box-shadow: 0 0 22px rgba(6, 182, 212, 0.45); }
.btn-glass { background: rgba(255, 255, 255, 0.07); color: #fff; font-weight: 600; font-size: 13.5px; padding: 9px 18px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.1); transition: 0.2s; display: inline-flex; align-items: center; gap: 8px; }
.btn-glass:hover { background: rgba(255, 255, 255, 0.14); }
.hero-banner { position: relative; width: 100%; min-height: 460px; display: flex; align-items: center; overflow: hidden; background: #080b12; }
.hero-art { position: absolute; top: 0; right: 0; width: 68%; height: 100%; background-size: cover; background-position: center 20%; transition: 0.4s; }
.hero-fade-left { position: absolute; inset: 0; background: linear-gradient(90deg, #080b12 30%, rgba(8,11,18,0.75) 60%, rgba(8,11,18,0.15) 100%); }
.hero-fade-bottom { position: absolute; inset: 0; background: linear-gradient(0deg, #080b12 4%, transparent 35%); }
.hero-container { position: relative; z-index: 2; max-width: 1460px; width: 100%; margin: 0 auto; padding: 44px 24px 60px; }
.hero-title { font-size: 44px; font-weight: 900; color: #fff; line-height: 1.08; max-width: 660px; margin-bottom: 14px; text-transform: uppercase; }
.hero-desc { color: #cbd5e1; font-size: 14.5px; line-height: 1.6; max-width: 560px; margin-bottom: 16px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.hero-genres { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 24px; }
.genre-tag { background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.22); color: #e0f2fe; font-size: 12px; font-weight: 600; padding: 5px 13px; border-radius: 999px; }
.slider-dots { position: absolute; bottom: 18px; left: 50%; transform: translateX(-50%); z-index: 3; display: flex; gap: 8px; align-items: center; }
.dot { width: 7px; height: 7px; border-radius: 99px; background: rgba(255,255,255,0.25); cursor: pointer; transition: 0.25s; }
.dot.active { width: 22px; background: #06b6d4; }
.container { max-width: 1460px; margin: 0 auto; padding: 12px 24px 40px; }
.row-section { margin-top: 38px; }
.row-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.row-title { font-size: 22px; font-weight: 900; color: #fff; display: flex; align-items: center; gap: 10px; }
.row-controls { display: flex; align-items: center; gap: 10px; }
.see-all-btn { background: transparent; color: #94a3b8; font-size: 13.5px; font-weight: 600; padding: 6px 10px; border-radius: 8px; transition: 0.2s; }
.see-all-btn:hover { color: #fff; background: rgba(56,189,248,0.1); }
.nav-arrow { width: 32px; height: 32px; border-radius: 50%; background: #101624; border: 1px solid rgba(255,255,255,0.08); color: #e2e8f0; font-size: 16px; font-weight: 700; transition: 0.2s; }
.nav-arrow:hover { background: #06b6d4; border-color: #06b6d4; color: #fff; }
.cards-row { display: flex; gap: 18px; overflow-x: auto; padding: 4px 2px 10px; scroll-behavior: smooth; scrollbar-width: none; }
.cards-row::-webkit-scrollbar { display: none; }
"""

Path("static/style.css").write_text(CSS_1, encoding="utf-8")
print("Часть 2.1 записана!")
from pathlib import Path

CSS_2 = """
.anime-card { width: 212px; flex-shrink: 0; cursor: pointer; position: relative; z-index: 2; }
.cards-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 20px; }
.cards-grid .anime-card { width: 100%; }
.card-poster { position: relative; aspect-ratio: 2/3; border-radius: 14px; overflow: hidden; background: #101624; border: 1px solid rgba(255,255,255,0.07); margin-bottom: 10px; }
.card-poster img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.35s, filter 0.35s; }
.anime-card:hover .card-poster img { transform: scale(1.05); filter: brightness(0.65); }
.play-circle { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) scale(0.8); width: 48px; height: 48px; border-radius: 50%; background: #06b6d4; color: #fff; display: flex; align-items: center; justify-content: center; opacity: 0; transition: 0.25s; box-shadow: 0 8px 25px rgba(6, 182, 212, 0.65); }
.anime-card:hover .play-circle { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.rating-pill { position: absolute; top: 10px; left: 10px; background: rgba(8, 11, 18, 0.85); backdrop-filter: blur(6px); padding: 3px 8px; border-radius: 7px; font-size: 12px; font-weight: 800; color: #fff; display: flex; align-items: center; gap: 5px; }
.rating-star { color: #facc15; }
.card-title { font-size: 14.5px; font-weight: 700; color: #f1f5f9; margin-bottom: 4px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; transition: 0.2s; }
.anime-card:hover .card-title { color: #38bdf8; }
.card-meta { font-size: 12.5px; color: #64748b; display: flex; align-items: center; gap: 6px; }
.meta-year { color: #38bdf8; font-weight: 700; }
.top-item-wrap { position: relative; display: flex; align-items: flex-end; padding-left: 46px; flex-shrink: 0; }
.big-rank-num { position: absolute; left: -4px; bottom: 38px; font-size: 135px; font-weight: 900; line-height: 0.8; color: #0e1420; -webkit-text-stroke: 2px #1e293b; user-select: none; pointer-events: none; z-index: 1; font-family: 'Montserrat', sans-serif; }
.modal-backdrop { position: fixed; inset: 0; z-index: 500; background: rgba(4, 6, 11, 0.82); backdrop-filter: blur(10px); display: flex; align-items: center; justify-content: center; padding: 16px; }
.auth-modal { width: 100%; max-width: 820px; background: #0d121d; border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 24px; overflow: hidden; display: grid; grid-template-columns: 1fr 1.15fr; box-shadow: 0 30px 80px rgba(0, 0, 0, 0.85); position: relative; }
@media (max-width: 720px) { .auth-modal { grid-template-columns: 1fr; } .auth-left { display: none; } }
.auth-left { background: radial-gradient(circle at top left, rgba(6, 182, 212, 0.28), transparent 65%), #090d16; padding: 36px 30px; display: flex; flex-direction: column; justify-content: space-between; border-right: 1px solid rgba(255,255,255,0.06); }
.auth-perk-card { background: rgba(16, 23, 38, 0.85); border: 1px solid rgba(56, 189, 248, 0.22); border-radius: 16px; padding: 18px; }
.auth-right { padding: 36px 34px; position: relative; }
.modal-close { position: absolute; top: 18px; right: 18px; width: 32px; height: 32px; border-radius: 8px; background: rgba(255,255,255,0.06); color: #94a3b8; display: flex; align-items: center; justify-content: center; }
.input-group { margin-bottom: 14px; }
.input-label { display: block; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px; }
.input-field { width: 100%; background: #131b2c; border: 1px solid rgba(255,255,255,0.1); border-radius: 11px; padding: 11px 14px; color: #fff; font-size: 14px; outline: none; }
.input-field:focus { border-color: #06b6d4; }
.av-grid { display: flex; gap: 10px; margin-top: 6px; }
.av-opt { width: 42px; height: 42px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; display: flex; align-items: center; justify-content: center; font-weight: 900; color: #fff; font-size: 15px; }
.av-opt.selected { border-color: #38bdf8; transform: scale(1.1); }
.hidden { display: none !important; }
.panel { background: #0f1522; border: 1px solid rgba(56,189,248,0.12); border-radius: 18px; padding: 22px; margin-bottom: 24px; }
.watch-grid { display: grid; grid-template-columns: 240px 1fr; gap: 28px; }
.watch-poster { width: 100%; aspect-ratio: 2/3; object-fit: cover; border-radius: 14px; }
.player-frame { width: 100%; aspect-ratio: 16/9; background: #04060a; border-radius: 14px; border: 1px solid rgba(255,255,255,0.08); display: flex; align-items: center; justify-content: center; overflow: hidden; margin: 16px 0; }
.day-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
.day-btn { background: #162033; color: #94a3b8; padding: 6px 13px; border-radius: 9px; font-size: 12px; font-weight: 700; }
.day-btn.active { background: #06b6d4; color: #fff; }
.sched-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; margin-top: 14px; }
.sched-item { display: flex; align-items: center; gap: 12px; background: #141c2e; padding: 10px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.06); cursor: pointer; }
.sched-item img { width: 44px; height: 60px; border-radius: 8px; object-fit: cover; }
.ep-list { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 8px; }
.ep-btn { background: #162033; color: #e2e8f0; padding: 7px 14px; border-radius: 9px; font-size: 12px; font-weight: 700; flex-shrink: 0; }
.ep-btn.active { background: #06b6d4; color: #fff; }
select.list-select { width: 100%; margin-top: 12px; background: #162033; color: #fff; border: 1px solid rgba(255,255,255,0.1); padding: 10px; border-radius: 10px; font-weight: 600; }
.coll-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 18px; }
.coll-card { background: linear-gradient(135deg, #0f172a, #162238); border: 1px solid rgba(56,189,248,0.2); border-radius: 16px; padding: 22px; cursor: pointer; transition: 0.2s; }
.coll-card:hover { transform: translateY(-4px); border-color: #38bdf8; }
"""

with open("static/style.css", "a", encoding="utf-8") as f:
    f.write(CSS_2)
print("Часть 2.2 дописана! Весь style.css готов!")
