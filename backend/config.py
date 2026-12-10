"""Where the local data lives (database + stored files).

The default is OUTSIDE the repo: this repo sits inside OneDrive, and anything under it would sync family records
to the cloud. SURAKSHA_DATA_DIR overrides it (for tests, or a second machine).
"""
import os
from pathlib import Path


def data_dir() -> Path:
    env = os.environ.get("SURAKSHA_DATA_DIR")
    if env:
        base = Path(env)
    elif os.name == "nt":
        base = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local") / "SurakshaSaathi"
    else:
        base = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share") / "suraksha-saathi"
    return base.expanduser().resolve()


def db_path() -> Path:
    return data_dir() / "suraksha.db"


def files_dir() -> Path:
    return data_dir() / "files"


def in_onedrive(path: Path) -> bool:
    """True when any folder of the path looks like a OneDrive sync root (e.g. 'OneDrive', 'OneDrive - Org')."""
    return any(part.lower().startswith("onedrive") for part in path.parts)
