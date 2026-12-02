"""High-frequency listening dictation practice and per-student mistake notebooks."""

from __future__ import annotations

import fcntl
import json
import os
import re
import secrets
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Callable, Iterable

import listening_scoring as ls

BASE_DIR = Path(__file__).resolve().parent
BANK_PATH = BASE_DIR / "prompts" / "dictation_bank.json"
AUDIO_DIR = BASE_DIR / "static" / "audio" / "dictation"

TZ_SHANGHAI = timezone(timedelta(hours=8))

# Vocab / number fill types that may enter a notebook. Choice letters must not.
CHOICE_TYPES = {"mcq", "matching", "map", "choose_two", "choose_three", "tfng", "ynng", "yes_no", "true_false"}

ROUND_SIZE = 10
MASTERY_CORRECT = 2

MODE_GROUPS = {
    "mixed": None,
    "numbers": ("number", "date", "time", "price", "address"),
    "names": ("name", "place"),
    "nouns": ("noun", "phrase"),
}

MODE_LABELS = {
    "mixed": "混合",
    "numbers": "数字与日期时间",
    "names": "姓名与地名",
    "nouns": "名词与词组",
    "mistakes": "练习错题",
}

SET_LABELS = {
    "set-a": "Set A",
    "set-b": "Set B",
    "set-c": "Set C",
    "set-d": "Set D",
}

_DATA_DIR: Path | None = None
_BANK_CACHE: dict | None = None

_ID_RE = re.compile(r"^d\d{3,4}$", re.IGNORECASE)


def bind(data_dir: Path | str | None) -> None:
    global _DATA_DIR
    _DATA_DIR = Path(data_dir) if data_dir else None


def data_dir() -> Path:
    return _DATA_DIR if _DATA_DIR is not None else BASE_DIR / "data"


def notebook_path() -> Path:
    return data_dir() / "dictation_notebook.json"


def lock_path() -> Path:
    return data_dir() / ".dictation.lock"


def now_iso() -> str:
    return datetime.now(TZ_SHANGHAI).isoformat(timespec="seconds")


def load_bank(path: Path | None = None) -> dict:
    global _BANK_CACHE
    target = path or BANK_PATH
    if path is None and _BANK_CACHE is not None:
        return _BANK_CACHE
    with target.open(encoding="utf-8") as f:
        data = json.load(f)
    if path is None:
        _BANK_CACHE = data
    return data


def all_items(bank: dict | None = None) -> list[dict]:
    data = bank or load_bank()
    items = data.get("items") or []
    return [item for item in items if isinstance(item, dict) and item.get("id") and item.get("answer")]


def items_by_id(bank: dict | None = None) -> dict[str, dict]:
    return {str(item["id"]): item for item in all_items(bank)}


def get_item(item_id: str, bank: dict | None = None) -> dict | None:
    token = (item_id or "").strip()
    if not token:
        return None
    return items_by_id(bank).get(token) or items_by_id(bank).get(token.lower())


def valid_item_id(item_id: str) -> bool:
    return bool(_ID_RE.fullmatch((item_id or "").strip()))


def modes_public() -> list[dict]:
    """Student-facing mode list: labels only, no bank answers."""
    out = []
    for key in ("mixed", "numbers", "names", "nouns", "mistakes"):
        out.append({"id": key, "label": MODE_LABELS[key]})
    return out


def items_for_mode(mode: str, bank: dict | None = None) -> list[dict]:
    token = (mode or "mixed").strip().lower() or "mixed"
    if token not in MODE_GROUPS:
        token = "mixed"
    groups = MODE_GROUPS[token]
    items = all_items(bank)
    if groups is None:
        return list(items)
    allowed = set(groups)
    return [item for item in items if item.get("category") in allowed]


def mark_attempt(student: str | None, item: dict) -> bool:
    """Reuse listening answer normalization, including listed alternatives."""
    official = item.get("answer") or ""
    alts = item.get("alternatives") or []
    return ls.answers_equal(student, str(official), "notes", [str(a) for a in alts])


def entry_key(answer: str, qtype: str = "notes") -> str:
    """Stable merge key for a correct spelling (and close variants)."""
    variants = ls._canonical_variants(answer, qtype)
    if not variants:
        text = ls.canonicalize(answer, qtype)
        return text or (answer or "").strip().lower()
    return sorted(variants, key=len)[0]


def audio_file_for(item: dict) -> Path | None:
    name = (item.get("audio") or f"{item.get('id')}.mp3") if item else ""
    name = str(name).strip()
    if not name or "/" in name or "\\" in name or ".." in name:
        return None
    path = (AUDIO_DIR / name).resolve()
    if path.parent != AUDIO_DIR.resolve():
        return None
    return path


def _empty_store() -> dict:
    return {"students": {}}


def _locked():
    from contextlib import contextmanager

    @contextmanager
    def _cm():
        data_dir().mkdir(parents=True, exist_ok=True)
        path = lock_path()
        with path.open("a", encoding="utf-8") as fh:
            fcntl.flock(fh, fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(fh, fcntl.LOCK_UN)

    return _cm()


def _atomic_write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.{secrets.token_hex(4)}.tmp")
    try:
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            try:
                tmp.unlink()
            except OSError:
                pass


def load_store() -> dict:
    path = notebook_path()
    if not path.exists():
        return _empty_store()
    try:
        with path.open(encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            if "students" not in data or not isinstance(data.get("students"), dict):
                # Allow a bare {invite_id: ...} shape and wrap it.
                if data and all(isinstance(v, dict) for v in data.values()):
                    return {"students": data}
                return _empty_store()
            return data
    except (OSError, json.JSONDecodeError):
        pass
    return _empty_store()


def save_store(store: dict) -> None:
    _atomic_write_json(notebook_path(), store)


def _student_bucket(store: dict, invite_code_id: str) -> dict:
    students = store.setdefault("students", {})
    bucket = students.get(invite_code_id)
    if not isinstance(bucket, dict):
        bucket = {"entries": {}, "backfilled_listening_ids": []}
        students[invite_code_id] = bucket
    bucket.setdefault("entries", {})
    bucket.setdefault("backfilled_listening_ids", [])
    return bucket


def _source_label(source: dict | str | None) -> str:
    if isinstance(source, str):
        if source == "dictation":
            return "听写训练"
        return source
    if not isinstance(source, dict):
        return "听写训练"
    kind = source.get("kind") or ""
    if kind == "dictation":
        return "听写训练"
    if kind == "listening":
        set_id = ls.normalize_set_id(source.get("set_id") or "set-a")
        label = SET_LABELS.get(set_id, (source.get("set_id") or set_id).upper())
        try:
            qn = int(source.get("q"))
            return f"听力模考 {label} Q{qn}"
        except (TypeError, ValueError):
            return f"听力模考 {label}"
    return str(kind or "听写训练")


def _normalize_last_wrong(raw: str | None) -> str:
    text = ls.normalize_answer(raw)
    return text if text else "未作答"


def _new_entry(*, answer: str, alternatives: list[str] | None, bank_id: str | None, category: str | None) -> dict:
    return {
        "answer": answer,
        "alternatives": list(alternatives or []),
        "bank_id": bank_id,
        "category": category or "",
        "wrong_count": 0,
        "correct_count": 0,
        "streak": 0,
        "mastered": False,
        "last_wrong": "",
        "last_at": "",
        "sources": [],
    }


def _find_bank_match(answer: str, alternatives: Iterable[str] | None = None) -> dict | None:
    candidates = [answer, *(alternatives or [])]
    for item in all_items():
        official = item.get("answer") or ""
        alts = item.get("alternatives") or []
        for cand in candidates:
            if ls.answers_equal(cand, str(official), "notes", [str(a) for a in alts]):
                return item
            # Also match if the bank answer equals this official key.
            if ls.answers_equal(official, str(cand), "notes", [str(a) for a in (alternatives or [])]):
                return item
    return None


def _append_source(entry: dict, source: dict) -> None:
    sources = entry.setdefault("sources", [])
    # Deduplicate identical listening question sources; always record dictation once.
    for existing in sources:
        if existing == source:
            return
        if (
            isinstance(existing, dict)
            and isinstance(source, dict)
            and existing.get("kind") == source.get("kind") == "listening"
            and existing.get("set_id") == source.get("set_id")
            and str(existing.get("q")) == str(source.get("q"))
            and existing.get("submission_id") == source.get("submission_id")
        ):
            return
    sources.append(source)
    # Keep the list from growing without bound.
    if len(sources) > 40:
        entry["sources"] = sources[-40:]


def _record_wrong(entry: dict, *, student_answer: str | None, source: dict, when: str) -> None:
    entry["wrong_count"] = int(entry.get("wrong_count") or 0) + 1
    entry["last_wrong"] = _normalize_last_wrong(student_answer)
    entry["last_at"] = when
    entry["streak"] = 0
    entry["mastered"] = False
    _append_source(entry, source)


def _record_correct(entry: dict, *, when: str) -> None:
    entry["correct_count"] = int(entry.get("correct_count") or 0) + 1
    entry["streak"] = int(entry.get("streak") or 0) + 1
    entry["last_at"] = when
    if entry["correct_count"] >= MASTERY_CORRECT or entry["streak"] >= MASTERY_CORRECT:
        entry["mastered"] = True


def _upsert_entry(
    bucket: dict,
    *,
    answer: str,
    alternatives: list[str] | None,
    bank_id: str | None,
    category: str | None,
) -> tuple[str, dict]:
    key = entry_key(answer)
    entries = bucket.setdefault("entries", {})
    # Reuse an existing entry even if the display spelling differs slightly.
    if key not in entries:
        for existing_key, existing in list(entries.items()):
            existing_answer = (existing or {}).get("answer") or ""
            existing_alts = (existing or {}).get("alternatives") or []
            if ls.answers_equal(answer, str(existing_answer), "notes", [str(a) for a in existing_alts]):
                key = existing_key
                break
    entry = entries.get(key)
    if not isinstance(entry, dict):
        entry = _new_entry(answer=answer, alternatives=alternatives, bank_id=bank_id, category=category)
        entries[key] = entry
    else:
        if not entry.get("answer"):
            entry["answer"] = answer
        if alternatives:
            merged = list(entry.get("alternatives") or [])
            for alt in alternatives:
                if alt not in merged and alt != entry.get("answer"):
                    merged.append(alt)
            entry["alternatives"] = merged
        if bank_id and not entry.get("bank_id"):
            entry["bank_id"] = bank_id
        if category and not entry.get("category"):
            entry["category"] = category
    return key, entry


def record_dictation_attempt(
    invite_code_id: str,
    item: dict,
    student_answer: str | None,
    correct: bool,
) -> dict:
    """Update the student's notebook after one dictation check. Returns the entry."""
    code_id = (invite_code_id or "").strip()
    if not code_id:
        raise ValueError("missing invite_code_id")
    when = now_iso()
    source = {"kind": "dictation"}
    with _locked():
        store = load_store()
        bucket = _student_bucket(store, code_id)
        _key, entry = _upsert_entry(
            bucket,
            answer=str(item.get("answer") or ""),
            alternatives=[str(a) for a in (item.get("alternatives") or [])],
            bank_id=str(item.get("id") or "") or None,
            category=str(item.get("category") or "") or None,
        )
        if correct:
            # Only advance mastery for words already in the book (or just recorded).
            # A first-time correct answer should not create a cluttered "mastered" row
            # unless the word was already present from a previous miss.
            if int(entry.get("wrong_count") or 0) > 0 or int(entry.get("correct_count") or 0) > 0:
                _record_correct(entry, when=when)
            else:
                # No prior miss: drop the unused new entry.
                bucket["entries"].pop(_key, None)
                save_store(store)
                return {"answer": item.get("answer"), "mastered": False, "tracked": False}
        else:
            _record_wrong(entry, student_answer=student_answer, source=source, when=when)
        save_store(store)
        return dict(entry)


def ingest_listening_submission(
    invite_code_id: str,
    record: dict,
    keys: dict | None = None,
) -> int:
    """Add fill-in / number mistakes from one listening paper. Returns new/updated count."""
    code_id = (invite_code_id or "").strip()
    if not code_id or not record:
        return 0
    sid = str(record.get("id") or "").strip()
    set_id = ls.normalize_set_id(record.get("prompt_set_id") or "set-a")
    key_data = keys or ls.load_keys_for_set(set_id) or {}
    types = ls.question_types(key_data)
    official = ls.official_answers(key_data)
    alts = ls.official_alternatives(key_data)
    marking = record.get("marking") or []
    when = record.get("timestamp") or now_iso()
    updated = 0
    with _locked():
        store = load_store()
        bucket = _student_bucket(store, code_id)
        seen_ids = bucket.setdefault("backfilled_listening_ids", [])
        if sid and sid in seen_ids:
            return 0
        for row in marking:
            if not isinstance(row, dict) or row.get("ok"):
                continue
            try:
                qn = int(row.get("q"))
            except (TypeError, ValueError):
                continue
            qtype = types.get(qn, "notes")
            if qtype in CHOICE_TYPES:
                continue
            correct = official.get(qn) or row.get("correct") or ""
            if not str(correct).strip():
                continue
            # Do not treat a multi-letter choose display ("B, D") as a vocab item
            # even if type metadata is missing.
            if re.fullmatch(r"[A-Ia-i](?:\s*,\s*[A-Ia-i])+", str(correct).strip()):
                continue
            student = row.get("student")
            if student is None:
                answers = record.get("answers") or {}
                student = answers.get(str(qn), answers.get(qn, ""))
            bank_item = _find_bank_match(str(correct), alts.get(qn) or [])
            _key, entry = _upsert_entry(
                bucket,
                answer=str(correct),
                alternatives=[str(a) for a in (alts.get(qn) or [])],
                bank_id=(bank_item or {}).get("id"),
                category=(bank_item or {}).get("category") or qtype,
            )
            source = {
                "kind": "listening",
                "set_id": set_id,
                "q": qn,
                "submission_id": sid,
            }
            _record_wrong(entry, student_answer=student, source=source, when=when)
            updated += 1
        if sid and sid not in seen_ids:
            seen_ids.append(sid)
        if updated or sid:
            save_store(store)
    return updated


def backfill_listening(
    invite_code_id: str,
    *,
    submissions: Iterable[dict] | None = None,
    load_record: Callable[[str], dict | None] | None = None,
    load_keys_fn: Callable[[str], dict | None] | None = None,
) -> int:
    """Scan existing listening papers for this invite code and merge mistakes once each."""
    code_id = (invite_code_id or "").strip()
    if not code_id:
        return 0
    records: list[dict] = []
    for item in submissions or []:
        rec = item
        if load_record and item.get("id") and (not item.get("marking") or not item.get("module")):
            full = load_record(str(item["id"]))
            if full:
                rec = full
        if (rec.get("module") or "").strip().lower() != "listening":
            continue
        records.append(rec)
    total = 0
    for rec in records:
        set_id = ls.normalize_set_id(rec.get("prompt_set_id") or "set-a")
        keys = None
        if load_keys_fn:
            keys = load_keys_fn(set_id)
        total += ingest_listening_submission(code_id, rec, keys=keys)
    return total


def practice_items_for_student(invite_code_id: str) -> list[dict]:
    """Unmastered notebook entries that have bank audio, in recent-wrong order."""
    code_id = (invite_code_id or "").strip()
    if not code_id:
        return []
    store = load_store()
    bucket = (store.get("students") or {}).get(code_id) or {}
    entries = (bucket.get("entries") or {}) if isinstance(bucket, dict) else {}
    bank = items_by_id()
    out: list[dict] = []
    rows = []
    for key, entry in entries.items():
        if not isinstance(entry, dict) or entry.get("mastered"):
            continue
        bank_id = entry.get("bank_id")
        item = bank.get(bank_id) if bank_id else None
        if not item:
            item = _find_bank_match(entry.get("answer") or "", entry.get("alternatives") or [])
        if not item:
            continue
        rows.append((entry.get("last_at") or "", item))
    rows.sort(key=lambda row: row[0], reverse=True)
    seen: set[str] = set()
    for _when, item in rows:
        if item["id"] in seen:
            continue
        seen.add(item["id"])
        out.append(item)
    return out


def public_round_items(items: list[dict], limit: int = ROUND_SIZE) -> list[dict]:
    """Strip answers, spoken forms and alternatives before sending to the browser."""
    out = []
    for item in items[:limit]:
        item_id = str(item.get("id") or "")
        if not item_id:
            continue
        out.append(
            {
                "id": item_id,
                "audio": f"/api/dictation/audio/{item_id}",
            }
        )
    return out


def pick_round(mode: str, invite_code_id: str | None = None, size: int = ROUND_SIZE) -> dict:
    """Choose up to `size` items. For mistakes mode, only unmastered notebook words with audio."""
    token = (mode or "mixed").strip().lower() or "mixed"
    if token not in {*MODE_LABELS}:
        token = "mixed"
    empty_message = ""
    if token == "mistakes":
        pool = practice_items_for_student(invite_code_id or "")
        if not pool:
            empty_message = "错题本里暂时没有可练习的词。先做一轮听写，或完成一套听力填空练习，答错的词会自动出现在这里。"
    else:
        pool = items_for_mode(token)
    # Shuffle without revealing a fixed order.
    import random

    chosen = list(pool)
    random.shuffle(chosen)
    chosen = chosen[: max(1, int(size or ROUND_SIZE)) if pool else 0]
    return {
        "mode": token,
        "mode_label": MODE_LABELS.get(token, MODE_LABELS["mixed"]),
        "items": public_round_items(chosen),
        "total": len(chosen),
        "empty": not chosen,
        "message": empty_message if not chosen else "",
    }


def notebook_view(
    invite_code_id: str,
    *,
    sort: str = "recent",
    show: str = "all",
) -> dict:
    """Student- or teacher-facing notebook rows (no other students' data)."""
    code_id = (invite_code_id or "").strip()
    store = load_store()
    bucket = (store.get("students") or {}).get(code_id) or {}
    entries = (bucket.get("entries") or {}) if isinstance(bucket, dict) else {}
    rows = []
    for _key, entry in entries.items():
        if not isinstance(entry, dict) or not entry.get("answer"):
            continue
        mastered = bool(entry.get("mastered"))
        if show == "open" and mastered:
            continue
        if show == "mastered" and not mastered:
            continue
        sources = entry.get("sources") or []
        labels = []
        seen_labels: set[str] = set()
        for src in sources:
            label = _source_label(src)
            if label not in seen_labels:
                seen_labels.add(label)
                labels.append(label)
        if not labels:
            labels = ["听写训练"]
        has_audio = bool(entry.get("bank_id") and get_item(str(entry.get("bank_id"))))
        if not has_audio:
            has_audio = _find_bank_match(entry.get("answer") or "", entry.get("alternatives") or []) is not None
        rows.append(
            {
                "answer": entry.get("answer") or "",
                "last_wrong": entry.get("last_wrong") or "未作答",
                "wrong_count": int(entry.get("wrong_count") or 0),
                "correct_count": int(entry.get("correct_count") or 0),
                "mastered": mastered,
                "last_at": entry.get("last_at") or "",
                "last_at_label": _format_when(entry.get("last_at") or ""),
                "sources": labels,
                "source_label": "；".join(labels),
                "has_audio": has_audio,
            }
        )
    sort_key = (sort or "recent").strip().lower()
    if sort_key == "count":
        rows.sort(key=lambda r: (-int(r["wrong_count"]), r.get("last_at") or ""), reverse=False)
        # already by -wrong_count; tie-break recent
        rows.sort(key=lambda r: r.get("last_at") or "", reverse=True)
        rows.sort(key=lambda r: int(r["wrong_count"]), reverse=True)
    else:
        rows.sort(key=lambda r: r.get("last_at") or "", reverse=True)
    open_count = sum(1 for r in entries.values() if isinstance(r, dict) and r.get("answer") and not r.get("mastered"))
    mastered_count = sum(1 for r in entries.values() if isinstance(r, dict) and r.get("answer") and r.get("mastered"))
    practice_count = sum(1 for r in rows if not r["mastered"] and r["has_audio"]) if show == "all" else sum(
        1 for r in (entries.values() if isinstance(entries, dict) else [])
        if isinstance(r, dict) and not r.get("mastered") and (
            r.get("bank_id") or _find_bank_match(r.get("answer") or "", r.get("alternatives") or [])
        )
    )
    # Recompute practice_count from the raw entries, independent of the current filter.
    practice_count = 0
    for entry in entries.values():
        if not isinstance(entry, dict) or entry.get("mastered"):
            continue
        if entry.get("bank_id") and get_item(str(entry.get("bank_id"))):
            practice_count += 1
            continue
        if _find_bank_match(entry.get("answer") or "", entry.get("alternatives") or []):
            practice_count += 1
    return {
        "entries": rows,
        "total": len(rows),
        "open_count": open_count,
        "mastered_count": mastered_count,
        "practice_count": practice_count,
        "sort": "count" if sort_key == "count" else "recent",
        "show": show if show in {"all", "open", "mastered"} else "all",
    }


def _format_when(timestamp: str) -> str:
    raw = (timestamp or "").strip()
    if not raw:
        return "—"
    try:
        ts = datetime.fromisoformat(raw)
    except ValueError:
        return raw
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=TZ_SHANGHAI)
    else:
        ts = ts.astimezone(TZ_SHANGHAI)
    return ts.strftime("%Y-%m-%d %H:%M")
