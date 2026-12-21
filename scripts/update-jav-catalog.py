#!/usr/bin/env python3
"""Build the hlink ID-only index from an R18.dev SQL dump without executing SQL."""

import argparse
from collections import defaultdict
from datetime import datetime, timedelta, timezone
import gzip
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

DVD_ID = re.compile(rb"([a-z]{2,12}|fc2-ppv)[-_]([0-9]+)", re.I)
CONTENT_ID = re.compile(rb"(?:h_)?[0-9]*([a-z]{2,12})([0-9]+)(?:so|z)?", re.I)
DUMP_HOST = "https://r18dotdev.s3.eu-west-1.wasabisys.com/dumps"


def scheduled_snapshot():
    now = datetime.now(timezone.utc)
    tuesday = now - timedelta(days=(now.weekday() - 1) % 7)
    if tuesday.date() == now.date() and now.hour < 4:
        tuesday -= timedelta(days=7)
    return tuesday.date().isoformat()


def build_index(archive, snapshot):
    codes = defaultdict(set)
    with gzip.open(archive, "rb") as stream:
        for line in stream:
            if line.startswith(b"COPY public.derived_video ("):
                fields = line.split(b"(", 1)[1].split(b")", 1)[0].split(b", ")
                assert fields[:2] == [b"content_id", b"dvd_id"]
                break
        else:
            raise ValueError("snapshot has no video table")
        for line in stream:
            if line == b"\\.\n":
                break
            content_id, dvd_id, _ = line.split(b"\t", 2)
            if dvd_id in (b"\\N", b""):
                match = CONTENT_ID.fullmatch(content_id)
            else:
                match = DVD_ID.fullmatch(dvd_id)
            if match:
                prefix, number = match.groups()
                codes[prefix.decode().upper()].add(int(number))
        else:
            raise ValueError("snapshot video table is incomplete")
        for _ in stream:
            pass  # Finish decompression so gzip verifies the archive checksum.
    count = sum(map(len, codes.values()))
    if count < 100_000:
        raise ValueError(f"snapshot contains too few usable IDs: {count}")
    return {
        "version": 1,
        "snapshot": snapshot,
        "codes": {prefix: sorted(values) for prefix, values in sorted(codes.items())},
    }, count


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--snapshot", default=scheduled_snapshot())
    args = parser.parse_args()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.snapshot):
        parser.error("--snapshot must be YYYY-MM-DD")
    if not args.archive and args.output.exists():
        current = json.loads(args.output.read_text())
        if current["snapshot"] >= args.snapshot:
            print(f"already current: {current['snapshot']}")
            return
    with tempfile.TemporaryDirectory(dir=args.output.parent) as directory:
        temp = Path(directory)
        archive = args.archive or temp / "r18.sql.gz"
        if not args.archive:
            url = f"{DUMP_HOST}/r18dotdev_dump_{args.snapshot}.sql.gz"
            subprocess.run(
                ["curl", "-fsSL", "--retry", "2", "--connect-timeout", "15",
                 "--max-time", "7200", "-o", str(archive), url],
                check=True,
            )
        result, count = build_index(archive, args.snapshot)
        index = temp / "index.json"
        index.write_text(json.dumps(result, separators=(",", ":")) + "\n")
        index.chmod(0o644)
        os.replace(index, args.output)
    print(f"published {args.snapshot}: {count} catalog IDs")


if __name__ == "__main__":
    main()
