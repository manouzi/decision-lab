import threading
import time

import pytest
from fastapi import HTTPException

from decision_lab import calcul, config


def test_plafonner_tirages():
    assert calcul.plafonner_tirages(None, defaut=500) == 500
    assert calcul.plafonner_tirages(10**9) == config.MAX_TIRAGES
    assert calcul.plafonner_tirages(-5) == 10
    assert calcul.plafonner_tirages("abc", defaut=42) == 42


def test_calculs_simultanes_bornes(monkeypatch):
    monkeypatch.setattr(calcul, "_jetons", threading.BoundedSemaphore(2))
    en_cours, pic = 0, 0
    verrou = threading.Lock()

    @calcul.calcul_lourd
    def travail():
        nonlocal en_cours, pic
        with verrou:
            en_cours += 1
            pic = max(pic, en_cours)
        time.sleep(0.05)
        with verrou:
            en_cours -= 1

    fils = [threading.Thread(target=travail) for _ in range(6)]
    for f in fils:
        f.start()
    for f in fils:
        f.join()
    assert pic == 2
    assert calcul.mesures()["travail"]["appels"] >= 6


def test_attente_trop_longue_donne_503(monkeypatch):
    monkeypatch.setattr(calcul, "_jetons", threading.BoundedSemaphore(1))
    monkeypatch.setattr(calcul, "ATTENTE_MAX", 0.01)
    calcul._jetons.acquire()
    try:
        with pytest.raises(HTTPException) as e:
            calcul.calcul_lourd(lambda: 1)()
        assert e.value.status_code == 503
    finally:
        calcul._jetons.release()
