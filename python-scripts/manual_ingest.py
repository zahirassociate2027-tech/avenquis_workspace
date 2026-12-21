import sys, json, os, hashlib, shutil, datetime

ALLOWED_EXT = {".pdf", ".xlsx", ".xls", ".docx", ".csv"}
TOL = 0

def now():
    return datetime.datetime.now().isoformat(timespec="seconds")

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()

def safe_resolve(root, rel):
    root_abs = os.path.abspath(root)
    target = os.path.abspath(os.path.join(root_abs, rel))
    if target != root_abs and not target.startswith(root_abs + os.sep):
        return None
    return target

def load_registry(registry_path, clients_root):
    """Load registry JSON if present, else derive from Clients/*/case.json."""
    clients = []
    if registry_path and os.path.exists(registry_path):
        with open(registry_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        for c in data.get("clients", []):
            kws = []
            for k in ("clientCode", "clientName", "organization", "tin", "rjscRegistrationNo", "fy"):
                v = c.get(k)
                if isinstance(v, str) and v.strip():
                    kws.append(v.strip().lower())
            # folder name keywords
            if c.get("folder"):
                kws.append(os.path.basename(c["folder"]).lower())
            for extra in c.get("keywords", []):
                if isinstance(extra, str) and extra.strip():
                    kws.append(extra.strip().lower())
            clients.append({
                "clientCode": c.get("clientCode") or c.get("clientName") or "UNKNOWN",
                "folder": c.get("folder") or "",
                "fy": c.get("fy") or "",
                "keywords": list(dict.fromkeys(kws)),
            })
    # Also scan Clients/*/case.json if clients_root exists
    if clients_root and os.path.isdir(clients_root):
        for name in os.listdir(clients_root):
            cdir = os.path.join(clients_root, name)
            if not os.path.isdir(cdir): continue
            if name.startswith("_"): continue
            case_path = os.path.join(cdir, "case.json")
            if not os.path.exists(case_path): continue
            try:
                with open(case_path, "r", encoding="utf-8") as f:
                    case = json.load(f)
            except Exception:
                continue
            meta = case.get("meta", {}) or {}
            comp = case.get("company", {}) or {}
            kws = []
            for v in [meta.get("client_code"), meta.get("fy"), comp.get("name"),
                      comp.get("registration_no"), name]:
                if isinstance(v, str) and v.strip():
                    kws.append(v.strip().lower())
            # avoid duplicate by folder
            if not any(os.path.basename(c["folder"]).lower() == name.lower() for c in clients if c.get("folder")):
                clients.append({
                    "clientCode": meta.get("client_code") or name,
                    "folder": os.path.relpath(cdir, os.path.dirname(clients_root)).replace("\\", "/"),
                    "fy": meta.get("fy") or "",
                    "keywords": list(dict.fromkeys(kws)),
                })
    return clients

def classify(filename, clients):
    low = filename.lower()
    scored = []
    for c in clients:
        score = 0
        for kw in c.get("keywords", []):
            if len(kw) >= 2 and kw in low:
                score += len(kw)
        if score > 0:
            scored.append((score, c))
    if not scored:
        return None, "no keyword match"
    scored.sort(key=lambda x: x[0], reverse=True)
    if len(scored) > 1 and scored[0][0] == scored[1][0]:
        return None, "ambiguous match"
    return scored[0][1], ""

def pick_client_subfolder(client_dir):
    # Prefer existing 00_Input (as in ABC_RJSC) else 02-Documents-Received, else create 00_Input
    for sub in ("00_Input", "02-Documents-Received"):
        p = os.path.join(client_dir, sub)
        if os.path.isdir(p):
            return p
    p = os.path.join(client_dir, "00_Input")
    os.makedirs(p, exist_ok=True)
    return p

def handle(payload):
    try:
        inbox = payload.get("inbox_dir")
        clients_root = payload.get("clients_root", os.path.join(os.getcwd(), "Clients"))
        registry_path = payload.get("registry_path") or os.path.join(clients_root, "_client-registry.json")
        dry_run = bool(payload.get("dry_run", False))

        if not inbox or not os.path.isdir(inbox):
            return {"ok": False, "error": f"Inbox folder not found: {inbox}"}

        clients = load_registry(registry_path, clients_root)
        ledger_path = os.path.join(clients_root, "_ingestion-log.json")
        ledger = []
        seen_hashes = set()
        if os.path.exists(ledger_path):
            try:
                with open(ledger_path, "r", encoding="utf-8") as f:
                    ledger = json.load(f)
                    for e in ledger:
                        if e.get("sha256"):
                            seen_hashes.add(e["sha256"])
            except Exception:
                ledger = []

        summary = {"scanned": 0, "ingested": 0, "duplicates": 0, "unclassified": 0,
                   "skipped_ext": 0, "errors": 0, "actions": []}

        for fname in sorted(os.listdir(inbox)):
            fpath = os.path.join(inbox, fname)
            if not os.path.isfile(fpath):
                continue
            summary["scanned"] += 1
            ext = os.path.splitext(fname)[1].lower()
            if ext not in ALLOWED_EXT:
                summary["skipped_ext"] += 1
                summary["actions"].append({"file": fname, "status": "skipped_ext"})
                continue
            try:
                digest = sha256_file(fpath)
            except Exception as e:
                summary["errors"] += 1
                summary["actions"].append({"file": fname, "status": "error", "error": str(e)})
                continue

            if digest in seen_hashes:
                summary["duplicates"] += 1
                summary["actions"].append({"file": fname, "status": "duplicate", "sha256": digest})
                continue

            client, reason = classify(fname, clients)
            if client is None:
                dest_dir = os.path.join(clients_root, "_UNCLASSIFIED")
                summary["unclassified"] += 1
                target_client = None
            else:
                rel = client.get("folder") or ""
                # If folder is relative to clients_root parent, adjust: registry folder "Clients\\ABC..." vs clients_root ".../Clients"
                cdir = None
                if rel:
                    # try direct under clients_root using basename if rel includes Clients\
                    cand1 = safe_resolve(clients_root, rel)
                    # if rel starts with Clients/, use basename under clients_root
                    cand2 = safe_resolve(clients_root, os.path.basename(rel))
                    for cand in (cand1, cand2):
                        if cand and os.path.isdir(cand):
                            cdir = cand
                            break
                if not cdir:
                    # try find folder under clients_root matching clientCode or keywords
                    for n in os.listdir(clients_root):
                        if os.path.isdir(os.path.join(clients_root, n)) and (
                            client["clientCode"].lower() in n.lower() or
                            any(kw in n.lower() for kw in client["keywords"])
                        ):
                            cdir = os.path.join(clients_root, n)
                            break
                if not cdir:
                    dest_dir = os.path.join(clients_root, "_UNCLASSIFIED")
                    summary["unclassified"] += 1
                    target_client = None
                else:
                    dest_dir = pick_client_subfolder(cdir)
                    summary["ingested"] += 1
                    target_client = client["clientCode"]

            os.makedirs(dest_dir, exist_ok=True)
            base, ext2 = os.path.splitext(fname)
            dest_path = os.path.join(dest_dir, fname)
            # avoid overwrite: if exists, compare hash; else suffix
            if os.path.exists(dest_path):
                try:
                    if sha256_file(dest_path) == digest:
                        summary["duplicates"] += 1
                        summary["actions"].append({"file": fname, "status": "duplicate_existing", "sha256": digest})
                        continue
                except Exception:
                    pass
                dest_path = os.path.join(dest_dir, f"{base}_{digest[:8]}{ext2}")

            if not dry_run:
                shutil.copy2(fpath, dest_path)
                seen_hashes.add(digest)
                ledger.append({
                    "timestamp": now(),
                    "source": fpath,
                    "filename": fname,
                    "sha256": digest,
                    "client": target_client,
                    "destination": dest_path,
                    "status": "ingested" if target_client else "unclassified"
                })
            summary["actions"].append({
                "file": fname,
                "status": "dry_run" if dry_run else ("ingested" if target_client else "unclassified"),
                "client": target_client,
                "destination": dest_path,
                "sha256": digest,
            })

        if not dry_run:
            with open(ledger_path, "w", encoding="utf-8") as f:
                json.dump(ledger, f, indent=2, ensure_ascii=False)

        return {"ok": True, "summary": summary, "ledger": ledger_path, "dry_run": dry_run}
    except Exception as e:
        return {"ok": False, "error": str(e)}

if __name__ == "__main__":
    payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))