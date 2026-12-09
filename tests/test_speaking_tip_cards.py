import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import access as accessmod  # noqa: E402
import app as appmod  # noqa: E402


class TipCardAndFlowTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        appmod.DATA_DIR = base / "data"
        appmod.SUBMISSIONS_DIR = appmod.DATA_DIR / "submissions"
        appmod.INDEX_PATH = appmod.DATA_DIR / "index.json"
        accessmod.bind(appmod.DATA_DIR)
        appmod.ensure_storage()
        accessmod.create_code(code="CLASS01")
        appmod.app.config["TESTING"] = True
        appmod.app.config["SECRET_KEY"] = "test-secret-tip-cards"
        self.client = appmod.app.test_client()
        self.client.post("/api/session/start", json={
            "candidate_name": "Ada Student", "invite_code": "CLASS01", "module": "speaking", "mode": "full"})

    def tearDown(self):
        self.tmp.cleanup()

    def test_every_topic_has_15_ordered_bilingual_cards(self):
        bank = json.loads((ROOT / "prompts" / "speaking_sept2026.json").read_text(encoding="utf-8"))
        tips = json.loads((ROOT / "prompts" / "speaking_tip_cards.json").read_text(encoding="utf-8"))
        ids = {t["id"] for t in bank["part1"] + bank["part2"]}
        self.assertEqual(ids, set(tips["topics"]))
        for tid, topic in tips["topics"].items():
            cards = topic["cards"]
            self.assertGreaterEqual(len(cards), 15, tid)
            stages = [c["stage_no"] for c in cards]
            self.assertEqual(stages, sorted(stages), tid)
            self.assertEqual(set(stages), set(range(1, 7)), tid)
            phrases = [c["phrase"].lower() for c in cards]
            self.assertEqual(len(phrases), len(set(phrases)), tid)
            for c in cards:
                for key in ("phrase", "phrase_zh", "def_en", "expression", "expression_zh", "idiom", "idiom_zh", "explain_en", "explain_zh"):
                    self.assertTrue(str(c.get(key) or "").strip(), f"{tid}: {c['phrase']} missing {key}")
                self.assertFalse(c["expression"].startswith("You could say"), tid)

    def test_bank_api_includes_tip_cards(self):
        body = self.client.get("/api/speaking/bank").get_json()
        self.assertIn("tip_cards", body)
        self.assertGreaterEqual(len(body["tip_cards"]["topics"]), 100)

    def test_speaking_page_has_tip_deck_and_no_side_hint_card(self):
        html = self.client.get("/speaking").get_data(as_text=True)
        self.assertIn('id="tipDeck"', html)
        self.assertIn('id="tipChain"', html)
        self.assertNotIn('id="hintCard"', html)
        self.assertIn('id="btnScenarioNext"', html)

    def test_scenarios_have_guided_flows(self):
        data = json.loads((ROOT / "prompts" / "speaking_scenarios.json").read_text(encoding="utf-8"))
        for scene in data["scenes"]:
            flow = scene.get("flow") or []
            self.assertTrue(6 <= len(flow) <= 8, scene["id"])
            self.assertEqual({s["part"] for s in flow}, {1, 2, 3}, scene["id"])
            self.assertTrue(3 <= len(scene.get("topics") or []) <= 5, scene["id"])
            for s in flow:
                self.assertTrue(s["zh"] and s["reply"] and s.get("reply_zh"), scene["id"])

    def test_guided_flow_click_to_advance(self):
        start = self.client.post("/api/speaking/chat/start", json={"scene_id": "daily-cafe"}).get_json()
        self.assertTrue(start["ok"])
        flow = start["scene"]["flow"]
        self.assertEqual(start["history"][-1]["text"], flow[0]["line"])
        hist = start["history"]
        for i in range(len(flow)):
            ans = self.client.post("/api/speaking/chat", json={
                "scene_id": "daily-cafe", "message": "I usually get a flat white.", "history": hist, "step": i}).get_json()
            self.assertTrue(ans["answered"])
            self.assertEqual(ans["reply"], flow[i]["reply"])
            hist = ans["history"]
            nxt = self.client.post("/api/speaking/chat/next", json={
                "scene_id": "daily-cafe", "history": hist, "step": i}).get_json()
            hist = nxt["history"]
            if i < len(flow) - 1:
                self.assertFalse(nxt["done"])
                self.assertEqual(nxt["step"], i + 1)
                self.assertEqual(hist[-1]["text"], flow[i + 1]["line"])
            else:
                self.assertTrue(nxt["done"])


if __name__ == "__main__":
    unittest.main()
