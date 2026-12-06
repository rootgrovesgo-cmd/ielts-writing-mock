#!/usr/bin/env python3
"""Tests for listening dictation practice and the per-student mistake notebook."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import access as accessmod  # noqa: E402
import app as appmod  # noqa: E402
import dictation  # noqa: E402
import listening_scoring as ls  # noqa: E402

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
    "the third of January",
    "Whitlock Farm",
    "Stonecross Library",
)


class BankTests(unittest.TestCase):
    def setUp(self):
        self.bank = dictation.load_bank()
        self.items = dictation.all_items(self.bank)

    def test_bank_size_and_required_fields(self):
        self.assertGreaterEqual(len(self.items), 180)
        self.assertLessEqual(len(self.items), 1200)
        ids = [item["id"] for item in self.items]
        self.assertEqual(len(ids), len(set(ids)))
        categories = {item["category"] for item in self.items}
        for required in ("date", "time", "number", "price", "name", "place", "noun", "phrase"):
            self.assertIn(required, categories)
        bands = set(dictation.BANDS)
        parts = set(dictation.PARTS)
        for item in self.items:
            self.assertTrue(item.get("id"))
            self.assertTrue(item.get("answer"))
            self.assertTrue(item.get("spoken"))
            self.assertTrue(item.get("category"))
            self.assertTrue(item.get("audio"))
            self.assertTrue(dictation.valid_item_id(item["id"]))
            self.assertIn(int(item.get("part") or 0), parts)
            self.assertIn(item.get("band"), bands)

    def test_twelve_modules_each_have_at_least_fifteen_items(self):
        for part in dictation.PARTS:
            for band in dictation.BANDS:
                mode = dictation.mode_id_for(part, band)
                pool = dictation.items_for_mode(mode, self.bank)
                self.assertGreaterEqual(len(pool), 15, f"{mode} has {len(pool)}")
                self.assertTrue(all(int(item["part"]) == part and item["band"] == band for item in pool))

    def test_modes_public_lists_modules_without_answers(self):
        public = dictation.modes_public()
        ids = [row["id"] for row in public]
        expected = [dictation.mode_id_for(part, band) for part in dictation.PARTS for band in dictation.BANDS]
        expected.append("mistakes")
        self.assertEqual(ids, expected)
        self.assertEqual(len(public), 13)
        dumped = json.dumps(public, ensure_ascii=False)
        self.assertNotIn("spoken", dumped)
        self.assertNotIn('"answer"', dumped)
        self.assertNotIn("alternatives", dumped)
        for word in DISTINCTIVE_BANK:
            self.assertNotIn(word, dumped)
        for word in FORBIDDEN_PROPER:
            self.assertNotIn(word, dumped.lower())

    def test_every_audio_file_exists_and_is_mpeg(self):
        audio_ids = set()
        for item in self.items:
            path = dictation.audio_file_for(item)
            self.assertIsNotNone(path, item["id"])
            self.assertTrue(path.is_file(), item["id"])
            self.assertGreater(path.stat().st_size, 200, item["id"])
            header = path.read_bytes()[:10]
            self.assertTrue(
                header.startswith(b"ID3") or (len(header) >= 2 and header[0] == 0xFF and header[1] & 0xE0 == 0xE0),
                f"{item['id']} is not MPEG audio",
            )
            audio_ids.add(path.name)
        files = {path.name for path in dictation.AUDIO_DIR.glob("*.mp3")}
        missing = {item["audio"] for item in self.items} - files
        self.assertFalse(missing, f"bank ids missing mp3: {missing}")

    def test_public_bank_excludes_set_specific_answers(self):
        blob = json.dumps(self.bank, ensure_ascii=False).lower()
        for word in FORBIDDEN_PROPER:
            self.assertNotIn(word, blob, word)
        # The public bank must not be a dump of any official listening key table.
        for set_id in ("set-a", "set-b", "set-c", "set-d"):
            keys = ls.load_keys_for_set(set_id)
            official = ls.official_answers(keys)
            types = ls.question_types(keys)
            unique = []
            for q, ans in official.items():
                if types.get(q) in dictation.CHOICE_TYPES:
                    continue
                text = str(ans).strip()
                if text.lower() in {
                    "gallery",
                    "insurance",
                    "pharmacy",
                    "notebook",
                    "bottles",
                    "boots",
                    "radio",
                    "summer",
                    "colour",
                    "east",
                    "glass",
                }:
                    continue
                # Proper / invented keys should not appear as bank answers.
                if text[:1].isupper() or text.lower() in {
                    "pellam",
                    "willow",
                    "maple",
                    "secateurs",
                    "bitumen",
                    "seagrass",
                }:
                    unique.append(text.lower())
            answers = {item["answer"].lower() for item in self.items}
            overlap = answers.intersection(unique)
            self.assertFalse(overlap, f"{set_id} unique answers leaked into bank: {overlap}")

    def test_marking_accepts_case_hyphen_and_listed_alternatives(self):
        item = next(x for x in self.items if x["answer"] == "part-time")
        self.assertTrue(dictation.mark_attempt("Part Time", item))
        self.assertTrue(dictation.mark_attempt("PART-TIME", item))
        date = next(x for x in self.items if x["answer"] == "12 March")
        self.assertTrue(dictation.mark_attempt("12th March", date))
        self.assertTrue(dictation.mark_attempt("March 12", date))
        price = next(x for x in self.items if x["answer"] == "£12.50")
        self.assertTrue(dictation.mark_attempt("12.50", price))
        self.assertTrue(dictation.mark_attempt("12.50 pounds", price))
        self.assertFalse(dictation.mark_attempt("13.50", price))
        self.assertFalse(dictation.mark_attempt("", date))


class DictationRouteTests(unittest.TestCase):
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
        appmod.app.config["SECRET_KEY"] = "test-secret-dictation"
        self.client = appmod.app.test_client()

    def tearDown(self):
        self.tmp.cleanup()

    def _create_code(self, code="DICTCODE1"):
        return accessmod.create_code(code=code)

    def _start(self, name="Dictation Student", code="DICTCODE1", module="listening"):
        return self.client.post(
            "/api/session/start",
            json={
                "candidate_name": name,
                "invite_code": code,
                "module": module,
                "mode": "full",
            },
        )

    def _login_records(self, name="Dictation Student", code="DICTCODE1"):
        return self.client.post(
            "/me/login",
            data={"candidate_name": name, "invite_code": code},
            follow_redirects=False,
        )

    def test_hub_and_records_have_dictation_entry(self):
        home = self.client.get("/")
        self.assertEqual(home.status_code, 200)
        html = home.get_data(as_text=True)
        self.assertIn("/dictation", html)
        self.assertIn("听写训练", html)
        self.assertIn("进入听写", html)
        self.assertIn("href=\"/listening\"", html)

        self._create_code()
        self._login_records()
        records = self.client.get("/me")
        self.assertEqual(records.status_code, 200)
        body = records.get_data(as_text=True)
        self.assertIn("听写训练", body)
        self.assertIn("错题本", body)
        self.assertIn("/dictation?mode=mistakes", body)

    def test_practice_and_audio_require_login(self):
        page = self.client.get("/dictation", follow_redirects=False)
        self.assertEqual(page.status_code, 302)
        self.assertIn("/me", page.headers.get("Location", ""))

        start = self.client.post("/api/dictation/start", json={"mode": "p1-65"})
        self.assertEqual(start.status_code, 403)

        check = self.client.post("/api/dictation/check", json={"id": "d001", "answer": "x"})
        self.assertEqual(check.status_code, 403)

        audio = self.client.get("/api/dictation/audio/d001")
        self.assertEqual(audio.status_code, 403)

        # Path traversal must not serve other audio.
        traversal = self.client.get("/api/dictation/audio/../listening_set_a/section1")
        self.assertIn(traversal.status_code, {403, 404})

    def test_start_does_not_leak_answers_and_page_has_no_bank_keys(self):
        self._create_code()
        self._start()
        page = self.client.get("/dictation")
        self.assertEqual(page.status_code, 200)
        html = page.get_data(as_text=True)
        self.assertIn("听写训练", html)
        self.assertIn("DICTATION_CONFIG", html)
        self.assertNotIn("spoken", html.lower().split("dictation.js")[0] if False else html)
        # Config on the page must not embed the bank.
        for word in DISTINCTIVE_BANK:
            self.assertNotIn(word, html)
        for word in FORBIDDEN_PROPER:
            self.assertNotIn(word, html.lower())

        res = self.client.post("/api/dictation/start", json={"mode": "p1-80"})
        self.assertEqual(res.status_code, 200)
        payload = res.get_json()
        self.assertTrue(payload["ok"])
        self.assertTrue(payload["items"])
        self.assertLessEqual(len(payload["items"]), 10)
        dumped = json.dumps(payload, ensure_ascii=False)
        self.assertNotIn("spoken", dumped)
        self.assertNotIn('"answer"', dumped)
        self.assertNotIn("alternatives", dumped)
        for word in DISTINCTIVE_BANK:
            self.assertNotIn(word, dumped)
        for item in payload["items"]:
            self.assertIn("id", item)
            self.assertTrue(item["audio"].startswith("/api/dictation/audio/"))
            self.assertEqual(set(item), {"id", "audio"})

    def test_legacy_category_modes_fallback_without_leaking(self):
        self._create_code()
        self._start()
        # Old bookmarks / leftover clients sending mixed, numbers, names, nouns
        # must not crash; they fall back to Part 1 · 6.5.
        for legacy in ("mixed", "numbers", "names", "nouns", "not-a-mode", ""):
            res = self.client.post("/api/dictation/start", json={"mode": legacy})
            self.assertEqual(res.status_code, 200, legacy)
            payload = res.get_json()
            self.assertTrue(payload["ok"], legacy)
            self.assertEqual(payload["mode"], dictation.DEFAULT_MODE, legacy)
            self.assertEqual(payload["mode_label"], "Part 1 · 6.5", legacy)
            self.assertTrue(payload["items"], legacy)
            self.assertLessEqual(len(payload["items"]), 10)
            dumped = json.dumps(payload, ensure_ascii=False)
            self.assertNotIn("spoken", dumped)
            self.assertNotIn('"answer"', dumped)
            self.assertNotIn("alternatives", dumped)
            for word in DISTINCTIVE_BANK:
                self.assertNotIn(word, dumped)
            for item in payload["items"]:
                self.assertEqual(set(item), {"id", "audio"})
        page = self.client.get("/dictation?mode=names")
        self.assertEqual(page.status_code, 200)
        html = page.get_data(as_text=True)
        self.assertIn("defaultMode: \"p1-65\"", html)
        self.assertNotIn("defaultMode: \"names\"", html)
        for word in DISTINCTIVE_BANK:
            self.assertNotIn(word, html)

    def test_check_marks_variants_and_records_mistakes(self):
        rec = self._create_code()
        self._start()
        # Pick a known hyphenated item via a names/nouns start until we see it, or
        # plant a one-item round in the session after a regular start.
        start = self.client.post("/api/dictation/start", json={"mode": "nouns"})
        self.assertEqual(start.status_code, 200)
        item_id = next(x["id"] for x in dictation.all_items() if x["answer"] == "part-time")
        with self.client.session_transaction() as sess:
            sess["dictation_round"] = {"ids": [item_id], "mode": "nouns"}

        ok = self.client.post("/api/dictation/check", json={"id": item_id, "answer": "Part Time"})
        self.assertEqual(ok.status_code, 200)
        body = ok.get_json()
        self.assertTrue(body["correct"])
        self.assertEqual(body["answer"], "part-time")
        # A first-time correct answer is not written to the notebook.
        view = dictation.notebook_view(rec["id"])
        self.assertEqual(view["open_count"], 0)

        bad = self.client.post("/api/dictation/check", json={"id": item_id, "answer": "full time"})
        self.assertEqual(bad.status_code, 200)
        self.assertFalse(bad.get_json()["correct"])
        self.assertEqual(bad.get_json()["answer"], "part-time")
        self.assertEqual(bad.get_json()["your_answer"], "full time")

        view = dictation.notebook_view(rec["id"])
        self.assertEqual(view["open_count"], 1)
        row = view["entries"][0]
        self.assertEqual(row["answer"], "part-time")
        self.assertEqual(row["last_wrong"], "full time")
        self.assertEqual(row["wrong_count"], 1)
        self.assertIn("听写训练", row["source_label"])
        self.assertFalse(row["mastered"])

        # Checking an item not in the current round is refused and does not dump the bank.
        other = next(x["id"] for x in dictation.all_items() if x["id"] != item_id)
        refused = self.client.post("/api/dictation/check", json={"id": other, "answer": "x"})
        self.assertEqual(refused.status_code, 400)
        self.assertNotIn("Harriet Bloom", json.dumps(refused.get_json()))

    def test_mastery_after_two_correct_answers(self):
        rec = self._create_code()
        self._start()
        item = next(x for x in dictation.all_items() if x["answer"] == "Hartwell")
        with self.client.session_transaction() as sess:
            sess["dictation_round"] = {"ids": [item["id"]], "mode": "names"}
        self.client.post("/api/dictation/check", json={"id": item["id"], "answer": "Hartwel"})
        self.client.post("/api/dictation/check", json={"id": item["id"], "answer": "hartwell"})
        view = dictation.notebook_view(rec["id"])
        self.assertEqual(view["entries"][0]["mastered"], False)
        self.assertEqual(view["open_count"], 1)
        self.client.post("/api/dictation/check", json={"id": item["id"], "answer": "Hartwell"})
        view = dictation.notebook_view(rec["id"], show="all")
        self.assertEqual(view["mastered_count"], 1)
        self.assertEqual(view["open_count"], 0)
        self.assertTrue(view["entries"][0]["mastered"])
        # Mastered items leave the default practice queue.
        practice = dictation.practice_items_for_student(rec["id"])
        self.assertEqual(practice, [])

    def test_notebook_isolated_by_invite_code(self):
        rec_a = self._create_code(code="DICTAAAA")
        rec_b = self._create_code(code="DICTBBBB")
        self._start(name="Student A", code="DICTAAAA")
        item = next(x for x in dictation.all_items() if x["answer"] == "Rivermead")
        with self.client.session_transaction() as sess:
            sess["dictation_round"] = {"ids": [item["id"]], "mode": "names"}
        self.client.post("/api/dictation/check", json={"id": item["id"], "answer": "Rivermeade"})

        other = appmod.app.test_client()
        other.post(
            "/api/session/start",
            json={
                "candidate_name": "Student B",
                "invite_code": "DICTBBBB",
                "module": "listening",
                "mode": "full",
            },
        )
        home_b = other.get("/me")
        self.assertEqual(home_b.status_code, 200)
        html_b = home_b.get_data(as_text=True)
        self.assertNotIn("Rivermead", html_b)
        self.assertEqual(dictation.notebook_view(rec_b["id"])["open_count"], 0)

        home_a = self.client.get("/me")
        self.assertIn("Rivermead", home_a.get_data(as_text=True))
        self.assertIn("Rivermeade", home_a.get_data(as_text=True))
        self.assertIn("听写训练", home_a.get_data(as_text=True))

        # Student B must not be able to start a mistakes round of A's words.
        start_b = other.post("/api/dictation/start", json={"mode": "mistakes"})
        self.assertEqual(start_b.status_code, 200)
        self.assertTrue(start_b.get_json()["empty"])
        self.assertEqual(start_b.get_json()["items"], [])

    def test_logged_in_audio_serves_or_404s_safely(self):
        self._create_code()
        self._start()
        missing = self.client.get("/api/dictation/audio/d999")
        self.assertEqual(missing.status_code, 404)
        item = dictation.all_items()[0]
        res = self.client.get(f"/api/dictation/audio/{item['id']}")
        self.assertIn(res.status_code, {200, 404})
        if res.status_code == 200:
            self.assertIn("audio/mpeg", res.headers.get("Content-Type", ""))
            self.assertGreater(len(res.data), 200)

    def test_listening_fill_mistakes_enter_notebook_but_choices_do_not(self):
        rec = self._create_code()
        self._start()
        official = ls.official_answers()
        types = ls.question_types()
        answers = {str(q): a for q, a in official.items()}
        # Fill / notes mistakes: typo and a blank.
        answers["5"] = "pelam"
        answers["1"] = ""
        # Choice mistakes must not enter the notebook.
        choice_qs = [q for q, t in types.items() if t in dictation.CHOICE_TYPES]
        self.assertTrue(choice_qs)
        for q in choice_qs:
            answers[str(q)] = "Z"
        res = self.client.post(
            "/api/listening/submit",
            json={
                "candidate_name": "Dictation Student",
                "prompt_set_id": "set-a",
                "mode": "full",
                "answers": answers,
                "duration_seconds": 1800,
                "time_used_seconds": 1600,
            },
        )
        self.assertEqual(res.status_code, 200)
        view = dictation.notebook_view(rec["id"])
        answers_in_book = {row["answer"] for row in view["entries"]}
        self.assertIn("Pellam", answers_in_book)
        self.assertIn("poetry", answers_in_book)
        pellam = next(row for row in view["entries"] if row["answer"] == "Pellam")
        self.assertEqual(pellam["last_wrong"], "pelam")
        self.assertIn("听力模考 Set A Q5", pellam["source_label"])
        poetry = next(row for row in view["entries"] if row["answer"] == "poetry")
        self.assertEqual(poetry["last_wrong"], "未作答")
        # No letter-only choice keys.
        for row in view["entries"]:
            self.assertFalse(
                row["answer"].strip() in set("ABCDEFGHI") or "," in row["answer"],
                row,
            )
        home = self.client.get("/me")
        html = home.get_data(as_text=True)
        self.assertIn("Pellam", html)
        self.assertIn("pelam", html)
        self.assertIn("未作答", html)
        self.assertIn("听力模考 Set A Q5", html)

    def test_historical_listening_paper_is_backfilled_once(self):
        rec = self._create_code(code="HISTCODE")
        # Log in via /me (does not itself create a listening paper).
        ident = {
            "candidate_name": "History Student",
            "invite_code_id": rec["id"],
            "user_id": "user-hist",
        }
        keys = ls.load_keys_for_set("set-a")
        official = ls.official_answers(keys)
        types = ls.question_types(keys)
        answers = {str(q): a for q, a in official.items()}
        answers["5"] = "pelam"
        answers["11"] = "Z"  # mcq
        result = ls.score_paper(answers, mode="full", keys=keys)
        sid = str(uuid.uuid4())
        record = {
            "id": sid,
            "timestamp": "2026-11-01T10:15:00+08:00",
            "candidate_name": ident["candidate_name"],
            "module": "listening",
            "mode": "full",
            "prompt_set_id": "set-a",
            "answers": answers,
            "marking": result["marking"],
            "score": result["score"],
            "total": result["total"],
            "band_estimate": result["band_estimate"],
            "time_used_seconds": 1500,
            "user_id": ident["user_id"],
            "invite_code_id": rec["id"],
        }
        appmod.save_submission(record)
        index = appmod.load_index()
        index.setdefault("submissions", []).insert(
            0,
            {
                "id": sid,
                "timestamp": record["timestamp"],
                "candidate_name": ident["candidate_name"],
                "module": "listening",
                "mode": "full",
                "prompt_set_id": "set-a",
                "score": record["score"],
                "total": record["total"],
                "user_id": ident["user_id"],
                "invite_code_id": rec["id"],
            },
        )
        appmod.save_index(index)
        # Notebook still empty before /me is opened.
        self.assertEqual(dictation.notebook_view(rec["id"])["open_count"], 0)

        self._login_records(name="History Student", code="HISTCODE")
        home = self.client.get("/me")
        self.assertEqual(home.status_code, 200)
        html = home.get_data(as_text=True)
        self.assertIn("Pellam", html)
        self.assertIn("pelam", html)
        self.assertIn("2026-11-01 10:15 · Asia/Shanghai", html)
        answers_in_book = {row["answer"] for row in dictation.notebook_view(rec["id"])["entries"]}
        self.assertIn("Pellam", answers_in_book)
        self.assertNotIn("Z", answers_in_book)
        # Choice Q11 official letter must not appear as a notebook headword.
        q11 = official[11]
        if q11 in set("ABCDEFGHI"):
            self.assertNotIn(q11, answers_in_book)

        # Opening /me again must not increment the same paper twice.
        first_count = dictation.notebook_view(rec["id"])["entries"][0]["wrong_count"]
        self.client.get("/me")
        second_count = dictation.notebook_view(rec["id"])["entries"][0]["wrong_count"]
        self.assertEqual(first_count, second_count)
        # Confirm Q11 was a choice question so the test is meaningful.
        self.assertIn(types[11], dictation.CHOICE_TYPES)


class AnswerZhTests(unittest.TestCase):
    def test_check_item_returns_chinese_and_start_hides_it(self):
        item = dictation.get_item("d001")
        self.assertIsNotNone(item)
        wrong = dictation.check_item(item, "4 January")
        self.assertFalse(wrong["correct"])
        self.assertEqual(wrong["answer"], "3 January")
        self.assertEqual(wrong["answer_zh"], "1月3日")
        right = dictation.check_item(item, "3 January")
        self.assertTrue(right["correct"])
        self.assertEqual(right["answer_zh"], "1月3日")

        public = dictation.public_round_items([item], limit=1)
        self.assertEqual(len(public), 1)
        dumped = json.dumps(public, ensure_ascii=False)
        self.assertNotIn("answer_zh", dumped)
        self.assertNotIn('"answer"', dumped)
        self.assertNotIn("1月3日", dumped)
        self.assertNotIn("3 January", dumped)
        self.assertNotIn("中文意思", dumped)
        self.assertEqual(set(public[0]), {"id", "audio"})

        started = dictation.pick_round("p1-65")
        started_dump = json.dumps(started, ensure_ascii=False)
        self.assertNotIn("answer_zh", started_dump)
        self.assertNotIn('"answer"', started_dump)
        self.assertNotIn("中文意思", started_dump)
        for row in started["items"]:
            self.assertEqual(set(row), {"id", "audio"})

    def test_every_current_bank_item_has_chinese_meaning(self):
        zh = dictation.load_answer_zh()
        missing = []
        for item in dictation.all_items() + dictation.all_hf_items():
            if not str(zh.get(item["id"]) or "").strip():
                missing.append(item["id"])
        self.assertFalse(missing, f"missing answer_zh: {missing}")

    def test_collocations_revealed_after_check_only(self):
        item = dictation.get_item("d217")
        self.assertIsNotNone(item)
        self.assertIn("on Monday", item.get("collocations") or [])
        graded = dictation.check_item(item, "Monday")
        self.assertTrue(graded["correct"])
        self.assertIn("on Monday", graded.get("collocations") or [])

        public = dictation.public_round_items([item], limit=1)
        dumped = json.dumps(public, ensure_ascii=False)
        self.assertNotIn("collocations", dumped)
        self.assertNotIn("常见考法", dumped)
        self.assertNotIn("on Monday", dumped)
        self.assertEqual(set(public[0]), {"id", "audio"})

        monday = next(
            word
            for group in dictation.bank_overview()["modules"]
            for word in group["words"]
            if word["en"] == "Monday"
        )
        self.assertIn("星期一", monday["zh"])
        self.assertIn("on Monday", monday["col"])


class LibraryRailTests(unittest.TestCase):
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
        appmod.app.config["SECRET_KEY"] = "test-secret-library"
        self.client = appmod.app.test_client()

    def tearDown(self):
        self.tmp.cleanup()

    def _login(self, name="Library Student", code="LIBCODE1"):
        accessmod.create_code(code=code)
        return self.client.post(
            "/api/session/start",
            json={
                "candidate_name": name,
                "invite_code": code,
                "module": "listening",
                "mode": "full",
            },
        )

    def test_setup_page_has_library_rail_not_nebula(self):
        self._login()
        page = self.client.get("/dictation")
        self.assertEqual(page.status_code, 200)
        html = page.get_data(as_text=True)
        setup, _, rest = html.partition('id="practicePanel"')
        self.assertIn("library-rail", setup)
        self.assertIn("library-rail-link", setup)
        self.assertIn("library-rail-title", setup)
        self.assertIn("/dictation/library#notebook", setup)
        self.assertIn("/dictation/library#bank", setup)
        self.assertNotIn("library-planets", setup)
        self.assertNotIn("library-planet", setup)
        self.assertNotIn("is-jupiter", setup)
        self.assertNotIn("is-mars", setup)
        self.assertNotIn("转动错题本星轨", setup)
        self.assertNotIn("library-orbit-field", setup)
        self.assertIn("错题本", setup)
        self.assertIn("词库", setup)
        self.assertNotIn("错题本 · 词库总览", setup)
        self.assertNotIn("查看错题本", setup)
        self.assertIn("开始本轮", setup)
        self.assertIn("查看错题本", rest)
        self.assertIn("dictation.css?v=", html)
        self.assertIn("dictation.js?v=", html)
        css = Path(__file__).resolve().parents[1] / "static" / "dictation.css"
        js = Path(__file__).resolve().parents[1] / "static" / "dictation.js"
        css_text = css.read_text(encoding="utf-8")
        js_text = js.read_text(encoding="utf-8")
        self.assertIn("library-rail", css_text)
        self.assertNotIn("nebula-carina.webp", css_text)
        self.assertNotIn("nebula-orion.webp", css_text)
        self.assertNotIn("library-planet", css_text)
        self.assertNotIn("library-orbit-field", css_text)
        self.assertNotIn("is-spinning", js_text)
        self.assertIn("moon-farside-lro", html)
        self.assertIn("position: fixed !important", html)
        self.assertIn(".dictation-ambient", html)
        for word in DISTINCTIVE_BANK:
            self.assertNotIn(word, html)

    def test_library_requires_login_and_lists_bank_words(self):
        guest = self.client.get("/dictation/library", follow_redirects=False)
        self.assertEqual(guest.status_code, 302)
        self.assertIn("/me", guest.headers.get("Location", ""))

        rec = accessmod.create_code(code="LIBCODE1")
        self.client.post(
            "/api/session/start",
            json={
                "candidate_name": "Library Student",
                "invite_code": "LIBCODE1",
                "module": "listening",
                "mode": "full",
            },
        )
        start = self.client.post("/api/dictation/start", json={"mode": "p1-65"})
        self.assertTrue(start.get_json()["ok"])
        item_id = start.get_json()["items"][0]["id"]
        self.client.post("/api/dictation/check", json={"id": item_id, "answer": "zzz"})
        view = dictation.notebook_view(rec["id"])
        self.assertGreaterEqual(view["open_count"], 1)
        missed = view["entries"][0]["answer"]

        page = self.client.get("/dictation/library")
        self.assertEqual(page.status_code, 200)
        html = page.get_data(as_text=True)
        self.assertIn("错题本和词库总览", html)
        self.assertIn("词库总览", html)
        self.assertIn("按 Part 与分数档听写", html)
        self.assertIn("近期高频答案词 · 选择", html)
        self.assertIn("近期高频答案词 · 填空", html)
        self.assertIn("Harriet Bloom", html)
        self.assertIn("Part 1 · 6.5", html)
        self.assertIn(missed, html)
        self.assertIn("/dictation?mode=mistakes", html)
        # Practice start must still hide answers.
        payload = self.client.post("/api/dictation/start", json={"mode": "p1-80"}).get_json()
        dumped = json.dumps(payload, ensure_ascii=False)
        self.assertNotIn('"answer"', dumped)
        for word in DISTINCTIVE_BANK:
            self.assertNotIn(word, dumped)

    def test_bank_overview_lists_unique_headwords(self):
        overview = dictation.bank_overview()
        self.assertEqual(len(overview["modules"]), 12)
        self.assertGreaterEqual(overview["module_count"], 180)
        self.assertGreaterEqual(overview["hf_choice_count"], 40)
        self.assertGreaterEqual(overview["hf_gap_count"], 40)
        module_words = [word["en"] for group in overview["modules"] for word in group["words"]]
        self.assertIn("Harriet Bloom", module_words)
        self.assertEqual(len(module_words), len({w.casefold() for w in module_words}))
        self.assertTrue(all("en" in word for word in overview["hf_choice"]))
        self.assertNotIn("the third of January", module_words)



if __name__ == "__main__":
    unittest.main()
