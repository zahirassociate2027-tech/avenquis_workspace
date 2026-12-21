"""ব্যবহার (প্রজেক্ট রুট থেকে):
  python -m services.rjsc.cli new-case   <Client> <FY>
  python -m services.rjsc.cli requisition <Client> <FY> [--scenario 1|2|3]
  python -m services.rjsc.cli analyze     <Client> <FY>
  python -m services.rjsc.cli triage      <Client> <FY>
  python -m services.rjsc.cli prepare     <Client> <FY>
  python -m services.rjsc.cli forms       <Client> <FY>
  python -m services.rjsc.cli status      <Client> <FY>
"""
import argparse
import sys

from ..common import checkpoint as cp
from ..common.config import fmt_date, unverified_rules_used
from . import analyze, forms, prepare, requisition
from .organize import organize
from .deadlines import triage as do_triage

CASE_TEMPLATE = {
    "meta": {"client_code": "", "fy": "", "agm_calendar_year": None},
    "inputs": {
        "incorporation_date": "", "last_agm_date": "", "agm_date": "",
        "agm_calendar_year": None, "agm_years_missed": 0, "defaulted_years": [],
        "filed_with_rjsc": False, "as_of": "", "scenario_override": None,
        "board_meeting_date": "", "agm_time": "", "agm_venue": "", "auditor_appointment_date": ""},
    "company": {"name": "", "registration_no": "", "registered_office": "", "authorized_capital": "",
                "paid_up_capital": "", "share_face_value": "", "auditor": "", "audit_report_date": "",
                "icab_dvc": "", "fy_end": "", "turnover": "", "net_profit": "", "total_assets": "",
                "directors": [], "shareholders": []},
    "prior": {"authorized_capital": "", "paid_up_capital": "", "registered_office": "", "auditor": "",
              "directors": [], "shareholders": []},
}


def _load(client, fy):
    cd = cp.case_dir(client, fy)
    if not (cd / "case.json").exists():
        sys.exit(f"কেস নেই। আগে চালান: python -m services.rjsc.cli new-case {client} {fy}")
    return cd, cp.read_json(cd / "case.json")


def cmd_new(a):
    cd = cp.case_dir(a.client, a.fy)
    for sub in ("00_Input", "01_Working", "02_Output", "03_QC"):
        (cd / sub).mkdir(parents=True, exist_ok=True)
    if not (cd / "case.json").exists():
        import copy
        t = copy.deepcopy(CASE_TEMPLATE)
        t["meta"].update(client_code=a.client, fy=a.fy)
        cp.write_json(cd / "case.json", t)
    if not (cd / "checkpoint.json").exists():
        cp.update(cd, client_ref=a.client, period=a.fy, current_step="new-case", last_completed_step="",
                  pending_issues=[], approval_reference="", fee_cleared=False, next_step="requisition")
    print(f"কেস তৈরি: {cd}\nপরের কাজ: case.json-এ জানা তথ্য লিখুন (বিশেষ করে inputs), 00_Input-এ নথি রাখুন।")


def _scenario(case, forced):
    if forced:
        return forced
    try:
        return do_triage(case)["scenario"] or 1
    except Exception:  # noqa: BLE001
        return 1


def cmd_req(a):
    cd, case = _load(a.client, a.fy)
    sc = _scenario(case, a.scenario)
    paths, left = requisition.build(case, sc, cd / "02_Output")
    organize(cd / "02_Output")
    cp.update(cd, current_step="requisition", last_completed_step="requisition", next_step="analyze",
              scenario=sc)
    print(f"Scenario {sc} অনুযায়ী Requisition তৈরি। বাকি [Insert] ঘর: {left}")
    for p in paths:
        print("  ", p)


def cmd_analyze(a):
    cd, case = _load(a.client, a.fy)
    print("নথি বিশ্লেষণ চলছে (Gemini → Groq)...")
    ex, filled = analyze.run(cd, print)
    print(f"\nবিশ্লেষণ শেষ। case.json-এ পূরণ হয়েছে: {len(filled)}টি ঘর। দ্বন্দ্ব: {len(ex['conflicts'])}, অস্পষ্ট: {len(ex['unclear'])}")
    for f in filled:
        print("  +", f)
    for c in ex["conflicts"]:
        print("  ! দ্বন্দ্ব:", c)
    cp.update(cd, current_step="analyze", last_completed_step="analyze", next_step="triage (case.json যাচাই করে)")
    print("\nজরুরি: case.json খুলে AI-পূরণ করা মানগুলো মূল নথির সাথে মিলিয়ে নিন।")


def cmd_triage(a):
    cd, case = _load(a.client, a.fy)
    t = do_triage(case)
    print(f"Scenario: {t['scenario']}  — {'; '.join(t['reasons'])}")
    print(f"AGM শেষ তারিখ: {fmt_date(t['agm_due'])} ({t['due_basis']})")
    for f in t["forms"]:
        print(f"  {f['form']}: {fmt_date(f['deadline'])}  দেরি: {f['days_late']} দিন")
    if unverified_rules_used():
        print("সতর্কতা: unverified নিয়ম ব্যবহার হয়েছে:", ", ".join(unverified_rules_used()))


def cmd_prepare(a):
    cd, case = _load(a.client, a.fy)
    t = do_triage(case)
    out = cd / "02_Output"
    made, left = prepare.run(case, t, out)
    organize(out)
    cp.update(cd, current_step="prepare", last_completed_step="prepare", scenario=t["scenario"],
              next_step="Manager review (03_QC) → Partner sign-off → Zero-Credit Gate → portal")
    print(f"Scenario {t['scenario']} — তৈরি হয়েছে:")
    for m in made:
        print("  ", m)
    print(f"\nমোট বাকি [Insert ...] ঘর: {left} (Word-এ হলুদে দেখাবে; ছাপার আগে পূরণ করুন)")
    print("ফোল্ডার:", out)


def cmd_forms(a):
    cd, case = _load(a.client, a.fy)
    t = do_triage(case)
    names, left = forms.run(case, t, cd / "02_Output")
    organize(cd / "02_Output")
    cp.update(cd, current_step="forms", last_completed_step="forms")
    print("তৈরি হয়েছে (AGM সহায়ক দলিল + RJSC ফর্মের তথ্যপত্র):")
    for n in names:
        print("  ", n)
    print(f"বাকি [Insert ...] ঘর: {left}\nফোল্ডার: {cd / '02_Output'}")


def cmd_status(a):
    cd, _ = _load(a.client, a.fy)
    import json
    print(json.dumps(cp.read_json(cd / "checkpoint.json", {}), ensure_ascii=False, indent=2))


def main(argv=None):
    ap = argparse.ArgumentParser(prog="rjsc")
    sp = ap.add_subparsers(dest="cmd", required=True)
    for name, fn in [("new-case", cmd_new), ("requisition", cmd_req), ("analyze", cmd_analyze),
                     ("triage", cmd_triage), ("prepare", cmd_prepare), ("forms", cmd_forms), ("status", cmd_status)]:
        p = sp.add_parser(name)
        p.add_argument("client")
        p.add_argument("fy")
        if name == "requisition":
            p.add_argument("--scenario", type=int, choices=[1, 2, 3])
        p.set_defaults(fn=fn)
    a = ap.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    main()
