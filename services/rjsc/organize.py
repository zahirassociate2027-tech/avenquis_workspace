"""02_Output-এর ফাইল কাজ অনুযায়ী উপ-ফোল্ডারে সাজানো; প্রতিটি ফর্মের জন্য Attachments ফোল্ডার ও তালিকা।"""
import re
import shutil
from pathlib import Path

ROUTES = [
    (r"^RJSC_", "1_Requisition"),
    (r"^(01_Compliance_Summary|Filing_Data_and_Deadlines|02_Pending_Filing|03_Delay_and_Penalty|05_Upload_and_Scrutiny|"
     r"02_Default_Timeline|03_Sequential_Accounting)", "2_Working_Papers"),
    (r"^(02_Board_Notice|03_AGM_Notice|04_Directors_Report|05_AGM_Minutes|06_AGM_Attendance|07_Proxy)", "3_AGM_Documents"),
    (r"^08_Form_XII", "4_RJSC_Filing/Form_XII"),
    (r"^09_Schedule_X", "4_RJSC_Filing/Schedule_X"),
    (r"^10_Form_XXIII", "4_RJSC_Filing/Form_XXIII"),
    (r"^11_Form_23B", "4_RJSC_Filing/Form_23B"),
    (r"^04_Scrutiny_Cover_Letter", "4_RJSC_Filing/Cover_Letter"),
    (r"^(04_HC_Petition|05_Publication)", "5_High_Court"),
]

ATTACH = {
    "Form_XII": ["নতুন/পরিবর্তিত director-এর NID ও e-TIN কপি", "Director-এর সম্মতিপত্র (Form IX), প্রযোজ্য হলে",
                 "পদত্যাগ/অবসরের চিঠি, প্রযোজ্য হলে", "Board resolution (নিয়োগ/পরিবর্তন)"],
    "Schedule_X": ["Register of Members-এর হালনাগাদ কপি", "Share transfer instrument (Form 117) ও stamp duty রসিদ, প্রযোজ্য হলে",
                   "Allotment-এর Form XV-এর কপি, প্রযোজ্য হলে", "AGM minutes"],
    "Form_XXIII": ["Audited financial statements (সব পাতা, স্বাক্ষরিত, PDF)", "Audit report ও ICAB DVC-এর স্ক্রিনশট/প্রমাণ",
                   "AGM minutes (accounts গ্রহণ)"],
    "Form_23B": ["Auditor নিয়োগের চিঠি ও সম্মতিপত্র", "AGM minutes (auditor নিয়োগের সিদ্ধান্ত)"],
    "Cover_Letter": ["Scrutiny-র জন্য original নথির তালিকা"],
}


def prepare_filing_dirs(out):
    for form, items in ATTACH.items():
        d = Path(out) / "4_RJSC_Filing" / form / "Attachments"
        d.mkdir(parents=True, exist_ok=True)
        (d / "_সংযুক্তি_তালিকা.txt").write_text(
            "এই ফোল্ডারে portal-এ আপলোডের স্ক্যান কপি রাখুন:\n" + "\n".join(f"[ ] {x}" for x in items) + "\n",
            encoding="utf-8")


def clear_prepared(out):
    """আগের prepare-এর (01–05 ও Filing_Data) ফাইল সব উপ-ফোল্ডার থেকে মোছা। requisition ও forms-এর ফাইল অক্ষত।"""
    pat = re.compile(r"^(0[1-5]_.*\.docx|Filing_Data_and_Deadlines\.docx)$")
    for p in Path(out).rglob("*.docx"):
        if pat.match(p.name):
            p.unlink()


def organize(out):
    out = Path(out)
    moved = []
    for p in list(out.iterdir()):
        if not p.is_file():
            continue
        for rx, sub in ROUTES:
            if re.match(rx, p.name):
                dest = out / sub
                dest.mkdir(parents=True, exist_ok=True)
                target = dest / p.name
                if target.exists():
                    target.unlink()
                shutil.move(str(p), str(target))
                moved.append(f"{sub}/{p.name}")
                break
    prepare_filing_dirs(out)
    return moved
