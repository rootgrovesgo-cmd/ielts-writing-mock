import unittest

import speaking_coach as c


class CoachTests(unittest.TestCase):
    def test_modes(self):
        text = "I am agree. I very like it because it is very good and I listen music."
        self.assertEqual(c.find_upgrades(text, "flow"), [])
        self.assertEqual(len(c.find_upgrades(text, "medium")), 2)
        self.assertGreaterEqual(len(c.find_upgrades(text, "strict")), 3)
        self.assertEqual(c.normalize_mode("纯聊"), "flow")
        self.assertEqual(c.normalize_mode(None), "medium")

    def test_nudge_is_short(self):
        scene = {"expressions": [{"en": "Could I get a flat white, please?"}], "flow": [{"part": 1}]}
        n = c.build_nudge(scene, 0)
        self.assertLessEqual(len(n["keywords"]), 2)
        self.assertTrue(n["opening"])

    def test_review_blocks(self):
        r = c.session_review(["I am agree.", "I am agree again."], "medium", None)
        self.assertTrue(r["upgrades"])
        self.assertIn("老毛病" and "2 次", r["habit"])
        self.assertIn("60 秒", r["warmup"])


if __name__ == "__main__":
    unittest.main()
