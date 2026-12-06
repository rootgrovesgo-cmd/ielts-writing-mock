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
HF_BANK_PATH = BASE_DIR / "prompts" / "dictation_hf_bank.json"
HF_AUDIO_DIR = BASE_DIR / "static" / "audio" / "dictation_hf"
ANSWER_ZH_PATH = BASE_DIR / "prompts" / "dictation_answer_zh.json"

TZ_SHANGHAI = timezone(timedelta(hours=8))

# Vocab / number fill types that may enter a notebook. Choice letters must not.
CHOICE_TYPES = {"mcq", "matching", "map", "choose_two", "choose_three", "tfng", "ynng", "yes_no", "true_false"}

ROUND_SIZE = 10
MASTERY_CORRECT = 2

# Practice modules are Listening Part × difficulty band. Old category mode ids
# (mixed / numbers / names / nouns) fall back to DEFAULT_MODE so bookmarks and
# leftover sessions do not crash.
PARTS = (1, 2, 3, 4)
BANDS = ("6.5", "7.0-7.5", "8.0")
BAND_TOKENS = {"6.5": "65", "7.0-7.5": "70", "8.0": "80"}
BAND_LABELS = {"6.5": "6.5", "7.0-7.5": "7.0–7.5", "8.0": "8.0"}
TOKEN_TO_BAND = {token: band for band, token in BAND_TOKENS.items()}
DEFAULT_MODE = "p1-65"
LEGACY_MODES = frozenset({"mixed", "numbers", "names", "nouns"})
MISTAKES_MODE = "mistakes"
HF_CHOICE_MODE = "hf-choice"
HF_GAP_MODE = "hf-gap"
HF_MODES = frozenset({HF_CHOICE_MODE, HF_GAP_MODE})
MODE_LABELS_HF = {
    HF_CHOICE_MODE: "近期高频答案词 · 选择",
    HF_GAP_MODE: "近期高频答案词 · 填空",
}

# Ten paraphrase / transformation types used in Chinese IELTS teaching
# of Cambridge-style synonym replacement. Not an official Cambridge list.
TRANSFORM_TYPES = (
    {"id": "synonym", "label": "同义词替换", "hint": "录音用另一个常用词或词组表达题干里的同一意思。"},
    {"id": "paraphrase", "label": "近义/意义替换", "hint": "录音用另一套说法表达与题干相近的整体意思。"},
    {"id": "word_form", "label": "词性转换", "hint": "同一词族，录音与题干的词性不同，例如名词与动词。"},
    {"id": "structure", "label": "句式结构转换", "hint": "意思相同，但句式结构不同，例如短语与从句、There is 与其他表述。"},
    {"id": "definition", "label": "解释说明", "hint": "录音用解释或定义说出题干中的那个词。"},
    {"id": "hyponym", "label": "具体与概括（上下义）", "hint": "题干是概括类别，录音给出具体例子，或相反。"},
    {"id": "negation", "label": "否定转换", "hint": "肯定与否定表达相互转换，但意思对应。"},
    {"id": "voice", "label": "主动被动转换", "hint": "主动结构与被动结构相互转换。"},
    {"id": "cause_effect", "label": "因果转换", "hint": "原因与结果的表达方式不同，例如 because 与 so、lead to 与 due to。"},
    {"id": "logic", "label": "逻辑关系替换", "hint": "条件、让步、目的等逻辑关系用不同连接方式表达，例如 if not 与 unless。"},
)
TRANSFORM_TYPE_IDS = frozenset(row["id"] for row in TRANSFORM_TYPES)
TRANSFORM_LABELS = {row["id"]: row["label"] for row in TRANSFORM_TYPES}


def mode_id_for(part: int, band: str) -> str:
    return f"p{int(part)}-{BAND_TOKENS[band]}"


def parse_mode(mode: str) -> tuple[int, str] | None:
    token = (mode or "").strip().lower()
    if not token.startswith("p") or "-" not in token:
        return None
    left, right = token.split("-", 1)
    if not left[1:].isdigit():
        return None
    part = int(left[1:])
    band = TOKEN_TO_BAND.get(right)
    if part not in PARTS or band is None:
        return None
    return part, band


def module_label(part: int, band: str) -> str:
    return f"Part {int(part)} · {BAND_LABELS[band]}"


MODE_ORDER = [mode_id_for(part, band) for part in PARTS for band in BANDS] + [MISTAKES_MODE]

MODE_LABELS = {mode_id_for(part, band): module_label(part, band) for part in PARTS for band in BANDS}
MODE_LABELS[MISTAKES_MODE] = "练习错题"

PART_HINTS = {
    1: "对应 Section 1 · 日常对话、表格与登记信息",
    2: "对应 Section 2 · 设施、活动与方位",
    3: "对应 Section 3 · 学业讨论、课程与研究",
    4: "对应 Section 4 · 讲座中的学术名词与词组",
}

SET_LABELS = {
    "set-a": "Set A",
    "set-b": "Set B",
    "set-c": "Set C",
    "set-d": "Set D",
}

_DATA_DIR: Path | None = None
_BANK_CACHE: dict | None = None
_HF_BANK_CACHE: dict | None = None
_ANSWER_ZH_CACHE: dict[str, str] | None = None

_ID_RE = re.compile(r"^d\d{3,4}$", re.IGNORECASE)
_HF_ID_RE = re.compile(r"^[cf]\d{3}$", re.IGNORECASE)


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


def load_hf_bank(path: Path | None = None) -> dict:
    global _HF_BANK_CACHE
    target = path or HF_BANK_PATH
    if path is None and _HF_BANK_CACHE is not None:
        return _HF_BANK_CACHE
    with target.open(encoding="utf-8") as f:
        data = json.load(f)
    if path is None:
        _HF_BANK_CACHE = data
    return data


def load_answer_zh(path: Path | None = None) -> dict[str, str]:
    """Map item ids to a short Chinese gloss for the displayed correct answer."""
    global _ANSWER_ZH_CACHE
    target = path or ANSWER_ZH_PATH
    if path is None and _ANSWER_ZH_CACHE is not None:
        return _ANSWER_ZH_CACHE
    mapping: dict[str, str] = {}
    if target.is_file():
        with target.open(encoding="utf-8") as f:
            raw = json.load(f)
        if isinstance(raw, dict):
            for key, value in raw.items():
                item_id = str(key or "").strip()
                text_zh = str(value or "").strip()
                if item_id and text_zh:
                    mapping[item_id] = text_zh
    if path is None:
        _ANSWER_ZH_CACHE = mapping
    return mapping


def answer_zh_for(item: dict | str | None) -> str:
    if isinstance(item, str):
        item_id = item.strip()
    elif isinstance(item, dict):
        item_id = str(item.get("id") or "").strip()
    else:
        item_id = ""
    if not item_id:
        return ""
    return load_answer_zh().get(item_id, "")


def _attach_collocations(payload: dict, item: dict) -> dict:
    cols = [str(c).strip() for c in (item.get("collocations") or []) if str(c).strip()]
    if cols:
        payload["collocations"] = cols
    examples = [str(c).strip() for c in (item.get("examples") or []) if str(c).strip()]
    if examples:
        payload["examples"] = examples
    return payload


def _attach_answer_zh(payload: dict, item: dict) -> dict:
    text_zh = answer_zh_for(item)
    if text_zh:
        payload["answer_zh"] = text_zh
    return _attach_collocations(payload, item)


def transform_types_public() -> list[dict]:
    """Labels and short hints only — no answers or sentences."""
    return [
        {"id": row["id"], "label": row["label"], "hint": row["hint"]}
        for row in TRANSFORM_TYPES
    ]


def hf_choice_items(bank: dict | None = None, transform_type: str | None = None) -> list[dict]:
    data = bank or load_hf_bank()
    items = [
        item
        for item in (data.get("choice_items") or [])
        if isinstance(item, dict) and item.get("id") and item.get("stem") and item.get("correct") and item.get("spoken")
    ]
    wanted = (transform_type or "").strip().lower()
    if wanted and wanted != "all":
        items = [item for item in items if (item.get("type") or "") == wanted]
    return items


def hf_gap_items(bank: dict | None = None) -> list[dict]:
    data = bank or load_hf_bank()
    return [
        item
        for item in (data.get("gap_items") or [])
        if isinstance(item, dict) and item.get("id") and item.get("answer") and (item.get("spoken") or item.get("sentence"))
    ]


def all_hf_items(bank: dict | None = None) -> list[dict]:
    return hf_choice_items(bank) + hf_gap_items(bank)


def hf_items_by_id(bank: dict | None = None) -> dict[str, dict]:
    return {str(item["id"]): item for item in all_hf_items(bank)}


def items_by_id(bank: dict | None = None) -> dict[str, dict]:
    return {str(item["id"]): item for item in all_items(bank)}


def get_item(item_id: str, bank: dict | None = None) -> dict | None:
    token = (item_id or "").strip()
    if not token:
        return None
    found = items_by_id(bank).get(token) or items_by_id(bank).get(token.lower())
    if found:
        return found
    if bank is not None:
        return None
    return hf_items_by_id().get(token) or hf_items_by_id().get(token.lower())


def valid_item_id(item_id: str) -> bool:
    token = (item_id or "").strip()
    return bool(_ID_RE.fullmatch(token) or _HF_ID_RE.fullmatch(token))


def normalize_mode(mode: str | None) -> str:
    """Map a requested mode to a supported one. Legacy category ids become p1-65."""
    token = (mode or "").strip().lower() or DEFAULT_MODE
    if token == MISTAKES_MODE or token in HF_MODES:
        return token
    if token in LEGACY_MODES or parse_mode(token) is None:
        return DEFAULT_MODE
    return token


def modes_public() -> list[dict]:
    """Student-facing mode list: labels and part/band metadata only, no bank answers."""
    out = []
    for key in MODE_ORDER:
        row = {"id": key, "label": MODE_LABELS[key]}
        parsed = parse_mode(key)
        if parsed:
            part, band = parsed
            row["part"] = part
            row["band"] = band
            row["part_label"] = f"Part {part}"
            row["band_label"] = BAND_LABELS[band]
        out.append(row)
    return out


def parts_public() -> list[dict]:
    """Part picker labels for the setup screen (no answers)."""
    return [
        {"id": part, "label": f"Part {part}", "hint": PART_HINTS[part]}
        for part in PARTS
    ]


def items_for_mode(mode: str, bank: dict | None = None) -> list[dict]:
    token = normalize_mode(mode)
    if token == MISTAKES_MODE:
        return []
    parsed = parse_mode(token)
    if not parsed:
        return []
    part, band = parsed
    return [
        item
        for item in all_items(bank)
        if int(item.get("part") or 0) == part and (item.get("band") or "") == band
    ]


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


def is_hf_item(item: dict | None) -> bool:
    if not item:
        return False
    kind = (item.get("kind") or "").strip().lower()
    if kind in {"choice", "gap"}:
        return True
    token = str(item.get("id") or "")
    return bool(_HF_ID_RE.fullmatch(token))


def audio_file_for(item: dict) -> Path | None:
    name = (item.get("audio") or f"{item.get('id')}.mp3") if item else ""
    name = str(name).strip()
    if not name or "/" in name or "\\" in name or ".." in name:
        return None
    base = HF_AUDIO_DIR if is_hf_item(item) else AUDIO_DIR
    path = (base / name).resolve()
    if path.parent != base.resolve():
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


def _normalize_choice_text(value: str | None) -> str:
    text = " ".join((value or "").strip().split())
    return text.casefold()


def mark_hf_choice(student: str | None, item: dict) -> bool:
    official = _normalize_choice_text(item.get("correct"))
    if not official:
        return False
    return _normalize_choice_text(student) == official


def public_round_items(items: list[dict], limit: int = ROUND_SIZE) -> list[dict]:
    """Strip answers, spoken forms and alternatives before sending to the browser."""
    import random

    out = []
    for item in items[:limit]:
        item_id = str(item.get("id") or "")
        if not item_id:
            continue
        row = {
            "id": item_id,
            "audio": f"/api/dictation/audio/{item_id}",
        }
        if (item.get("kind") or "") == "choice" or (item.get("stem") and item.get("options")):
            options = [str(opt) for opt in (item.get("options") or []) if str(opt).strip()]
            shuffled = list(options)
            random.shuffle(shuffled)
            row["stem"] = str(item.get("stem") or "")
            row["options"] = shuffled
            row["kind"] = "choice"
        elif (item.get("kind") or "") == "gap" or item.get("blank"):
            row["blank"] = str(item.get("blank") or "")
            row["kind"] = "gap"
        out.append(row)
    return out


def pick_round(
    mode: str,
    invite_code_id: str | None = None,
    size: int = ROUND_SIZE,
    hf_type: str | None = None,
) -> dict:
    """Choose up to `size` items. For mistakes mode, only unmastered notebook words with audio."""
    token = normalize_mode(mode)
    empty_message = ""
    type_token = (hf_type or "all").strip().lower() or "all"
    if type_token != "all" and type_token not in TRANSFORM_TYPE_IDS:
        type_token = "all"
    if token == MISTAKES_MODE:
        pool = practice_items_for_student(invite_code_id or "")
        if not pool:
            empty_message = "错题本里暂时没有可练习的词。先做一轮听写，或完成一套听力填空练习，答错的词会自动出现在这里。"
    elif token == HF_CHOICE_MODE:
        pool = hf_choice_items(transform_type=type_token)
        if not pool:
            empty_message = "这一转换形式暂时没有可练习的题。"
    elif token == HF_GAP_MODE:
        pool = hf_gap_items()
        if not pool:
            empty_message = "填空练习暂时没有可练习的句子。"
    else:
        pool = items_for_mode(token)
    # Shuffle without revealing a fixed order.
    import random

    chosen = list(pool)
    random.shuffle(chosen)
    chosen = chosen[: max(1, int(size or ROUND_SIZE)) if pool else 0]
    kind = "choice" if token == HF_CHOICE_MODE else "gap" if token == HF_GAP_MODE else "word"
    label = MODE_LABELS_HF.get(token) or MODE_LABELS.get(token, MODE_LABELS[DEFAULT_MODE])
    if token == HF_CHOICE_MODE and type_token != "all":
        label = f"{label} · {TRANSFORM_LABELS.get(type_token, type_token)}"
    return {
        "mode": token,
        "mode_label": label,
        "kind": kind,
        "hf_type": type_token if token == HF_CHOICE_MODE else "",
        "items": public_round_items(chosen),
        "total": len(chosen),
        "empty": not chosen,
        "message": empty_message if not chosen else "",
        "writes_notebook": token not in HF_MODES and token != "" and kind == "word",
    }


def check_item(item: dict, student: str | None) -> dict:
    """Mark one attempt. Does not update the notebook."""
    your = ls.normalize_answer("" if student is None else str(student)) or "未作答"
    if is_hf_item(item) and ((item.get("kind") or "") == "choice" or item.get("stem")):
        correct = mark_hf_choice(student, item)
        type_id = str(item.get("type") or "")
        raw = " ".join((student or "").split())
        return _attach_answer_zh(
            {
                "correct": bool(correct),
                "answer": item.get("correct") or "",
                "your_answer": raw or "未作答",
                "stem": item.get("stem") or "",
                "type": type_id,
                "type_label": TRANSFORM_LABELS.get(type_id, type_id),
                "mapping_stem": item.get("stem") or "",
                "mapping_spoken": item.get("correct") or "",
                "sentence": item.get("spoken") or "",
                "kind": "choice",
                "writes_notebook": False,
            },
            item,
        )
    if is_hf_item(item) and ((item.get("kind") or "") == "gap" or item.get("blank")):
        correct = mark_attempt(student, item)
        return _attach_answer_zh(
            {
                "correct": bool(correct),
                "answer": item.get("answer") or "",
                "your_answer": your,
                "sentence": item.get("sentence") or item.get("spoken") or "",
                "kind": "gap",
                "writes_notebook": False,
            },
            item,
        )
    correct = mark_attempt(student, item)
    return _attach_answer_zh(
        {
            "correct": bool(correct),
            "answer": item.get("answer") or "",
            "your_answer": your,
            "kind": "word",
            "writes_notebook": True,
        },
        item,
    )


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
        bank_item = get_item(str(entry.get("bank_id"))) if entry.get("bank_id") else None
        if not bank_item:
            bank_item = _find_bank_match(entry.get("answer") or "", entry.get("alternatives") or [])
        has_audio = bank_item is not None
        module = ""
        if bank_item and bank_item.get("part") and bank_item.get("band") in BAND_LABELS:
            try:
                module = module_label(int(bank_item["part"]), str(bank_item["band"]))
            except (TypeError, ValueError, KeyError):
                module = ""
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
                "module_label": module,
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



def _item_part(item: dict) -> int | None:
    try:
        part = int(item.get("part"))
    except (TypeError, ValueError):
        return None
    return part if part in PARTS else None


def _overview_zh(item: dict, english: str) -> str:
    """Use the existing item-id gloss file when present; do not require it."""
    text_zh = answer_zh_for(item)
    if text_zh:
        return text_zh
    mapping = load_answer_zh()
    if not mapping or not english:
        return ""
    if english in mapping:
        return mapping[english]
    lowered = english.casefold()
    for key, value in mapping.items():
        if str(key).strip().casefold() == lowered:
            return value
    return ""


def _overview_words(items: list[dict], en_keys: tuple[str, ...]) -> list[dict]:
    seen: set[str] = set()
    words: list[dict] = []
    for item in items:
        english = ""
        for key in en_keys:
            english = str(item.get(key) or "").strip()
            if english:
                break
        if not english:
            continue
        token = english.casefold()
        if token in seen:
            continue
        seen.add(token)
        cols = [str(c).strip() for c in (item.get("collocations") or []) if str(c).strip()]
        words.append({"en": english, "zh": _overview_zh(item, english), "col": " / ".join(cols)})
    return words


def bank_overview() -> dict:
    """Student-facing headword list for the dictation banks. Not a practice-round payload."""
    modules = []
    bank_items = all_items()
    for part in PARTS:
        for band in BANDS:
            group = [
                item
                for item in bank_items
                if _item_part(item) == part and str(item.get("band") or "") == band
            ]
            words = _overview_words(group, ("answer",))
            modules.append(
                {
                    "part": part,
                    "band": band,
                    "label": module_label(part, band),
                    "hint": PART_HINTS.get(part, ""),
                    "words": words,
                    "count": len(words),
                }
            )
    choice_words = _overview_words(hf_choice_items(), ("bank_word",))
    gap_words = _overview_words(hf_gap_items(), ("bank_word", "answer"))
    has_zh = any(word["zh"] for group in modules for word in group["words"]) or any(
        word["zh"] for word in choice_words + gap_words
    )
    has_col = any(word.get("col") for group in modules for word in group["words"])
    return {
        "modules": modules,
        "module_count": sum(group["count"] for group in modules),
        "hf_choice": choice_words,
        "hf_choice_count": len(choice_words),
        "hf_gap": gap_words,
        "hf_gap_count": len(gap_words),
        "has_zh": has_zh,
        "has_col": has_col,
    }
