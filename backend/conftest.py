import pytest


@pytest.fixture(autouse=True)
def _isolated_data(tmp_path, monkeypatch):
    """Every test gets its own data dir: no test ever touches the real local database or files."""
    monkeypatch.setenv("SURAKSHA_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("SURAKSHA_SESSION_SECRET", "test-secret")
    monkeypatch.delenv("SURAKSHA_SEED_SAMPLE", raising=False)
