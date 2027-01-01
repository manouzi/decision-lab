"""Application FastAPI : API locale + interface statique (sans étape de build)."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from decision_lab import __version__, config
from decision_lab.api import routeurs
from decision_lab.securite import ProtectionLocale
from decision_lab.stockage import ErreurStockage


def creer_app() -> FastAPI:
    # Pas de page /api/docs par défaut : celle de FastAPI charge ses scripts depuis un CDN
    # (appel réseau). Le schéma reste lisible localement : /openapi.json.
    app = FastAPI(title="Decision Lab", version=__version__,
                  docs_url="/api/docs" if config.API_DOCS else None, redoc_url=None)
    for _nom, r in routeurs():
        app.include_router(r)

    @app.exception_handler(ErreurStockage)
    async def _stockage(_req: Request, exc: ErreurStockage) -> JSONResponse:
        return JSONResponse({"detail": str(exc)}, status_code=400)

    # Bibliothèque HTML générée (voir docs/contrats/CONTRATS.md §8).
    site = config.DOCS / "site"
    site.mkdir(parents=True, exist_ok=True)
    app.mount("/bibliotheque", StaticFiles(directory=site, html=True), name="bibliotheque")

    @app.get("/", include_in_schema=False)
    def accueil() -> FileResponse:
        return FileResponse(config.WEB / "index.html", headers={"cache-control": "no-cache"})

    app.mount("/web", StaticFiles(directory=config.WEB), name="web")
    app.add_middleware(ProtectionLocale)
    return app


app = creer_app()
