"""Speaking coach loop: correction gates, stuck scaffolding, end-of-session review.

Offline and rule-based (no paid API). Three correction gates:
- flow   纯聊: partner only chats, no correction.
- medium 中档 (default): after the student's turn, point out at most 2 expressions
  that most hurt a band-7 answer and give a natural British replacement.
- strict 精修: go through the turn sentence by sentence, up to 4 points.

Stuck scaffolding ("拉我一把"): 1-2 keywords or a sentence opening, never a full answer.
"""
from __future__ import annotations

import json
import re
from typing import Any

MODES = ("flow", "medium", "strict")
MODE_LIMIT = {"flow": 0, "medium": 2, "strict": 4}

# (pattern, replacement, why_zh, weight) — higher weight = hurts band 7 more.
PATTERNS: list[tuple[str, str, str, int]] = [
    (r"\bi (?:am|'m) agree\b", "I agree", "agree 本身是动词，前面不加 am", 5),
    (r"\b(?:give|gives|gave|giving) me a lot of pressure\b", "put me under a lot of pressure", "地道搭配是 put someone under pressure", 5),
    (r"\bhave a rest\b", "take a break", "英式更常说 take a break / have a break", 3),
    (r"\b(?:learn|learns|learned|learnt) (?:much |a lot of |lots of )?knowledge\b", "gain a lot of knowledge", "knowledge 常与 gain / acquire 搭配", 5),
    (r"\bopen the (light|lights|tv|computer|air conditioning)\b", r"turn on the \1", "开电器用 turn on", 5),
    (r"\bclose the (light|lights|tv|computer|air conditioning)\b", r"turn off the \1", "关电器用 turn off", 5),
    (r"\blisten music\b", "listen to music", "listen 后面接宾语要加 to", 5),
    (r"\bdiscuss about\b", "discuss", "discuss 是及物动词，后面不加 about", 5),
    (r"\breturn back\b", "go back", "return 已含 back 的意思", 4),
    (r"\bmore better\b", "much better", "better 本身是比较级，不再加 more", 5),
    (r"\bmore easier\b", "much easier", "easier 本身是比较级，不再加 more", 5),
    (r"\bin my opinion,? i think\b", "In my opinion", "in my opinion 和 I think 重复", 3),
    (r"\balthough ([^,.]+), but\b", r"although \1,", "although 和 but 不同时用", 5),
    (r"\bbecause ([^,.]+), so\b", r"because \1,", "because 和 so 不同时用", 5),
    (r"\bpeoples\b", "people", "people 本身是复数", 4),
    (r"\bhomeworks\b", "homework", "homework 不可数", 4),
    (r"\badvices\b", "advice", "advice 不可数", 4),
    (r"\binformations\b", "information", "information 不可数", 4),
    (r"\bthe society\b", "society", "泛指社会时不加 the", 3),
    (r"\bgo to home\b", "go home", "go home 中间不加 to", 4),
    (r"\bvery like\b", "really like", "very 不修饰动词 like", 5),
    (r"\bvery love\b", "really love", "very 不修饰动词 love", 5),
    (r"\bplay (?:the |my )?phone\b", "spend time on my phone", "玩手机不说 play phone", 5),
    (r"\bmake (?:a )?travel\b", "go travelling", "旅行用 go travelling", 4),
    (r"\bprice is expensive\b", "it's expensive", "expensive 已包含 price 的意思", 3),
    (r"\bprices are expensive\b", "prices are high", "说价格高低用 high / low", 3),
    (r"\bmany times\b", "often", "many times 偏书面直译，often 更自然", 2),
    (r"\ba lot of people think\b", "plenty of people reckon", "换成更口语的说法", 1),
    (r"\bvery good\b", "brilliant", "very good 太笼统，换一个更精准的形容词", 3),
    (r"\bvery nice\b", "lovely", "very nice 太笼统", 3),
    (r"\bvery happy\b", "thrilled", "very happy 太笼统", 3),
    (r"\bvery tired\b", "exhausted", "very tired 太笼统", 3),
    (r"\bvery interesting\b", "fascinating", "very interesting 太笼统", 3),
    (r"\bvery important\b", "crucial", "very important 太笼统", 3),
    (r"\bvery big\b", "huge", "very big 太笼统", 3),
    (r"\bvery bad\b", "awful", "very bad 太笼统", 3),
    (r"\bvery beautiful\b", "stunning", "very beautiful 太笼统", 3),
]

_COMPILED = [(re.compile(p, re.I), r, why, w) for p, r, why, w in PATTERNS]
_SENT_SPLIT = re.compile(r"(?<=[.!?])\s+")


def normalize_mode(mode: Any) -> str:
    m = str(mode or "").strip().lower()
    aliases = {"纯聊": "flow", "中档": "medium", "精修": "strict", "chat": "flow"}
    m = aliases.get(m, m)
    return m if m in MODES else "medium"


def _sentence_index(text: str, pos: int) -> int:
    return len(_SENT_SPLIT.split(text[:pos])) - 1 if pos else 0


def find_upgrades(text: str, mode: str = "medium") -> list[dict]:
    """Detect Chinglish / bland wording in the student's turn."""
    mode = normalize_mode(mode)
    limit = MODE_LIMIT[mode]
    if limit == 0 or not text:
        return []
    found: list[dict] = []
    spans: list[tuple[int, int]] = []
    for rx, repl, why, weight in _COMPILED:
        for m in rx.finditer(text):
            if any(not (m.end() <= a or m.start() >= b) for a, b in spans):
                continue
            spans.append((m.start(), m.end()))
            original = m.group(0)
            better = m.expand(repl)
            if original[:1].isupper():
                better = better[:1].upper() + better[1:]
            found.append({
                "original": original,
                "better": better,
                "why_zh": why,
                "weight": weight,
                "sentence": _sentence_index(text, m.start()),
                "pos": m.start(),
            })
    if mode == "strict":
        found.sort(key=lambda u: u["pos"])
    else:
        found.sort(key=lambda u: (-u["weight"], u["pos"]))
    out = found[:limit]
    for u in out:
        u.pop("pos", None)
    return out


_STOP = {
    "i", "a", "an", "the", "to", "of", "and", "or", "in", "on", "at", "for", "is", "it", "it's",
    "that", "that's", "please", "you", "your", "my", "me", "with", "if", "be", "do", "can", "could",
    "would", "shall", "have", "has", "was", "are", "this", "there", "so", "but", "as", "than",
}


_BREAK = {"please", "and", "or", "but", "if", "rather", "than", "—", "-"}


def _keywords_from(phrase: str, n: int = 2) -> list[str]:
    """Short content chunks (1–3 words), never a whole sentence."""
    text = re.sub(r"[?!.,;:]+", " ", phrase or "")
    chunks: list[str] = []
    for piece in re.split(r"\s+(?:and|or|but|if|rather than)\s+|—|–", text):
        words = [w for w in re.findall(r"[A-Za-z][A-Za-z'’-]*", piece)]
        content = [w for w in words if w.lower() not in _STOP]
        if not content:
            continue
        # keep a compact noun-ish chunk: last up to 2 content words, with a joining word if adjacent
        chunk = " ".join(content[-2:]) if len(content) >= 2 else content[0]
        if len(chunk.split()) == 1 and len(chunk) <= 2:
            continue
        chunks.append(chunk)
    return chunks[:n]


def _tip_en(item: Any) -> str:
    if isinstance(item, dict):
        return str(item.get("en") or item.get("text") or "").strip()
    return str(item or "").strip()


def build_nudge(scene: dict, step: int | None, previous: list[dict] | None = None) -> dict:
    """1–2 keywords or a sentence opening for the current question. Never a full answer."""
    flow = scene.get("flow") or []
    idx = 0 if step is None else max(0, min(int(step), max(len(flow) - 1, 0)))
    cur = flow[idx] if flow else {}
    pool: list[str] = []
    # Previously corrected expressions come first: re-test last session's blind spots.
    for p in previous or []:
        b = str(p.get("better") or "").strip()
        if b:
            pool.append(b)
    for key in ("expressions", "slang"):
        for item in scene.get(key) or []:
            t = _tip_en(item)
            if t:
                pool.append(t)
    keywords: list[str] = []
    for phrase in pool:
        for kw in _keywords_from(phrase, 2):
            if kw.lower() not in {k.lower() for k in keywords}:
                keywords.append(kw)
        if len(keywords) >= 2:
            break
    keywords = keywords[:2]
    topic = str(cur.get("topic_en") or "").strip()
    opening = "Well, to be honest, …" if int(cur.get("part") or 1) >= 2 else "Well, I'd say …"
    return {
        "ok": True,
        "keywords": keywords,
        "opening": opening,
        "topic": topic,
        "from_previous": bool(previous),
    }


def session_review(student_turns: list[str], mode: str, scene: dict | None = None) -> dict:
    """Three blocks: up to 3 upgrades, 1 recurring habit, tomorrow's 60-second warm-up."""
    upgrades: list[dict] = []
    seen: set[str] = set()
    counts: dict[str, int] = {}
    for text in student_turns:
        for u in find_upgrades(text, "strict"):
            key = u["original"].lower()
            counts[key] = counts.get(key, 0) + 1
            if key in seen:
                continue
            seen.add(key)
            upgrades.append(u)
    upgrades.sort(key=lambda u: (-counts.get(u["original"].lower(), 0), -u["weight"]))
    top = upgrades[:3]

    habit = ""
    if upgrades:
        worst = upgrades[0]
        n = counts.get(worst["original"].lower(), 1)
        if n > 1:
            habit = f"「{worst['original']}」这次出现了 {n} 次，{worst['why_zh']}。下次开口前先想一下「{worst['better']}」。"
        else:
            habit = f"最明显的一处是「{worst['original']}」：{worst['why_zh']}。可以换成「{worst['better']}」。"
    else:
        habit = "这次没有抓到典型的中式表达或万能词，继续保持，下次可以挑战更长的回答。"

    exprs = [u["better"] for u in top]
    if len(exprs) < 3 and scene:
        for item in (scene.get("expressions") or []) + (scene.get("slang") or []):
            t = _tip_en(item)
            if t and t not in exprs:
                exprs.append(t)
            if len(exprs) >= 3:
                break
    quoted = "、".join(f"“{e}”" for e in exprs[:3]) or "今天学到的新表达"
    topic = ""
    if scene:
        topics = scene.get("topics") or []
        if topics and isinstance(topics[0], dict):
            topic = str(topics[0].get("zh") or topics[0].get("en") or "")
    warm = f"明天开麦前 60 秒：围绕「{topic or '今天的场景'}」说一段话，必须用上 {quoted}。"
    return {"upgrades": top, "habit": habit, "warmup": warm, "expressions": exprs[:3]}


# —— Personal speaking notebook (same store file as the dictation 错题本, separate key) ——
import dictation  # noqa: E402


def _speaking_bucket(store: dict, code_id: str) -> dict:
    bucket = dictation._student_bucket(store, code_id)
    items = bucket.get("speaking")
    if not isinstance(items, list):
        items = []
        bucket["speaking"] = items
    return bucket


def notebook_add(code_id: str, upgrades: list[dict], scene_title: str = "") -> int:
    code_id = (code_id or "").strip()
    if not code_id or not upgrades:
        return 0
    added = 0
    with dictation._locked():
        store = dictation.load_store()
        bucket = _speaking_bucket(store, code_id)
        items = bucket["speaking"]
        for u in upgrades:
            original = str(u.get("original") or "").strip()[:160]
            better = str(u.get("better") or "").strip()[:160]
            if not better:
                continue
            key = (original or better).lower()
            hit = next((it for it in items if str(it.get("key")) == key), None)
            if hit:
                hit["count"] = int(hit.get("count") or 1) + 1
                hit["last_at"] = dictation.now_iso()
                hit["better"] = better
            else:
                items.append({
                    "key": key,
                    "original": original,
                    "better": better,
                    "why_zh": str(u.get("why_zh") or "")[:200],
                    "scene": scene_title[:80],
                    "count": 1,
                    "last_at": dictation.now_iso(),
                    "reuse_count": 0,
                })
                added += 1
        dictation.save_store(store)
    return added


def notebook_list(code_id: str, limit: int = 50) -> list[dict]:
    code_id = (code_id or "").strip()
    if not code_id:
        return []
    store = dictation.load_store()
    bucket = (store.get("students") or {}).get(code_id) or {}
    items = bucket.get("speaking") if isinstance(bucket, dict) else None
    if not isinstance(items, list):
        return []
    rows = [it for it in items if isinstance(it, dict) and it.get("better")]
    rows.sort(key=lambda it: str(it.get("last_at") or ""), reverse=True)
    return rows[:limit]


def notebook_previous(code_id: str, limit: int = 3) -> list[dict]:
    """Oldest-reused first, so blind spots rotate back into practice."""
    rows = notebook_list(code_id, 200)
    rows.sort(key=lambda it: (int(it.get("reuse_count") or 0), str(it.get("last_at") or "")))
    return rows[:limit]


def notebook_mark_reused(code_id: str, keys: list[str]) -> None:
    code_id = (code_id or "").strip()
    if not code_id or not keys:
        return
    with dictation._locked():
        store = dictation.load_store()
        bucket = _speaking_bucket(store, code_id)
        for it in bucket["speaking"]:
            if str(it.get("key")) in keys:
                it["reuse_count"] = int(it.get("reuse_count") or 0) + 1
        dictation.save_store(store)
