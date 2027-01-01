"""
Validates real destination photographs and splits data/images/raw/<Class>/
into stratified train (70%), val (15%), and test (15%) folders.
Corrupt or unreadable images are skipped and reported.
"""
from pathlib import Path
import random
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "images" / "raw"
OUT_DIR = ROOT / "data" / "images"
VALID_EXTS = {".jpg", ".jpeg", ".png"}
CLASSES = ["Adventure", "Beach", "Culture", "Heritage", "Mountain", "Nature"]


def is_valid_image(path: Path) -> bool:
    try:
        with Image.open(path) as img:
            img.verify()
        return True
    except Exception:
        return False


def main():
    rng = random.Random(42)
    for split in ("train", "val", "test"):
        for cls in CLASSES:
            target = OUT_DIR / split / cls
            if target.exists():
                for old in target.iterdir():
                    if old.is_file():
                        old.unlink()
            target.mkdir(parents=True, exist_ok=True)

    if not RAW_DIR.exists():
        print(f"Raw directory does not exist yet: {RAW_DIR}")
        print("Created empty train/val/test class folders. Populate data/images/raw/<Category>/ and re-run.")
        return

    total_copied = 0
    for cls in CLASSES:
        src_cls = RAW_DIR / cls
        if not src_cls.exists():
            print(f"  [SKIP] Missing folder: {src_cls}")
            continue

        valid_files = [
            p for p in sorted(src_cls.iterdir())
            if p.is_file() and p.suffix.lower() in VALID_EXTS and is_valid_image(p)
        ]
        rng.shuffle(valid_files)
        n = len(valid_files)
        if n == 0:
            print(f"  [EMPTY] {cls}: 0 valid images")
            continue

        n_train = max(1, int(n * 0.70))
        n_val = max(1, int(n * 0.15)) if n >= 3 else 0
        splits = {
            "train": valid_files[:n_train],
            "val": valid_files[n_train:n_train + n_val],
            "test": valid_files[n_train + n_val:],
        }

        for split_name, files in splits.items():
            for fp in files:
                shutil.copy2(fp, OUT_DIR / split_name / cls / fp.name)
                total_copied += 1

        print(f"  [OK] {cls}: train={len(splits['train'])}, val={len(splits['val'])}, test={len(splits['test'])}")

    print(f"Done. Total valid images copied: {total_copied}")


if __name__ == "__main__":
    main()
