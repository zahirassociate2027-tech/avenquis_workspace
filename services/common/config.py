"""কনফিগ, .env, নিয়মের মান (rules) লোড করার কোড।"""
import os
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]


def load_env():
    for name in (".env.local", ".env"):
        p = ROOT / name
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            if v and k not in os.environ:
                os.environ[k] = v


def load_yaml(rel):
    p = ROOT / rel
    if not p.exists():
        raise FileNotFoundError(f"কনফিগ ফাইল পাওয়া যায়নি: {p}")
    return yaml.safe_load(p.read_text(encoding="utf-8")) or {}


def firm():
    return load_yaml("config/firm_style.yaml")


_RULES = None
USED_RULES = {}  # key -> verified(bool)


def rule(key):
    """নিয়মের মান পড়ে; কোন মান ব্যবহার হলো ও verified কিনা মনে রাখে।"""
    global _RULES
    if _RULES is None:
        _RULES = {r["key"]: r for r in load_yaml("config/rjsc_rules.yaml").get("rules", [])}
    if key not in _RULES:
        raise KeyError(f"config/rjsc_rules.yaml-এ '{key}' নেই")
    r = _RULES[key]
    USED_RULES[key] = bool(r.get("verified", False))
    return r["value"]


def unverified_rules_used():
    return sorted(k for k, ok in USED_RULES.items() if not ok)


def fmt_date(d):
    return d.strftime("%d-%b-%Y") if d else ""
