import hashlib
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
DB_PATH = "tsukitv.db"

def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                token TEXT
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                anime_id INTEGER NOT NULL,
                username TEXT NOT NULL,
                text TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

init_db()

class AuthRequest(BaseModel):
    username: str = ""
    email: str
    password: str

class CommentRequest(BaseModel):
    anime_id: int
    username: str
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
        raise HTTPException(status_code=400, detail="Пароль должен быть не короче 4 символов")
    token = secrets.token_hex(16)
    try:
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO users (username, email, password_hash, token) VALUES (?, ?, ?, ?)",
                (uname, email, hash_pw(data.password), token)
            )
        return {"username": uname, "email": email, "token": token}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=400, detail="Пользователь с таким Email или ником уже существует")

@app.post("/api/login")
async def login(data: AuthRequest):
    email = data.email.strip().lower()
    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute(
            "SELECT username, email, password_hash FROM users WHERE email = ? OR username = ?",
            (email, data.email.strip())
        ).fetchone()
        if not row or row[2] != hash_pw(data.password):
            raise HTTPException(status_code=401, detail="Неверный логин или пароль")
        token = secrets.token_hex(16)
        conn.execute("UPDATE users SET token = ? WHERE email = ?", (token, row[1]))
        return {"username": row[0], "email": row[1], "token": token}

@app.get("/api/comments/{anime_id}")
async def get_comments(anime_id: int):
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT username, text, created_at FROM comments WHERE anime_id = ? ORDER BY id DESC",
            (anime_id,)
        ).fetchall()
        return [{"username": r[0], "text": r[1], "date": r[2]} for r in rows]

@app.post("/api/comments")
async def add_comment(data: CommentRequest):
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO comments (anime_id, username, text, created_at) VALUES (?, ?, ?, ?)",
            (data.anime_id, data.username, data.text, data.created_at)
        )
    return {"ok": True}

@app.get("/api/animes")
async def get_animes(order: str = "popularity", status: str = "", genre: str = "", search: str = "", limit: int = 20):
    params = {"order": order, "limit": limit}
    if status:
        params["status"] = status
    if genre:
        params["genre"] = genre
    if search:
        params["search"] = search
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
