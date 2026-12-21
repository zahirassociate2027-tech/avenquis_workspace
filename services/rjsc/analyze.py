"""কাজ ২(ক): 00_Input-এর নথি পড়ে AI দিয়ে তথ্য বের করা। শুধু ফাঁকা ঘর পূরণ হয়, যা আছে তা বদলায় না।"""
from datetime import date
from pathlib import Path

from ..common import llm
from ..common.checkpoint import read_json, write_json
from ..common.readers import read_file

PROMPT = """You are a corporate secretarial assistant in Bangladesh (Companies Act 1994, RJSC).
Read the document below and extract facts. STRICT RULES: use only what is written in the document;
never guess or invent; use null when a value is not stated; dates must be ISO YYYY-MM-DD (null if unsure);
keep names and amounts exactly as written (amounts as plain strings).
Return ONLY a JSON object:
{
 "document_type": one of ["audited_accounts","audit_report","schedule_x","form_xii","aoa_moa","agm_minutes",
   "board_minutes","share_register","registry_extract","other"],
 "facts": {
   "company_name": null, "registration_no": null, "incorporation_date": null, "registered_office": null,
   "authorized_capital": null, "paid_up_capital": null, "share_face_value": null,
   "auditor_name": null, "audit_report_date": null, "icab_dvc": null, "financial_year_end": null,
   "agm_date": null, "last_agm_date": null, "turnover": null, "net_profit": null, "total_assets": null,
   "directors": [{"name": "", "designation": ""}],
   "shareholders": [{"name": "", "shares": ""}]
 },
 "unclear": ["anything ambiguous or contradictory you noticed"]
}
Document name: %s
-----
%s
"""

SCALARS = ["company_name", "registration_no", "incorporation_date", "registered_office", "authorized_capital",
           "paid_up_capital", "share_face_value", "auditor_name", "audit_report_date", "icab_dvc",
           "financial_year_end", "agm_date", "last_agm_date", "turnover", "net_profit", "total_assets"]
PRIOR_TYPES = {"schedule_x", "form_xii"}


def _iso_ok(v):
    try:
        date.fromisoformat(str(v))
        return True
    except ValueError:
        return False


def _merge(bucket, facts, fname, conflicts):
    for k in SCALARS:
        v = facts.get(k)
        if v in (None, "", "null"):
            continue
        if k.endswith("_date") and not _iso_ok(v):
            conflicts.append({"field": k, "note": f"তারিখ বোঝা যায়নি: {v}", "file": fname})
            continue
        if k in bucket and str(bucket[k]["value"]).strip() != str(v).strip():
            conflicts.append({"field": k, "a": bucket[k]["value"], "a_file": bucket[k]["file"], "b": v, "b_file": fname})
        else:
            bucket.setdefault(k, {"value": v, "file": fname})
    for lk in ("directors", "shareholders"):
        lst = [x for x in (facts.get(lk) or []) if isinstance(x, dict) and str(x.get("name", "")).strip()]
        if lst and (lk not in bucket or len(lst) > len(bucket[lk]["value"])):
            bucket[lk] = {"value": lst, "file": fname}


def run(case_dir, log=print):
    case_dir = Path(case_dir)
    inp = case_dir / "00_Input"
    files = sorted(p for p in inp.iterdir() if p.is_file()) if inp.exists() else []
    if not files:
        raise SystemExit(f"00_Input ফোল্ডারে কোনো ফাইল নেই: {inp}")
    current, prior, conflicts, unclear, index = {}, {}, [], [], []
    for p in files:
        rf = read_file(p)
        entry = {"file": p.name, "note": rf["note"], "type": None, "provider": None, "ok": False}
        if not rf["text"].strip() and not rf["vision"]:
            entry["note"] = entry["note"] or "খালি/পড়া যায়নি"
            index.append(entry)
            log(f"  ✗ {p.name}: {entry['note']}")
            continue
        prompt = PROMPT % (p.name, rf["text"] if rf["text"].strip() else "(attached file)")
        try:
            data, provider = llm.ask_json(prompt, [rf["vision"]] if rf["vision"] else None)
        except Exception as e:  # noqa: BLE001
            entry["note"] = f"AI ব্যর্থ: {e}"[:300]
            index.append(entry)
            log(f"  ✗ {p.name}: AI ব্যর্থ")
            continue
        dtype = data.get("document_type") or "other"
        entry.update(type=dtype, provider=provider, ok=True)
        _merge(prior if dtype in PRIOR_TYPES else current, data.get("facts") or {}, p.name, conflicts)
        unclear += [f"{p.name}: {u}" for u in (data.get("unclear") or [])]
        index.append(entry)
        log(f"  ✓ {p.name} → {dtype} ({provider})")

    extracted = {"files": index, "current": current, "prior": prior, "conflicts": conflicts, "unclear": unclear}
    write_json(case_dir / "01_Working" / "extracted.json", extracted)

    # case.json-এর শুধু ফাঁকা ঘর পূরণ
    case = read_json(case_dir / "case.json", {})
    case.setdefault("company", {}); case.setdefault("inputs", {}); case.setdefault("prior", {})
    filled = []

    def put(section, key, bucket, src, lst=False):
        if src in bucket and not case[section].get(key):
            case[section][key] = bucket[src]["value"]
            filled.append(f"{section}.{key} ← {bucket[src]['file']}")

    cm = {"name": "company_name", "registration_no": "registration_no", "registered_office": "registered_office",
          "authorized_capital": "authorized_capital", "paid_up_capital": "paid_up_capital",
          "share_face_value": "share_face_value", "auditor": "auditor_name", "audit_report_date": "audit_report_date",
          "icab_dvc": "icab_dvc", "fy_end": "financial_year_end", "turnover": "turnover",
          "net_profit": "net_profit", "total_assets": "total_assets", "directors": "directors",
          "shareholders": "shareholders"}
    for k, s in cm.items():
        put("company", k, current, s)
    for k, s in {"incorporation_date": "incorporation_date", "agm_date": "agm_date", "last_agm_date": "last_agm_date"}.items():
        put("inputs", k, current, s)
        if k == "incorporation_date":
            put("inputs", k, prior, s)
    for k, s in {"authorized_capital": "authorized_capital", "paid_up_capital": "paid_up_capital",
                 "registered_office": "registered_office", "auditor": "auditor_name",
                 "directors": "directors", "shareholders": "shareholders"}.items():
        put("prior", k, prior, s)
    case["_ai_filled"] = sorted(set(case.get("_ai_filled", []) + filled))
    write_json(case_dir / "case.json", case)
    return extracted, filled
