"""Assistance par IA : interface seulement, désactivée par défaut (ADR 303).

Garde-fous, non négociables :
1. Decision Lab fonctionne entièrement sans assistance : aucune fonction ne
   dépend de ce module.
2. Désactivée par défaut (`DECISION_LAB_IA` absent ou différent de "1").
3. Même activée, aucune donnée ne part sans une action explicite de
   l'utilisateur, pour une demande précise, après affichage de ce qui serait
   envoyé (`apercu`), avec un consentement donné pour cette demande-là.
4. Aucun fournisseur n'est implémenté ici : aucun appel réseau n'existe dans ce code.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol, runtime_checkable


@dataclass
class DemandeAssistance:
    """Ce que l'utilisateur demande explicitement, et les extraits qu'il choisit de joindre."""

    intention: str  # ex. "reformuler", "critiquer-hypotheses", "suggerer-options"
    extraits: list[dict[str, Any]] = field(default_factory=list)  # uniquement ce que l'utilisateur a coché
    consentement: bool = False  # donné pour CETTE demande, jamais mémorisé globalement


@dataclass
class Proposition:
    texte: str
    statut: str = "intuition"  # une proposition d'IA n'est jamais plus qu'une piste à vérifier
    limites: list[str] = field(default_factory=lambda: ["Proposition générée : à vérifier, jamais une source."])


@runtime_checkable
class Assistant(Protocol):
    nom: str

    def disponible(self) -> bool: ...

    def apercu(self, demande: DemandeAssistance) -> dict[str, Any]:
        """Exactement ce qui serait transmis, pour affichage avant consentement."""
        ...

    def proposer(self, demande: DemandeAssistance) -> list[Proposition]: ...


class AssistanceDesactivee(RuntimeError):
    pass


class AssistantDesactive:
    """Seule implémentation livrée : ne transmet rien, nulle part."""

    nom = "désactivé"

    def disponible(self) -> bool:
        return False

    def apercu(self, demande: DemandeAssistance) -> dict[str, Any]:
        return {"destinataire": None, "extraits": demande.extraits, "transmis": False}

    def proposer(self, demande: DemandeAssistance) -> list[Proposition]:
        raise AssistanceDesactivee("L'assistance par IA est désactivée : aucune donnée n'a été transmise.")


def assistant() -> Assistant:
    # Un futur fournisseur serait choisi ici, et seulement si config.IA_ACTIVEE.
    # Tant qu'aucun n'est implémenté et relu (ADR 303), on renvoie toujours l'assistant désactivé.
    return AssistantDesactive()
