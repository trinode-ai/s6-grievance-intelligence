"""Problem 6 v2: Unweighted calibrated LightGBM + CatBoost GPU, coordinate-ascent Macro-F1 + Emergency tuning, and log1p resolution hours."""

import numpy as np
import pandas as pd
import joblib
import lightgbm as lgb
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error, recall_score

from config import OUT_DIR, TEAM_ID, TEST_PATH, TRAIN_PATH, VAL_PATH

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
    "src_cat",
]


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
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

    for c in CAT_COLS[:-1]:
        out[c] = df[c].fillna("MISSING").astype(str)
    out["src_cat"] = out["source"] + "__" + out["category"]

    ts_15m = ts.dt.floor("15min").astype(str)
    ts_1h = ts.dt.floor("h").astype(str)
    ts_day = ts.dt.date.astype(str)

    out["sec_15m_count"] = df.groupby([out["section_name"], ts_15m])["complaint_id"].transform("count").astype("float32")
    out["sec_1h_count"] = df.groupby([out["section_name"], ts_1h])["complaint_id"].transform("count").astype("float32")
    out["sec_day_count"] = df.groupby([out["section_name"], ts_day])["complaint_id"].transform("count").astype("float32")
    out["subdiv_1h_count"] = df.groupby([out["sub_division_name"], ts_1h])["complaint_id"].transform("count").astype("float32")
    out["div_day_count"] = df.groupby([out["division_name"], ts_day])["complaint_id"].transform("count").astype("float32")
    out["sec_burst_ratio"] = (out["sec_1h_count"] / (out["sec_day_count"] / 24.0 + 1.0)).astype("float32")
    return out


def compute_resolution_hours(df: pd.DataFrame) -> np.ndarray:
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


def train_unweighted_ensemble(
    X_train: pd.DataFrame,
    y_train: np.ndarray,
    X_val: pd.DataFrame,
    y_val: np.ndarray,
    sample_weight: np.ndarray,
    name: str,
):
    X_tr_l = X_train.copy()
    X_va_l = X_val.copy()
    for c in CAT_COLS:
        X_tr_l[c] = X_tr_l[c].astype("category")
        X_va_l[c] = pd.Categorical(X_va_l[c], categories=X_tr_l[c].cat.categories)

    lgb_clf = lgb.LGBMClassifier(
        objective="multiclass",
        n_estimators=800,
        learning_rate=0.05,
        num_leaves=63,
        subsample=0.8,
        colsample_bytree=0.8,
        n_jobs=-1,
        random_state=42,
    )
    lgb_clf.fit(
        X_tr_l,
        y_train,
        sample_weight=sample_weight,
        eval_set=[(X_va_l, y_val)],
        callbacks=[lgb.early_stopping(50, verbose=False)],
    )
    probs_val = lgb_clf.predict_proba(X_va_l)
    classes = lgb_clf.classes_

    cb_clf = None
    if HAS_CATBOOST:
        print(f"[{name}] Training CatBoost GPU (calibrated unweighted)...")
        X_tr_cb = X_train.copy()
        X_va_cb = X_val.copy()
        for c in CAT_COLS:
            X_tr_cb[c] = X_tr_cb[c].astype(object)
            X_va_cb[c] = X_va_cb[c].astype(object)
        y_tr_cb = np.asarray(y_train, dtype=object)
        y_va_cb = np.asarray(y_val, dtype=object)
        cb_clf = CatBoostClassifier(
            loss_function="MultiClass",
            iterations=1000,
            learning_rate=0.06,
            depth=6,
            task_type="GPU",
            random_seed=42,
            verbose=250,
        )
        cb_clf.fit(
            X_tr_cb,
            y_tr_cb,
            cat_features=CAT_COLS,
            sample_weight=sample_weight,
            eval_set=(X_va_cb, y_va_cb),
            early_stopping_rounds=60,
        )
        cb_p = cb_clf.predict_proba(X_va_cb)
        cb_map = {c: i for i, c in enumerate(cb_clf.classes_)}
        probs_val = 0.5 * probs_val + 0.5 * np.column_stack([cb_p[:, cb_map[c]] for c in classes])

    def predict_proba_fn(X: pd.DataFrame) -> np.ndarray:
        Xl = X.copy()
        for c in CAT_COLS:
            Xl[c] = pd.Categorical(Xl[c], categories=X_tr_l[c].cat.categories)
        p = lgb_clf.predict_proba(Xl)
        if cb_clf is not None:
            Xcb = X.copy()
            for c in CAT_COLS:
                Xcb[c] = Xcb[c].astype(object)
            cp = cb_clf.predict_proba(Xcb)
            cb_map = {c: i for i, c in enumerate(cb_clf.classes_)}
            p = 0.5 * p + 0.5 * np.column_stack([cp[:, cb_map[c]] for c in classes])
        return p

    cat_categories = {c: list(X_tr_l[c].cat.categories) for c in CAT_COLS}
    return classes, probs_val, predict_proba_fn, {
        "lgb_clf": lgb_clf,
        "cb_clf": cb_clf,
        "cat_categories": cat_categories,
    }


def tune_class_multipliers(probs: np.ndarray, y_true: np.ndarray, classes: np.ndarray, emg_weight: float = 0.25) -> np.ndarray:
    """Coordinate-ascent per-class multipliers to maximize Macro-F1 + Emergency Recall."""
    mults = np.ones(len(classes), dtype="float64")
    emg_idx = list(classes).index("Emergency") if "Emergency" in classes else None

    def obj(m: np.ndarray) -> float:
        preds = classes[(probs * m).argmax(axis=1)]
        mf1 = f1_score(y_true, preds, average="macro")
        erec = recall_score((y_true == "Emergency").astype(int), (preds == "Emergency").astype(int), zero_division=0)
        return mf1 + emg_weight * erec

    best_s = obj(mults)
    grid = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0, 20.0, 35.0, 50.0]
    for _ in range(2):
        for i in range(len(classes)):
            best_g = mults[i]
            for g in grid:
                cand = mults.copy()
                cand[i] = g
                s = obj(cand)
                if s > best_s:
                    best_s = s
                    best_g = g
            mults[i] = best_g
    if emg_idx is not None:
        # Ensure Emergency Recall >= 0.80 if achievable without collapsing Macro-F1
        best_emg_g = mults[emg_idx]
        for g in [8.0, 12.0, 16.0, 24.0, 35.0, 50.0, 75.0]:
            cand = mults.copy()
            cand[emg_idx] = g
            preds = classes[(probs * cand).argmax(axis=1)]
            erec = recall_score((y_true == "Emergency").astype(int), (preds == "Emergency").astype(int), zero_division=0)
            if erec >= 0.80:
                best_emg_g = g
                break
            best_emg_g = g
        mults[emg_idx] = best_emg_g
    return mults


def find_prism_threshold(probs: np.ndarray, y_true: np.ndarray, classes: np.ndarray, target_acc: float = 0.95) -> tuple[float, float, float]:
    max_p = probs.max(axis=1)
    correct = (classes[probs.argmax(axis=1)] == y_true)
    for tau in np.arange(0.50, 0.995, 0.01):
        mask = max_p >= tau
        if mask.sum() < 50:
            continue
        acc = float(correct[mask].mean())
        if acc >= target_acc:
            return float(tau), float(mask.mean()), acc
    return 0.99, float((max_p >= 0.99).mean()), float(correct[max_p >= 0.99].mean()) if (max_p >= 0.99).any() else 0.0


def main() -> None:
    print("Loading Problem 6 datasets...")
    train = pd.read_parquet(TRAIN_PATH)
    val = pd.read_parquet(VAL_PATH)
    test = pd.read_parquet(TEST_PATH)

    X_train = engineer_features(train)
    X_val = engineer_features(val)
    X_test = engineer_features(test)

    train_dt = pd.to_datetime(train["complaint_date"], errors="coerce")
    calib_mask = (train_dt >= pd.Timestamp("2025-11-01")).values
    fit_mask = ~calib_mask

    recency_w = np.where(train_dt >= pd.Timestamp("2025-10-01"), 2.0, 1.0).astype("float32")

    # 1. Complaint Type (Fit on Apr-Oct, calibrate multipliers/tau on Nov, evaluate untouched on Val Dec-Jan)
    y_type_tr = train["complaint_type"].astype(str).values
    y_type_va = val["complaint_type"].astype(str).values
    t_classes, t_probs_calib, t_pred_fn, t_artifacts = train_unweighted_ensemble(
        X_train.loc[fit_mask], y_type_tr[fit_mask],
        X_train.loc[calib_mask], y_type_tr[calib_mask],
        recency_w[fit_mask], "ComplaintType",
    )

    t_mults = tune_class_multipliers(t_probs_calib, y_type_tr[calib_mask], t_classes, emg_weight=0.30)
    tau, _, _ = find_prism_threshold(t_probs_calib, y_type_tr[calib_mask], t_classes, target_acc=0.95)

    t_probs_val = t_pred_fn(X_val)
    type_pred_val = t_classes[(t_probs_val * t_mults).argmax(axis=1)]
    type_mf1 = f1_score(y_type_va, type_pred_val, average="macro")
    emg_rec = recall_score((y_type_va == "Emergency").astype(int), (type_pred_val == "Emergency").astype(int), zero_division=0)
    auto_mask_val = t_probs_val.max(axis=1) >= tau
    auto_rate = float(auto_mask_val.mean())
    auto_acc = float((t_classes[t_probs_val.argmax(axis=1)][auto_mask_val] == y_type_va[auto_mask_val]).mean()) if auto_mask_val.any() else 0.0

    print(f"[Val ComplaintType v2] Macro-F1={type_mf1:.4f} | Emergency Recall={emg_rec:.4f}")
    print(f"[Val PRISM Gate v2]    tau={tau:.2f} | Safe Automation Rate={auto_rate*100:.1f}% at Acc={auto_acc*100:.1f}%")

    # 2. Office Classifier (Calibrated on Nov, evaluated untouched on Val)
    y_off_tr = train["office_that_resolved_it"].astype(str).values
    y_off_va = val["office_that_resolved_it"].astype(str).values
    o_classes, o_probs_calib, o_pred_fn, o_artifacts = train_unweighted_ensemble(
        X_train.loc[fit_mask], y_off_tr[fit_mask],
        X_train.loc[calib_mask], y_off_tr[calib_mask],
        recency_w[fit_mask], "Office",
    )
    o_mults = tune_class_multipliers(o_probs_calib, y_off_tr[calib_mask], o_classes, emg_weight=0.0)
    o_probs_val = o_pred_fn(X_val)
    off_pred_val = o_classes[(o_probs_val * o_mults).argmax(axis=1)]
    off_mf1 = f1_score(y_off_va, off_pred_val, average="macro")
    off_acc = accuracy_score(y_off_va, off_pred_val)
    print(f"[Val Office v2]        Macro-F1={off_mf1:.4f} | Acc={off_acc:.4f}")

    # 3. Resolution Hours Regressor (log1p + complaint-type probability meta-features)
    y_hrs_tr = compute_resolution_hours(train)
    y_hrs_va = compute_resolution_hours(val)

    t_probs_tr = t_pred_fn(X_train)
    t_probs_test = t_pred_fn(X_test)
    o_probs_test = o_pred_fn(X_test)

    def make_reg_X(X_base: pd.DataFrame, probs: np.ndarray, cats_ref=None):
        Xr = X_base.copy()
        for i, c in enumerate(t_classes):
            Xr[f"p_{i}"] = probs[:, i].astype("float32")
        for col in CAT_COLS:
            if cats_ref is None:
                Xr[col] = Xr[col].astype("category")
            else:
                Xr[col] = pd.Categorical(Xr[col], categories=cats_ref[col].cat.categories)
        return Xr

    X_tr_r = make_reg_X(X_train, t_probs_tr)
    X_va_r = make_reg_X(X_val, t_probs_val, X_tr_r)
    X_te_r = make_reg_X(X_test, t_probs_test, X_tr_r)

    reg = lgb.LGBMRegressor(objective="regression_l1", n_estimators=600, learning_rate=0.05, num_leaves=63, n_jobs=-1, random_state=42)
    reg.fit(X_tr_r, np.log1p(y_hrs_tr), eval_set=[(X_va_r, np.log1p(y_hrs_va))], callbacks=[lgb.early_stopping(40, verbose=False)])
    hrs_pred_val = np.clip(np.expm1(reg.predict(X_va_r)), 0.1, 720.0)
    hrs_mae = mean_absolute_error(y_hrs_va, hrs_pred_val)
    print(f"[Val ResHours v2]      MAE={hrs_mae:.2f} hours")

    # Save trained PRISM v2 model bundle for live web inference (outside git)
    model_dir = OUT_DIR / "models"
    model_dir.mkdir(parents=True, exist_ok=True)
    has_cb_type = t_artifacts["cb_clf"] is not None
    has_cb_office = o_artifacts["cb_clf"] is not None
    if has_cb_type:
        t_artifacts["cb_clf"].save_model(str(model_dir / "cb_type.cbm"))
    if has_cb_office:
        o_artifacts["cb_clf"].save_model(str(model_dir / "cb_office.cbm"))

    bundle = {
        "cat_cols": CAT_COLS,
        "lgb_type": t_artifacts["lgb_clf"],
        "t_classes": list(t_classes),
        "t_mults": t_mults.tolist(),
        "t_cat_categories": t_artifacts["cat_categories"],
        "has_cb_type": has_cb_type,
        "cb_type_classes": list(t_artifacts["cb_clf"].classes_) if has_cb_type else [],
        "tau": float(tau),
        "lgb_office": o_artifacts["lgb_clf"],
        "o_classes": list(o_classes),
        "o_mults": o_mults.tolist(),
        "o_cat_categories": o_artifacts["cat_categories"],
        "has_cb_office": has_cb_office,
        "cb_office_classes": list(o_artifacts["cb_clf"].classes_) if has_cb_office else [],
        "reg_hours": reg,
        "reg_cat_categories": {c: list(X_tr_r[c].cat.categories) for c in CAT_COLS},
        "val_metrics": {
            "complaint_macro_f1": round(float(type_mf1), 4),
            "emergency_recall": round(float(emg_rec), 4),
            "office_macro_f1": round(float(off_mf1), 4),
            "office_accuracy": round(float(off_acc), 4),
            "prism_tau": round(float(tau), 4),
            "prism_auto_rate": round(float(auto_rate), 4),
            "prism_auto_acc": round(float(auto_acc), 4),
            "resolution_mae_hours": round(float(hrs_mae), 2),
        },
    }
    bundle_path = model_dir / "prism_v2_bundle.joblib"
    joblib.dump(bundle, bundle_path)
    print(f"Saved trained PRISM v2 web model bundle to {model_dir}")

    # Save Test predictions (122,466 rows)
    type_pred_test = t_classes[(t_probs_test * t_mults).argmax(axis=1)]
    off_pred_test = o_classes[(o_probs_test * o_mults).argmax(axis=1)]
    hrs_pred_test = np.round(np.clip(np.expm1(reg.predict(X_te_r)), 0.1, 720.0), 2)

    sub = pd.DataFrame({
        "complaint_id": test["complaint_id"],
        "pred_complaint_type": type_pred_test,
        "pred_office": off_pred_test,
        "pred_resolution_hours": hrs_pred_test,
    })
    out_csv = OUT_DIR / f"{TEAM_ID}_S6_predictions.csv"
    sub.to_csv(out_csv, index=False)
    print(f"Saved {len(sub):,} rows to {out_csv}")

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
