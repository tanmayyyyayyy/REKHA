"""Kaggle-only, CPU-first synthetic UPI benchmark. No REKHA user data is read."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import time
import warnings

import matplotlib.pyplot as plt
import matplotlib
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, confusion_matrix, f1_score,
    precision_recall_curve, precision_score, recall_score, roc_auc_score, roc_curve)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

SEED = 42107
DATASET_REF = "skullagos5246/upi-transactions-2024-dataset"
DATASET_UPDATED = "2025-06-14"
OUT = Path("/kaggle/working/rekha_ml_outputs")
OUT.mkdir(parents=True, exist_ok=True)


def norm(value: object) -> str:
    return re.sub(r"[^a-z0-9]+", "", str(value).casefold())


def find_col(columns: list[str], *candidates: str) -> str | None:
    by_norm = {norm(c): c for c in columns}
    for candidate in candidates:
        if norm(candidate) in by_norm:
            return by_norm[norm(candidate)]
    return None


csvs = list(Path("/kaggle/input").rglob("*.csv"))
if len(csvs) != 1:
    raise RuntimeError(f"Expected exactly one attached CSV; found {len(csvs)}")
source = csvs[0]
df = pd.read_csv(source, low_memory=False)
columns = list(df.columns)
amount_col = find_col(columns, "Amount (INR)", "amount", "transaction_amount")
type_col = find_col(columns, "Transaction Type", "transaction_type", "type")
target_col = find_col(columns, "Fraud Flag", "fraud_flag", "is_fraud", "fraud")
timestamp_col = find_col(columns, "Timestamp", "transaction_timestamp", "datetime")
id_col = find_col(columns, "Transaction ID", "transaction_id", "txn_id")
if not amount_col or not type_col or not target_col:
    raise RuntimeError(f"Required target/amount/type columns unresolved. Actual columns: {columns}")

target_text = df[target_col].astype("string").str.strip().str.casefold()
target_map = {"1": 1, "true": 1, "fraud": 1, "fraudulent": 1,
              "0": 0, "false": 0, "legitimate": 0, "genuine": 0, "non-fraud": 0}
target = target_text.map(target_map)
if target.isna().any():
    numeric = pd.to_numeric(df[target_col], errors="coerce")
    target = numeric.where(numeric.isin([0, 1]), target)
amount = pd.to_numeric(df[amount_col], errors="coerce")
valid = target.isin([0, 1]) & amount.notna() & np.isfinite(amount) & (amount >= 0)
working = df.loc[valid].copy()
working["__target"] = target.loc[valid].astype("int8")
working["__amount_inr"] = amount.loc[valid].astype("float64")
working["__type"] = working[type_col].astype("string").fillna("__MISSING__").str.strip()
if working["__type"].eq("").any():
    working.loc[working["__type"].eq(""), "__type"] = "__MISSING__"

timestamp = pd.to_datetime(working[timestamp_col], errors="coerce", utc=True) if timestamp_col else None
if timestamp is not None and timestamp.notna().all():
    working["__time"] = timestamp
else:
    working["__time"] = pd.NaT

# Preserve repeated transactions. Group identical observations (or repeated IDs)
# so they cannot be split between train/validation/test and leak exact rows.
if id_col:
    grouping_values = working[id_col].astype("string").fillna("__MISSING_ID__")
else:
    grouping_values = pd.util.hash_pandas_object(working[columns], index=False).astype("string")
working["__group"] = grouping_values
group_index = working.groupby("__group", sort=False).agg(
    first_time=("__time", "min"), first_row=("__target", "size"))
if working["__time"].notna().all():
    group_index = group_index.sort_values("first_time", kind="stable")
else:
    group_index = group_index.sort_index(kind="stable")
n_groups = len(group_index)
if n_groups < 20:
    raise RuntimeError(f"Not enough independent groups for a stable three-way split: {n_groups}")
train_end = int(n_groups * 0.70)
valid_end = int(n_groups * 0.85)
group_order = group_index.index.to_list()
train_groups = set(group_order[:train_end])
valid_groups = set(group_order[train_end:valid_end])
test_groups = set(group_order[valid_end:])
train = working[working["__group"].isin(train_groups)]
valid_set = working[working["__group"].isin(valid_groups)]
test = working[working["__group"].isin(test_groups)]
assert not (train_groups & valid_groups or train_groups & test_groups or valid_groups & test_groups)

X_cols = ["__amount_inr", "__type"]
y_train, y_valid, y_test = (part["__target"].to_numpy() for part in (train, valid_set, test))
if min(np.bincount(y_train, minlength=2)) == 0 or min(np.bincount(y_valid, minlength=2)) == 0 or min(np.bincount(y_test, minlength=2)) == 0:
    raise RuntimeError("At least one chronological partition lacks a class; report unavailable rather than resampling test data.")

numeric_pipe = Pipeline([("impute", SimpleImputer(strategy="median")), ("scale", StandardScaler())])
categorical_pipe = Pipeline([("impute", SimpleImputer(strategy="most_frequent")),
                             ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False))])
prep = ColumnTransformer([("amount", numeric_pipe, ["__amount_inr"]),
                          ("type", categorical_pipe, ["__type"])], remainder="drop")
Xtr, Xv, Xte = (part[X_cols] for part in (train, valid_set, test))
models = {}
models["logistic_regression_balanced"] = Pipeline([
    ("preprocess", prep), ("classifier", LogisticRegression(class_weight="balanced", max_iter=500, random_state=SEED))])
models["logistic_regression_unweighted_baseline"] = Pipeline([
    ("preprocess", prep), ("classifier", LogisticRegression(max_iter=500, random_state=SEED))])
positive = int(y_train.sum())
negative = int(len(y_train) - positive)
try:
    from xgboost import XGBClassifier
    models["xgboost"] = Pipeline([("preprocess", prep), ("classifier", XGBClassifier(
        n_estimators=240, max_depth=5, learning_rate=0.06, subsample=0.9,
        colsample_bytree=0.9, reg_lambda=1.0, scale_pos_weight=max(1, negative / max(positive, 1)),
        eval_metric="logloss", tree_method="hist", n_jobs=2, random_state=SEED))])
except Exception as exc:  # dependency status is captured in report, never replaced with mock results
    print("XGBoost unavailable:", type(exc).__name__)
try:
    from lightgbm import LGBMClassifier
    models["lightgbm"] = Pipeline([("preprocess", prep), ("classifier", LGBMClassifier(
        n_estimators=240, max_depth=-1, num_leaves=15, learning_rate=0.06,
        class_weight="balanced", n_jobs=2, random_state=SEED, verbosity=-1))])
except Exception as exc:
    print("LightGBM unavailable:", type(exc).__name__)

print(json.dumps({
    "dataset": DATASET_REF, "dataset_updated": DATASET_UPDATED,
    "file_name": source.name, "rows_raw": int(len(df)), "columns": columns,
    "rows_valid": int(len(working)), "invalid_target_or_amount_rows": int((~valid).sum()),
    "target_column": target_col, "target_counts_raw": target_text.value_counts(dropna=False).to_dict(),
    "class_counts_valid": working["__target"].value_counts().sort_index().to_dict(),
    "missing_fraction": {str(k): float(v) for k, v in df.isna().mean().items()},
    "exact_duplicate_rows": int(df.duplicated(keep=False).sum()),
    "transaction_id_column": id_col, "timestamp_column": timestamp_col,
    "time_parse_success_count": int(working["__time"].notna().sum()),
    "feature_columns_used": [amount_col, type_col],
    "post_outcome_and_unavailable_columns_excluded": [c for c in columns if c not in {amount_col, type_col}],
    "split": {"method": "chronological grouped 70/15/15" if timestamp is not None and timestamp.notna().all() else "stable grouped row-fingerprint 70/15/15",
              "seed": SEED, "train_rows": len(train), "validation_rows": len(valid_set), "test_rows": len(test),
              "train_groups": len(train_groups), "validation_groups": len(valid_groups), "test_groups": len(test_groups),
              "class_counts": {"train": pd.Series(y_train).value_counts().sort_index().to_dict(),
                               "validation": pd.Series(y_valid).value_counts().sort_index().to_dict(),
                               "test": pd.Series(y_test).value_counts().sort_index().to_dict()}},
    "available_models": list(models),
    "application_compatibility": "experimental only; synthetic generated target, no validated REKHA feature parity"
}, default=str, indent=2))

summary = {
    "dataset_ref": DATASET_REF, "dataset_updated": DATASET_UPDATED,
    "source_file_name": source.name, "raw_row_count": int(len(df)),
    "valid_row_count": int(len(working)), "columns": columns,
    "target_column": target_col, "target_counts": working["__target"].value_counts().sort_index().to_dict(),
    "class_rate": float(working["__target"].mean()), "missing_fraction": {str(k): float(v) for k, v in df.isna().mean().items()},
    "exact_duplicate_rows_including_first": int(df.duplicated(keep=False).sum()),
    "amount_summary_inr": {str(k): float(v) for k, v in working["__amount_inr"].describe(percentiles=[.5, .9, .95, .99]).to_dict().items()},
    "time_range": ([str(working["__time"].min()), str(working["__time"].max())] if working["__time"].notna().all() else None),
    "features_used": ["amount_inr", "transaction_type"],
    "features_excluded_reason": "All other dataset fields are unavailable at REKHA payment review or can encode post-outcome, identity, device, demographics, geography, balances, or synthetic generator artifacts.",
    "label_provenance_limit": "Dataset author describes data as synthetic but does not provide an independently validated fraud-label process in dataset metadata.",
    "split_method": "chronological group split" if working["__time"].notna().all() else "stable row-fingerprint group split",
    "split_seed": SEED,
    "split_rows": {"train": int(len(train)), "validation": int(len(valid_set)), "test": int(len(test))},
    "split_group_fingerprints": {label: hashlib.sha256("\n".join(sorted(str(x) for x in group_set)).encode("utf-8")).hexdigest()
        for label, group_set in (("train", train_groups), ("validation", valid_groups), ("test", test_groups))},
    "split_class_counts": {"train": pd.Series(y_train).value_counts().sort_index().to_dict(),
                           "validation": pd.Series(y_valid).value_counts().sort_index().to_dict(),
                           "test": pd.Series(y_test).value_counts().sort_index().to_dict()},
    "model_results": {},
}

# EDA reports are aggregate-only; no row-level examples are exported.
fig, ax = plt.subplots(figsize=(7, 4))
counts = working["__target"].value_counts().sort_index()
ax.bar(["Legitimate label (0)", "Fraud label (1)"], [counts.get(0, 0), counts.get(1, 0)], color=["#197d6a", "#b33b46"])
ax.set_yscale("log")
ax.set_title("Generated target distribution (log count)")
fig.tight_layout(); fig.savefig(OUT / "class_distribution.png", dpi=140); plt.close(fig)
fig, ax = plt.subplots(figsize=(7, 4))
sns.histplot(data=working, x="__amount_inr", hue="__target", bins=50, element="step", stat="density", common_norm=False, ax=ax)
ax.set_xscale("symlog", linthresh=100); ax.set_title("Amount distribution by generated label")
fig.tight_layout(); fig.savefig(OUT / "amount_by_label.png", dpi=140); plt.close(fig)
fig, ax = plt.subplots(figsize=(7, 4))
sns.boxplot(data=working.assign(label=working["__target"].map({0: "Label 0", 1: "Label 1"})),
            x="label", y="__amount_inr", showfliers=False, ax=ax)
ax.set_yscale("symlog", linthresh=100); ax.set_title("Amount box plot by generated label (outliers hidden)")
fig.tight_layout(); fig.savefig(OUT / "amount_boxplot_by_label.png", dpi=140); plt.close(fig)
numeric_eda = df.select_dtypes(include=["number", "bool"]).copy()
if len(numeric_eda.columns) >= 2:
    plt.figure(figsize=(max(6, len(numeric_eda.columns) * .65), max(5, len(numeric_eda.columns) * .5)))
    sns.heatmap(numeric_eda.corr(numeric_only=True), cmap="vlag", center=0, annot=False)
    plt.title("Numeric column correlation (descriptive; not a causal explanation)")
    plt.tight_layout(); plt.savefig(OUT / "numeric_correlation.png", dpi=140); plt.close()
missingness = df.isna().mean().sort_values(ascending=False)
plt.figure(figsize=(max(7, len(missingness) * .55), 4))
missingness.plot(kind="bar", color="#3b8a7a"); plt.ylabel("Missing fraction")
plt.title("Dataset column missingness"); plt.tight_layout()
plt.savefig(OUT / "missingness.png", dpi=140); plt.close()
if working["__time"].notna().all():
    temporal = working.assign(month=working["__time"].dt.strftime("%Y-%m")).groupby(["month", "__target"]).size().unstack(fill_value=0)
    temporal.plot(kind="bar", figsize=(10, 4), title="Monthly row counts by generated label")
    plt.tight_layout(); plt.savefig(OUT / "monthly_label_counts.png", dpi=140); plt.close()
summary["categorical_counts"] = {"transaction_type": working["__type"].value_counts(dropna=False).to_dict()}
summary["monthly_label_counts"] = temporal.to_dict() if working["__time"].notna().all() else None

def metrics(y, p, threshold=0.5):
    pred = (p >= threshold).astype("int8")
    cm = confusion_matrix(y, pred, labels=[0, 1])
    tn, fp, fn, tp = (int(v) for v in cm.ravel())
    return {"threshold": float(threshold), "accuracy_secondary": float((pred == y).mean()),
            "precision": float(precision_score(y, pred, zero_division=0)),
            "recall": float(recall_score(y, pred, zero_division=0)),
            "f1": float(f1_score(y, pred, zero_division=0)),
            "pr_auc": float(average_precision_score(y, p)), "roc_auc": float(roc_auc_score(y, p)),
            "false_positive_rate": float(fp / max(1, fp + tn)), "false_negative_rate": float(fn / max(1, fn + tp)),
            "confusion_matrix_tn_fp_fn_tp": [tn, fp, fn, tp]}

for name, model in models.items():
    start = time.perf_counter()
    try:
        model.fit(Xtr, y_train)
        if "feature_schema" not in summary:
            transformed_names = model.named_steps["preprocess"].get_feature_names_out().tolist()
            summary["feature_schema"] = [{"name": str(feature), "type": "float64", "source": "amount_inr or one-hot transaction_type",
                "train_fitted": True, "missing_policy": "training median for amount; training most-frequent for type"}
                for feature in transformed_names]
        train_seconds = time.perf_counter() - start
        # Validation is reported separately and does not tune any parameters.
        val_p = model.predict_proba(Xv)[:, 1]
        start_inf = time.perf_counter()
        test_p = model.predict_proba(Xte)[:, 1]
        elapsed_inf = time.perf_counter() - start_inf
        result = {"state": "evaluated", "training_seconds": train_seconds,
                  "validation": metrics(y_valid, val_p), "held_out_test": metrics(y_test, test_p),
                  "test_batch_inference_seconds": elapsed_inf,
                  "test_batch_latency_ms_per_row": elapsed_inf / max(1, len(y_test)) * 1000}
        if name in {"xgboost", "lightgbm"}:
            # Native TreeSHAP contributions use this fitted model and the exact
            # training-fitted preprocessing transform. Contributions explain
            # model raw margin, not the cause or truth of a fraud label.
            x_fake = pd.DataFrame({"__amount_inr": [250.0, 18750.0, 50000.0],
                                   "__type": ["P2P", "P2M", "Unseen fictional type"]})
            z_fake = model.named_steps["preprocess"].transform(x_fake).astype(np.float32)
            if name == "xgboost":
                import xgboost as xgb
                contributions = model.named_steps["classifier"].get_booster().predict(
                    xgb.DMatrix(z_fake), pred_contribs=True)
            else:
                contributions = model.named_steps["classifier"].booster_.predict(z_fake, pred_contrib=True)
            feature_names = model.named_steps["preprocess"].get_feature_names_out().tolist()
            contribution_values = np.asarray(contributions)[:, :-1]
            bias_values = np.asarray(contributions)[:, -1]
            mean_abs = np.mean(np.abs(contribution_values), axis=0)
            order = np.argsort(mean_abs)[::-1]
            result["tree_shap"] = {"state": "computed_native_tree_shap", "output_space": "raw_margin",
                "causal_claim": False, "global_mean_absolute_contribution_top": [
                    {"feature": str(feature_names[i]), "mean_absolute_contribution": float(mean_abs[i])}
                    for i in order[:10]],
                "fictional_examples": [{"amount_inr": float(x_fake.iloc[row]["__amount_inr"]),
                    "transaction_type": str(x_fake.iloc[row]["__type"]),
                    "base_value": float(bias_values[row]),
                    "top_contributions": [{"feature": str(feature_names[i]), "raw_margin_contribution": float(contribution_values[row, i])}
                        for i in np.argsort(np.abs(contribution_values[row]))[::-1][:5]]}
                    for row in range(len(x_fake))]}
        summary["model_results"][name] = result
        fpr, tpr, _ = roc_curve(y_test, test_p)
        precision, recall, _ = precision_recall_curve(y_test, test_p)
        plt.figure(figsize=(5, 4)); plt.plot(fpr, tpr); plt.plot([0, 1], [0, 1], "--", color="#999")
        plt.xlabel("False positive rate"); plt.ylabel("True positive rate"); plt.title(f"{name}: held-out ROC")
        plt.tight_layout(); plt.savefig(OUT / f"{name}_roc.png", dpi=140); plt.close()
        plt.figure(figsize=(5, 4)); plt.plot(recall, precision)
        plt.xlabel("Recall"); plt.ylabel("Precision"); plt.title(f"{name}: held-out PR")
        plt.tight_layout(); plt.savefig(OUT / f"{name}_pr.png", dpi=140); plt.close()
        tn, fp, fn, tp = result["held_out_test"]["confusion_matrix_tn_fp_fn_tp"]
        plt.figure(figsize=(4, 4)); sns.heatmap([[tn, fp], [fn, tp]], annot=True, fmt="d", cmap="Blues", cbar=False,
                                                 xticklabels=["Pred 0", "Pred 1"], yticklabels=["True 0", "True 1"])
        plt.title(f"{name}: held-out confusion matrix"); plt.tight_layout()
        plt.savefig(OUT / f"{name}_confusion.png", dpi=140); plt.close()
        if "tree_shap" in result:
            top = result["tree_shap"]["global_mean_absolute_contribution_top"]
            pd.DataFrame(top).sort_values("mean_absolute_contribution").plot(
                kind="barh", x="feature", y="mean_absolute_contribution", legend=False,
                figsize=(7, 4), title=f"{name}: native TreeSHAP global mean |margin contribution|")
            plt.xlabel("Mean absolute raw-margin contribution")
            plt.tight_layout(); plt.savefig(OUT / f"{name}_tree_shap_global.png", dpi=140); plt.close()
        print(name, json.dumps(result, indent=2))
        # Export only documented model formats for research; the manifest marks
        # every artifact experimental and incompatible with the live workflow.
        if name == "xgboost":
            model.named_steps["classifier"].save_model(str(OUT / "xgboost_model.json"))
        elif name == "lightgbm":
            model.named_steps["classifier"].booster_.save_model(str(OUT / "lightgbm_model.txt"))
        elif name == "logistic_regression_balanced":
            clf = model.named_steps["classifier"]
            result["logistic_parameters"] = {"coefficients": clf.coef_.tolist(), "intercept": clf.intercept_.tolist(),
                "classes": clf.classes_.tolist(), "note": "Feature-space coefficients; preprocessing statistics and categories must accompany them."}
            result["preprocessor"] = {"amount_mean": float(model.named_steps["preprocess"].named_transformers_["amount"].named_steps["scale"].mean_[0]),
                "amount_scale": float(model.named_steps["preprocess"].named_transformers_["amount"].named_steps["scale"].scale_[0]),
                "type_categories": model.named_steps["preprocess"].named_transformers_["type"].named_steps["onehot"].categories_[0].tolist()}
    except Exception as exc:
        summary["model_results"][name] = {"state": "training_or_inference_failure", "error_type": type(exc).__name__}
        print(name, "failed:", type(exc).__name__)

summary["runtime"] = {"python": os.sys.version.split()[0], "numpy": np.__version__, "pandas": pd.__version__}
summary["runtime"].update({"scikit_learn": __import__("sklearn").__version__,
                           "matplotlib": matplotlib.__version__, "seaborn": sns.__version__})
try:
    import xgboost
    summary["runtime"]["xgboost"] = xgboost.__version__
except Exception:
    summary["runtime"]["xgboost"] = None
try:
    import lightgbm
    summary["runtime"]["lightgbm"] = lightgbm.__version__
except Exception:
    summary["runtime"]["lightgbm"] = None
summary["readiness"] = "experimental_only_incompatible_with_live_rekha_payment_workflow"
summary["model_selection"] = "No model selected for application use; this is synthetic benchmark evidence only."
summary["metric_semantics"] = "Held-out metrics describe this dataset and split only; not UPI real-world fraud accuracy or calibrated probability. Threshold is fixed at 0.5 and is not a customer policy."
with (OUT / "evaluation_metrics.json").open("w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2, default=str)
with (OUT / "dataset_manifest.json").open("w", encoding="utf-8") as f:
    json.dump({"dataset_ref": DATASET_REF, "dataset_updated": DATASET_UPDATED,
               "dataset_license": "CC0-1.0 (Kaggle metadata)", "source_file": source.name,
               "source_sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
               "row_count": len(df), "feature_contract": ["amount_inr", "transaction_type"],
               "target": target_col, "label_provenance": "synthetic according to author; rule/adjudication details not independently verified",
               "raw_dataset_exported": False}, f, indent=2)
schema = {"schema_version": "rekha-upi-synthetic-benchmark-v1", "input_features": [
    {"name": "amount_inr", "type": "float64", "unit": "INR", "missing": "median from training partition"},
    {"name": "transaction_type", "type": "string", "unit": "dataset category", "missing": "training most-frequent category"}],
    "transformed_features": summary.get("feature_schema", []), "target": "fraud_flag",
    "supported_domain": "synthetic UPI Transactions 2024 dataset only",
    "live_rekha_compatible": False,
    "incompatibility_reasons": ["generated target labels not independently validated", "dataset transaction-type semantics do not map exactly to REKHA PAY", "no customer-recipient history features", "only synthetic benchmark evidence"]}
with (OUT / "feature_schema.json").open("w", encoding="utf-8") as f:
    json.dump(schema, f, indent=2)
lr_model = models.get("logistic_regression_balanced")
if lr_model is not None and "evaluated" == summary["model_results"].get("logistic_regression_balanced", {}).get("state"):
    amount_scaler = lr_model.named_steps["preprocess"].named_transformers_["amount"].named_steps["scale"]
    onehot = lr_model.named_steps["preprocess"].named_transformers_["type"].named_steps["onehot"]
    prep_config = {"version": "training-only-amount-standard-scaler-and-type-onehot-v1",
        "amount_inr": {"median_imputation": float(lr_model.named_steps["preprocess"].named_transformers_["amount"].named_steps["impute"].statistics_[0]),
                       "mean": float(amount_scaler.mean_[0]), "scale": float(amount_scaler.scale_[0])},
        "transaction_type": {"missing_replacement": str(lr_model.named_steps["preprocess"].named_transformers_["type"].named_steps["impute"].statistics_[0]),
                             "categories": onehot.categories_[0].tolist(), "unknown_category": "all-zero one-hot vector"},
        "transformed_feature_order": summary.get("feature_schema", []),
        "fit_partition": "train only", "unit": "amount is INR", "deployment_enabled": False}
    with (OUT / "preprocessing_config.json").open("w", encoding="utf-8") as f:
        json.dump(prep_config, f, indent=2)
with (OUT / "model_metadata.json").open("w", encoding="utf-8") as f:
    json.dump({"artifact_version": "rekha-upi-synthetic-experiment-v1", "dataset": DATASET_REF,
        "dataset_updated": DATASET_UPDATED, "license": "CC0-1.0", "model_states": summary["model_results"],
        "feature_schema_file": "feature_schema.json", "preprocessing": "Training-only median imputation and standard scaling for amount; one-hot categories learned from training partition; no row resampling.",
        "split": summary["split_method"], "random_seed": SEED,
        "probability_interpretation": "Uncalibrated score on generated synthetic labels; not a real-world fraud probability.",
        "application_enabled": False, "application_compatibility": "incompatible"}, f, indent=2, default=str)
with (OUT / "dependency_versions.txt").open("w", encoding="utf-8") as f:
    for package in ("python", "numpy", "pandas", "scikit-learn", "matplotlib", "seaborn", "xgboost", "lightgbm"):
        f.write(f"{package}={summary['runtime'].get(package.replace('-', '_'), os.sys.version.split()[0] if package == 'python' else 'unknown')}\n")
checksums = []
for artifact in sorted(OUT.iterdir()):
    if artifact.is_file() and artifact.name != "artifact_checksums.txt":
        digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
        checksums.append(f"{digest}  {artifact.name}")
(OUT / "artifact_checksums.txt").write_text("\n".join(checksums) + "\n", encoding="utf-8")
print("REPORT_DIR", str(OUT))
