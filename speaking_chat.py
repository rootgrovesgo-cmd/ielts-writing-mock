"""Interactive speaking scenario partner (no paid API required).

Optional: set SPEAKING_CHAT_API_KEY (+ optional SPEAKING_CHAT_API_URL) for an
external chat completion hook. Preview works fully offline without it.
"""
from __future__ import annotations

import json
import os
import random
import re
import urllib.error
import urllib.request
from pathlib import Path

import speaking_coach
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
SCENARIOS_PATH = BASE_DIR / "prompts" / "speaking_scenarios.json"

_SCENARIO_CACHE: dict | None = None


def load_scenarios(path: Path | None = None) -> dict:
    global _SCENARIO_CACHE
    use = path or SCENARIOS_PATH
    if path is None and _SCENARIO_CACHE is not None:
        return _SCENARIO_CACHE
    with use.open(encoding="utf-8") as fh:
        data = json.load(fh)
    if path is None:
        _SCENARIO_CACHE = data
    return data


def tip_en(item: Any) -> str:
    """Extract English text from a tip string or {en, zh} object."""
    if isinstance(item, dict):
        return str(item.get("en") or item.get("text") or "").strip()
    return str(item or "").strip()


def tip_zh(item: Any) -> str:
    if isinstance(item, dict):
        return str(item.get("zh") or "").strip()
    return ""


def normalize_tips(items: list | None) -> list[dict]:
    out = []
    for item in items or []:
        en = tip_en(item)
        if not en:
            continue
        out.append({"en": en, "zh": tip_zh(item)})
    return out


def tip_en_list(items: list | None) -> list[str]:
    return [t["en"] for t in normalize_tips(items)]


def list_scene_summaries(data: dict | None = None) -> list[dict]:
    data = data or load_scenarios()
    types = {t["id"]: t for t in data.get("types") or []}
    out = []
    for scene in data.get("scenes") or []:
        t = types.get(scene.get("type") or "", {})
        out.append(
            {
                "id": scene.get("id"),
                "type": scene.get("type"),
                "type_label": t.get("label") or scene.get("type"),
                "type_label_en": t.get("label_en") or "",
                "title": scene.get("title"),
                "title_zh": scene.get("title_zh"),
                "partner_name": scene.get("partner_name"),
                "partner_role": scene.get("partner_role"),
                "setting": scene.get("setting"),
                "blurb": t.get("blurb") or "",
                "objects": normalize_tips(scene.get("objects")),
                "slang": normalize_tips(scene.get("slang")),
                "expressions": normalize_tips(scene.get("expressions")),
            }
        )
    return out


def get_scene(scene_id: str, data: dict | None = None) -> dict | None:
    data = data or load_scenarios()
    for scene in data.get("scenes") or []:
        if scene.get("id") == scene_id:
            return scene
    return None


def public_scene(scene: dict) -> dict:
    return {
        "id": scene.get("id"),
        "type": scene.get("type"),
        "title": scene.get("title"),
        "title_zh": scene.get("title_zh"),
        "partner_name": scene.get("partner_name"),
        "partner_role": scene.get("partner_role"),
        "setting": scene.get("setting"),
        "opener": scene.get("opener"),
        "objects": normalize_tips(scene.get("objects")),
        "slang": normalize_tips(scene.get("slang")),
        "expressions": normalize_tips(scene.get("expressions")),
        "prompts": list(scene.get("prompts") or []),
        "topics": list(scene.get("topics") or []),
        "flow": normalize_flow(scene.get("flow")),
    }


def normalize_flow(steps: list | None) -> list[dict]:
    """Guided small-talk flow: 6–8 partner questions, each tagged with an IELTS part."""
    out = []
    for i, step in enumerate(steps or []):
        if not isinstance(step, dict):
            continue
        line = str(step.get("line") or "").strip()
        if not line:
            continue
        out.append(
            {
                "line": line,
                "zh": str(step.get("zh") or "").strip(),
                "part": int(step.get("part") or 1),
                "kind": str(step.get("kind") or ("small talk" if i == 0 else "topic")),
                "reply": str(step.get("reply") or "").strip(),
                "reply_zh": str(step.get("reply_zh") or "").strip(),
                "topic_zh": str(step.get("topic_zh") or "").strip(),
                "topic_en": str(step.get("topic_en") or "").strip(),
                "hints": normalize_tips(step.get("hints")),
            }
        )
    return out


_WORD_RE = re.compile(r"[a-zA-Z][a-zA-Z'-]+")


def _tokens(text: str) -> list[str]:
    return [m.group(0).lower() for m in _WORD_RE.finditer(text or "")]


def _clip_phrase(text: str, limit: int = 72) -> str:
    text = re.sub(r"\s+", " ", (text or "").strip())
    if len(text) <= limit:
        return text
    cut = text[: limit - 1].rsplit(" ", 1)[0]
    return (cut or text[: limit - 1]).rstrip(",.;:") + "…"


def _student_snippet(message: str) -> str:
    cleaned = re.sub(r"\s+", " ", (message or "").strip())
    for sep in (". ", "? ", "! ", "; ", ", "):
        if sep in cleaned:
            cleaned = cleaned.split(sep, 1)[0]
            break
    return _clip_phrase(cleaned, 64)


def _mentioned_objects(message: str, objects: list[str]) -> list[str]:
    low = (message or "").lower()
    found = []
    for obj in objects:
        if obj and obj.lower() in low:
            found.append(obj)
    return found


def _missing_objects(message: str, objects: list[str]) -> list[str]:
    mentioned = set(_mentioned_objects(message, objects))
    return [o for o in objects if o not in mentioned]


def _is_question(message: str) -> bool:
    m = (message or "").strip().lower()
    if "?" in m:
        return True
    return m.startswith(
        ("what", "why", "how", "when", "where", "who", "which", "can ", "could ", "would ", "do ", "does ", "is ", "are ")
    )


def _agree_soft(message: str) -> bool:
    low = (message or "").lower()
    return any(
        p in low
        for p in (
            "i think",
            "i feel",
            "i prefer",
            "in my opinion",
            "i agree",
            "i'd say",
            "i would say",
            "maybe",
            "probably",
        )
    )


def _rule_reply(scene: dict, history: list[dict], message: str) -> str:
    objects = tip_en_list(scene.get("objects"))
    followups = list(scene.get("followups") or [])
    expressions = tip_en_list(scene.get("expressions"))
    slang = tip_en_list(scene.get("slang"))
    scene_type = scene.get("type") or "daily"
    turn = sum(1 for h in history if h.get("role") == "student")
    snippet = _student_snippet(message)
    mentioned = _mentioned_objects(message, objects)
    missing = _missing_objects(message, objects)
    fu = followups[turn % len(followups)] if followups else "What else comes to mind?"

    bits: list[str] = []

    if snippet and len(snippet.split()) >= 2:
        if scene_type == "dialogue":
            bits.append(f"Interesting — when you say “{_clip_phrase(snippet, 48)}”, I hear a clear stance.")
        elif scene_type == "research":
            bits.append(f"Got it — especially the part about “{_clip_phrase(snippet, 48)}”.")
        else:
            bits.append(f"Okay, noted — “{_clip_phrase(snippet, 48)}”.")
    else:
        if scene_type == "daily":
            bits.append("Sure — tell me a bit more so I can help.")
        elif scene_type == "research":
            bits.append("Thanks. Let’s make that more concrete.")
        else:
            bits.append("Fair enough — unpack that a little.")

    if scene_type == "daily" and objects:
        if mentioned:
            obj = mentioned[0]
            bits.append(f"Nice that you mentioned the {obj}.")
            if missing:
                hint_obj = missing[0]
                bits.append(f"While we’re at it, do you also need a {hint_obj}?")
            else:
                bits.append(fu)
        else:
            hint_obj = missing[0] if missing else objects[0]
            bits.append(f"By the way, people often forget the {hint_obj} in this situation.")
            bits.append(fu)
    elif scene_type == "research":
        if _is_question(message):
            bits.append("Good question. In practice I’d start with the simplest check, then refine.")
        bits.append(fu)
        if expressions and turn % 2 == 1:
            bits.append(f"You might also say: “{expressions[turn % len(expressions)]}”.")
    else:  # dialogue
        if _agree_soft(message):
            bits.append("I can see that side.")
        else:
            bits.append("I’ll push a little so you can practise defending the idea.")
        bits.append(fu)
        if slang and turn % 3 == 2:
            bits.append(f"A natural phrase here: “{slang[turn % len(slang)]}”.")

    reply = " ".join(bits)
    reply = re.sub(r"\s+", " ", reply).strip()
    if len(reply) > 420:
        reply = reply[:417].rsplit(" ", 1)[0] + "…"
    return reply


def _optional_api_reply(scene: dict, history: list[dict], message: str) -> str | None:
    key = (os.environ.get("SPEAKING_CHAT_API_KEY") or "").strip()
    if not key:
        return None
    url = (os.environ.get("SPEAKING_CHAT_API_URL") or "https://api.openai.com/v1/chat/completions").strip()
    model = (os.environ.get("SPEAKING_CHAT_MODEL") or "gpt-4o-mini").strip()
    system = (
        f"You are {scene.get('partner_name')}, a {scene.get('partner_role')} in this IELTS speaking practice scene: "
        f"{scene.get('setting')}. Stay in character, reply in natural British English (2–4 short sentences), "
        "refer to what the student just said, ask one follow-up, and gently encourage scene vocabulary. "
        "Do not give band scores or model answers."
    )
    messages = [{"role": "system", "content": system}]
    for turn in history[-8:]:
        role = "assistant" if turn.get("role") == "partner" else "user"
        messages.append({"role": role, "content": turn.get("text") or ""})
    messages.append({"role": "user", "content": message})
    payload = json.dumps({"model": model, "messages": messages, "temperature": 0.7}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        content = (((body.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
        return content or None
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError, KeyError, IndexError, TypeError):
        return None


def start_conversation(scene_id: str) -> dict[str, Any]:
    scene = get_scene(scene_id)
    if not scene:
        return {"ok": False, "error": "未找到该情景"}
    opener = scene.get("opener") or "Hi — ready when you are."
    history = [{"role": "partner", "text": opener}]
    flow = normalize_flow(scene.get("flow"))
    if flow:
        if scene.get("opener_zh"):
            history[0]["zh"] = scene["opener_zh"]
        history.append({"role": "partner", "text": flow[0]["line"], "zh": flow[0]["zh"], "step": 0, "kind": "question"})
    return {
        "ok": True,
        "scene": public_scene(scene),
        "history": history,
        "reply": opener,
        "step": 0,
    }


def current_step(history: list[dict], flow_len: int) -> int:
    steps = [t.get("step") for t in history if isinstance(t.get("step"), int)]
    return max(steps) if steps else 0


def _guided_reply(scene: dict, flow: list[dict], history: list[dict], text: str, step: int) -> dict[str, Any]:
    """React to the student's answer to flow[step]; the next question comes on 'click next'."""
    step = max(0, min(int(step), len(flow) - 1))
    reaction = flow[step].get("reply") or ""
    if not reaction:
        reaction = "Lovely, thanks for sharing that."
    partner_turn = {"role": "partner", "text": reaction, "step": step, "kind": "reaction"}
    reply_zh = str(flow[step].get("reply_zh") or "").strip()
    if reply_zh:
        partner_turn["zh"] = reply_zh
    new_history = history + [{"role": "student", "text": text, "step": step}, partner_turn]
    return {
        "ok": True,
        "scene": public_scene(scene),
        "history": new_history,
        "reply": reaction,
        "step": step,
        "answered": True,
        "last_step": step >= len(flow) - 1,
        "source": "guided-flow",
    }


def advance_flow(scene_id: str, history: list[dict] | None, step: int | None) -> dict[str, Any]:
    """Move to the next guided question (click to advance)."""
    scene = get_scene(scene_id)
    if not scene:
        return {"ok": False, "error": "未找到该情景"}
    flow = normalize_flow(scene.get("flow"))
    if not flow:
        return {"ok": False, "error": "该情景暂无引导问题"}
    clean_history: list[dict] = []
    for turn in history or []:
        role = turn.get("role")
        t = (turn.get("text") or "").strip()
        if role in {"partner", "student"} and t:
            item = {"role": role, "text": t[:1200]}
            if isinstance(turn.get("step"), int):
                item["step"] = turn["step"]
                if turn.get("kind"):
                    item["kind"] = turn["kind"]
            clean_history.append(item)
    cur = current_step(clean_history, len(flow)) if step is None else int(step)
    nxt = cur + 1
    if nxt >= len(flow):
        closing = scene.get("closing") or "That's all from me — lovely chatting with you. Fancy another round some time?"
        return {
            "ok": True,
            "scene": public_scene(scene),
            "history": clean_history + [{"role": "partner", "text": closing, "zh": scene.get("closing_zh") or "", "step": len(flow) - 1, "kind": "closing"}],
            "step": len(flow) - 1,
            "done": True,
        }
    q = flow[nxt]
    return {
        "ok": True,
        "scene": public_scene(scene),
        "history": clean_history + [{"role": "partner", "text": q["line"], "zh": q["zh"], "step": nxt, "kind": "question"}],
        "step": nxt,
        "done": False,
    }


def continue_conversation(scene_id: str, history: list[dict] | None, message: str, step: int | None = None, coach_mode: str | None = None) -> dict[str, Any]:
    scene = get_scene(scene_id)
    if not scene:
        return {"ok": False, "error": "未找到该情景"}
    text = (message or "").strip()
    if not text:
        return {"ok": False, "error": "请先用语音说一句英文"}
    if len(text) > 1200:
        return {"ok": False, "error": "单条消息过长，请缩短后再试"}

    clean_history: list[dict] = []
    for turn in history or []:
        role = turn.get("role")
        t = (turn.get("text") or "").strip()
        if role in {"partner", "student"} and t:
            item = {"role": role, "text": t[:1200]}
            if isinstance(turn.get("step"), int):
                item["step"] = turn["step"]
            if turn.get("kind"):
                item["kind"] = str(turn["kind"])[:20]
            if turn.get("zh"):
                item["zh"] = str(turn["zh"])[:400]
            clean_history.append(item)
    if len(clean_history) > 40:
        clean_history = clean_history[-40:]

    mode = speaking_coach.normalize_mode(coach_mode)
    flow = normalize_flow(scene.get("flow"))
    if flow and step is not None:
        result = _guided_reply(scene, flow, clean_history, text, step)
        result["coach"] = {"mode": mode, "upgrades": speaking_coach.find_upgrades(text, mode)}
        return result

    api_reply = _optional_api_reply(scene, clean_history, text)
    reply = api_reply or _rule_reply(scene, clean_history, text)

    new_history = clean_history + [
        {"role": "student", "text": text},
        {"role": "partner", "text": reply},
    ]
    return {
        "ok": True,
        "scene": public_scene(scene),
        "history": new_history,
        "reply": reply,
        "source": "api" if api_reply else "practice-partner",
        "coach": {"mode": mode, "upgrades": speaking_coach.find_upgrades(text, mode)},
    }
