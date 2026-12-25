"""Loads data/params.yaml, the single place where numeric inputs live."""
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parents[2]
PARAMS = yaml.safe_load((ROOT / "data/params.yaml").read_text(encoding="utf-8"))
