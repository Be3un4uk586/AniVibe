from pathlib import Path

Path("static").mkdir(exist_ok=True)

# 1. БЭКЕНД (server.py)
SERVER_PY = '''import hashlib
import os
import secrets
import sqlite3
from pathlib import Path
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

Path("static").mkdir(exist_ok=True)
app = FastAPI(title="TsukiTV Portal")
app.mount("/static", StaticFiles(directory="static"), name="static")

HEADERS = {"User-Agent": "TsukiTVPortal/1.0"}
SHIKI_API = "https://shikimori.one"
KODIK_TOKEN = os.getenv("KODIK_TOKEN", "")
ALLOHA_TOKEN = os.getenv("ALLOHA_TOKEN", "")
DB_PATH = "tsukitv.db"

def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                avatar TEXT DEFAULT '1',
                token TEXT
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                anime_id INTEGER NOT NULL,
                username TEXT NOT NULL,
                avatar TEXT DEFAULT '1',
                text TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

init_db()

class AuthRequest(BaseModel):
    username: str = ""
    email: str
    password: str
    avatar: str = "1"

class CommentRequest(BaseModel):
    anime_id: int
    username: str
    avatar: str = "1"
    text: str
    created_at: str

def hash_pw(pw: str) -> str:
    return hashlib.sha256(pw.encode("utf-8")).hexdigest()

@app.get("/")
async def index():
    return FileResponse("index.html")

@app.post("/api/register")
async def register(data: AuthRequest):
    uname = data.username.strip() or data.email.split("@")[0]
    email = data.email.strip().lower()
    if len(data.password) < 4:
        raise HTTPException(status_code=400, detail="Пароль от 4 символов")
    token = secrets.token_hex(16)
    try:
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO users (username, email, password_hash, avatar, token) VALUES (?, ?, ?, ?, ?)",
                (uname, email, hash_pw(data.password), data.avatar, token)
            )
        return {"username": uname, "email": email, "avatar": data.avatar, "token": token}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=400, detail="Email или ник уже заняты")

@app.post("/api/login")
async def login(data: AuthRequest):
    email = data.email.strip().lower()
    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute(
            "SELECT username, email, password_hash, avatar FROM users WHERE email = ? OR username = ?",
            (email, data.email.strip())
        ).fetchone()
        if not row or row[2] != hash_pw(data.password):
            raise HTTPException(status_code=401, detail="Неверный логин или пароль")
        token = secrets.token_hex(16)
        conn.execute("UPDATE users SET token = ? WHERE email = ?", (token, row[1]))
        return {"username": row[0], "email": row[1], "avatar": row[3] or "1", "token": token}

@app.get("/api/leaderboard")
async def leaderboard():
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT username, COUNT(*) as cnt FROM comments GROUP BY username ORDER BY cnt DESC LIMIT 15"
        ).fetchall()
        return [{"username": r[0], "comments": r[1]} for r in rows]

@app.get("/api/player/{anime_id}")
async def get_multiplayer(anime_id: int, title: str = ""):
    sources = []
    async with httpx.AsyncClient(timeout=10.0, headers=HEADERS) as client:
        if KODIK_TOKEN:
            try:
                r = await client.get(
                    "https://kodikapi.com",
                    params={"token": KODIK_TOKEN, "shikimori_id": anime_id, "with_material_data": "false"}
                )
                results = r.json().get("results", [])
                if results:
                    link = results[0].get("link", "")
                    if link.startswith("//"):
                        link = "https:" + link
                    dubs, seen = [], set()
                    for item in results:
                        tr = item.get("translation", {}).get("title", "Озвучка")
                        tl = item.get("link", "")
                        if tl.startswith("//"):
                            tl = "https:" + tl
                        if tr not in seen and tl:
                            seen.add(tr)
                            dubs.append({"title": tr, "url": tl})
                    sources.append({"id": "kodik", "name": "Плеер Kodik", "type": "iframe", "url": link, "dubs": dubs})
            except Exception:
                pass

        if title:
            try:
                r_lib = await client.get("https://anilibria.tv", params={"search": title, "limit": 1})
                lib_list = r_lib.json().get("list", [])
                if lib_list:
                    t_data = lib_list[0]
                    host = t_data.get("player", {}).get("host", "cache.libria.fun")
                    eps_dict = t_data.get("player", {}).get("list", {})
                    episodes = []
                    for ep_num, ep_info in sorted(eps_dict.items(), key=lambda x: float(x[0])):
                        hls = ep_info.get("hls", {})
                        stream = hls.get("fhd") or hls.get("hd") or hls.get("sd")
                        if stream:
                            episodes.append({"ep": ep_num, "url": f"https://{host}{stream}"})
                    if episodes:
                        sources.append({"id": "anilibria", "name": "Плеер AniLibria", "type": "hls", "episodes": episodes})
            except Exception:
                pass

        if ALLOHA_TOKEN:
            try:
                r_al = await client.get("https://alloha.tv", params={"token": ALLOHA_TOKEN, "shikimori_id": anime_id})
                al_data = r_al.json().get("data", {})
                if al_data and al_data.get("iframe"):
                    sources.append({"id": "alloha", "name": "Плеер Alloha", "type": "iframe", "url": al_data["iframe"], "dubs": []})
            except Exception:
                pass

    return {"sources": sources}

@app.get("/api/comments/{anime_id}")
async def get_comments(anime_id: int):
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT username, avatar, text, created_at FROM comments WHERE anime_id = ? ORDER BY id DESC",
            (anime_id,)
        ).fetchall()
        return [{"username": r[0], "avatar": r[1], "text": r[2], "date": r[3]} for r in rows]

@app.post("/api/comments")
async def add_comment(data: CommentRequest):
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO comments (anime_id, username, avatar, text, created_at) VALUES (?, ?, ?, ?, ?)",
            (data.anime_id, data.username, data.avatar, data.text, data.created_at)
        )
    return {"ok": True}

@app.get("/api/animes")
async def get_animes(order: str = "popularity", status: str = "", genre: str = "", search: str = "", limit: int = 20):
    params = {"order": order, "limit": limit}
    if status: params["status"] = status
    if genre: params["genre"] = genre
    if search: params["search"] = search
    async with httpx.AsyncClient(timeout=12.0, headers=HEADERS) as client:
        r = await client.get(f"{SHIKI_API}/animes", params=params)
        return JSONResponse(content=r.json())

@app.get("/api/animes/{anime_id}")
async def get_anime_detail(anime_id: int):
    async with httpx.AsyncClient(timeout=12.0, headers=HEADERS) as client:
        r = await client.get(f"{SHIKI_API}/animes/{anime_id}")
        return JSONResponse(content=r.json())

@app.get("/api/calendar")
async def get_calendar():
    async with httpx.AsyncClient(timeout=12.0, headers=HEADERS) as client:
        r = await client.get(f"{SHIKI_API}/calendar")
        return JSONResponse(content=r.json())
'''

Path("server.py").write_text(SERVER_PY, encoding="utf-8")
print("1/3: server.py готов!")
