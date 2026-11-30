#!/usr/bin/env python3
"""Split EJDict-hand (tab-separated UTF-8 text) into letter-bucket JSON chunks.

Usage:
    python scripts/build_ejdict_chunks.py path/to/ejdict-hand-utf8.txt [output_dir]

Each output file `dict-data/ejdict/<letter>.json` maps lowercase headword -> Japanese meaning.
"""

from __future__ import annotations

import json
import pathlib
import string
import sys


def build_chunks(source_path: pathlib.Path, out_dir: pathlib.Path) -> dict[str, int]:
    buckets: dict[str, dict[str, str]] = {ch: {} for ch in string.ascii_lowercase}
    buckets["other"] = {}

    with source_path.open("r", encoding="utf-8") as fh:
        for raw_line in fh:
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split("\t", 1)
            if len(parts) < 2:
                continue
            headwords_raw, meaning = parts[0].strip(), parts[1].strip()
            if not headwords_raw or not meaning:
                continue
            for token in headwords_raw.split(","):
                word = token.strip().lower()
                if not word:
                    continue
                first = word[0]
                bucket_key = first if first in buckets else "other"
                if word in buckets[bucket_key]:
                    if meaning not in buckets[bucket_key][word]:
                        buckets[bucket_key][word] = f"{buckets[bucket_key][word]} / {meaning}"
                else:
                    buckets[bucket_key][word] = meaning

    out_dir.mkdir(parents=True, exist_ok=True)
    counts: dict[str, int] = {}
    for key, entries in buckets.items():
        if key == "other" and not entries:
            continue
        target = out_dir / f"{key}.json"
        target.write_text(json.dumps(entries, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        counts[key] = len(entries)

    manifest = {
        "source": source_path.name,
        "version": 1,
        "totalEntries": sum(counts.values()),
        "chunks": counts,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return counts


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python scripts/build_ejdict_chunks.py <ejdict-hand-utf8.txt> [output_dir]", file=sys.stderr)
        return 1
    source = pathlib.Path(sys.argv[1])
    out_dir = pathlib.Path(sys.argv[2]) if len(sys.argv) >= 3 else pathlib.Path("dict-data/ejdict")
    counts = build_chunks(source, out_dir)
    print(f"Generated {len(counts)} chunks ({sum(counts.values())} entries) in {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
