"""Problem 6 schema check and channel-mode baseline evaluation on Val (Dec 2025 - Jan 2026)."""

import pandas as pd
from sklearn.metrics import accuracy_score, f1_score, recall_score

from config import RULES_PATH, TEST_PATH, TRAIN_PATH, VAL_PATH


def find_col(cols: list[str], candidates: list[str]) -> str:
    lower_map = {c.lower(): c for c in cols}
    for cand in candidates:
        if cand.lower() in lower_map:
            return lower_map[cand.lower()]
    raise KeyError(f"None of {candidates} found in {cols}")


def main() -> None:
    train = pd.read_parquet(TRAIN_PATH)
    val = pd.read_parquet(VAL_PATH)
    test = pd.read_parquet(TEST_PATH)
    rules = pd.read_parquet(RULES_PATH)

    print("Train shape:", train.shape, "| Val shape:", val.shape, "| Test shape:", test.shape)
    print("Train columns:", list(train.columns))
    print("Test columns:", list(test.columns))
    print("Rules columns:", list(rules.columns))

    channel_col = find_col(list(train.columns), ["channel", "complaint_channel", "source"])
    type_col = find_col(list(train.columns), ["complaint_type", "type", "category"])
    office_col = find_col(list(train.columns), ["office_that_resolved_it", "resolving_office", "office"])

    # Channel-mode baseline (matches Data Guide baseline)
    type_mode = train.groupby(channel_col)[type_col].agg(lambda s: s.mode().iloc[0]).to_dict()
    office_mode = train.groupby(channel_col)[office_col].agg(lambda s: s.mode().iloc[0]).to_dict()

    global_type = train[type_col].mode().iloc[0]
    global_office = train[office_col].mode().iloc[0]

    pred_type = val[channel_col].map(type_mode).fillna(global_type)
    pred_office = val[channel_col].map(office_mode).fillna(global_office)

    type_f1 = f1_score(val[type_col], pred_type, average="macro")
    office_f1 = f1_score(val[office_col], pred_office, average="macro")
    office_acc = accuracy_score(val[office_col], pred_office)

    emg_recall = recall_score(
        (val[type_col] == "Emergency").astype(int),
        (pred_type == "Emergency").astype(int),
        zero_division=0,
    )

    print(f"[Baseline Val] Complaint Macro-F1 = {type_f1:.4f} | Emergency Recall = {emg_recall:.4f}")
    print(f"[Baseline Val] Office Macro-F1    = {office_f1:.4f} | Office Acc       = {office_acc:.4f}")


if __name__ == "__main__":
    main()
