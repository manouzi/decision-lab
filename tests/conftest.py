import pytest
from fastapi.testclient import TestClient

from decision_lab.stockage import Entrepot, remplacer_entrepot


@pytest.fixture
def entrepot_temp(tmp_path):
    e = Entrepot(tmp_path / "test.sqlite")
    remplacer_entrepot(e)
    return e


@pytest.fixture
def client(entrepot_temp):
    from decision_lab.app import creer_app

    return TestClient(creer_app())
