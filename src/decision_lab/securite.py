"""Protection du serveur local (ADR 301).

Le serveur n'écoute que sur 127.0.0.1, mais une page web ouverte dans le même
navigateur peut tenter d'atteindre http://127.0.0.1:<port>/. On s'en protège par :
- l'en-tête Host limité à 127.0.0.1 / localhost (parade au « DNS rebinding ») ;
- le refus des requêtes qui modifient des données si elles viennent d'une autre
  origine (Origin / Sec-Fetch-Site) ou ne sont pas du JSON (parade au CSRF) ;
- aucun en-tête CORS : le navigateur interdit à toute autre origine de lire les réponses ;
- une taille maximale de requête ;
- des en-têtes de sécurité (CSP stricte sans script externe, pas d'intégration en cadre).
"""

from __future__ import annotations

import base64
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from decision_lab import config

_SCRIPT_EN_LIGNE = re.compile(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", re.S | re.I)
_cache_csp: dict[tuple[str, float], str] = {}


def empreintes_scripts(page: Path) -> list[str]:
    """Empreintes CSP des scripts en ligne d'une page (ex. la carte d'import)."""
    try:
        cle = (str(page), page.stat().st_mtime)
    except OSError:
        return []
    if cle not in _cache_csp:
        texte = page.read_text(encoding="utf-8")
        _cache_csp[cle] = " ".join(
            "'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'"
            for s in _SCRIPT_EN_LIGNE.findall(texte)
        )
    return _cache_csp[cle].split()


def politique_contenu(chemin: str) -> str:
    if chemin.startswith("/bibliotheque"):
        # Pages générées localement par le projet : scripts en ligne tolérés.
        scripts = "'self' 'unsafe-inline'"
    elif chemin == "/api/docs" and config.API_DOCS:
        # Seule exception, activée explicitement (DECISION_LAB_API_DOCS=1) : page de développement.
        return ("default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
                "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https://fastapi.tiangolo.com; "
                "frame-ancestors 'none'")
    else:
        scripts = " ".join(["'self'", *empreintes_scripts(config.WEB / "index.html")])
    return (
        "default-src 'self'; "
        f"script-src {scripts}; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; "
        "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    )


_EN_TETES = [
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"no-referrer"),
    (b"cross-origin-opener-policy", b"same-origin"),
    (b"cross-origin-resource-policy", b"same-origin"),
    (b"permissions-policy", b"camera=(), microphone=(), geolocation=(), payment=()"),
]
_SURES = {"GET", "HEAD", "OPTIONS"}


def _hote(valeur: str) -> str:
    if valeur.startswith("["):
        return valeur.split("]")[0] + "]"
    return valeur.rsplit(":", 1)[0] if valeur.count(":") == 1 else valeur


class ProtectionLocale:
    """Middleware ASGI : contrôles avant l'application, en-têtes après."""

    def __init__(self, app, hotes: list[str] | None = None, max_octets: int | None = None) -> None:
        self.app = app
        self.hotes = set(hotes or config.HOTES_AUTORISES)
        self.max_octets = max_octets if max_octets is not None else config.MAX_REQUETE

    async def _refuser(self, send, statut: int, message: str) -> None:
        corps = json.dumps({"detail": message}, ensure_ascii=False).encode()
        await send({"type": "http.response.start", "status": statut, "headers": [
            (b"content-type", b"application/json; charset=utf-8"), (b"content-length", str(len(corps)).encode()),
            *_EN_TETES]})
        await send({"type": "http.response.body", "body": corps})

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        en_tetes = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}
        methode, chemin = scope["method"], scope["path"]

        if _hote(en_tetes.get("host", "")) not in self.hotes:
            return await self._refuser(send, 400, "hôte non autorisé (Decision Lab ne répond qu'en local)")

        if methode not in _SURES:
            origine = en_tetes.get("origin")
            if origine and origine != "null" and _hote(urlsplit(origine).netloc) not in self.hotes:
                return await self._refuser(send, 403, "requête d'une autre origine refusée")
            if origine == "null" or en_tetes.get("sec-fetch-site") in ("cross-site", "same-site"):
                return await self._refuser(send, 403, "requête d'une autre origine refusée")
            longueur = int(en_tetes.get("content-length") or 0)
            type_contenu = en_tetes.get("content-type", "")
            if (longueur or "transfer-encoding" in en_tetes) and chemin.startswith("/api/") \
                    and not type_contenu.startswith("application/json"):
                return await self._refuser(send, 415, "corps attendu au format application/json")

        longueur = en_tetes.get("content-length")
        if longueur and longueur.isdigit() and int(longueur) > self.max_octets:
            return await self._refuser(send, 413, f"requête trop volumineuse (max {self.max_octets} octets)")

        recu = 0
        depasse = False

        async def recevoir():
            nonlocal recu, depasse
            message = await receive()
            if message["type"] == "http.request":
                recu += len(message.get("body", b""))
                if recu > self.max_octets:
                    depasse = True
                    raise ValueError("requête trop volumineuse")
            return message

        csp = politique_contenu(chemin).encode()

        async def envoyer(message):
            if message["type"] == "http.response.start":
                h = [(k, v) for k, v in message.get("headers", []) if k.lower() != b"server"]
                h += _EN_TETES + [(b"content-security-policy", csp)]
                if chemin.startswith("/api/"):
                    h.append((b"cache-control", b"no-store"))
                message = {**message, "headers": h}
            await send(message)

        try:
            await self.app(scope, recevoir, envoyer)
        except ValueError:
            if not depasse:
                raise
            await self._refuser(send, 413, f"requête trop volumineuse (max {self.max_octets} octets)")
