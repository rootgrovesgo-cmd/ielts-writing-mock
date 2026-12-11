#!/usr/bin/env python3
"""Tests for Academic Reading Set F (original 40-question paper)."""

from __future__ import annotations

import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import access as accessmod  # noqa: E402
import app as appmod  # noqa: E402
import explain_format  # noqa: E402
import reading_review as rr  # noqa: E402
import reading_scoring as rs  # noqa: E402

PAPER_PATH = ROOT / "prompts" / "reading_set_f.json"
KEYS_PATH = ROOT / "prompts" / "reading_keys_set_f.json"

READING_LABELS = ("题干关键词：", "原文定位：", "关键词替换：", "判定点：")
READING_FIELDS = ("stem_keywords", "locate", "paraphrase", "judgment")
TRAP_RE = re.compile(r"不要误填|不要误选|不可填|不能选|不要选|不可选|不能填|不要填|干扰项")
ROMAN = {"i", "ii", "iii", "iv", "v", "vi", "vii", "viii"}
CHOICE_LETTERS = re.compile(r"^[A-I]$")

FROZEN_ANSWERS = {
    1: "C",
    2: "E",
    3: "D",
    4: "F",
    5: "polymer",
    6: "roller",
    7: "lenses",
    8: "silica",
    9: "B",
    10: "A",
    11: "C",
    12: "C",
    13: "B",
    14: "iii",
    15: "v",
    16: "vi",
    17: "viii",
    18: "ii",
    19: "i",
    20: "iv",
    21: "B",
    22: "A",
    23: "A",
    24: "1890",
    25: "60",
    26: "aluminium",
    27: "B",
    28: "B",
    29: "C",
    30: "B",
    31: "A",
    32: "B",
    33: "C",
    34: "D",
    35: "E",
    36: "NO",
    37: "YES",
    38: "YES",
    39: "NO",
    40: "NOT GIVEN",
}

TITLES = {
    1: "Colour without pigment",
    2: "The pneumatic post",
    3: "The case for keeping the oral examination",
}

WORD_TARGETS = {1: (840, 920), 2: (880, 980), 3: (890, 1000)}

STUDENT_PATHS = [
    PAPER_PATH,
    ROOT / "templates" / "reading.html",
    ROOT / "static" / "reading.js",
    ROOT / "static" / "reading.css",
    ROOT / "README.md",
    ROOT / "reading_review.py",
]


def load_paper() -> dict:
    return json.loads(PAPER_PATH.read_text(encoding="utf-8"))


def load_keys() -> dict:
    return json.loads(KEYS_PATH.read_text(encoding="utf-8"))


def official_from_keys(keys: dict) -> dict[int, str]:
    return {int(q): meta["answer"] for q, meta in keys["questions"].items()}


def passage_body_text(passage: dict) -> str:
    parts = []
    for para in passage.get("paragraphs") or []:
        if isinstance(para, dict):
            continue
        parts.append(str(para))
    return " ".join(parts)


def is_completion_answer(answer: str) -> bool:
    if answer in {"TRUE", "FALSE", "NOT GIVEN", "YES", "NO"}:
        return False
    if CHOICE_LETTERS.fullmatch(answer) or answer.lower() in ROMAN:
        return False
    return True


class SetFPaperTests(unittest.TestCase):
    def setUp(self):
        self.paper = load_paper()
        self.keys = load_keys()

    def test_paper_identity_and_shape(self):
        self.assertEqual(self.paper["id"], "set-f")
        self.assertEqual(self.paper["title"], "Set F · 科技说明文 · 技术史推进文 · 教育议论文")
        self.assertEqual(self.paper["subtitle"], "Academic Reading")
        self.assertIn("instructions", self.paper)
        self.assertEqual(self.paper["instructions"]["time"], "1 hour")
        info = " ".join(self.paper["instructions"]["information"])
        self.assertIn("40 questions", info)
        self.assertIn("one mark", info)
        self.assertEqual(len(self.paper["passages"]), 3)
        self.assertEqual(len(self.paper["groups"]), 9)

    def test_forty_unique_questions_and_ranges(self):
        nums: list[int] = []
        expected = [
            ("q1-4", "matching_info", 1, 1, 4),
            ("q5-8", "summary", 1, 5, 8),
            ("q9-13", "matching_features", 1, 9, 13),
            ("q14-20", "matching_headings", 2, 14, 20),
            ("q21-23", "mcq", 2, 21, 23),
            ("q24-26", "summary", 2, 24, 26),
            ("q27-30", "mcq", 3, 27, 30),
            ("q31-35", "summary", 3, 31, 35),
            ("q36-40", "ynng", 3, 36, 40),
        ]
        for group, (gid, gtype, passage, lo, hi) in zip(self.paper["groups"], expected, strict=True):
            self.assertEqual(group["id"], gid)
            self.assertEqual(group["type"], gtype)
            self.assertEqual(group["passage"], passage)
            self.assertEqual(group["from"], lo)
            self.assertEqual(group["to"], hi)
            nums.extend(range(lo, hi + 1))
        self.assertEqual(nums, list(range(1, 41)))
        self.assertEqual(len(set(nums)), 40)

    def test_titles_lettering_and_word_counts(self):
        for passage in self.paper["passages"]:
            self.assertEqual(passage["title"], TITLES[passage["id"]])
            self.assertEqual(passage["label"], f"READING PASSAGE {passage['id']}")
            body = [p for p in passage["paragraphs"] if isinstance(p, str)]
            words = len(passage_body_text(passage).split())
            lo, hi = WORD_TARGETS[passage["id"]]
            self.assertGreaterEqual(words, lo, f"Passage {passage['id']} has {words} words")
            self.assertLessEqual(words, hi, f"Passage {passage['id']} has {words} words")
            self.assertFalse(any(isinstance(p, dict) for p in passage["paragraphs"]))
            if passage["id"] == 1:
                self.assertTrue(passage.get("lettered"))
                self.assertEqual(len(body), 8)
            elif passage["id"] == 2:
                self.assertTrue(passage.get("lettered"))
                self.assertEqual(len(body), 7)
            else:
                self.assertFalse(bool(passage.get("lettered")))
                self.assertEqual(len(body), 8)
            qlo, qhi = {1: (1, 13), 2: (14, 26), 3: (27, 40)}[passage["id"]]
            self.assertIn(f"Questions {qlo}–{qhi}", passage["time_guidance"])
            self.assertIn(f"Reading Passage {passage['id']}", passage["time_guidance"])

    def test_student_json_has_no_keys_or_official_names(self):
        dumped = json.dumps(self.paper)
        self.assertNotRegex(dumped, r'"explanation"\s*:')
        self.assertNotIn("correct_answer", dumped)
        self.assertNotRegex(dumped, r'"answer"\s*:')
        self.assertNotIn("stem_keywords", dumped)
        for path in STUDENT_PATHS:
            blob = path.read_text(encoding="utf-8")
            self.assertNotRegex(blob, r'"explanation"\s*:')
            self.assertNotIn("correct_answer", blob)

    def test_typography_and_british_spelling(self):
        dumped = json.dumps(self.paper, ensure_ascii=False)
        self.assertIn("colour", dumped)
        self.assertIn("Favourable", dumped)
        self.assertIn("sceptical", dumped)
        self.assertIn("programme", dumped)
        self.assertIn("emphasised", dumped)
        self.assertIn("standardisation", dumped)
        self.assertIn("aluminium", dumped)
        cleaned = (
            dumped.replace("colour", "")
            .replace("Colour", "")
            .replace("Favourable", "")
            .replace("favourable", "")
            .replace("aluminium", "")
        )
        self.assertNotIn("color", cleaned)
        self.assertNotIn("favorable", cleaned.lower())
        self.assertNotIn("skeptic", dumped.replace("sceptical", ""))
        self.assertNotIn("emphasized", dumped)
        self.assertNotIn("standardization", dumped)
        self.assertNotIn("aluminum", dumped)

    def test_completion_answers_appear_in_passage(self):
        questions = self.keys["questions"]
        passage_of = {}
        for group in self.paper["groups"]:
            for q in range(group["from"], group["to"] + 1):
                passage_of[q] = group["passage"]
        for q, answer in FROZEN_ANSWERS.items():
            if not is_completion_answer(answer):
                continue
            text = passage_body_text(self.paper["passages"][passage_of[q] - 1])
            self.assertIsNotNone(
                re.search(r"(?i)\b" + re.escape(answer) + r"\b", text),
                f"Q{q} {answer!r} not in passage",
            )
            self.assertEqual(questions[str(q)]["answer"], answer)

    def test_choice_answers_are_valid(self):
        questions = self.keys["questions"]
        for group in self.paper["groups"]:
            for q in range(group["from"], group["to"] + 1):
                meta = questions[str(q)]
                self.assertEqual(meta["type"], group["type"])
                answer = meta["answer"]
                if group["type"] in {"matching_features", "matching_headings"}:
                    self.assertIn(answer, group["options"])
                elif group["type"] == "matching_info":
                    self.assertIn(answer, "ABCDEFGH")
                elif group["type"] == "mcq":
                    item = next(it for it in group["items"] if it["q"] == q)
                    self.assertIn(answer, item["options"])
                elif group["type"] == "ynng":
                    self.assertIn(answer, {"YES", "NO", "NOT GIVEN"})
                elif group["type"] == "summary" and group.get("options"):
                    self.assertIn(answer, group["options"])

    def test_heading_and_phrase_banks_have_unused_options(self):
        headings = next(g for g in self.paper["groups"] if g["id"] == "q14-20")
        used = {self.keys["questions"][str(q)]["answer"] for q in range(14, 21)}
        self.assertEqual(len(used), 7)
        self.assertEqual(set(headings["options"]) - used, {"vii"})
        phrases = next(g for g in self.paper["groups"] if g["id"] == "q31-35")
        used_phrases = {self.keys["questions"][str(q)]["answer"] for q in range(31, 36)}
        self.assertEqual(used_phrases, {"A", "B", "C", "D", "E"})
        self.assertEqual(set(phrases["options"]) - used_phrases, {"F", "G", "H", "I"})

    def test_keys_match_frozen_key_and_have_four_fields(self):
        self.assertEqual(self.keys["set_id"], "set-f")
        questions = self.keys["questions"]
        self.assertEqual(sorted(int(q) for q in questions), list(range(1, 41)))
        for num, answer in FROZEN_ANSWERS.items():
            meta = questions[str(num)]
            self.assertEqual(meta["answer"], answer, num)
            self.assertTrue(meta.get("type"), num)
            for field in READING_FIELDS:
                self.assertTrue(str(meta.get(field) or "").strip(), f"Q{num} missing {field}")
            text = meta.get("explanation") or ""
            for label in READING_LABELS:
                self.assertIn(label, text, f"Q{num} explanation missing {label}")
            self.assertEqual(text, explain_format.compose_explanation(meta), num)
            self.assertTrue(re.search(r"[\u4e00-\u9fff]", text), num)
            blob = "\n".join([text] + [str(meta.get(field) or "") for field in READING_FIELDS])
            self.assertIsNone(TRAP_RE.search(blob), f"Q{num} still has a distractor warning")

    def test_helpers_load_set_f(self):
        paper = rr.load_paper_for_set("set-f")
        keys = rr.load_keys_for_set("set-f")
        self.assertIsNotNone(paper)
        self.assertIsNotNone(keys)
        self.assertEqual(paper["id"], "set-f")
        self.assertEqual(keys["set_id"], "set-f")
        self.assertEqual(len(keys["questions"]), 40)
        self.assertEqual(rr.keys_path_for_set("set-a"), rs.KEYS_PATH)
        self.assertEqual(rr.keys_path_for_set("set-f"), KEYS_PATH)
        ids = [item["id"] for item in rr.list_reading_sets()]
        self.assertEqual(ids, ["set-a", "set-b", "set-c", "set-d", "set-e", "set-f", "set-g", "set-h", "set-i"])
        html = rr.official_passage_html(paper["passages"][0])
        self.assertIn('class="para-label">A</strong>', html)
        self.assertIn('class="para-label">H</strong>', html)

        page = (ROOT / "templates" / "reading.html").read_text(encoding="utf-8")
        js = (ROOT / "static" / "reading.js").read_text(encoding="utf-8")
        self.assertIn('value="set-f"', page)
        self.assertIn("Set F · 科技说明文 · 技术史推进文 · 教育议论文", page)
        self.assertIn('"set-f"', js)
        self.assertIn("full: [1, 40]", js)
        self.assertIn("passage1: [1, 13]", js)
        self.assertIn("passage3: [27, 40]", js)
        self.assertIn("matching_headings", js)
        self.assertNotIn("reading-theme-f", js)
        self.assertNotIn("reading-theme-c", page)


class SetFScoringTests(unittest.TestCase):
    def setUp(self):
        self.paper = load_paper()
        self.keys = load_keys()
        self.official = official_from_keys(self.keys)

    def test_perfect_script_scores_40_band_9(self):
        result = rs.score_paper(
            {str(q): a for q, a in self.official.items()},
            mode="full",
            keys=self.keys,
            paper=self.paper,
        )
        self.assertEqual(result["score"], 40)
        self.assertEqual(result["total"], 40)
        self.assertEqual(result["band_estimate"], 9.0)

    def test_heading_answers_are_case_insensitive(self):
        answers = {str(q): a for q, a in self.official.items()}
        answers["14"] = "III"
        answers["19"] = "I"
        result = rs.score_paper(answers, mode="full", keys=self.keys, paper=self.paper)
        self.assertEqual(result["score"], 40)

    def test_word_and_or_number_limit_is_one_token(self):
        limits = rs.word_limits_from_paper(self.paper)
        self.assertEqual(limits.get(5), 1)
        self.assertEqual(limits.get(24), 1)
        self.assertEqual(limits.get(25), 1)
        self.assertEqual(limits.get(26), 1)
        self.assertIsNone(limits.get(31))
        answers = {str(q): a for q, a in self.official.items()}
        answers["24"] = "in 1890"
        result = rs.score_paper(answers, mode="full", keys=self.keys, paper=self.paper)
        self.assertEqual(result["score"], 39)

    def test_passage_modes_are_unbanded(self):
        answers = {str(q): self.official[q] for q in range(1, 14)}
        result = rs.score_paper(answers, mode="passage1", keys=self.keys, paper=self.paper)
        self.assertEqual(result["score"], 13)
        self.assertEqual(result["total"], 13)
        self.assertIsNone(result["band_estimate"])

    def test_wrong_set_answer_does_not_mark_set_f_item(self):
        answers = {str(q): a for q, a in self.official.items()}
        answers["36"] = "YES"
        result = rs.score_paper(answers, mode="full", keys=self.keys, paper=self.paper)
        self.assertEqual(result["score"], 39)
        self.assertEqual(result["total"], 40)
        self.assertLess(result["score"], 40)


class SetFRouteTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        appmod.DATA_DIR = base / "data"
        appmod.SUBMISSIONS_DIR = appmod.DATA_DIR / "submissions"
        appmod.INDEX_PATH = appmod.DATA_DIR / "index.json"
        accessmod.bind(appmod.DATA_DIR)
        appmod.ensure_storage()
        appmod.app.config["TESTING"] = True
        appmod.app.config["SECRET_KEY"] = "test-secret"
        self.client = appmod.app.test_client()
        self.official = official_from_keys(load_keys())

    def tearDown(self):
        self.tmp.cleanup()

    def _start(self, name="Test Candidate", code="TESTCODE1", mode="full"):
        accessmod.create_code(code=code)
        return self.client.post(
            "/api/session/start",
            json={
                "candidate_name": name,
                "invite_code": code,
                "module": "reading",
                "mode": mode,
            },
        )

    def test_unauthenticated_paper_api_is_403(self):
        denied = self.client.get("/api/reading/paper?set=set-f")
        self.assertEqual(denied.status_code, 403)

    def test_paper_api_set_f_has_no_keys(self):
        self._start()
        res = self.client.get("/api/reading/paper?set=set-f")
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data["id"], "set-f")
        self.assertEqual(len(data["passages"]), 3)
        self.assertEqual(len(data["groups"]), 9)
        body = res.get_data(as_text=True)
        self.assertNotRegex(body, r'"explanation"\s*:')
        self.assertNotIn("correct_answer", body)
        self.assertNotIn("stem_keywords", body)
        for label in ("题干关键词", "原文定位", "关键词替换", "判定点"):
            self.assertNotIn(label, body)
        listing = self.client.get("/api/reading/sets")
        self.assertEqual(listing.status_code, 200)
        ids = [item["id"] for item in listing.get_json()]
        self.assertEqual(ids, ["set-a", "set-b", "set-c", "set-d", "set-e", "set-f", "set-g", "set-h", "set-i"])

    def test_submit_uses_set_f_keys_and_ranges(self):
        self._start()
        res = self.client.post(
            "/api/reading/submit",
            json={
                "candidate_name": "Test Candidate",
                "mode": "full",
                "prompt_set_id": "set-f",
                "answers": {str(q): a for q, a in self.official.items()},
                "duration_seconds": 3600,
                "time_remaining_seconds": 120,
                "time_used_seconds": 3480,
                "part_times": {"1": 700, "2": 1100, "3": 1680},
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data["ok"])
        self.assertEqual(data["score"], 40)
        self.assertEqual(data["total"], 40)
        self.assertEqual(data["band_estimate"], 9)
        self.assertNotIn("marking", data)
        self.assertNotIn("explanation", res.get_data(as_text=True).lower())

        sid = data["id"]
        saved = json.loads((appmod.SUBMISSIONS_DIR / f"{sid}.json").read_text(encoding="utf-8"))
        self.assertEqual(saved["prompt_set_id"], "set-f")
        self.assertEqual(saved["score"], 40)
        self.assertEqual(len(saved["marking"]), 40)

        payload = appmod.attempt_review_payload(saved)
        self.assertEqual(payload["paper"]["id"], "set-f")
        self.assertEqual(len(payload["questions"]), 40)
        self.assertTrue(all(row.get("correct") for row in payload["questions"]))

    def test_submit_passage1_only_marks_thirteen(self):
        self._start(mode="passage1")
        res = self.client.post(
            "/api/reading/submit",
            json={
                "candidate_name": "Test Candidate",
                "mode": "passage1",
                "prompt_set_id": "set-f",
                "answers": {str(q): self.official[q] for q in range(1, 14)},
                "duration_seconds": 1200,
                "time_used_seconds": 900,
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data["score"], 13)
        self.assertEqual(data["total"], 13)
        self.assertIsNone(data["band_estimate"])

    def test_setup_page_lists_set_f_without_theme(self):
        page = self.client.get("/reading")
        self.assertEqual(page.status_code, 200)
        html = page.get_data(as_text=True)
        self.assertIn('value="set-f"', html)
        self.assertIn("Set F · 科技说明文 · 技术史推进文 · 教育议论文", html)
        self.assertNotIn("reading-theme-c", html)


if __name__ == "__main__":
    unittest.main()
