"""Modular AI System Architecture for Electricity Complaint Management.

Modules:
1. ComplaintClassifier: NLP TF-IDF + LogisticRegression across the 9 regulatory categories + dedicated Safety Hazard Gate.
2. IntelligentRouter: Geo-jurisdiction + department specialization + workload-aware routing.
3. ResolutionAndRiskEstimator: Transparent baseline/workload duration estimator & official regulatory SLA breach risk detector.
"""

from __future__ import annotations

import math
import os
import re
from datetime import datetime, timedelta
from pathlib import Path

try:
    import joblib
    import numpy as np
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    HAS_SKLEARN = True
except ImportError:
    HAS_SKLEARN = False

try:
    import pandas as pd
    HAS_PANDAS = True
except ImportError:
    HAS_PANDAS = False

try:
    from catboost import CatBoostClassifier
    HAS_CATBOOST = True
except ImportError:
    HAS_CATBOOST = False


REGULATORY_CATEGORIES: list[str] = [
    "Voltage-related problems",
    "Power interruption",
    "Load shedding",
    "Metering problems",
    "Billing disputes",
    "Disconnection",
    "Reconnection",
    "New electricity connection",
    "Other electricity-related complaints",
]

CATEGORY_TO_DEPT_TYPE: dict[str, str] = {
    "Voltage-related problems": "Electrical Maintenance Team",
    "Power interruption": "Distribution & Maintenance Team",
    "Load shedding": "Grid & Load Dispatch Team",
    "Metering problems": "Metering Department",
    "Billing disputes": "Billing Department",
    "Disconnection": "Revenue & Connection Team",
    "Reconnection": "Revenue & Connection Team",
    "New electricity connection": "New Connection Department",
    "Other electricity-related complaints": "Section Grievance Cell",
}

# Curated domain seed corpus for the 9 regulatory categories (used for local on-prem NLP fitting)
SEED_CORPUS: list[tuple[str, str]] = [
    # 1. Voltage-related problems
    ("Severe low voltage in our house, fans running very slow and lights dimming every evening", "Voltage-related problems"),
    ("High voltage surge damaged appliances, sudden voltage fluctuation on phase line", "Voltage-related problems"),
    ("Frequent voltage fluctuation and flickering bulbs in domestic connection", "Voltage-related problems"),
    ("Single phasing issue and very dim supply voltage in agricultural pump feeder", "Voltage-related problems"),
    ("Unstable voltage readings oscillating between 140V and 270V damaging refrigerator", "Voltage-related problems"),
    ("Over voltage and phase imbalance in commercial shop three phase supply", "Voltage-related problems"),
    ("Dim light and low voltage problem every night between 7 PM and 11 PM", "Voltage-related problems"),
    ("Neutral wire loose causing dangerous voltage surge and stabilizer tripping", "Voltage-related problems"),
    # 2. Power interruption
    ("Complete power outage in our locality since 2 hours, no electricity in entire street", "Power interruption"),
    ("No power supply in my house while neighbors have electricity, fuse blown on pole", "Power interruption"),
    ("Sudden blackout after heavy rain and thunderstorm, feeder tripped and power cut", "Power interruption"),
    ("Transformer fuse blown, total power failure in apartment block since morning", "Power interruption"),
    ("Electricity went off suddenly at midnight, no supply in colony", "Power interruption"),
    ("Frequent power tripping every 15 minutes, supply not staying stable", "Power interruption"),
    ("Service cable fault from pole to house causing total loss of power supply", "Power interruption"),
    ("Underground cable fault caused complete electricity interruption in market area", "Power interruption"),
    # 3. Load shedding
    ("Unannounced daily load shedding for 4 hours every afternoon without schedule", "Load shedding"),
    ("Scheduled rotational power cut exceeding announced load shedding duration", "Load shedding"),
    ("Daily peak hour load shedding every evening from 6 PM to 9 PM in rural feeder", "Load shedding"),
    ("Why is there routine load shedding twice a day during summer heatwave", "Load shedding"),
    ("Planned feeder shutdown and load curtailment affecting industrial shift", "Load shedding"),
    ("Excessive load relief cuts in agricultural hours every single day", "Load shedding"),
    ("Repeated scheduled power rationing and rotational outage in our panchayat", "Load shedding"),
    # 4. Metering problems
    ("Smart electricity meter display is completely blank and burnt smell from meter box", "Metering problems"),
    ("Meter running very fast even when all household switches and main MCB are turned off", "Metering problems"),
    ("Defective digital meter showing error code ERR-04 and not recording units properly", "Metering problems"),
    ("Request for meter testing and replacement of broken glass faulty energy meter", "Metering problems"),
    ("Prepaid smart meter balance not updating and meter relay stuck", "Metering problems"),
    ("Meter seal broken during storm and terminal block melted on single phase meter", "Metering problems"),
    ("Creeping fault in three phase meter jumping units abnormally", "Metering problems"),
    # 5. Billing disputes
    ("Received abnormally high electricity bill of Rs 24000 instead of usual Rs 1200", "Billing disputes"),
    ("Wrong meter reading entered in monthly bill, billed on average provisional basis", "Billing disputes"),
    ("Double billing and previous online payment not credited in current invoice", "Billing disputes"),
    ("Incorrect tariff slab applied, domestic house charged commercial tariff rate", "Billing disputes"),
    ("Arrears wrongly added to my electricity bill despite paying all dues on time", "Billing disputes"),
    ("Dispute over estimated bill calculation and wrong fixed demand charges", "Billing disputes"),
    ("Payment deducted from bank account twice for electricity bill receipt correction", "Billing disputes"),
    # 6. Disconnection
    ("My electricity supply was wrongly disconnected even though bill was already paid", "Disconnection"),
    ("Request temporary disconnection of electricity connection as house is under demolition", "Disconnection"),
    ("Permanent disconnection and account closure request for vacated shop premises", "Disconnection"),
    ("Illegal or mistaken disconnection by lineman without prior notice despite zero dues", "Disconnection"),
    ("Disconnect old unused meter connection and issue no-dues certificate", "Disconnection"),
    ("Supply cut off abruptly by disconnection squad despite active installment plan", "Disconnection"),
    # 7. Reconnection
    ("Paid all pending electricity arrears online, please restore and reconnect power supply", "Reconnection"),
    ("Reconnection fee and overdue bill paid 24 hours ago but line still not reconnected", "Reconnection"),
    ("Request urgent reconnection of domestic meter after clearing disconnection dues", "Reconnection"),
    ("Smart meter remote reconnection not triggered after recharge and full bill payment", "Reconnection"),
    ("Cleared pending bill receipt attached, kindly send lineman to reconnect service wire", "Reconnection"),
    ("Restore disconnected commercial connection after payment of reconnection charges", "Reconnection"),
    # 8. New electricity connection
    ("Applied for new domestic electricity connection 3 weeks ago, inspection pending", "New electricity connection"),
    ("Need new three phase commercial electricity connection and meter installation for shop", "New electricity connection"),
    ("New agricultural pump set electricity connection feasibility and pole extension", "New electricity connection"),
    ("Delay in releasing new service connection after paying security deposit and estimate", "New electricity connection"),
    ("Application for new rooftop solar net metering and new house power connection", "New electricity connection"),
    ("New industrial LT electricity connection load sanction and meter allotment", "New electricity connection"),
    # 9. Other electricity-related complaints
    ("Request name transfer and ownership change on electricity account after property purchase", "Other electricity-related complaints"),
    ("Electric pole leaning dangerously near boundary wall needs shifting or straightening", "Other electricity-related complaints"),
    ("Tree branches touching overhead electricity wires need trimming before monsoon", "Other electricity-related complaints"),
    ("Street light transformer fencing broken and open distribution pillar box door", "Other electricity-related complaints"),
    ("Load enhancement request from 2 kW to 5 kW and address correction in consumer profile", "Other electricity-related complaints"),
    ("Suspected electricity theft hooking on overhead LT line in neighborhood", "Other electricity-related complaints"),
    ("Fallen live electrical wire sparking on wet main road endangering pedestrians", "Other electricity-related complaints"),
]

SAFETY_PATTERNS: list[tuple[str, str]] = [
    (r"\b(fallen|snapped|broken|cut|hanging)\b.{0,25}\b(wire|conductor|cable|line)\b", "Fallen or snapped electrical conductor"),
    (r"\b(wire|conductor|cable|line)\b.{0,25}\b(fallen|snapped|hanging|on road|on ground)\b", "Live conductor on ground/road"),
    (r"\b(live wire|bare wire|exposed wire|exposed conductor|open feeder|naked wire)\b", "Exposed live electrical conductor"),
    (r"\b(electrocut|electric shock|shocked|current shock)\b", "Electrocution / electric shock hazard"),
    (r"\b(spark|sparking|fire|burning|flames|explosion|exploded|smoke|arcing|short circuit fire)\b", "Active electrical fire / sparking / explosion"),
    (r"\b(fallen pole|broken pole|pole collapsed|pole fell|leaning dangerously)\b", "Collapsed or dangerously leaning utility pole"),
    (r"\b(hospital|icu|ventilator|oxygen|life support)\b", "Critical life-support / medical facility emergency"),
]


def detect_safety_hazards(text: str) -> list[str]:
    """Dedicated safety gate independent of AI classifier confidence."""
    lower = (text or "").lower()
    hazards: list[str] = []
    for pattern, label in SAFETY_PATTERNS:
        if re.search(pattern, lower):
            if label not in hazards:
                hazards.append(label)
    return hazards


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


class ComplaintClassifier:
    """Module 1: NLP Classifier for the 9 regulatory complaint categories."""

    def __init__(self) -> None:
        self.vectorizer = None
        self.model = None
        self.extra_samples: list[tuple[str, str]] = []
        self._fit()

    def _fit(self) -> None:
        if not HAS_SKLEARN:
            return
        corpus = SEED_CORPUS + self.extra_samples
        texts = [t for t, _ in corpus]
        labels = [c for _, c in corpus]
        self.vectorizer = TfidfVectorizer(
            ngram_range=(1, 2),
            stop_words="english",
            sublinear_tf=True,
            min_df=1,
        )
        X = self.vectorizer.fit_transform(texts)
        self.model = LogisticRegression(C=3.2, max_iter=500, class_weight="balanced")
        self.model.fit(X, labels)

    def add_verified_feedback(self, text: str, confirmed_category: str) -> None:
        """Incorporate human officer category corrections into on-prem NLP model."""
        if text and confirmed_category in REGULATORY_CATEGORIES:
            self.extra_samples.append((text, confirmed_category))
            self._fit()

    def classify(
        self,
        description: str,
        user_selected_category: str | None = None,
        consumer_category: str = "Domestic",
        channel: str = "Consumer Web Portal",
    ) -> dict:
        clean_desc = (description or "").strip()
        hazards = detect_safety_hazards(clean_desc)
        is_safety = len(hazards) > 0

        if HAS_SKLEARN and self.model is not None and self.vectorizer is not None and clean_desc:
            X = self.vectorizer.transform([clean_desc])
            probs = self.model.predict_proba(X)[0]
            classes = list(self.model.classes_)
            ranked = sorted(zip(classes, probs), key=lambda x: x[1], reverse=True)

            # Extract top matching vocabulary tokens for explainability
            feature_names = self.vectorizer.get_feature_names_out()
            nonzero_idx = X.nonzero()[1]
            matched_terms = [str(feature_names[i]) for i in nonzero_idx[:6]]
        else:
            # Keyword fallback if description empty or sklearn absent
            ranked = [(c, 1.0 / len(REGULATORY_CATEGORIES)) for c in REGULATORY_CATEGORIES]
            matched_terms = []

        pred_cat, top_prob = ranked[0]
        second_prob = ranked[1][1] if len(ranked) > 1 else 0.0
        margin = float(top_prob - second_prob)
        confidence = round(float(top_prob), 4)

        # Check ambiguity or disagreement with consumer's manually picked category
        valid_manual = user_selected_category if user_selected_category in REGULATORY_CATEGORIES else None
        disagrees_with_user = bool(valid_manual and valid_manual != pred_cat)
        low_confidence = confidence < 0.42 or margin < 0.10
        ambiguous = low_confidence or disagrees_with_user or len(clean_desc.split()) < 4

        # When confidence is low and consumer explicitly selected a valid category, respect manual choice but flag for officer verification
        if low_confidence and valid_manual:
            effective_category = valid_manual
        else:
            effective_category = pred_cat

        needs_verification = ambiguous or is_safety

        reasons: list[str] = []
        if matched_terms:
            reasons.append(f"Matched domain terms: {', '.join(matched_terms)}")
        else:
            reasons.append("Limited domain keywords in description; flagged for manual review")
        if disagrees_with_user:
            reasons.append(f"Consumer selected '{valid_manual}' while text model suggested '{pred_cat}'")
        if is_safety:
            reasons.append(f"SAFETY ESCALATION TRIGGERED: {'; '.join(hazards)}")
        reasons.append(f"Consumer segment: {consumer_category} via {channel}")

        return {
            "predicted_category": pred_cat,
            "effective_category": effective_category,
            "confidence_score": confidence,
            "top_probabilities": [
                {"category": c, "probability": round(float(p), 4)} for c, p in ranked[:3]
            ],
            "ambiguous_flag": ambiguous,
            "needs_manual_verification": needs_verification,
            "is_safety_critical": is_safety,
            "safety_hazards": hazards,
            "explanation_text": " | ".join(reasons),
            "model_label": "On-Prem TF-IDF + LogisticRegression Domain Classifier (Seed + Officer Feedback Corpus)",
        }


class IntelligentRouter:
    """Module 2: Jurisdiction, specialty, and workload-aware office routing."""

    def route(
        self,
        category: str,
        problem_lat: float,
        problem_lng: float,
        problem_division: str,
        consumer_category: str,
        is_safety_critical: bool,
        offices: list[dict],
    ) -> dict:
        target_dept_type = "Emergency & Safety Response Team" if is_safety_critical else CATEGORY_TO_DEPT_TYPE.get(
            category, "Section Grievance Cell"
        )

        best_office = None
        best_score = float("inf")
        best_dist = 0.0

        for off in offices:
            dist_km = haversine_km(problem_lat, problem_lng, float(off["lat"]), float(off["lng"]))
            same_div = (off["division"].lower() == (problem_division or "").lower())
            same_specialty = (off["office_type"].lower() == target_dept_type.lower())

            # Lower score is better: prioritize exact specialty + matching division + proximity + lighter workload
            score = dist_km
            if not same_specialty:
                score += 35.0
            if not same_div:
                score += 20.0
            score += float(off.get("active_workload", 0)) * 0.4

            if score < best_score:
                best_score = score
                best_office = off
                best_dist = dist_km

        if best_office is None and offices:
            best_office = offices[0]

        reason_parts = []
        if is_safety_critical:
            reason_parts.append("Immediate Safety Escalation routed to emergency response unit")
        else:
            reason_parts.append(f"Category '{category}' maps to {target_dept_type}")
        if best_office:
            reason_parts.append(
                f"Jurisdiction '{best_office['division']}' ({best_dist:.1f} km from fault pin, "
                f"active queue: {best_office.get('active_workload', 0)} tickets)"
            )
        if consumer_category in ("Industrial", "Institutional / Essential Services"):
            reason_parts.append(f"Priority feeder attention for {consumer_category} connection")

        return {
            "recommended_office": best_office,
            "target_department_type": target_dept_type,
            "distance_km": round(best_dist, 2),
            "routing_reason": " · ".join(reason_parts),
        }


class ResolutionAndRiskEstimator:
    """Module 3: Resolution-time & official regulatory deadline violation risk predictor.

    Strictly separates estimated resolution time from official regulatory deadlines,
    and explicitly labels baseline estimates when large historical logs are absent.
    """

    BASE_DURATION_HOURS: dict[str, float] = {
        "Voltage-related problems": 4.2,
        "Power interruption": 2.8,
        "Load shedding": 3.5,
        "Metering problems": 32.0,
        "Billing disputes": 38.0,
        "Disconnection": 16.0,
        "Reconnection": 4.5,
        "New electricity connection": 120.0,
        "Other electricity-related complaints": 28.0,
    }

    def estimate(
        self,
        category: str,
        registered_at: datetime,
        official_sla_hours: float,
        is_rural: bool,
        consumer_category: str,
        is_safety_critical: bool,
        office_workload: int = 4,
        technician_count: int = 4,
        current_status: str = "Submitted",
        historical_avg_hours: float | None = None,
        historical_sample_count: int = 0,
        now: datetime | None = None,
    ) -> dict:
        now_dt = now or datetime.now()

        # Only claim historical statistical basis if >= 20 real resolved records exist for this category
        if historical_avg_hours is not None and historical_sample_count >= 20:
            base_hrs = float(historical_avg_hours)
            estimate_basis = f"Historical Category Average ({historical_sample_count} resolved logs) + Live Workload"
        else:
            base_hrs = self.BASE_DURATION_HOURS.get(category, 24.0)
            estimate_basis = "Baseline Operational Estimate (Rule & Workload Calibrated — No Historical Training Logs Attached)"

        factors: list[str] = []

        if is_safety_critical:
            # Emergency make-safe dispatch mobilization is fast-tracked, though full repair still takes field crew time
            base_hrs = min(base_hrs, 2.2)
            factors.append("Critical electrical safety hazard — immediate emergency crew dispatch")

        if is_rural:
            base_hrs *= 1.25
            factors.append("Rural feeder travel & line patrol distance (+25% est. duration)")

        reg_hour = registered_at.hour
        if reg_hour >= 22 or reg_hour <= 5:
            if not is_safety_critical:
                base_hrs *= 1.18
                factors.append("Night-shift registration window (22:00–06:00)")

        tech_cap = max(1, technician_count)
        load_ratio = office_workload / tech_cap
        if load_ratio > 2.0:
            mult = min(1.55, 1.0 + (load_ratio - 2.0) * 0.12)
            base_hrs *= mult
            factors.append(f"Elevated office workload ({office_workload} active tickets / {tech_cap} technicians)")

        if consumer_category == "Institutional / Essential Services":
            base_hrs *= 0.82
            factors.append("Essential service priority restoration protocol")

        est_hours = round(max(0.5, base_hrs), 1)
        predicted_completion_at = registered_at + timedelta(hours=est_hours)
        official_deadline_at = registered_at + timedelta(hours=float(official_sla_hours))

        # Positive buffer means estimated completion is BEFORE official deadline; negative means projected overrun
        buffer_hours = round(float(official_sla_hours) - est_hours, 1)

        elapsed_hours = max(0.0, (now_dt - registered_at).total_seconds() / 3600.0)
        remaining_to_deadline = float(official_sla_hours) - elapsed_hours
        is_resolved = current_status == "Resolved"
        is_overdue = (not is_resolved) and (remaining_to_deadline < 0)

        if is_resolved:
            violation_prob = 0.0
            risk_category = "Low Risk"
        else:
            # Smooth logistic risk curve from ratio of estimated/elapsed time to official regulatory SLA
            effective_needed = max(est_hours, elapsed_hours + 0.5)
            ratio = effective_needed / max(0.5, float(official_sla_hours))
            raw_logit = (ratio - 0.82) * 5.2
            violation_prob = round(1.0 / (1.0 + math.exp(-raw_logit)), 3)
            if is_overdue:
                violation_prob = max(violation_prob, 0.96)
                factors.append(f"OVERDUE by {abs(remaining_to_deadline):.1f} hours past official regulatory deadline")
            elif remaining_to_deadline <= max(1.5, 0.2 * official_sla_hours):
                violation_prob = max(violation_prob, 0.78)
                factors.append(f"Approaching deadline ({remaining_to_deadline:.1f}h remaining)")

            if is_safety_critical:
                risk_category = "Critical / Safety Priority"
            elif is_overdue or violation_prob >= 0.68 or buffer_hours < 0:
                risk_category = "High Risk"
                if buffer_hours < 0:
                    factors.append(f"Estimated duration exceeds official SLA by {abs(buffer_hours):.1f}h")
            elif violation_prob >= 0.35 or ratio >= 0.68:
                risk_category = "Medium Risk"
            else:
                risk_category = "Low Risk"

        if not factors:
            factors.append("Within normal office capacity and regulatory response window")

        # System priority determination
        if is_safety_critical:
            priority = "Critical / Safety"
        elif risk_category == "High Risk" or category == "Power interruption" or consumer_category == "Institutional / Essential Services":
            priority = "High"
        elif category in ("Voltage-related problems", "Load shedding", "Reconnection"):
            priority = "Medium"
        else:
            priority = "Low"

        return {
            "estimated_hours": est_hours,
            "predicted_resolution_at": predicted_completion_at.isoformat(timespec="seconds"),
            "official_sla_hours": round(float(official_sla_hours), 1),
            "official_deadline_at": official_deadline_at.isoformat(timespec="seconds"),
            "deadline_diff_hours": buffer_hours,
            "violation_probability": violation_prob,
            "risk_category": risk_category,
            "is_overdue": is_overdue,
            "remaining_hours": round(remaining_to_deadline, 1),
            "priority": priority,
            "estimate_basis": estimate_basis,
            "risk_factors": factors,
        }


def map_raw_type_to_regulatory(raw_type: str) -> str:
    """Map raw DISCOM dataset complaint_type labels to the 9 official regulatory categories."""
    s = (raw_type or "").lower()
    if any(k in s for k in ("voltage", "fluctuat", "dim", "phase")):
        return "Voltage-related problems"
    if any(k in s for k in ("load shed", "curtail", "rotational")):
        return "Load shedding"
    if any(k in s for k in ("no power", "power", "outage", "interrupt", "fuse", "transformer", "breakdown", "emergency")):
        return "Power interruption"
    if "meter" in s:
        return "Metering problems"
    if any(k in s for k in ("bill", "tariff", "payment", "arrear")):
        return "Billing disputes"
    if "reconnect" in s:
        return "Reconnection"
    if "disconnect" in s:
        return "Disconnection"
    if any(k in s for k in ("new conn", "new service", "extension")):
        return "New electricity connection"
    return "Other electricity-related complaints"


class TrainedPrismV2Adapter:
    """Auto-loads exported LightGBM + CatBoost + PRISM v2 bundle when present on disk."""

    def __init__(self) -> None:
        self.is_loaded = False
        self.bundle_path: str | None = None
        self.bundle: dict | None = None
        self.cb_type = None
        self.cb_office = None
        self.load_error: str | None = None
        self.try_load()

    def _candidate_dirs(self) -> list[Path]:
        dirs: list[Path] = []
        env_dir = os.getenv("ECMS_MODEL_DIR", "").strip()
        if env_dir:
            dirs.append(Path(env_dir))
        app_dir = Path(__file__).resolve().parent.parent
        dirs.append(app_dir / "instance" / "models")
        dirs.append(Path(os.getenv("S6_OUT_DIR", r"D:\OIE\local_outputs\P6")) / "models")
        return dirs

    def try_load(self, explicit_dir: str | Path | None = None) -> bool:
        self.is_loaded = False
        self.bundle = None
        self.cb_type = None
        self.cb_office = None
        self.load_error = None

        if not (HAS_SKLEARN and HAS_PANDAS):
            self.load_error = "pandas or joblib not installed in web runtime"
            return False

        search_dirs = [Path(explicit_dir)] if explicit_dir else self._candidate_dirs()
        for d in search_dirs:
            bpath = d / "prism_v2_bundle.joblib"
            if bpath.exists():
                try:
                    bundle = joblib.load(bpath)
                    self.bundle = bundle
                    self.bundle_path = str(bpath)
                    if HAS_CATBOOST and bundle.get("has_cb_type") and (d / "cb_type.cbm").exists():
                        cb_t = CatBoostClassifier()
                        cb_t.load_model(str(d / "cb_type.cbm"))
                        self.cb_type = cb_t
                    if HAS_CATBOOST and bundle.get("has_cb_office") and (d / "cb_office.cbm").exists():
                        cb_o = CatBoostClassifier()
                        cb_o.load_model(str(d / "cb_office.cbm"))
                        self.cb_office = cb_o
                    self.is_loaded = True
                    return True
                except Exception as exc:
                    self.load_error = f"Failed loading {bpath}: {exc}"
        return False

    def predict(
        self,
        *,
        registered_at: datetime,
        source: str,
        division: str,
        section: str,
        segment_rural_urban: str,
        category_hint: str,
        sec_15m_count: int = 1,
        sec_1h_count: int = 1,
        sec_day_count: int = 4,
        subdiv_1h_count: int = 1,
        div_day_count: int = 8,
    ) -> dict | None:
        if not self.is_loaded or not self.bundle:
            return None

        b = self.bundle
        cat_cols: list[str] = b["cat_cols"]
        hour = registered_at.hour
        minute = registered_at.minute
        dow = registered_at.weekday()
        month = registered_at.month
        is_weekend = 1 if dow in (5, 6) else 0
        is_night = 1 if (hour >= 22 or hour <= 5) else 0
        is_peak = 1 if (18 <= hour <= 22) else 0
        angle = 2.0 * math.pi * (hour + minute / 60.0) / 24.0

        row = {
            "hour": np.int32(hour),
            "minute": np.int32(minute),
            "dow": np.int32(dow),
            "month": np.int32(month),
            "is_weekend": np.int32(is_weekend),
            "is_night": np.int32(is_night),
            "is_peak": np.int32(is_peak),
            "sin_hour": np.float32(math.sin(angle)),
            "cos_hour": np.float32(math.cos(angle)),
            "source": str(source or "MISSING"),
            "circle_name": "ODISHA_CIRCLE",
            "division_name": str(division or "MISSING"),
            "sub_division_name": str(division or "MISSING"),
            "section_name": str(section or division or "MISSING"),
            "segment_rural_urban": str(segment_rural_urban or "Urban"),
            "category": str(category_hint or "MISSING"),
            "src_cat": f"{source or 'MISSING'}__{category_hint or 'MISSING'}",
            "sec_15m_count": np.float32(max(1, sec_15m_count)),
            "sec_1h_count": np.float32(max(1, sec_1h_count)),
            "sec_day_count": np.float32(max(1, sec_day_count)),
            "subdiv_1h_count": np.float32(max(1, subdiv_1h_count)),
            "div_day_count": np.float32(max(1, div_day_count)),
            "sec_burst_ratio": np.float32(max(1, sec_1h_count) / (max(1, sec_day_count) / 24.0 + 1.0)),
        }
        X_raw = pd.DataFrame([row])
        X_cb = X_raw.copy()
        for c in cat_cols:
            X_cb[c] = X_cb[c].astype(object)

        def _prep_lgb(cat_map: dict[str, list]) -> pd.DataFrame:
            Xl = X_raw.copy()
            for c in cat_cols:
                Xl[c] = pd.Categorical(Xl[c], categories=cat_map.get(c, []))
            return Xl

        # 1. Complaint Type Ensemble
        t_classes = np.array(b["t_classes"])
        t_mults = np.array(b["t_mults"], dtype="float64")
        t_probs = b["lgb_type"].predict_proba(_prep_lgb(b["t_cat_categories"]))
        if self.cb_type is not None:
            cb_p = self.cb_type.predict_proba(X_cb)
            cb_map = {c: i for i, c in enumerate(b["cb_type_classes"])}
            t_probs = 0.5 * t_probs + 0.5 * np.column_stack([cb_p[:, cb_map[c]] for c in t_classes])

        t_probs_1d = t_probs[0]
        raw_type_pred = str(t_classes[int(np.argmax(t_probs_1d * t_mults))])
        max_conf = float(np.max(t_probs_1d))
        tau = float(b.get("tau", 0.85))
        prism_auto_routed = (max_conf >= tau) and (raw_type_pred != "Emergency")

        # 2. Office Ensemble
        o_classes = np.array(b["o_classes"])
        o_mults = np.array(b["o_mults"], dtype="float64")
        o_probs = b["lgb_office"].predict_proba(_prep_lgb(b["o_cat_categories"]))
        if self.cb_office is not None:
            cb_op = self.cb_office.predict_proba(X_cb)
            cb_omap = {c: i for i, c in enumerate(b["cb_office_classes"])}
            o_probs = 0.5 * o_probs + 0.5 * np.column_stack([cb_op[:, cb_omap[c]] for c in o_classes])
        raw_office_pred = str(o_classes[int(np.argmax(o_probs[0] * o_mults))])

        # 3. Log1p Resolution Hours Regressor
        X_reg = _prep_lgb(b["reg_cat_categories"])
        for i in range(len(t_classes)):
            X_reg[f"p_{i}"] = np.float32(t_probs_1d[i])
        pred_hours = float(np.clip(np.expm1(b["reg_hours"].predict(X_reg)[0]), 0.1, 720.0))

        return {
            "raw_model_type": raw_type_pred,
            "regulatory_category": map_raw_type_to_regulatory(raw_type_pred),
            "confidence_score": round(max_conf, 4),
            "prism_tau": tau,
            "prism_auto_routed": prism_auto_routed,
            "model_emergency_flag": raw_type_pred == "Emergency",
            "raw_model_office": raw_office_pred,
            "predicted_resolution_hours": round(pred_hours, 1),
            "val_metrics": b.get("val_metrics", {}),
            "model_label": f"Trained PRISM v2 LightGBM{' + CatBoost' if self.cb_type is not None else ''} Bundle",
        }


classifier_singleton = ComplaintClassifier()
router_singleton = IntelligentRouter()
estimator_singleton = ResolutionAndRiskEstimator()
prism_v2_adapter = TrainedPrismV2Adapter()
