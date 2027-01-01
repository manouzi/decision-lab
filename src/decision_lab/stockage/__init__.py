"""Stockage local de documents JSON dans SQLite.

Contrat commun à tous les modules :
- un document appartient à un `genre` (ex. "dossier", "carte", "journal") ;
- il est identifié par un `id` texte et contient un objet JSON libre,
  validé par le module propriétaire de ce genre (schémas pydantic) ;
- chaque écriture conserve la version précédente dans `historique`
  (reprise fiable, aucune perte silencieuse) ;
- la base vit dans `donnees/` (jamais versionnée, jamais transmise),
  avec des droits réservés à l'utilisateur (répertoire 700, fichiers 600).
"""

from __future__ import annotations

import json
import os
import re
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from decision_lab import config

_SCHEMA = """
CREATE TABLE IF NOT EXISTS documents (
    genre TEXT NOT NULL,
    id TEXT NOT NULL,
    contenu TEXT NOT NULL,
    cree TEXT NOT NULL,
    modifie TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (genre, id)
);
CREATE TABLE IF NOT EXISTS historique (
    genre TEXT NOT NULL,
    id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    contenu TEXT NOT NULL,
    archive TEXT NOT NULL,
    PRIMARY KEY (genre, id, revision)
);
-- Exemples fictifs installés : empreinte du contenu au moment de l'installation,
-- pour ne jamais écraser un exemple que l'utilisateur a modifié.
CREATE TABLE IF NOT EXISTS exemples_installes (
    genre TEXT NOT NULL,
    id TEXT NOT NULL,
    source TEXT NOT NULL,
    empreinte TEXT NOT NULL,
    installe TEXT NOT NULL,
    PRIMARY KEY (genre, id)
);
"""

GENRE = re.compile(r"^[a-z][a-z0-9_-]{0,39}$")
IDENTIFIANT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")


class ErreurStockage(ValueError):
    """Genre ou identifiant invalide, base illisible."""


def maintenant() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def verifier_nom(genre: str, id: str | None = None) -> None:
    if not GENRE.match(genre):
        raise ErreurStockage(f"genre invalide : {genre!r}")
    if id is not None and not IDENTIFIANT.match(id):
        raise ErreurStockage(f"identifiant invalide : {id!r}")


def proteger(chemin: Path) -> None:
    """Droits réservés à l'utilisateur : 700 pour un répertoire, 600 pour un fichier."""
    try:
        if chemin.is_dir():
            os.chmod(chemin, 0o700)
        elif chemin.exists():
            os.chmod(chemin, 0o600)
    except OSError:
        pass


def texte_json(contenu: Any) -> str:
    # Ordre des clés conservé (ordre de saisie, contrat « aucune option favorisée »).
    return json.dumps(contenu, ensure_ascii=False)


def empreinte(contenu: Any) -> str:
    """Empreinte stable d'un contenu JSON (indépendante de l'ordre des clés)."""
    import hashlib

    return hashlib.sha256(json.dumps(contenu, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]


class Entrepot:
    """Entrepôt de documents. Sûr entre fils d'exécution (verrou simple)."""

    def __init__(self, chemin: Path | str | None = None) -> None:
        self.chemin = Path(chemin) if chemin else config.BASE
        memoire = str(self.chemin) == ":memory:"
        if not memoire:
            self.chemin.parent.mkdir(parents=True, exist_ok=True)
            proteger(self.chemin.parent)
        self._verrou = threading.RLock()
        self._cnx = sqlite3.connect(str(self.chemin), check_same_thread=False, timeout=10)
        self._cnx.execute("PRAGMA journal_mode=WAL")
        self._cnx.execute("PRAGMA synchronous=NORMAL")  # sûr en WAL : au pire, la dernière transaction perdue
        self._cnx.executescript(_SCHEMA)
        self._cnx.commit()
        if not memoire:
            for suffixe in ("", "-wal", "-shm"):
                proteger(Path(str(self.chemin) + suffixe))

    def fermer(self) -> None:
        with self._verrou:
            self._cnx.close()

    @contextmanager
    def _transaction(self) -> Iterator[sqlite3.Connection]:
        with self._verrou:
            try:
                yield self._cnx
                self._cnx.commit()
            except Exception:
                self._cnx.rollback()
                raise

    # -- lecture -----------------------------------------------------------
    def lister(self, genre: str) -> list[dict[str, Any]]:
        verifier_nom(genre)
        with self._transaction() as c:
            lignes = c.execute(
                "SELECT id, contenu, cree, modifie, revision FROM documents "
                "WHERE genre=? ORDER BY modifie DESC, id",
                (genre,),
            ).fetchall()
        return [self._doc(genre, *l) for l in lignes]

    def lire(self, genre: str, id: str) -> dict[str, Any] | None:
        verifier_nom(genre)
        with self._transaction() as c:
            l = c.execute(
                "SELECT id, contenu, cree, modifie, revision FROM documents WHERE genre=? AND id=?",
                (genre, id),
            ).fetchone()
        return self._doc(genre, *l) if l else None

    def chercher(self, champ: str, valeur: Any, genres: list[str] | None = None) -> list[dict[str, Any]]:
        """Documents dont `contenu.<champ>` vaut `valeur` (ex. tous ceux d'un dossier)."""
        if not re.match(r"^[a-z_][a-z0-9_]{0,39}$", champ):
            raise ErreurStockage("champ invalide")
        requete = (
            "SELECT genre, id, contenu, cree, modifie, revision FROM documents "
            f"WHERE json_extract(contenu, '$.{champ}') = ?"
        )
        params: list[Any] = [valeur]
        if genres:
            for g in genres:
                verifier_nom(g)
            requete += f" AND genre IN ({','.join('?' * len(genres))})"
            params += genres
        with self._transaction() as c:
            lignes = c.execute(requete + " ORDER BY genre, modifie DESC", params).fetchall()
        return [self._doc(*l) for l in lignes]

    def genres(self) -> dict[str, int]:
        with self._transaction() as c:
            return dict(c.execute("SELECT genre, COUNT(*) FROM documents GROUP BY genre ORDER BY genre"))

    def est_vide(self) -> bool:
        """Vrai si aucun document n'a jamais été écrit (ni courant, ni archivé)."""
        with self._transaction() as c:
            n = c.execute("SELECT (SELECT COUNT(*) FROM documents) + (SELECT COUNT(*) FROM historique)").fetchone()[0]
        return n == 0

    def historique(self, genre: str, id: str) -> list[dict[str, Any]]:
        verifier_nom(genre)
        with self._transaction() as c:
            lignes = c.execute(
                "SELECT revision, contenu, archive FROM historique WHERE genre=? AND id=? ORDER BY revision",
                (genre, id),
            ).fetchall()
        return [{"revision": r, "contenu": json.loads(t), "archive": a} for r, t, a in lignes]

    def controle_integrite(self) -> str:
        with self._transaction() as c:
            return c.execute("PRAGMA quick_check").fetchone()[0]

    # -- écriture ----------------------------------------------------------
    def ecrire(self, genre: str, contenu: dict[str, Any], id: str | None = None) -> dict[str, Any]:
        id = id or uuid.uuid4().hex[:12]
        verifier_nom(genre, id)
        if not isinstance(contenu, dict):
            raise ErreurStockage("le contenu doit être un objet JSON")
        t = maintenant()
        texte = texte_json(contenu)
        with self._transaction() as c:
            ancien = c.execute(
                "SELECT contenu, revision FROM documents WHERE genre=? AND id=?", (genre, id)
            ).fetchone()
            if ancien:
                if ancien[0] == texte:  # rien ne change : pas de révision inutile
                    pass
                else:
                    c.execute(
                        "INSERT OR REPLACE INTO historique VALUES (?,?,?,?,?)",
                        (genre, id, ancien[1], ancien[0], t),
                    )
                    c.execute(
                        "UPDATE documents SET contenu=?, modifie=?, revision=revision+1 WHERE genre=? AND id=?",
                        (texte, t, genre, id),
                    )
            else:
                # Un document supprimé puis recréé reprend sa numérotation après l'historique.
                rev = c.execute(
                    "SELECT COALESCE(MAX(revision), 0) + 1 FROM historique WHERE genre=? AND id=?", (genre, id)
                ).fetchone()[0]
                c.execute("INSERT INTO documents VALUES (?,?,?,?,?,?)", (genre, id, texte, t, t, rev))
            return self.lire(genre, id)  # type: ignore[return-value]

    def supprimer(self, genre: str, id: str) -> bool:
        """Supprime le document courant ; son historique reste archivé."""
        verifier_nom(genre)
        t = maintenant()
        with self._transaction() as c:
            ancien = c.execute(
                "SELECT contenu, revision FROM documents WHERE genre=? AND id=?", (genre, id)
            ).fetchone()
            if not ancien:
                return False
            c.execute(
                "INSERT OR REPLACE INTO historique VALUES (?,?,?,?,?)",
                (genre, id, ancien[1], ancien[0], t),
            )
            c.execute("DELETE FROM documents WHERE genre=? AND id=?", (genre, id))
        return True

    # -- exemples fictifs --------------------------------------------------
    def exemple_installe(self, genre: str, id: str) -> str | None:
        with self._transaction() as c:
            l = c.execute(
                "SELECT empreinte FROM exemples_installes WHERE genre=? AND id=?", (genre, id)
            ).fetchone()
        return l[0] if l else None

    def noter_exemple(self, genre: str, id: str, source: str, empreinte: str) -> None:
        with self._transaction() as c:
            c.execute(
                "INSERT OR REPLACE INTO exemples_installes VALUES (?,?,?,?,?)",
                (genre, id, source, empreinte, maintenant()),
            )

    # -- export ------------------------------------------------------------
    def tout(self) -> dict[str, list[dict[str, Any]]]:
        """Toutes les données, pour l'export JSON lisible."""
        with self._transaction() as c:
            docs = c.execute(
                "SELECT genre, id, contenu, cree, modifie, revision FROM documents ORDER BY genre, id"
            ).fetchall()
            hist = c.execute(
                "SELECT genre, id, revision, contenu, archive FROM historique ORDER BY genre, id, revision"
            ).fetchall()
        return {
            "documents": [self._doc(*l) for l in docs],
            "historique": [
                {"genre": g, "id": i, "revision": r, "contenu": json.loads(t), "archive": a}
                for g, i, r, t, a in hist
            ],
        }

    def inserer_brut(self, doc: dict[str, Any]) -> None:
        """Import : insère un document avec ses dates et sa révision d'origine."""
        verifier_nom(doc["genre"], doc["id"])
        with self._transaction() as c:
            c.execute(
                "INSERT INTO documents VALUES (?,?,?,?,?,?)",
                (doc["genre"], doc["id"], texte_json(doc["contenu"]), doc.get("cree") or maintenant(),
                 doc.get("modifie") or maintenant(), int(doc.get("revision") or 1)),
            )

    def inserer_historique_brut(self, h: dict[str, Any]) -> bool:
        verifier_nom(h["genre"], h["id"])
        with self._transaction() as c:
            cur = c.execute(
                "INSERT OR IGNORE INTO historique VALUES (?,?,?,?,?)",
                (h["genre"], h["id"], int(h["revision"]), texte_json(h["contenu"]), h.get("archive") or maintenant()),
            )
            return cur.rowcount > 0

    @staticmethod
    def _doc(genre: str, id: str, contenu: str, cree: str, modifie: str, revision: int) -> dict[str, Any]:
        return {
            "genre": genre,
            "id": id,
            "contenu": json.loads(contenu),
            "cree": cree,
            "modifie": modifie,
            "revision": revision,
        }


_entrepot: Entrepot | None = None
_verrou_global = threading.Lock()


def entrepot() -> Entrepot:
    """Entrepôt partagé du processus (créé à la première utilisation)."""
    global _entrepot
    with _verrou_global:
        if _entrepot is None:
            _entrepot = Entrepot()
        return _entrepot


def remplacer_entrepot(e: Entrepot | None) -> None:
    """Pour les tests : injecte un entrepôt temporaire."""
    global _entrepot
    _entrepot = e
