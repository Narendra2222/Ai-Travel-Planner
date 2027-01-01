"""
Phase 8 Deep Learning Training Script — CNN / MobileNetV2 Transfer Learning
Framework: TensorFlow + Keras

Trains a custom destination-category classifier using MobileNetV2 pretrained on
ImageNet as the frozen feature extractor plus a custom classification head.
Never fabricates training data or pretends an untrained model works.

Usage:
  python scripts/train_dl_mobilenetv2.py --check-env
  python scripts/train_dl_mobilenetv2.py --epochs 12 --batch-size 16
"""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = ROOT / "data" / "images"
MODELS_DIR = ROOT / "models"
REPORTS_DIR = ROOT / "reports"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
REPORTS_DIR.mkdir(parents=True, exist_ok=True)

IMG_SIZE = (224, 224)


def count_images(split_dir: Path) -> dict:
    counts = {}
    if not split_dir.exists():
        return counts
    for cls_dir in sorted(p for p in split_dir.iterdir() if p.is_dir()):
        imgs = [p for p in cls_dir.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}]
        counts[cls_dir.name] = len(imgs)
    return counts


def build_model(tf, num_classes: int):
    layers = tf.keras.layers
    base_model = tf.keras.applications.MobileNetV2(
        input_shape=(*IMG_SIZE, 3),
        include_top=False,
        weights="imagenet",
    )
    base_model.trainable = False

    data_aug = tf.keras.Sequential([
        layers.RandomFlip("horizontal"),
        layers.RandomRotation(0.08),
        layers.RandomZoom(0.1),
    ], name="augmentation")

    inputs = tf.keras.Input(shape=(*IMG_SIZE, 3))
    x = data_aug(inputs)
    x = tf.keras.applications.mobilenet_v2.preprocess_input(x)
    x = base_model(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.30)(x)
    x = layers.Dense(128, activation="relu")(x)
    x = layers.Dropout(0.20)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)

    model = tf.keras.Model(inputs, outputs, name="voyageai_mobilenetv2_classifier")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def main():
    parser = argparse.ArgumentParser(description="Train VoyageAI MobileNetV2 image classifier.")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--check-env", action="store_true", help="Check TensorFlow/dataset readiness only.")
    args = parser.parse_args()

    train_dir = IMG_DIR / "train"
    val_dir = IMG_DIR / "val"
    test_dir = IMG_DIR / "test"

    train_counts = count_images(train_dir)
    val_counts = count_images(val_dir)
    test_counts = count_images(test_dir)
    print("Dataset counts:", {"train": train_counts, "val": val_counts, "test": test_counts})

    try:
        import tensorflow as tf
        print(f"TensorFlow version: {tf.__version__}")
    except ImportError:
        print("TensorFlow is NOT installed yet. Install with:")
        print('  .\\.venv\\Scripts\\pip.exe install "tensorflow-cpu>=2.18.0,<2.20.0"')
        sys.exit(0 if args.check_env else 1)

    if args.check_env:
        return

    non_empty_classes = [c for c, n in train_counts.items() if n > 0]
    if len(non_empty_classes) < 2 or sum(train_counts.values()) < 20:
        print("Insufficient training images found.")
        print("Populate data/images/train/<Category>/ and val/test folders (see data/images/README.md).")
        sys.exit(1)

    train_ds = tf.keras.utils.image_dataset_from_directory(
        train_dir, image_size=IMG_SIZE, batch_size=args.batch_size, label_mode="int", seed=42
    )
    class_names = train_ds.class_names
    val_ds = tf.keras.utils.image_dataset_from_directory(
        val_dir, image_size=IMG_SIZE, batch_size=args.batch_size, label_mode="int", shuffle=False, class_names=class_names
    ) if sum(val_counts.values()) > 0 else None

    test_ds = tf.keras.utils.image_dataset_from_directory(
        test_dir, image_size=IMG_SIZE, batch_size=args.batch_size, label_mode="int", shuffle=False, class_names=class_names
    ) if sum(test_counts.values()) > 0 else None

    AUTOTUNE = tf.data.AUTOTUNE
    train_ds = train_ds.prefetch(AUTOTUNE)
    if val_ds is not None:
        val_ds = val_ds.prefetch(AUTOTUNE)
    if test_ds is not None:
        test_ds = test_ds.prefetch(AUTOTUNE)

    model = build_model(tf, len(class_names))
    model_path = MODELS_DIR / "mobilenetv2_travel_classifier.keras"

    callbacks = [
        tf.keras.callbacks.EarlyStopping(patience=4, restore_best_weights=True, monitor="val_loss" if val_ds else "loss"),
        tf.keras.callbacks.ReduceLROnPlateau(factor=0.3, patience=2, monitor="val_loss" if val_ds else "loss"),
        tf.keras.callbacks.ModelCheckpoint(model_path, save_best_only=True, monitor="val_loss" if val_ds else "loss"),
    ]

    history = model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=args.epochs,
        callbacks=callbacks,
    )

    test_loss, test_acc = None, None
    confusion = None
    if test_ds is not None:
        import numpy as np
        from sklearn.metrics import confusion_matrix
        test_loss, test_acc = model.evaluate(test_ds, verbose=0)
        y_true = np.concatenate([y.numpy() for _, y in test_ds], axis=0)
        y_pred_probs = model.predict(test_ds, verbose=0)
        y_pred = np.argmax(y_pred_probs, axis=1)
        confusion = confusion_matrix(y_true, y_pred, labels=list(range(len(class_names)))).tolist()

    with open(MODELS_DIR / "dl_class_names.json", "w", encoding="utf-8") as f:
        json.dump(class_names, f, indent=2)

    monitor_key = "val_loss" if "val_loss" in history.history else "loss"
    best_epoch = int(min(range(len(history.history[monitor_key])), key=lambda i: history.history[monitor_key][i]))

    metrics = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "architecture": "MobileNetV2 (ImageNet Transfer Learning + Custom CNN Head)",
        "framework": f"TensorFlow {tf.__version__} / Keras",
        "classes": class_names,
        "train_images": int(sum(train_counts.values())),
        "val_images": int(sum(val_counts.values())),
        "test_images": int(sum(test_counts.values())),
        "final_train_accuracy": round(float(history.history["accuracy"][best_epoch]), 4),
        "final_val_accuracy": round(float(history.history["val_accuracy"][best_epoch]), 4) if "val_accuracy" in history.history else None,
        "test_accuracy": round(float(test_acc), 4) if test_acc is not None else None,
        "test_loss": round(float(test_loss), 4) if test_loss is not None else None,
        "confusion_matrix": confusion,
        "artifact": "models/mobilenetv2_travel_classifier.keras",
    }
    with open(REPORTS_DIR / "dl_metrics.json", "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print("Training complete! Metrics saved to reports/dl_metrics.json")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
