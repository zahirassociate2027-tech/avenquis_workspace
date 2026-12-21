"""তারিখ, deadline, দেরির দিন, Scenario (১/২/৩) ও অমিল যাচাই। সব হিসাব কোডে, AI-তে নয়।"""
from datetime import date

from dateutil.relativedelta import relativedelta

from ..common.config import fmt_date, rule


def pdate(s):
    if not s:
        return None
    if isinstance(s, date):
        return s
    return date.fromisoformat(str(s).strip())


def agm_due(inputs):
    """(due_date, calendar_limit, ব্যাখ্যা) ফেরত দেয়।"""
    inc, last = pdate(inputs.get("incorporation_date")), pdate(inputs.get("last_agm_date"))
    year = inputs.get("agm_calendar_year")
    month, day = (int(x) for x in str(rule("agm_calendar_limit")).split("-"))
    if last:
        by_months = last + relativedelta(months=int(rule("next_agm_months")))
        basis = f"পূর্ববর্তী AGM ({fmt_date(last)}) + {rule('next_agm_months')} মাস"
    elif inc:
        by_months = inc + relativedelta(months=int(rule("first_agm_months")))
        basis = f"incorporation ({fmt_date(inc)}) + {rule('first_agm_months')} মাস (প্রথম AGM)"
    else:
        return None, None, "incorporation_date বা last_agm_date নেই"
    cal_year = int(year) if year else by_months.year
    cal_limit = date(cal_year, month, day)
    if last:
        due = min(by_months, cal_limit)
        basis += f"; ক্যালেন্ডার সীমা {fmt_date(cal_limit)}"
    else:
        due = by_months
        basis += f"; ক্যালেন্ডার সীমা (প্রশাসনিক বর্ধনের জন্য) {fmt_date(cal_limit)}"
    return due, cal_limit, basis


def form_deadlines(agm_date, appointment_date=None):
    """AGM-এর পর ফর্মগুলোর শেষ তারিখ।"""
    if not agm_date:
        return []
    from datetime import timedelta
    appt = appointment_date or agm_date
    return [
        {"form": "Form XII", "section": "s.115", "days": int(rule("form_xii_days")),
         "base": "AGM", "deadline": agm_date + timedelta(days=int(rule("form_xii_days")))},
        {"form": "Schedule X", "section": "s.36", "days": int(rule("schedule_x_days")),
         "base": "AGM", "deadline": agm_date + timedelta(days=int(rule("schedule_x_days")))},
        {"form": "Form XXIII (Audited accounts + ICAB DVC)", "section": "s.183", "days": int(rule("form_xxiii_days")),
         "base": "AGM", "deadline": agm_date + timedelta(days=int(rule("form_xxiii_days")))},
        {"form": "Form 23B (Auditor)", "section": "s.210(2)", "days": int(rule("form_23b_days")),
         "base": "Auditor appointment" + ("" if appointment_date else " (ধরা হয়েছে AGM-এর দিন)"),
         "deadline": appt + timedelta(days=int(rule("form_23b_days")))},
    ]


def triage(case):
    i = case.get("inputs", {})
    today = pdate(i.get("as_of")) or date.today()
    agm = pdate(i.get("agm_date"))
    missed = int(i.get("agm_years_missed") or 0)
    filed = bool(i.get("filed_with_rjsc"))
    due, cal_limit, basis = agm_due(i)
    reasons = []

    if i.get("scenario_override") in (1, 2, 3):
        scenario = int(i["scenario_override"])
        reasons.append("ম্যানুয়ালি scenario_override দেওয়া হয়েছে")
    elif missed >= 2:
        scenario = 3
        reasons.append(f"{missed} বছরের AGM বাকি (একাধিক বছর default)")
    elif agm is None:
        if cal_limit and today > cal_limit:
            scenario = 3
            reasons.append(f"AGM হয়নি এবং আজ ({fmt_date(today)}) ক্যালেন্ডার সীমা {fmt_date(cal_limit)} পেরিয়ে গেছে")
        else:
            scenario = 1
            reasons.append("AGM এখনো হয়নি; সময়মতো Regular Return-এর প্যাকেজ")
    else:
        if cal_limit and agm > cal_limit:
            scenario = 3
            reasons.append(f"AGM ({fmt_date(agm)}) ক্যালেন্ডার সীমা {fmt_date(cal_limit)}-এর পরে হয়েছে")
        elif filed:
            scenario = 0
            reasons.append("RJSC-তে ইতিমধ্যে দাখিল (filed_with_rjsc = true); শুধু যাচাই")
        else:
            scenario = 2
            reasons.append("অডিট ও AGM সম্পন্ন, কিন্তু RJSC-তে দাখিল হয়নি")

    forms = form_deadlines(agm, pdate(i.get("auditor_appointment_date")))
    for f in forms:
        f["days_late"] = max(0, (today - f["deadline"]).days) if not filed else 0

    agm_late = None
    if due:
        ref = agm or today
        agm_late = max(0, (ref - due).days)

    exposure = None
    if scenario == 3 and due:
        days = max(0, (today - due).days)
        exposure = {
            "days_since_due": days,
            "one_off_max_per_officer": int(rule("fine_81_2_max")),
            "daily_max_per_officer": int(rule("fine_81_2_daily_max")),
            "indicative_max_per_officer": int(rule("fine_81_2_max")) + int(rule("fine_81_2_daily_max")) * days,
        }

    admin_ext = None
    if scenario in (1, 2) and due and cal_limit and (agm or today) > due:
        admin_ext = (f"s.81(1)-এর প্রশাসনিক বর্ধন সম্ভব হতে পারে: নির্ধারিত সময়ের পর "
                     f"{rule('agm_extension_apply_months')} মাসের মধ্যে আবেদন, এবং {fmt_date(cal_limit)}-এর বেশি নয়")

    return {"scenario": scenario, "reasons": reasons, "as_of": today, "agm_due": due,
            "calendar_limit": cal_limit, "due_basis": basis, "agm_days_late": agm_late,
            "forms": forms, "exposure": exposure, "admin_extension_note": admin_ext}


def _norm(s):
    return " ".join(str(s or "").lower().replace(",", "").split())


def discrepancies(case):
    """prior (গত বছরের Schedule X / Form XII) বনাম বর্তমান তথ্যের অমিল।"""
    co, pr = case.get("company", {}), case.get("prior", {})
    rows = []
    for key, label in [("authorized_capital", "Authorized capital"), ("paid_up_capital", "Paid-up capital"),
                       ("registered_office", "Registered office"), ("auditor", "Auditor")]:
        a, b = pr.get(key), co.get(key)
        if not a and not b:
            continue
        status = "মিলেছে" if _norm(a) == _norm(b) and a else ("তথ্য নেই" if not a or not b else "অমিল")
        rows.append({"item": label, "prior": a or "—", "current": b or "—", "status": status})

    ps = {_norm(x.get("name")): str(x.get("shares", "")).replace(",", "") for x in pr.get("shareholders", [])}
    cs = {_norm(x.get("name")): str(x.get("shares", "")).replace(",", "") for x in co.get("shareholders", [])}
    if ps or cs:
        for n in sorted(set(ps) | set(cs)):
            a, b = ps.get(n), cs.get(n)
            st = "মিলেছে" if a == b else ("শুধু বর্তমানে (নতুন)" if a is None else ("শুধু আগে (নেই)" if b is None else "অমিল"))
            rows.append({"item": f"Shareholder: {n.title()}", "prior": a or "—", "current": b or "—", "status": st})

    pd = {_norm(x.get("name")) for x in pr.get("directors", [])}
    cd = {_norm(x.get("name")) for x in co.get("directors", [])}
    if pd or cd:
        for n in sorted(pd | cd):
            st = "মিলেছে" if n in pd and n in cd else ("নতুন (Form XII লাগবে)" if n in cd else "আগে ছিলেন, এখন নেই (Form XII লাগবে)")
            rows.append({"item": f"Director: {n.title()}", "prior": "আছেন" if n in pd else "—",
                         "current": "আছেন" if n in cd else "—", "status": st})
    return rows
