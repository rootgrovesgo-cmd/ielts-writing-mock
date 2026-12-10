#!/usr/bin/env python3
"""Speaking practice bank, routes, and invite gating."""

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

BANK_PATH = ROOT / "prompts" / "speaking_sept2026.json"


class SpeakingBankTests(unittest.TestCase):
    def setUp(self):
        with BANK_PATH.open(encoding="utf-8") as fh:
            self.bank = json.load(fh)

    def test_bank_has_part1_part2_and_part3(self):
        part1 = self.bank.get("part1") or []
        part2 = self.bank.get("part2") or []
        self.assertGreaterEqual(len(part1), 15)
        self.assertGreaterEqual(len(part2), 15)
        self.assertTrue(any(t.get("category") == "core" for t in part1))
        core_ids = {t.get("id") for t in part1}
        self.assertIn("p1-work", core_ids)
        self.assertIn("p1-study", core_ids)
        self.assertIn("p1-hometown", core_ids)
        for topic in part1:
            self.assertTrue(topic.get("id"))
            self.assertTrue(topic.get("topic"))
            questions = topic.get("questions") or []
            self.assertGreaterEqual(len(questions), 3, topic.get("id"))
            self.assertTrue(all(isinstance(q, str) and q.strip() for q in questions))
        part3_sets = 0
        for card in part2:
            self.assertTrue(card.get("id"))
            self.assertTrue(str(card.get("title") or "").startswith("Describe"))
            bullets = card.get("bullets") or []
            self.assertGreaterEqual(len(bullets), 3, card.get("id"))
            self.assertLessEqual(len(bullets), 5, card.get("id"))
            part3 = card.get("part3") or []
            self.assertGreaterEqual(len(part3), 2, card.get("id"))
            part3_sets += 1
        self.assertEqual(part3_sets, len(part2))
        self.assertIn("2026", str(self.bank.get("season") or self.bank.get("season_label") or ""))

    def test_bank_does_not_include_sample_answers(self):
        raw = BANK_PATH.read_text(encoding="utf-8").lower()
        for needle in ("sample answer", "band 7", "band 8", "范文"):
            self.assertNotIn(needle, raw)


class SpeakingRouteTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        appmod.DATA_DIR = base / "data"
        appmod.SUBMISSIONS_DIR = appmod.DATA_DIR / "submissions"
        appmod.INDEX_PATH = appmod.DATA_DIR / "index.json"
        accessmod.bind(appmod.DATA_DIR)
        appmod.ensure_storage()
        appmod.app.config["TESTING"] = True
        appmod.app.config["SECRET_KEY"] = "test-secret-speaking"
        self.client = appmod.app.test_client()

    def tearDown(self):
        self.tmp.cleanup()

    def _start(self, name="Ada Student", code="CLASS01", module="speaking", mode="full"):
        return self.client.post(
            "/api/session/start",
            json={
                "candidate_name": name,
                "invite_code": code,
                "module": module,
                "mode": mode,
            },
        )

    def test_health_includes_speaking(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertTrue(body["ok"])
        self.assertIn("writing", body["modules"])
        self.assertIn("reading", body["modules"])
        self.assertIn("speaking", body["modules"])

    def test_hub_header_is_speaking_entrance_only(self):
        html = self.client.get("/").get_data(as_text=True)
        header = html.split("<main", 1)[0]
        self.assertIn('href="/speaking">口语题库</a>', header)
        self.assertNotIn('href="/admin">Root Login</a>', header)
        after = html.split("<main", 1)[1]
        self.assertNotIn('href="/admin">Root Login</a>', after)
        self.assertIn('footer-admin">root</a>', html)
        self.assertNotIn('footer-admin">Teacher</a>', html)
        self.assertIn("/writing", html)
        self.assertIn("/reading", html)

    def test_other_teacher_entries_unchanged(self):
        writing = self.client.get("/writing").get_data(as_text=True)
        self.assertIn('href="/admin">Root Login</a>', writing)
        self.assertIn("Teacher", writing)
        reading = self.client.get("/reading").get_data(as_text=True)
        self.assertIn('href="/admin">Root Login</a>', reading)
        login = self.client.get("/admin/login").get_data(as_text=True)
        self.assertIn("教师后台登录", login)
        self.assertIn('name="username"', login)
        self.assertNotIn("口语题库", login)

    def test_speaking_page_is_practice_checkin(self):
        res = self.client.get("/speaking")
        self.assertEqual(res.status_code, 200)
        html = res.get_data(as_text=True)
        self.assertIn("口语题库", html)
        self.assertIn("Invitation code", html)
        self.assertIn("Candidate name", html)
        self.assertIn("Part 1", html)
        self.assertIn("Part 2", html)
        self.assertIn("Part 3", html)
        self.assertIn("不是计分考试", html)
        self.assertIn("完整练习 · 随机抽取 Part 1–3", html)
        self.assertIn("自选 Part 2 话题", html)
        self.assertIn("单项练习 · Part 1", html)
        self.assertIn("单项练习 · Part 3", html)
        self.assertIn('value="part1"', html)
        self.assertIn('value="part3"', html)
        self.assertNotIn('href="/admin">Root Login</a>', html.split("<footer", 1)[0])
        self.assertIn('footer-admin">Teacher</a>', html)

    def test_speaking_start_records_single_part_modes(self):
        accessmod.create_code(code="CLASS01")
        for mode in ("part1", "part3", "topic", "full"):
            res = self._start(mode=mode)
            self.assertEqual(res.status_code, 200, mode)
            self.assertTrue(res.get_json()["ok"])
            events = accessmod.load_log().get("events") or []
            starts = [ev for ev in events if ev.get("action") == "start"]
            self.assertEqual(starts[-1]["mode"], mode)
            self.assertEqual(starts[-1]["module"], "speaking")

        unknown = self._start(mode="not-a-mode")
        self.assertEqual(unknown.status_code, 200)
        self.assertTrue(unknown.get_json()["ok"])
        events = accessmod.load_log().get("events") or []
        starts = [ev for ev in events if ev.get("action") == "start"]
        self.assertEqual(starts[-1]["mode"], "full")

        bad = self._start(code="NO-SUCH", mode="part1")
        self.assertEqual(bad.status_code, 403)
        self.assertEqual(bad.get_json()["error"], "邀请码无效或已失效")
        self.assertIn("part1", accessmod.SPEAKING_MODES)
        self.assertIn("part3", accessmod.SPEAKING_MODES)

    def test_single_part_client_flow_does_not_require_other_parts(self):
        js = (ROOT / "static" / "speaking.js").read_text(encoding="utf-8")
        self.assertIn('s.mode === "part1") return !!(s.part1 && s.part1.questions.length)', js)
        self.assertIn('s.mode === "part3") return !!(s.card && (s.part3 || []).length)', js)

        on_next = js.split("function onNext()")[1].split("function onSkipPart()")[0]
        part1_branch = on_next.split('session.phase === "part1"')[1].split("return;")[0]
        self.assertIn("finishPractice();", part1_branch)
        self.assertIn("goPart2();", part1_branch)
        self.assertLess(part1_branch.index("isPart1Only()"), part1_branch.index("finishPractice();"))
        self.assertLess(part1_branch.index("finishPractice();"), part1_branch.index("goPart2();"))

        on_skip = js.split("function onSkipPart()")[1].split("function fillPart2Select")[0]
        skip_part1 = on_skip.split('session.phase === "part1"')[1].split("else if")[0]
        self.assertIn("isPart1Only()", skip_part1)
        self.assertIn("finishPractice();", skip_part1)
        self.assertIn("goPart2();", skip_part1)
        self.assertLess(skip_part1.index("finishPractice();"), skip_part1.index("goPart2();"))

        begin = js.split("function beginSession()")[1].split("function resetToSetup()")[0]
        self.assertIn("isPart3Only()", begin)
        self.assertIn("renderPart3();", begin)
        self.assertIn("renderPart1();", begin)
        self.assertLess(begin.index("renderPart3();"), begin.index("renderPart1();"))
        # Part 3-only starts at discussion and must not enter Part 2 first.
        self.assertNotIn("renderPart2Prep()", begin)
        self.assertNotIn("beginPart2Speak(", begin)

    def test_bank_requires_invite_session(self):
        blocked = self.client.get("/api/speaking/bank")
        self.assertEqual(blocked.status_code, 403)
        self.assertFalse(blocked.get_json()["ok"])

        accessmod.create_code(code="CLASS01")
        started = self._start()
        self.assertEqual(started.status_code, 200)
        body = started.get_json()
        self.assertTrue(body["ok"])
        self.assertEqual(body["module"], "speaking")

        bank = self.client.get("/api/speaking/bank")
        self.assertEqual(bank.status_code, 200)
        data = bank.get_json()
        self.assertGreaterEqual(len(data.get("part1") or []), 15)
        self.assertGreaterEqual(len(data.get("part2") or []), 15)
        self.assertTrue(all(card.get("part3") for card in data["part2"]))
        users = accessmod.list_users()
        self.assertEqual(users[0]["speaking_started"], 1)

    def test_invalid_code_still_blocked(self):
        accessmod.create_code(code="CLASS01")
        bad = self._start(code="NO-SUCH")
        self.assertEqual(bad.status_code, 403)
        self.assertEqual(bad.get_json()["error"], "邀请码无效或已失效")
        self.assertEqual(self.client.get("/api/speaking/bank").status_code, 403)



class SpeakingHintAndScenarioTests(unittest.TestCase):
    def setUp(self):
        with BANK_PATH.open(encoding="utf-8") as fh:
            self.bank = json.load(fh)
        self.scenes_path = ROOT / "prompts" / "speaking_scenarios.json"
        with self.scenes_path.open(encoding="utf-8") as fh:
            self.scenes = json.load(fh)
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        appmod.DATA_DIR = base / "data"
        appmod.SUBMISSIONS_DIR = appmod.DATA_DIR / "submissions"
        appmod.INDEX_PATH = appmod.DATA_DIR / "index.json"
        accessmod.bind(appmod.DATA_DIR)
        appmod.ensure_storage()
        appmod.app.config["TESTING"] = True
        appmod.app.config["SECRET_KEY"] = "test-secret-speaking-chat"
        self.client = appmod.app.test_client()

    def tearDown(self):
        self.tmp.cleanup()

    def _start(self, mode="scenario"):
        accessmod.create_code(code="CLASS01")
        return self.client.post(
            "/api/session/start",
            json={
                "candidate_name": "Ada Student",
                "invite_code": "CLASS01",
                "module": "speaking",
                "mode": mode,
            },
        )

    def test_bank_topics_include_slang_and_expressions(self):
        for topic in self.bank["part1"]:
            slang = topic.get("slang") or []
            exprs = topic.get("expressions") or []
            self.assertGreaterEqual(len(slang), 2, topic.get("id"))
            self.assertGreaterEqual(len(exprs), 2, topic.get("id"))
            self.assertTrue(all(isinstance(x, str) and x.strip() for x in slang + exprs))
        for card in self.bank["part2"]:
            slang = card.get("slang") or []
            exprs = card.get("expressions") or []
            self.assertGreaterEqual(len(slang), 2, card.get("id"))
            self.assertGreaterEqual(len(exprs), 2, card.get("id"))

    def test_scenario_packs_cover_three_types(self):
        types = {t.get("id") for t in self.scenes.get("types") or []}
        self.assertEqual(types, {"daily", "research", "dialogue"})
        scenes = self.scenes.get("scenes") or []
        self.assertGreaterEqual(len(scenes), 9)
        by_type = {}
        def tip_en(item):
            if isinstance(item, dict):
                return str(item.get("en") or "").strip()
            return str(item or "").strip()

        for scene in scenes:
            by_type.setdefault(scene.get("type"), []).append(scene)
            self.assertTrue(scene.get("id"))
            self.assertTrue(scene.get("opener"))
            self.assertTrue(scene.get("partner_name"))
            self.assertGreaterEqual(len(scene.get("followups") or []), 2)
            slang = scene.get("slang") or []
            exprs = scene.get("expressions") or []
            self.assertGreaterEqual(len(slang), 2)
            self.assertGreaterEqual(len(exprs), 2)
            for tip in slang + exprs:
                self.assertTrue(tip_en(tip))
                if isinstance(tip, dict):
                    self.assertTrue(str(tip.get("zh") or "").strip(), scene.get("id"))
        for key in ("daily", "research", "dialogue"):
            self.assertGreaterEqual(len(by_type.get(key) or []), 3, key)
        daily = by_type["daily"]
        daily_objs = [tip_en(o) for s in daily for o in (s.get("objects") or [])]
        self.assertTrue("mug" in daily_objs or "charger" in daily_objs)

    def test_scenarios_and_chat_require_session(self):
        self.assertEqual(self.client.get("/api/speaking/scenarios").status_code, 403)
        self.assertEqual(self.client.post("/api/speaking/chat/start", json={"scene_id": "daily-cafe"}).status_code, 403)
        started = self._start()
        self.assertEqual(started.status_code, 200)
        scenes = self.client.get("/api/speaking/scenarios")
        self.assertEqual(scenes.status_code, 200)
        body = scenes.get_json()
        self.assertTrue(body["ok"])
        self.assertGreaterEqual(len(body.get("scenes") or []), 9)
        start = self.client.post("/api/speaking/chat/start", json={"scene_id": "daily-cafe"})
        self.assertEqual(start.status_code, 200)
        data = start.get_json()
        self.assertTrue(data["ok"])
        self.assertEqual((data.get("scene") or {}).get("partner_role"), "barista")
        self.assertTrue(data.get("reply"))
        history = data.get("history") or []
        chat = self.client.post(
            "/api/speaking/chat",
            json={
                "scene_id": "daily-cafe",
                "message": "Could I get a large oat latte in a mug, please?",
                "history": history,
            },
        )
        self.assertEqual(chat.status_code, 200)
        reply = chat.get_json()
        self.assertTrue(reply["ok"])
        self.assertIn("mug", (reply.get("reply") or "").lower() + " " + " ".join(t.get("text","").lower() for t in reply.get("history") or []))
        self.assertGreaterEqual(len(reply.get("history") or []), 3)
        # partner should echo or follow up on student wording
        joined = " ".join(t.get("text", "") for t in reply.get("history") or [] if t.get("role") == "partner")
        self.assertTrue(joined.strip())

    def test_chat_rejects_empty_and_unknown_scene(self):
        self._start()
        empty = self.client.post("/api/speaking/chat", json={"scene_id": "daily-cafe", "message": "  ", "history": []})
        self.assertEqual(empty.status_code, 400)
        missing = self.client.post("/api/speaking/chat/start", json={"scene_id": "no-such-scene"})
        self.assertEqual(missing.status_code, 404)

    def test_speaking_page_includes_scenario_entry_and_hints_ui(self):
        html = self.client.get("/speaking").get_data(as_text=True)
        self.assertIn("口语情景对话", html)
        self.assertIn("日常生活情景", html)
        self.assertIn("科研情景", html)
        self.assertIn("对谈情景", html)
        self.assertIn("hintPanel", html)
        self.assertIn("chatLog", html)
        self.assertIn("btnHoldTalk", html)
        self.assertIn("hintSheet", html)
        self.assertIn("speaking-dock", html)
        self.assertIn("fathom-veil", html)
        self.assertNotIn("speaking-rail", html)
        self.assertNotIn("speaking-moon", html)
        self.assertNotIn("nebula", html.lower())
        self.assertIn("dinggaoStage", html)
        self.assertIn("dinggao-stage.js", html)
        self.assertIn("earth-globe.webp", html)
        self.assertIn("has-earth-backdrop", html)
        self.assertIn("liquid-glass", html)
        self.assertIn("data-earth", html)
        self.assertNotIn("jupiter", html.lower())
        self.assertNotIn("nebula-orion", html.lower())
        self.assertNotIn("mars-globe", html.lower())
        self.assertNotIn("moon-farside", html.lower())


if __name__ == "__main__":
    unittest.main()
