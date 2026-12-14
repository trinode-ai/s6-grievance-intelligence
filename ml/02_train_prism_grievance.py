"""Problem 6: CatBoost GPU + LightGBM multi-task grievance triage with PRISM >=95% confidence gating & outage clustering."""

import numpy as np
import pandas as pd
import lightgbm as lgb
from sklearn.metrics import accuracy_score, f1_score, recall_score, mean_absolute_error

from config import OUT_DIR, RULES_PATH, TEAM_ID, TEST_PATH, TRAIN_PATH, VAL_PATH

try:
    from catboost import CatBoostClassifier
    HAS_CATBOOST = True
except ImportError:
    HAS_CATBOOST = False


CAT_COLS = [
    "source",
    "circle_name",
    "division_name",
    "sub_division_name",
    "section_name",
    "segment_rural_urban",
    "category",
]


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Build strictly intake-only temporal, hierarchical, and outage-burst cluster features."""
    out = pd.DataFrame(index=df.index)

    dt_str = df["complaint_date"].astype(str).str.strip() + " " + df["complaint_time"].astype(str).str.strip()
    ts = pd.to_datetime(dt_str, errors="coerce")

    out["hour"] = ts.dt.hour.fillna(12).astype("int32")
    out["minute"] = ts.dt.minute.fillna(0).astype("int32")
    out["dow"] = ts.dt.dayofweek.fillna(0).astype("int32")
    out["month"] = ts.dt.month.fillna(1).astype("int32")
    out["is_weekend"] = out["dow"].isin([5, 6]).astype("int32")
    out["is_night"] = ((out["hour"] >= 22) | (out["hour"] <= 5)).astype("int32")
    out["is_peak"] = ((out["hour"] >= 18) & (out["hour"] <= 22)).astype("int32")
    out["sin_hour"] = np.sin(2 * np.pi * (out["hour"] + out["minute"] / 60.0) / 24.0).astype("float32")
    out["cos_hour"] = np.cos(2 * np.pi * (out["hour"] + out["minute"] / 60.0) / 24.0).astype("float32")

    for c in CAT_COLS:
        out[c] = df[c].fillna("MISSING").astype(str)

    # Spatio-temporal outage burst / cluster features (within same split, zero future label leakage)
    ts_hour = ts.dt.floor("h").astype(str)
    ts_day = ts.dt.date.astype(str)

    out["sec_1h_count"] = df.groupby([out["section_name"], ts_hour])["complaint_id"].transform("count").astype("float32")
    out["sec_day_count"] = df.groupby([out["section_name"], ts_day])["complaint_id"].transform("count").astype("float32")
    out["subdiv_1h_count"] = df.groupby([out["sub_division_name"], ts_hour])["complaint_id"].transform("count").astype("float32")
    out["div_day_count"] = df.groupby([out["division_name"], ts_day])["complaint_id"].transform("count").astype("float32")
    out["sec_burst_ratio"] = (out["sec_1h_count"] / (out["sec_day_count"] / 24.0 + 1.0)).astype("float32")

    return out


def compute_resolution_hours(df: pd.DataFrame) -> np.ndarray:
    """Compute actual resolution hours from complaint timestamp to completion timestamp."""
    start = pd.to_datetime(
        df["complaint_date"].astype(str).str.strip() + " " + df["complaint_time"].astype(str).str.strip(),
        errors="coerce",
    )
    end = pd.to_datetime(
        df["completion_by_date"].astype(str).str.strip() + " " + df["completion_time"].astype(str).str.strip(),
        errors="coerce",
    )
    hrs = (end - start).dt.total_seconds() / 3600.0
    return np.clip(hrs.fillna(hrs.median()).values, 0.0, 720.0).astype("float32")


def find_prism_threshold(probs: np.ndarray, y_true: np.ndarray, classes: np.ndarray, target_acc: float = 0.95) -> tuple[float, float, float]:
    """Find lowest confidence threshold tau achieving >= target_acc (PRISM Safe Automation Rate)."""
    max_p = probs.max(axis=1)
    pred_idx = probs.argmax(axis=1)
    pred_labels = classes[pred_idx]
    correct = (pred_labels == y_true)

    for tau in np.arange(0.50, 0.995, 0.01):
        mask = max_p >= tau
        if mask.sum() < 50:
            continue
        acc = float(correct[mask].mean())
        if acc >= target_acc:
            return float(tau), float(mask.mean()), acc
    return 0.99, float((max_p >= 0.99).mean()), float(correct[max_p >= 0.99].mean()) if (max_p >= 0.99).any() else 0.0


def train_classifier(
    X_train: pd.DataFrame,
    y_train: np.ndarray,
    X_val: pd.DataFrame,
    y_val: np.ndarray,
    sample_weight: np.ndarray,
    name: str,
):
    """Train LightGBM + CatBoost GPU (if available) and return blended probabilities on Val + predictor."""
    X_tr_lgb = X_train.copy()
    X_va_lgb = X_val.copy()
    for c in CAT_COLS:
        X_tr_lgb[c] = X_tr_lgb[c].astype("category")
        X_va_lgb[c] = pd.Categorical(X_va_lgb[c], categories=X_tr_lgb[c].cat.categories)

    lgb_clf = lgb.LGBMClassifier(
        objective="multiclass",
        class_weight="balanced",
        n_estimators=700,
        learning_rate=0.05,
        num_leaves=63,
        subsample=0.8,
        colsample_bytree=0.8,
        n_jobs=-1,
        random_state=42,
    )
    lgb_clf.fit(
        X_tr_lgb,
        y_train,
        sample_weight=sample_weight,
        eval_set=[(X_va_lgb, y_val)],
        callbacks=[lgb.early_stopping(50, verbose=False)],
    )
    probs_val = lgb_clf.predict_proba(X_va_lgb)
    classes = lgb_clf.classes_

    cb_clf = None
    if HAS_CATBOOST:
        print(f"[{name}] Training CatBoost GPU...")
        cb_clf = CatBoostClassifier(
            loss_function="MultiClass",
            auto_class_weights="SqrtBalanced",
            iterations=900,
            learning_rate=0.06,
            depth=6,
            task_type="GPU",
            random_seed=42,
            verbose=200,
        )
        cb_clf.fit(
            X_train,
            y_train,
            cat_features=CAT_COLS,
            sample_weight=sample_weight,
            eval_set=(X_val, y_val),
            early_stopping_rounds=60,
        )
        cb_probs_val = cb_clf.predict_proba(X_val)
        # Align class order just in case
        cb_map = {c: i for i, c in enumerate(cb_clf.classes_)}
        cb_aligned = np.column_stack([cb_probs_val[:, cb_map[c]] for c in classes])
        probs_val = 0.5 * probs_val + 0.5 * cb_aligned

    def predict_proba_fn(X: pd.DataFrame) -> np.ndarray:
        X_l = X.copy()
        for c in CAT_COLS:
            X_l[c] = pd.Categorical(X_l[c], categories=X_tr_lgb[c].cat.categories)
        p = lgb_clf.predict_proba(X_l)
        if cb_clf is not None:
            cp = cb_clf.predict_proba(X)
            cb_map = {c: i for i, c in enumerate(cb_clf.classes_)}
            cp_aligned = np.column_stack([cp[:, cb_map[c]] for c in classes])
            p = 0.5 * p + 0.5 * cp_aligned
        return p

    return classes, probs_val, predict_proba_fn


def main() -> None:
    print("Loading Problem 6 datasets...")
    train = pd.read_parquet(TRAIN_PATH)
    val = pd.read_parquet(VAL_PATH)
    test = pd.read_parquet(TEST_PATH)

    X_train = engineer_features(train)
    X_val = engineer_features(val)
    X_test = engineer_features(test)

    # Recency weights to adapt to post-Nov 2025 volume shift
    train_dt = pd.to_datetime(train["complaint_date"], errors="coerce")
    recency_w = np.where(train_dt >= pd.Timestamp("2025-10-01"), 2.0, 1.0).astype("float32")

    # 1. Complaint Type Classifier
    y_type_tr = train["complaint_type"].astype(str).values
    y_type_va = val["complaint_type"].astype(str).values
    t_classes, t_probs_val, t_pred_fn = train_classifier(X_train, y_type_tr, X_val, y_type_va, recency_w, "ComplaintType")

    # Tune Emergency safety multiplier on Val to maximize Macro-F1 + Emergency Recall
    best_mult, best_score = 1.0, -1.0
    emg_idx = list(t_classes).index("Emergency") if "Emergency" in t_classes else None
    for mult in [1.0, 1.5, 2.0, 2.5, 3.0, 4.0]:
        adj = t_probs_val.copy()
        if emg_idx is not None:
            adj[:, emg_idx] *= mult
        preds = t_classes[adj.argmax(axis=1)]
        mf1 = f1_score(y_type_va, preds, average="macro")
        erec = recall_score((y_type_va == "Emergency").astype(int), (preds == "Emergency").astype(int), zero_division=0)
        score = mf1 + 0.25 * erec
        if score > best_score:
            best_score, best_mult = score, mult

    adj_val = t_probs_val.copy()
    if emg_idx is not None:
        adj_val[:, emg_idx] *= best_mult
    type_pred_val = t_classes[adj_val.argmax(axis=1)]
    type_mf1 = f1_score(y_type_va, type_pred_val, average="macro")
    emg_rec = recall_score((y_type_va == "Emergency").astype(int), (type_pred_val == "Emergency").astype(int), zero_division=0)
    tau, auto_rate, auto_acc = find_prism_threshold(t_probs_val, y_type_va, t_classes, target_acc=0.95)
    print(f"[Val ComplaintType] Macro-F1={type_mf1:.4f} | Emergency Recall={emg_rec:.4f} (mult={best_mult})")
    print(f"[Val PRISM Gate]    tau={tau:.2f} | Safe Automation Rate={auto_rate*100:.1f}% at Acc={auto_acc*100:.1f}%")

    # 2. Resolving Office Classifier
    y_off_tr = train["office_that_resolved_it"].astype(str).values
    y_off_va = val["office_that_resolved_it"].astype(str).values
    o_classes, o_probs_val, o_pred_fn = train_classifier(X_train, y_off_tr, X_val, y_off_va, recency_w, "Office")
    off_pred_val = o_classes[o_probs_val.argmax(axis=1)]
    off_mf1 = f1_score(y_off_va, off_pred_val, average="macro")
    off_acc = accuracy_score(y_off_va, off_pred_val)
    print(f"[Val Office]        Macro-F1={off_mf1:.4f} | Accuracy={off_acc:.4f}")

    # 3. Resolution Hours Regressor
    y_hrs_tr = compute_resolution_hours(train)
    y_hrs_va = compute_resolution_hours(val)
    X_tr_r = X_train.copy()
    X_va_r = X_val.copy()
    X_te_r = X_test.copy()
    for c in CAT_COLS:
        X_tr_r[c] = X_tr_r[c].astype("category")
        X_va_r[c] = pd.Categorical(X_va_r[c], categories=X_tr_r[c].cat.categories)
        X_te_r[c] = pd.Categorical(X_te_r[c], categories=X_tr_r[c].cat.categories)

    reg = lgb.LGBMRegressor(objective="regression_l1", n_estimators=500, learning_rate=0.05, num_leaves=63, n_jobs=-1, random_state=42)
    reg.fit(X_tr_r, y_hrs_tr, eval_set=[(X_va_r, y_hrs_va)], callbacks=[lgb.early_stopping(40, verbose=False)])
    hrs_pred_val = np.clip(reg.predict(X_va_r), 0.1, 720.0)
    hrs_mae = mean_absolute_error(y_hrs_va, hrs_pred_val)
    print(f"[Val ResHours]      MAE={hrs_mae:.2f} hours")

    # Generate Test predictions (122,466 rows)
    t_probs_test = t_pred_fn(X_test)
    adj_test = t_probs_test.copy()
    if emg_idx is not None:
        adj_test[:, emg_idx] *= best_mult
    type_pred_test = t_classes[adj_test.argmax(axis=1)]
    o_probs_test = o_pred_fn(X_test)
    off_pred_test = o_classes[o_probs_test.argmax(axis=1)]
    hrs_pred_test = np.round(np.clip(reg.predict(X_te_r), 0.1, 720.0), 2)

    sub = pd.DataFrame({
        "complaint_id": test["complaint_id"],
        "pred_complaint_type": type_pred_test,
        "pred_office": off_pred_test,
        "pred_resolution_hours": hrs_pred_test,
    })
    out_csv = OUT_DIR / f"{TEAM_ID}_S6_predictions.csv"
    sub.to_csv(out_csv, index=False)
    print(f"Saved {len(sub):,} rows to {out_csv}")

    # Export UI triage artifact for Flask RBAC portal
    triage_df = pd.DataFrame({
        "complaint_id": test["complaint_id"],
        "source": test["source"],
        "division_name": test["division_name"],
        "section_name": test["section_name"],
        "pred_complaint_type": type_pred_test,
        "pred_office": off_pred_test,
        "pred_resolution_hours": hrs_pred_test,
        "confidence": np.round(t_probs_test.max(axis=1), 4),
        "auto_routed": (t_probs_test.max(axis=1) >= tau) & (type_pred_test != "Emergency"),
        "outage_cluster_flag": X_test["sec_1h_count"] >= 5,
    })
    triage_df.to_parquet(OUT_DIR / "dashboard_p6_triage.parquet", index=False)
    print(f"Saved UI triage artifact to {OUT_DIR / 'dashboard_p6_triage.parquet'}")


if __name__ == "__main__":
    main()
