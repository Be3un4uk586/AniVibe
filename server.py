import httpx
from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path

Path("static").mkdir(exist_ok=True)

app = FastAPI(title="AniVibe Portal")
app.mount("/static", StaticFiles(directory="static"), name="static")

HEADERS = {"User-Agent": "AniVibePortal/1.0"}
SHIKI_API = "https://shikimori.one/api"

@app.get("/")
async def index():
    return FileResponse("index.html")

@app.get("/api/animes")
async def get_animes(
    order: str = "popularity",
    status: str = "",
    genre: str = "",
    search: str = "",
    limit: int = 20
):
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
