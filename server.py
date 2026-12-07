import asyncio
import hashlib
import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

Path("static").mkdir(exist_ok=True)
app = FastAPI(title="TsukiTV Portal")
app.mount("/static", StaticFiles(directory="static"), name="static")

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
HEADERS = {"User-Agent": UA, "Accept": "application/json"}

SHIKI_HOSTS = ["https://shikimori.one", "https://shikimori.me"]
SHIKI_IMG = "https://shikimori.one"
JIKAN_API = "https://api.jikan.moe/v4"
ANILIBRIA_API = "https://api.anilibria.tv/v3"
SHIKI_TIMEOUT = 4.0
FALLBACK_TIMEOUT = 5.0

KODIK_TOKEN = os.getenv("KODIK_TOKEN", "")
ALLOHA_TOKEN = os.getenv("ALLOHA_TOKEN", "")
DB_PATH = "tsukitv.db"


# ----------------------------------------------------------------------------
# База данных
# ----------------------------------------------------------------------------
def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                avatar TEXT DEFAULT '1',
                token TEXT,
                status TEXT DEFAULT ''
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
        conn.execute("""
            CREATE TABLE IF NOT EXISTS lists (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL,
                anime_id INTEGER NOT NULL,
                status TEXT NOT NULL,
                anime TEXT NOT NULL,
                UNIQUE(username, anime_id)
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS friends (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_from TEXT NOT NULL,
                user_to TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                UNIQUE(user_from, user_to)
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS clans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                tag TEXT NOT NULL,
                owner TEXT NOT NULL,
                description TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS clan_members (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                clan_id INTEGER NOT NULL,
                username TEXT NOT NULL UNIQUE,
                role TEXT DEFAULT 'member',
                joined_at TEXT NOT NULL
            )
        """)
        # миграция старых баз без колонки status
        for ddl in ["ALTER TABLE users ADD COLUMN status TEXT DEFAULT ''"]:
            try:
                conn.execute(ddl)
            except sqlite3.OperationalError:
                pass


init_db()


# ----------------------------------------------------------------------------
# Модели
# ----------------------------------------------------------------------------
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


class ProfileUpdate(BaseModel):
    token: str
    avatar: str = None
    status: str = None


class ListRequest(BaseModel):
    token: str
    anime_id: int
    status: str
    anime: dict


class FriendRequest(BaseModel):
    token: str
    username: str


class ClanCreate(BaseModel):
    token: str
    name: str
    tag: str = ""
    description: str = ""


class ClanJoin(BaseModel):
    token: str
    clan_id: int


def hash_pw(pw: str) -> str:
    return hashlib.sha256(pw.encode("utf-8")).hexdigest()


def user_by_token(conn, token: str):
    if not token:
        return None
    return conn.execute(
        "SELECT username, email, avatar, status FROM users WHERE token = ?", (token,)
    ).fetchone()


# ----------------------------------------------------------------------------
# Главная и авторизация
# ----------------------------------------------------------------------------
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
                "INSERT INTO users (username, email, password_hash, avatar, token, status) VALUES (?, ?, ?, ?, ?, ?)",
                (uname, email, hash_pw(data.password), data.avatar, token, ""),
            )
        return {"username": uname, "email": email, "avatar": data.avatar, "status": "", "token": token}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=400, detail="Email или ник уже заняты")


@app.post("/api/login")
async def login(data: AuthRequest):
    email = data.email.strip().lower()
    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute(
            "SELECT username, email, password_hash, avatar, status FROM users WHERE email = ? OR username = ?",
            (email, data.email.strip()),
        ).fetchone()
        if not row or row[2] != hash_pw(data.password):
            raise HTTPException(status_code=401, detail="Неверный логин или пароль")
        token = secrets.token_hex(16)
        conn.execute("UPDATE users SET token = ? WHERE email = ?", (token, row[1]))
        return {"username": row[0], "email": row[1], "avatar": row[3] or "1", "status": row[4] or "", "token": token}


# ----------------------------------------------------------------------------
# Профиль, списки, друзья, кланы
# ----------------------------------------------------------------------------
@app.post("/api/profile/update")
async def update_profile(data: ProfileUpdate):
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, data.token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        username = row[0]
        avatar = data.avatar if data.avatar is not None else row[2]
        status = data.status if data.status is not None else row[3]
        conn.execute("UPDATE users SET avatar = ?, status = ? WHERE username = ?", (avatar, status, username))
        return {"ok": True, "avatar": avatar, "status": status}


@app.get("/api/profile")
async def get_profile(token: str = ""):
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        username, email, avatar, status = row
        lists = conn.execute(
            "SELECT anime_id, status, anime FROM lists WHERE username = ? ORDER BY id DESC", (username,)
        ).fetchall()
        incoming = conn.execute(
            "SELECT user_from FROM friends WHERE user_to = ? AND status = 'pending'", (username,)
        ).fetchall()
        outgoing = conn.execute(
            "SELECT user_to FROM friends WHERE user_from = ? AND status = 'pending'", (username,)
        ).fetchall()
        accepted = conn.execute(
            "SELECT user_from, user_to FROM friends WHERE (user_from = ? OR user_to = ?) AND status = 'accepted'",
            (username, username),
        ).fetchall()

        def av(name):
            r = conn.execute("SELECT avatar, status FROM users WHERE username = ?", (name,)).fetchone()
            return {"username": name, "avatar": (r[0] if r else "1") or "1", "status": (r[1] if r else "") or ""}

        friends = [av(a if b == username else b) for a, b in accepted]
        clan_row = conn.execute(
            "SELECT clan_id, role FROM clan_members WHERE username = ?", (username,)
        ).fetchone()
        clan = None
        if clan_row:
            c = conn.execute(
                "SELECT id, name, tag, owner, description FROM clans WHERE id = ?", (clan_row[0],)
            ).fetchone()
            if c:
                members = conn.execute(
                    "SELECT username, role FROM clan_members WHERE clan_id = ? ORDER BY joined_at", (c[0],)
                ).fetchall()
                clan = {"id": c[0], "name": c[1], "tag": c[2], "owner": c[3], "description": c[4],
                        "role": clan_row[1], "members": [{"username": m[0], "role": m[1]} for m in members]}
        return {
            "username": username,
            "email": email,
            "avatar": avatar or "1",
            "status": status or "",
            "lists": [{"anime_id": r[0], "status": r[1], "anime": _load_json(r[2])} for r in lists],
            "friends": friends,
            "incoming": [{"username": r[0], "avatar": av(r[0])["avatar"]} for r in incoming],
            "outgoing": [r[0] for r in outgoing],
            "clan": clan,
        }


def _load_json(raw):
    import json
    try:
        return json.loads(raw)
    except Exception:
        return {}


@app.post("/api/lists")
async def save_list(data: ListRequest):
    import json
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, data.token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        username = row[0]
        if not data.status:
            conn.execute("DELETE FROM lists WHERE username = ? AND anime_id = ?", (username, data.anime_id))
        else:
            conn.execute(
                "INSERT INTO lists (username, anime_id, status, anime) VALUES (?, ?, ?, ?) "
                "ON CONFLICT(username, anime_id) DO UPDATE SET status = excluded.status, anime = excluded.anime",
                (username, data.anime_id, data.status, json.dumps(data.anime, ensure_ascii=False)),
            )
        return {"ok": True}


@app.post("/api/friends/request")
async def friend_request(data: FriendRequest):
    target = data.username.strip()
    if not target:
        raise HTTPException(status_code=400, detail="Укажите ник")
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, data.token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        me = row[0]
        if me == target:
            raise HTTPException(status_code=400, detail="Нельзя добавить себя")
        if not conn.execute("SELECT 1 FROM users WHERE username = ?", (target,)).fetchone():
            raise HTTPException(status_code=404, detail="Пользователь не найден")
        conn.execute(
            "INSERT OR IGNORE INTO friends (user_from, user_to, status) VALUES (?, ?, 'pending')", (me, target)
        )
        return {"ok": True}


@app.post("/api/friends/accept")
async def friend_accept(data: FriendRequest):
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, data.token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        conn.execute(
            "UPDATE friends SET status = 'accepted' WHERE user_to = ? AND user_from = ?", (row[0], data.username)
        )
        return {"ok": True}


@app.post("/api/friends/remove")
async def friend_remove(data: FriendRequest):
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, data.token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        me = row[0]
        conn.execute(
            "DELETE FROM friends WHERE (user_from = ? AND user_to = ?) OR (user_from = ? AND user_to = ?)",
            (me, data.username, data.username, me),
        )
        return {"ok": True}


@app.get("/api/clans")
async def list_clans():
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT c.id, c.name, c.tag, c.owner, c.description, COUNT(m.id) "
            "FROM clans c LEFT JOIN clan_members m ON m.clan_id = c.id "
            "GROUP BY c.id ORDER BY COUNT(m.id) DESC, c.id ASC LIMIT 50"
        ).fetchall()
        return [{"id": r[0], "name": r[1], "tag": r[2], "owner": r[3], "description": r[4] or "",
                 "members": r[5]} for r in rows]


@app.get("/api/clans/{clan_id}")
async def clan_detail(clan_id: int):
    with sqlite3.connect(DB_PATH) as conn:
        c = conn.execute(
            "SELECT id, name, tag, owner, description FROM clans WHERE id = ?", (clan_id,)
        ).fetchone()
        if not c:
            raise HTTPException(status_code=404, detail="Клан не найден")
        members = conn.execute(
            "SELECT username, role FROM clan_members WHERE clan_id = ? ORDER BY joined_at", (clan_id,)
        ).fetchall()
        return {"id": c[0], "name": c[1], "tag": c[2], "owner": c[3], "description": c[4] or "",
                "members": [{"username": m[0], "role": m[1]} for m in members]}


@app.post("/api/clans/create")
async def clan_create(data: ClanCreate):
    name = data.name.strip()
    if len(name) < 3:
        raise HTTPException(status_code=400, detail="Название от 3 символов")
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, data.token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        me = row[0]
        if conn.execute("SELECT 1 FROM clan_members WHERE username = ?", (me,)).fetchone():
            raise HTTPException(status_code=400, detail="Вы уже состоите в клане")
        try:
            cur = conn.execute(
                "INSERT INTO clans (name, tag, owner, description, created_at) VALUES (?, ?, ?, ?, ?)",
                (name, data.tag.strip() or name[:3].upper(), me, data.description.strip(),
                 datetime.now(timezone.utc).isoformat()),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=400, detail="Клан с таким названием уже есть")
        conn.execute(
            "INSERT INTO clan_members (clan_id, username, role, joined_at) VALUES (?, ?, 'leader', ?)",
            (cur.lastrowid, me, datetime.now(timezone.utc).isoformat()),
        )
        return {"ok": True, "clan_id": cur.lastrowid}


@app.post("/api/clans/join")
async def clan_join(data: ClanJoin):
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, data.token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        me = row[0]
        if conn.execute("SELECT 1 FROM clan_members WHERE username = ?", (me,)).fetchone():
            raise HTTPException(status_code=400, detail="Вы уже состоите в клане")
        if not conn.execute("SELECT 1 FROM clans WHERE id = ?", (data.clan_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Клан не найден")
        conn.execute(
            "INSERT INTO clan_members (clan_id, username, role, joined_at) VALUES (?, ?, 'member', ?)",
            (data.clan_id, me, datetime.now(timezone.utc).isoformat()),
        )
        return {"ok": True}


@app.post("/api/clans/leave")
async def clan_leave(data: ProfileUpdate):
    with sqlite3.connect(DB_PATH) as conn:
        row = user_by_token(conn, data.token)
        if not row:
            raise HTTPException(status_code=401, detail="Не авторизован")
        conn.execute("DELETE FROM clan_members WHERE username = ?", (row[0],))
        return {"ok": True}


# ----------------------------------------------------------------------------
# Комментарии и лидерборд
# ----------------------------------------------------------------------------
@app.get("/api/leaderboard")
async def leaderboard():
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT username, COUNT(*) as cnt FROM comments GROUP BY username ORDER BY cnt DESC LIMIT 15"
        ).fetchall()
        return [{"username": r[0], "comments": r[1]} for r in rows]


@app.get("/api/comments/{anime_id}")
async def get_comments(anime_id: int):
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT username, avatar, text, created_at FROM comments WHERE anime_id = ? ORDER BY id DESC",
            (anime_id,),
        ).fetchall()
        return [{"username": r[0], "avatar": r[1], "text": r[2], "date": r[3]} for r in rows]


@app.post("/api/comments")
async def add_comment(data: CommentRequest):
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO comments (anime_id, username, avatar, text, created_at) VALUES (?, ?, ?, ?, ?)",
            (data.anime_id, data.username, data.avatar, data.text, data.created_at),
        )
    return {"ok": True}


# ----------------------------------------------------------------------------
# Каталог: Shikimori + резерв Jikan
# ----------------------------------------------------------------------------
async def shiki_get(endpoint: str, params: dict = None):
    """Быстрый запрос к Shikimori с жёстким общим таймаутом (4 сек).

    На серверах в РФ shikimori.one часто недоступен/висит по таймауту,
    поэтому весь запрос (по обоим зеркалам) ограничен SHIKI_TIMEOUT.
    """
    async def _attempt():
        async with httpx.AsyncClient(timeout=SHIKI_TIMEOUT, headers=HEADERS, follow_redirects=True) as client:
            for host in SHIKI_HOSTS:
                try:
                    r = await client.get(f"{host}{endpoint}", params=params)
                    if r.status_code == 200:
                        return r.json()
                except Exception:
                    continue
        return None

    try:
        return await asyncio.wait_for(_attempt(), timeout=SHIKI_TIMEOUT)
    except Exception:
        return None


async def jikan_get(endpoint: str, params: dict = None):
    """Резервное открытое API (MyAnimeList/Jikan) без токена."""
    for _ in range(2):
        try:
            async with httpx.AsyncClient(timeout=FALLBACK_TIMEOUT, headers=HEADERS, follow_redirects=True) as client:
                r = await client.get(f"{JIKAN_API}{endpoint}", params=params)
                if r.status_code == 200:
                    return r.json()
                if r.status_code == 429:
                    await asyncio.sleep(0.6)
                    continue
        except Exception:
            await asyncio.sleep(0.2)
    return None


async def anilibria_get(endpoint: str, params: dict = None):
    """Резервное API AniLibria (доступно из РФ, без токенов)."""
    try:
        async with httpx.AsyncClient(timeout=FALLBACK_TIMEOUT, headers=HEADERS, follow_redirects=True) as client:
            r = await client.get(f"{ANILIBRIA_API}{endpoint}", params=params)
            if r.status_code == 200:
                return r.json()
    except Exception:
        pass
    return None


def _abs(u):
    if not u:
        return ""
    return u if u.startswith("http") else SHIKI_IMG + u


def normalize_shiki(a: dict) -> dict:
    img = a.get("image") or {}
    orig = _abs(img.get("original"))
    prev = _abs(img.get("preview") or img.get("original"))
    return {
        "id": a.get("id"),
        "name": a.get("name") or "",
        "russian": a.get("russian") or a.get("name") or "",
        "image": {"original": orig, "preview": prev or orig},
        "kind": a.get("kind") or "tv",
        "score": a.get("score") or "0.0",
        "status": a.get("status") or "",
        "episodes": a.get("episodes") or 0,
        "episodes_aired": a.get("episodes_aired") or 0,
        "aired_on": a.get("aired_on") or "",
        "description": a.get("description") or "",
        "genres": [{"name": g.get("name"), "russian": g.get("russian") or g.get("name")}
                   for g in (a.get("genres") or [])],
        "videos": a.get("videos") or [],
        "source": "shikimori",
    }


def normalize_jikan(a: dict) -> dict:
    images = a.get("images") or {}
    jpg = images.get("jpg") or {}
    webp = images.get("webp") or {}
    big = webp.get("large_image_url") or jpg.get("large_image_url") or jpg.get("image_url") or ""
    small = webp.get("image_url") or jpg.get("image_url") or big
    aired = a.get("aired") or {}
    videos = []
    trailer = a.get("trailer") or {}
    embed = trailer.get("embed_url") or ""
    if embed:
        videos.append({"id": "trailer", "url": trailer.get("url"), "name": "Трейлер",
                       "player_url": embed, "kind": "pv"})
    status = (a.get("status") or "").lower()
    return {
        "id": a.get("mal_id"),
        "name": a.get("title") or "",
        "russian": a.get("title_english") or a.get("title") or "",
        "image": {"original": big, "preview": small or big},
        "kind": (a.get("type") or "tv").lower(),
        "score": str(a.get("score") or "0.0"),
        "status": "ongoing" if status.startswith("currently") else "released",
        "episodes": a.get("episodes") or 0,
        "episodes_aired": a.get("episodes") or 0,
        "aired_on": (aired.get("from") or "")[:10],
        "description": a.get("synopsis") or "",
        "genres": [{"name": g.get("name"), "russian": g.get("name")} for g in (a.get("genres") or [])],
        "videos": videos,
        "source": "jikan",
    }


def normalize_anilibria(a: dict) -> dict:
    names = a.get("names") or {}
    posters = a.get("posters") or {}

    def _p(key):
        v = posters.get(key)
        if isinstance(v, dict):
            return v.get("url") or ""
        return v or ""

    big = _p("big") or _p("medium") or _p("small")
    small = _p("medium") or _p("small") or big
    status_obj = a.get("status") or {}
    status_code = status_obj.get("code") if isinstance(status_obj, dict) else status_obj
    ongoing = status_code == 1
    type_obj = a.get("type") or {}
    kind = "tv"
    if isinstance(type_obj, dict):
        fs = (type_obj.get("full_string") or type_obj.get("string") or "").lower()
        if "фильм" in fs or "movie" in fs:
            kind = "movie"
        elif "ova" in fs:
            kind = "ova"
        elif "ona" in fs:
            kind = "ona"
        elif "спешл" in fs or "special" in fs:
            kind = "special"
    season = a.get("season") or {}
    year = season.get("year") if isinstance(season, dict) else None
    player = a.get("player") or {}
    eps_map = player.get("list") if isinstance(player, dict) else None
    total = len(eps_map) if isinstance(eps_map, dict) else 0
    return {
        "id": a.get("id"),
        "name": names.get("en") or names.get("ru") or "",
        "russian": names.get("ru") or names.get("en") or "",
        "image": {"original": big, "preview": small or big},
        "kind": kind,
        "score": str(a.get("score") or "0.0"),
        "status": "ongoing" if ongoing else "released",
        "episodes": total,
        "episodes_aired": total,
        "aired_on": (f"{year}-01-01" if year else ""),
        "description": a.get("description") or "",
        "genres": [{"name": g, "russian": g} for g in (a.get("genres") or [])],
        "videos": [],
        "source": "anilibria",
    }


JIKAN_ORDER = {
    "popularity": ("members", "desc"),
    "ranked": ("score", "desc"),
    "aired_on": ("start_date", "desc"),
    "favorites": ("favorites", "desc"),
}

WEEKDAYS = {"monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3, "friday": 4, "saturday": 5, "sunday": 6}


def _next_air_iso(day_name: str, time_str: str):
    key = (day_name or "").strip().lower().rstrip("s")
    if key not in WEEKDAYS:
        return None
    now = datetime.now(timezone.utc)
    days_ahead = (WEEKDAYS[key] - now.weekday()) % 7
    dt = now + timedelta(days=days_ahead)
    hh, mm = 0, 0
    if time_str and ":" in time_str:
        try:
            hh, mm = map(int, time_str.split(":")[:2])
        except Exception:
            hh, mm = 0, 0
    return dt.replace(hour=hh, minute=mm, second=0, microsecond=0).isoformat()


async def _anilibria_catalog(order: str, status: str, genre: str, search: str, limit: int):
    limit = max(1, min(int(limit or 20), 50))
    if order == "random":
        data = await anilibria_get("/title/random")
        if isinstance(data, dict) and data.get("id"):
            return [normalize_anilibria(data)]
        return []
    if search:
        data = await anilibria_get("/title/search", {"search": search, "limit": limit})
    else:
        data = await anilibria_get("/title/updates", {"limit": limit})
    items = (data or {}).get("list") if isinstance(data, dict) else None
    out = [normalize_anilibria(a) for a in (items or [])]
    if status == "ongoing":
        ongoing = [a for a in out if a.get("status") == "ongoing"]
        if ongoing:
            out = ongoing
    return out


async def _anilibria_detail(title: str):
    if not title:
        return None
    data = await anilibria_get("/title/search", {"search": title, "limit": 1})
    items = (data or {}).get("list") or []
    if not items:
        return None
    return normalize_anilibria(items[0])


@app.get("/api/animes")
async def get_animes(order: str = "popularity", status: str = "", genre: str = "", search: str = "", limit: int = 20):
    params = {"order": order, "limit": limit}
    if status:
        params["status"] = status
    if genre:
        params["genre"] = genre
    if search:
        params["search"] = search

    # 1) Быстрый запрос к Shikimori (жёсткий таймаут 4 сек)
    data = await shiki_get("/animes", params)
    if isinstance(data, list) and data:
        return JSONResponse([normalize_shiki(a) for a in data])

    # 2) Резерв: Jikan (открытое API без токена)
    if order == "random":
        data = await jikan_get("/random/anime")
        if data and data.get("data"):
            return JSONResponse([normalize_jikan(data["data"])])

    jparams = {"limit": min(limit, 25), "sfw": "true"}
    if search:
        jparams["q"] = search
    if genre:
        jparams["genres"] = genre
    if status == "ongoing":
        jparams["status"] = "airing"
    elif status:
        jparams["status"] = status
    ob, sort = JIKAN_ORDER.get(order, ("members", "desc"))
    if ob:
        jparams["order_by"] = ob
        jparams["sort"] = sort
    data = await jikan_get("/anime", jparams)
    items = (data or {}).get("data") or []
    if not items and genre:
        jparams.pop("genres", None)
        data = await jikan_get("/anime", jparams)
        items = (data or {}).get("data") or []
    if items:
        return JSONResponse([normalize_jikan(a) for a in items])

    # 3) Резерв: AniLibria (доступно из РФ, без токенов)
    return JSONResponse(await _anilibria_catalog(order, status, genre, search, limit))


@app.get("/api/animes/{anime_id}")
async def get_anime_detail(anime_id: int, title: str = ""):
    data = await shiki_get(f"/animes/{anime_id}")
    if isinstance(data, dict) and data.get("id"):
        return JSONResponse(normalize_shiki(data))
    data = await jikan_get(f"/anime/{anime_id}/full")
    if data and data.get("data"):
        return JSONResponse(normalize_jikan(data["data"]))
    # Резерв: AniLibria (по названию, если клиент его передал)
    lib = await _anilibria_detail(title)
    if lib:
        lib["id"] = anime_id
        return JSONResponse(lib)
    return JSONResponse({})


@app.get("/api/calendar")
async def get_calendar():
    data = await shiki_get("/calendar")
    if isinstance(data, list) and data:
        out = []
        for x in data:
            a = x.get("anime") or {}
            out.append({
                "next_episode": x.get("next_episode"),
                "next_episode_at": x.get("next_episode_at"),
                "anime": normalize_shiki(a) if a else {},
            })
        return JSONResponse(out)

    # Резерв 1: Jikan (строим расписание из выходящих сейчас)
    data = await jikan_get("/seasons/now", {"limit": 25, "sfw": "true"})
    items = (data or {}).get("data") or []
    out = []
    for a in items:
        b = a.get("broadcast") or {}
        out.append({
            "next_episode": a.get("episodes") or 1,
            "next_episode_at": _next_air_iso(b.get("day"), b.get("time")),
            "anime": normalize_jikan(a),
        })
    if out:
        return JSONResponse(out)

    # Резерв 2: AniLibria (последние обновления, доступно из РФ)
    lib = await anilibria_get("/title/updates", {"limit": 24})
    for a in ((lib or {}).get("list") or []):
        ts = a.get("updated_at")
        iso = None
        try:
            if ts:
                iso = datetime.fromtimestamp(int(ts), tz=timezone.utc).isoformat()
        except Exception:
            iso = None
        norm = normalize_anilibria(a)
        out.append({
            "next_episode": norm.get("episodes") or 1,
            "next_episode_at": iso,
            "anime": norm,
        })
    return JSONResponse(out)


# ----------------------------------------------------------------------------
# Мультиплеер: Kodik / AniLibria / Alloha / Трейлер
# ----------------------------------------------------------------------------
def _kodik_episodes(item: dict):
    eps = []
    seasons = item.get("seasons")
    if isinstance(seasons, dict):
        for _sn, epmap in seasons.items():
            if isinstance(epmap, dict):
                for en, ep in epmap.items():
                    link = (ep or {}).get("link", "")
                    if link.startswith("//"):
                        link = "https:" + link
                    if link:
                        eps.append({"ep": en, "url": link})
    if not eps:
        series = item.get("series")
        if isinstance(series, list):
            for i, ep in enumerate(series):
                link = (ep or {}).get("link") or (ep or {}).get("url") or ""
                if link.startswith("//"):
                    link = "https:" + link
                if link:
                    eps.append({"ep": (ep or {}).get("episode") or i + 1, "url": link})
    return eps


async def _kodik_source(client, anime_id):
    if not KODIK_TOKEN:
        return None
    try:
        r = await client.get("https://kodikapi.com/search", params={
            "token": KODIK_TOKEN, "shikimori_id": anime_id,
            "with_episodes": "true", "with_material_data": "false", "limit": "50",
        })
        results = r.json().get("results", [])
        if not results:
            return None
        dubs, seen = [], set()
        for item in results:
            link = item.get("link", "")
            if link.startswith("//"):
                link = "https:" + link
            tr = (item.get("translation") or {}).get("title") or "Озвучка"
            if not link or tr in seen:
                continue
            seen.add(tr)
            dubs.append({"title": tr, "url": link, "quality": item.get("quality"),
                         "episodes": _kodik_episodes(item)})
        if not dubs:
            return None
        return {"id": "kodik", "name": "Kodik", "type": "iframe", "url": dubs[0]["url"], "dubs": dubs}
    except Exception:
        return None


def _ep_key(value):
    try:
        return float(value)
    except Exception:
        return 0.0


async def _anilibria_source(client, title):
    if not title:
        return None
    try:
        r = await client.get(f"{ANILIBRIA_API}/title/search",
                             params={"search": title, "limit": 5})
        lst = (r.json() or {}).get("list") or []
    except Exception:
        return None
    if not lst:
        return None
    t = lst[0]
    player = t.get("player") or {}
    host = player.get("host") or "cache.libria.fun"
    eps_map = player.get("list") or {}
    episodes = []
    if isinstance(eps_map, dict):
        for ep_num, info in eps_map.items():
            hls = (info or {}).get("hls")
            stream = ""
            if isinstance(hls, dict):
                stream = hls.get("fhd") or hls.get("hd") or hls.get("sd") or ""
            elif isinstance(hls, str):
                stream = hls
            if stream:
                url = stream if stream.startswith("http") else f"https://{host}{stream}"
                episodes.append({"ep": ep_num, "url": url})
    episodes.sort(key=lambda e: _ep_key(e["ep"]))
    if not episodes:
        return None
    return {"id": "anilibria", "name": "AniLibria", "type": "hls", "episodes": episodes,
            "dubs": [{"title": "AniLibria", "episodes": episodes}]}


async def _alloha_source(client, anime_id):
    if not ALLOHA_TOKEN:
        return None
    try:
        r = await client.get("https://api.alloha.tv/",
                             params={"token": ALLOHA_TOKEN, "shikimori_id": anime_id})
        data = (r.json() or {}).get("data") or {}
        if not data.get("iframe"):
            return None
        dubs = []
        for tr in (data.get("translations") or []):
            if isinstance(tr, dict) and tr.get("iframe"):
                dubs.append({"title": tr.get("name") or tr.get("translation") or "Озвучка",
                             "url": tr["iframe"], "episodes": []})
        return {"id": "alloha", "name": "Alloha", "type": "iframe", "url": data["iframe"], "dubs": dubs}
    except Exception:
        return None


async def _trailer_url(anime_id, mal_id, trailer):
    if trailer:
        return trailer
    data = await shiki_get(f"/animes/{anime_id}")
    if isinstance(data, dict):
        for v in (data.get("videos") or []):
            pu = v.get("player_url") or ""
            if pu:
                return pu if pu.startswith("http") else "https:" + pu
    if mal_id:
        d = await jikan_get(f"/anime/{mal_id}/full")
        if d and d.get("data"):
            tr = (d["data"].get("trailer") or {})
            if tr.get("embed_url"):
                return tr["embed_url"]
    return ""


@app.get("/api/player/{anime_id}")
async def get_multiplayer(anime_id: int, title: str = "", mal_id: int = 0, trailer: str = ""):
    sources = []
    async with httpx.AsyncClient(timeout=12.0, headers=HEADERS, follow_redirects=True) as client:
        kodik = await _kodik_source(client, anime_id)
        if kodik:
            sources.append(kodik)
        libria = await _anilibria_source(client, title)
        if libria:
            sources.append(libria)
        alloha = await _alloha_source(client, anime_id)
        if alloha:
            sources.append(alloha)

    tr = await _trailer_url(anime_id, mal_id, trailer)
    if tr:
        sources.append({"id": "trailer", "name": "Трейлер", "type": "iframe", "url": tr, "dubs": []})
    return {"sources": sources}
