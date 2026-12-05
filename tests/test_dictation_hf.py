#!/usr/bin/env python3
"""Tests for the recent high-frequency answer-word dictation section."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import access as accessmod  # noqa: E402
import app as appmod  # noqa: E402
import dictation  # noqa: E402

FORBIDDEN_PROPER = (
    "pellam",
    "secateurs",
    "willow",
    "maple",
    "bitumen",
    "west pavilion",
    "hospital gates",
    "r12",
    "seagrass",
    "merrow",
    "westmere",
    "rowan hale",
    "fraser",
    "ellerby",
    "19 february",
    "8 march",
    "4 october",
    "27 november",
)

DISTINCTIVE_BANK = (
    "Harriet Bloom",
    "Callum Pryce",
    "Tomasz Weller",
    "Port Kestrel",
    "Hollowmere",
    "Harbledown Road",
    "07564 331290",
    "Whitlock Farm",
    "Stonecross Library",
)


class HfBankTests(unittest.TestCase):
    def setUp(self):
        self.bank = dictation.load_hf_bank()
        self.choice = dictation.hf_choice_items(self.bank)
        self.gaps = dictation.hf_gap_items(self.bank)

    def test_ten_transform_types_and_counts(self):
        types = [row["id"] for row in dictation.TRANSFORM_TYPES]
        self.assertEqual(len(types), 10)
        self.assertEqual(len(set(types)), 10)
        labels = [row["label"] for row in dictation.TRANSFORM_TYPES]
        for required in ("同义词替换", "近义/意义替换", "否定转换"):
            self.assertIn(required, labels)
        self.assertGreaterEqual(len(self.choice), 40)
        self.assertGreaterEqual(len(self.gaps), 30)
        ids = [item["id"] for item in self.choice + self.gaps]
        self.assertEqual(len(ids), len(set(ids)))
        by_type = {tid: 0 for tid in types}
        for item in self.choice:
            self.assertIn(item.get("type"), dictation.TRANSFORM_TYPE_IDS)
            by_type[item["type"]] += 1
            self.assertTrue(dictation.valid_item_id(item["id"]))
            self.assertTrue(item["id"].startswith("c"))
            self.assertTrue(item.get("stem"))
            self.assertTrue(item.get("spoken"))
            self.assertTrue(item.get("correct"))
            options = item.get("options") or []
            self.assertEqual(len(options), 4)
            self.assertEqual(len(set(options)), 4)
            self.assertIn(item["correct"], options)
            self.assertIn(item["correct"].lower(), item["spoken"].lower())
            self.assertTrue(item.get("audio"))
            # The correct option must not be leaked as the only obvious copy of the stem
            # when they differ (typical paraphrase). Stem may share words with the option.
        for tid, count in by_type.items():
            self.assertGreaterEqual(count, 4, tid)
        for item in self.gaps:
            self.assertTrue(dictation.valid_item_id(item["id"]))
            self.assertTrue(item["id"].startswith("f"))
            self.assertTrue(item.get("answer"))
            self.assertTrue(item.get("spoken") or item.get("sentence"))
            self.assertIn("______", item.get("blank") or "")
            self.assertNotIn((item.get("answer") or "").lower(), (item.get("blank") or "").lower())
            self.assertIn((item.get("answer") or "").lower(), (item.get("sentence") or "").lower())
            self.assertTrue(item.get("audio"))

    def test_bank_is_original_and_avoids_set_specific_keys(self):
        blob = json.dumps(self.bank, ensure_ascii=False).lower()
        for word in FORBIDDEN_PROPER:
            self.assertNotIn(word, blob, word)
        for word in DISTINCTIVE_BANK:
            self.assertNotIn(word.lower(), blob, word)
        disclaimer = (self.bank.get("disclaimer") or "").lower()
        self.assertTrue(disclaimer)
        self.assertIn("not taken from official cambridge papers", disclaimer)

    def test_public_start_payload_hides_answers(self):
        choice_public = dictation.public_round_items(self.choice, limit=40)
        self.assertEqual(len(choice_public), 40)
        dumped = json.dumps(choice_public, ensure_ascii=False)
        self.assertNotIn("spoken", dumped)
        self.assertNotIn('"correct"', dumped)
        self.assertNotIn("mapping", dumped)
        self.assertNotIn("sentence", dumped)
        for row in choice_public:
            self.assertEqual(row["kind"], "choice")
            self.assertTrue(row["stem"])
            self.assertEqual(len(row["options"]), 4)
            self.assertTrue(row["audio"].startswith("/api/dictation/audio/"))
            item = dictation.get_item(row["id"])
            self.assertIsNotNone(item)
            self.assertIn(item["correct"], row["options"])
        gap_public = dictation.public_round_items(self.gaps, limit=10)
        dumped_gap = json.dumps(gap_public, ensure_ascii=False)
        self.assertNotIn('"answer"', dumped_gap)
        self.assertNotIn("spoken", dumped_gap)
        self.assertNotIn("alternatives", dumped_gap)
        for row in gap_public:
            self.assertEqual(row["kind"], "gap")
            self.assertIn("______", row["blank"])
            self.assertTrue(row["audio"].startswith("/api/dictation/audio/"))
            self.assertNotIn("answer_zh", row)
        self.assertNotIn("answer_zh", dumped)
        self.assertNotIn("answer_zh", dumped_gap)
        self.assertNotIn("中文意思", dumped)
        self.assertNotIn("中文意思", dumped_gap)

    def test_type_filter_and_round_size(self):
        mixed = dictation.pick_round("hf-choice")
        self.assertEqual(mixed["mode"], "hf-choice")
        self.assertEqual(mixed["kind"], "choice")
        self.assertFalse(mixed["writes_notebook"])
        self.assertEqual(len(mixed["items"]), 10)
        self.assertTrue(all(row["kind"] == "choice" and "stem" in row for row in mixed["items"]))
        filtered = dictation.pick_round("hf-choice", hf_type="negation")
        self.assertEqual(filtered["hf_type"], "negation")
        self.assertGreaterEqual(filtered["total"], 4)
        self.assertLessEqual(filtered["total"], 10)
        self.assertIn("否定转换", filtered["mode_label"])
        ids = {row["id"] for row in filtered["items"]}
        for item_id in ids:
            item = dictation.get_item(item_id)
            self.assertEqual(item["type"], "negation")
        gap = dictation.pick_round("hf-gap")
        self.assertEqual(gap["mode"], "hf-gap")
        self.assertEqual(gap["kind"], "gap")
        self.assertEqual(len(gap["items"]), 10)
        self.assertFalse(gap["writes_notebook"])
        # Unknown modes still fall back to the Part 1 · 6.5 word module.
        fallback = dictation.pick_round("not-a-mode")
        self.assertEqual(fallback["mode"], dictation.DEFAULT_MODE)
        self.assertEqual(fallback["kind"], "word")
        self.assertTrue(fallback["writes_notebook"])
        self.assertTrue(all(set(row) == {"id", "audio"} or set(row) <= {"id", "audio"} for row in fallback["items"]))
        for row in fallback["items"]:
            self.assertEqual(set(row), {"id", "audio"})

    def test_marking_choice_and_gap(self):
        item = next(x for x in self.choice if x["id"] == "c001")
        self.assertTrue(dictation.mark_hf_choice("give you your money back", item))
        self.assertTrue(dictation.mark_hf_choice("  Give You Your Money Back ", item))
        self.assertFalse(dictation.mark_hf_choice("charge you an extra fee", item))
        self.assertFalse(dictation.mark_hf_choice("", item))
        graded = dictation.check_item(item, "give you your money back")
        self.assertTrue(graded["correct"])
        self.assertFalse(graded["writes_notebook"])
        self.assertEqual(graded["type"], "synonym")
        self.assertEqual(graded["type_label"], "同义词替换")
        self.assertEqual(graded["mapping_stem"], "refund")
        self.assertEqual(graded["mapping_spoken"], "give you your money back")
        self.assertEqual(graded["sentence"], item["spoken"])
        self.assertEqual(graded["answer_zh"], "把钱退给你")
        self.assertNotEqual(graded["answer_zh"], "退款")
        date = next(x for x in self.gaps if x["answer"] == "12 March")
        self.assertTrue(dictation.mark_attempt("12th March", date))
        self.assertTrue(dictation.mark_attempt("March 12", date))
        self.assertFalse(dictation.mark_attempt("12 April", date))
        price = next(x for x in self.gaps if x["answer"] == "£45")
        self.assertTrue(dictation.mark_attempt("45 pounds", price))
        self.assertTrue(dictation.mark_attempt("forty-five pounds", price))

    def test_check_item_returns_chinese_and_start_hides_it(self):
        choice = next(x for x in self.choice if x["id"] == "c001")
        graded_choice = dictation.check_item(choice, "keep your deposit")
        self.assertFalse(graded_choice["correct"])
        self.assertEqual(graded_choice["answer"], "give you your money back")
        self.assertEqual(graded_choice["answer_zh"], "把钱退给你")

        gap = next(x for x in self.gaps if x["id"] == "f001")
        graded_gap = dictation.check_item(gap, "refund")
        self.assertTrue(graded_gap["correct"])
        self.assertEqual(graded_gap["answer"], "refund")
        self.assertEqual(graded_gap["answer_zh"], "退款")

        date = next(x for x in self.gaps if x["answer"] == "12 March")
        graded_date = dictation.check_item(date, "12 April")
        self.assertFalse(graded_date["correct"])
        self.assertEqual(graded_date["answer_zh"], "3月12日")

        public = dictation.public_round_items([choice, gap, date], limit=10)
        dumped = json.dumps(public, ensure_ascii=False)
        self.assertNotIn("answer_zh", dumped)
        self.assertNotIn('"answer"', dumped)
        self.assertNotIn('"correct"', dumped)
        self.assertNotIn("把钱退给你", dumped)
        self.assertNotIn("退款", dumped)
        self.assertNotIn("3月12日", dumped)
        self.assertNotIn("中文意思", dumped)

        started_choice = dictation.pick_round("hf-choice")
        started_gap = dictation.pick_round("hf-gap")
        for payload in (started_choice, started_gap):
            blob = json.dumps(payload, ensure_ascii=False)
            self.assertNotIn("answer_zh", blob)
            self.assertNotIn('"answer"', blob)
            self.assertNotIn("中文意思", blob)

    def test_every_hf_audio_file_exists_and_is_mpeg(self):
        items = self.choice + self.gaps
        missing = []
        for item in items:
            path = dictation.audio_file_for(item)
            if path is None or not path.is_file() or path.stat().st_size <= 200:
                missing.append(item["id"])
                continue
            header = path.read_bytes()[:10]
            self.assertTrue(
                header.startswith(b"ID3") or (len(header) >= 2 and header[0] == 0xFF and header[1] & 0xE0 == 0xE0),
                f"{item['id']} is not MPEG audio",
            )
            self.assertEqual(path.parent, dictation.HF_AUDIO_DIR.resolve())
        # Allow this test to run before clips exist in a fresh checkout? No: the
        # local preview requires the files, so require them here.
        self.assertFalse(missing, f"hf bank ids missing mp3: {missing}")
        # Must not land in the Part-module audio folder or collide with d001–d216.
        part_names = {path.name for path in dictation.AUDIO_DIR.glob("d*.mp3")}
        hf_names = {item["audio"] for item in items}
        self.assertFalse(part_names & hf_names)


class HfRouteTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        appmod.DATA_DIR = base / "data"
        appmod.SUBMISSIONS_DIR = appmod.DATA_DIR / "submissions"
        appmod.INDEX_PATH = appmod.DATA_DIR / "index.json"
        accessmod.bind(appmod.DATA_DIR)
        dictation.bind(appmod.DATA_DIR)
        appmod.ensure_storage()
        appmod.app.config["TESTING"] = True
        appmod.app.config["SECRET_KEY"] = "test-secret-dictation-hf"
        self.client = appmod.app.test_client()

    def tearDown(self):
        self.tmp.cleanup()

    def _create_code(self, code="HFCODE1"):
        return accessmod.create_code(code=code)

    def _start(self, name="HF Student", code="HFCODE1", module="listening"):
        return self.client.post(
            "/api/session/start",
            json={
                "candidate_name": name,
                "invite_code": code,
                "module": module,
                "mode": "full",
            },
        )

    def test_page_has_section_but_no_bank_keys(self):
        self._create_code()
        self._start()
        page = self.client.get("/dictation")
        self.assertEqual(page.status_code, 200)
        html = page.get_data(as_text=True)
        self.assertIn("近期高频答案词", html)
        self.assertIn("选择", html)
        self.assertIn("填空", html)
        self.assertIn("同义词替换", html)
        self.assertIn("否定转换", html)
        self.assertIn("近义/意义替换", html)
        self.assertIn("暂不写入错题本", html)
        self.assertIn("Part 1", html)
        self.assertIn("练习错题", html)
        self.assertIn("按 Part 与分数档听写", html)
        self.assertIn("直接点选一个听写模块", html)
        self.assertNotIn("先选 Part", html)
        self.assertNotIn("再选训练档", html)
        for mode in (
            "p1-65", "p1-70", "p1-80",
            "p2-65", "p2-70", "p2-80",
            "p3-65", "p3-70", "p3-80",
            "p4-65", "p4-70", "p4-80",
        ):
            self.assertIn('value="' + mode + '"', html)
        self.assertEqual(html.count('name="dictationModule"'), 12)
        self.assertIn("已选：", html)
        self.assertIn("btn-shimmer", html)
        self.assertIn("module-cell-mark", html)
        for word in DISTINCTIVE_BANK:
            self.assertNotIn(word, html)
        for word in FORBIDDEN_PROPER:
            self.assertNotIn(word, html.lower())
        # Stems / spoken sentences from the HF bank must not be baked into the page.
        self.assertNotIn("give you your money back", html)
        self.assertNotIn("Please keep the receipt", html)

        bookmarked = self.client.get("/dictation?mode=hf-choice&hf_type=negation")
        self.assertEqual(bookmarked.status_code, 200)
        marked = bookmarked.get_data(as_text=True)
        self.assertIn('defaultMode: "hf-choice"', marked)
        self.assertIn('defaultHfType: "negation"', marked)

    def test_audio_and_start_require_login(self):
        start = self.client.post("/api/dictation/start", json={"mode": "hf-choice"})
        self.assertEqual(start.status_code, 403)
        check = self.client.post("/api/dictation/check", json={"id": "c001", "answer": "x"})
        self.assertEqual(check.status_code, 403)
        audio = self.client.get("/api/dictation/audio/c001")
        self.assertEqual(audio.status_code, 403)
        gap_audio = self.client.get("/api/dictation/audio/f001")
        self.assertEqual(gap_audio.status_code, 403)
        traversal = self.client.get("/api/dictation/audio/../listening_set_a/section1")
        self.assertIn(traversal.status_code, {403, 404})

    def test_start_and_check_choice_do_not_write_notebook(self):
        rec = self._create_code()
        self._start()
        res = self.client.post("/api/dictation/start", json={"mode": "hf-choice", "hf_type": "synonym"})
        self.assertEqual(res.status_code, 200)
        payload = res.get_json()
        self.assertTrue(payload["ok"])
        self.assertEqual(payload["mode"], "hf-choice")
        self.assertFalse(payload["writes_notebook"])
        dumped = json.dumps(payload, ensure_ascii=False)
        self.assertNotIn("spoken", dumped)
        self.assertNotIn('"correct"', dumped)
        self.assertNotIn("If the concert is cancelled", dumped)
        # Force a known item into the round so the assertion is stable.
        with self.client.session_transaction() as sess:
            sess["dictation_round"] = {"ids": ["c001"], "mode": "hf-choice"}
        ok = self.client.post(
            "/api/dictation/check",
            json={"id": "c001", "answer": "give you your money back"},
        )
        self.assertEqual(ok.status_code, 200)
        body = ok.get_json()
        self.assertTrue(body["correct"])
        self.assertEqual(body["type_label"], "同义词替换")
        self.assertEqual(body["mapping_stem"], "refund")
        self.assertEqual(body["mapping_spoken"], "give you your money back")
        self.assertIn("give you your money back", body["sentence"])
        self.assertFalse(body["writes_notebook"])
        # Notebook stays empty even after a wrong answer.
        bad = self.client.post(
            "/api/dictation/check",
            json={"id": "c001", "answer": "charge you an extra fee"},
        )
        self.assertEqual(bad.status_code, 200)
        self.assertFalse(bad.get_json()["correct"])
        view = dictation.notebook_view(rec["id"])
        self.assertEqual(view["open_count"], 0)
        self.assertEqual(view["total"], 0)

    def test_start_and_check_gap(self):
        rec = self._create_code()
        self._start()
        res = self.client.post("/api/dictation/start", json={"mode": "hf-gap"})
        self.assertEqual(res.status_code, 200)
        payload = res.get_json()
        self.assertTrue(payload["ok"])
        self.assertEqual(payload["kind"], "gap")
        self.assertEqual(len(payload["items"]), 10)
        dumped = json.dumps(payload, ensure_ascii=False)
        self.assertNotIn('"answer"', dumped)
        self.assertNotIn("spoken", dumped)
        with self.client.session_transaction() as sess:
            sess["dictation_round"] = {"ids": ["f016"], "mode": "hf-gap"}
        ok = self.client.post("/api/dictation/check", json={"id": "f016", "answer": "12th March"})
        self.assertEqual(ok.status_code, 200)
        body = ok.get_json()
        self.assertTrue(body["correct"])
        self.assertEqual(body["answer"], "12 March")
        self.assertIn("12 March", body["sentence"])
        self.assertFalse(body["writes_notebook"])
        view = dictation.notebook_view(rec["id"])
        self.assertEqual(view["total"], 0)

    def test_logged_in_audio_streams_hf_clip(self):
        self._create_code()
        self._start()
        path = dictation.audio_file_for(dictation.get_item("c001"))
        if path is None or not path.is_file():
            self.skipTest("hf audio not generated yet")
        res = self.client.get("/api/dictation/audio/c001")
        self.assertEqual(res.status_code, 200)
        self.assertIn("audio", res.mimetype)
        self.assertGreater(len(res.get_data()), 200)


if __name__ == "__main__":
    unittest.main()
