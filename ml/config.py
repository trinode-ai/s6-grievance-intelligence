"""Shared local paths for Problem 6 (kept strictly outside git)."""

import os
from pathlib import Path

DATA_DIR = Path(os.getenv("S6_DATA_DIR", r"D:\OIE\statement_6"))
OUT_DIR = Path(os.getenv("S6_OUT_DIR", r"D:\OIE\local_outputs\P6"))
OUT_DIR.mkdir(parents=True, exist_ok=True)

TRAIN_PATH = str(DATA_DIR / "train" / "complaints.parquet")
VAL_PATH = str(DATA_DIR / "val" / "complaints.parquet")
TEST_PATH = str(DATA_DIR / "test" / "complaints.parquet")
RULES_PATH = str(DATA_DIR / "reference" / "response_time_rules.parquet")

TEAM_ID = os.getenv("TEAM_ID", "Trinode-AI")
