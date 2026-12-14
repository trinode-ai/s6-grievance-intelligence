# Trinode-AI — Problem 6: Consumer Grievance Intelligence (`S6`)

## Structure
- `ml/` — Baseline, LightGBM + CatBoost multi-task classifiers, PRISM `>=95%` confidence gate, outage clustering, and SLA breach flagging (reads from `D:\OIE\statement_6` outside git).
- `app/` — Flask RBAC Officer Triage Portal (Satyabrata & Trupti).

## Quickstart
```powershell
pip install -r requirements.txt
python ml/01_baseline_eval.py
```

**Data Security:** Never commit `.parquet`, `.csv`, model weights, or `local_outputs/` to GitHub.
