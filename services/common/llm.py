"""Gemini (প্রথমে) ও Groq (ব্যর্থ হলে) কল করার কোড। মডেলের নাম অ্যাপের route.ts-এর মতো।"""
import base64
import json
import os
import re

import requests

from .config import load_env

load_env()

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash")
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-20b")


def _gemini(prompt, files=None):
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("GEMINI_API_KEY নেই")
    parts = [{"text": prompt}]
    for mime, data in files or []:
        parts.append({"inline_data": {"mime_type": mime, "data": base64.b64encode(data).decode()}})
    body = {"contents": [{"parts": parts}],
            "generationConfig": {"temperature": 0, "responseMimeType": "application/json"}}
    r = requests.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent",
        headers={"x-goog-api-key": key}, json=body, timeout=180)
    r.raise_for_status()
    return r.json()["candidates"][0]["content"]["parts"][0]["text"]


def _groq(prompt):
    key = os.environ.get("GROQ_API_KEY")
    if not key:
        raise RuntimeError("GROQ_API_KEY নেই")
    r = requests.post(
        "https://api.groq.com/openai/v1/chat/completions",
        headers={"Authorization": f"Bearer {key}"},
        json={"model": GROQ_MODEL, "temperature": 0,
              "messages": [{"role": "user", "content": prompt}]},
        timeout=120)
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"]


def _parse_json(text):
    text = text.strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", text, flags=re.S)
        if not m:
            raise
        return json.loads(m.group(0))


def ask_json(prompt, files=None):
    """(dict, provider) ফেরত দেয়। ছবি/স্ক্যান থাকলে শুধু Gemini চলবে।"""
    errors = []
    try:
        return _parse_json(_gemini(prompt, files)), "gemini"
    except Exception as e:  # noqa: BLE001
        errors.append(f"gemini: {e}")
    if not files:
        try:
            return _parse_json(_groq(prompt)), "groq"
        except Exception as e:  # noqa: BLE001
            errors.append(f"groq: {e}")
    raise RuntimeError(" | ".join(errors))
