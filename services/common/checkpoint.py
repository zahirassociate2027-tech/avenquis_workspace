"""কেস ফোল্ডার ও checkpoint.json পরিচালনা (skill-এর Master Execution Control অনুযায়ী)।"""
import json
from datetime import datetime
from pathlib import Path

from .config import ROOT

SKILL_VERSION = "rjsc-annual-return-agm-specialist"


def case_dir(client, fy):
    return ROOT / "Clients" / client / "RJSC" / fy


def read_json(p, default=None):
    p = Path(p)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def write_json(p, data):
    Path(p).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def update(cdir, **kw):
    p = Path(cdir) / "checkpoint.json"
    cp = read_json(p, {}) or {}
    cp.setdefault("skill_version", SKILL_VERSION)
    cp.update(kw)
    cp["last_updated"] = datetime.now().strftime("%Y-%m-%d %H:%M")
    write_json(p, cp)
    return cp
