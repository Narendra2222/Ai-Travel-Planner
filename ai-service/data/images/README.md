# Destination Image Dataset Guide (Phase 8 — CNN / MobileNetV2)

Place real, labeled destination photographs in the folders below before running
`scripts/train_dl_mobilenetv2.py`. No synthetic or fake images are bundled.

## Supported Categories (6 Classes)
- `Beach`
- `Mountain`
- `Heritage`
- `Nature`
- `Culture`
- `Adventure`

## Option 1 — Automatic 70 / 15 / 15 Split (Recommended)
Put raw images inside:
```text
data/images/raw/
├── Beach/        (50–200+ .jpg/.png images)
├── Mountain/
├── Heritage/
├── Nature/
├── Culture/
└── Adventure/
```
Then run:
```powershell
cd e:\Ai-planner-travel\ai-service
.\.venv\Scripts\python.exe scripts\prepare_image_dataset.py
```

## Option 2 — Manual Splits
Populate directly:
```text
data/images/
├── train/<Category>/
├── val/<Category>/
└── test/<Category>/
```

## Train & Evaluate MobileNetV2
```powershell
.\.venv\Scripts\pip.exe install "tensorflow-cpu>=2.18.0,<2.20.0"
.\.venv\Scripts\python.exe scripts\train_dl_mobilenetv2.py --epochs 12
```
This saves:
- `models/mobilenetv2_travel_classifier.keras`
- `models/dl_class_names.json`
- `reports/dl_metrics.json`

Restart FastAPI afterwards — `/api/dl/status` automatically switches from `NOT_TRAINED` to `TRAINED`.
