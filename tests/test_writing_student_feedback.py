#!/usr/bin/env python3
"""Students can see official teacher writing scores and comments on their records."""

from __future__ import annotations

import json
import os
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TESTS = Path(__file__).resolve().parent
for path in (ROOT, TESTS):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

import app as appmod  # noqa: E402
import student_portal as sp  # noqa: E402

from test_student_portal import (  # noqa: E402
    TEST_ADMIN_PASS,
    TEST_ADMIN_USER,
    StudentPortalTestCase,
)


AUTO_LEAKS = (
    "official_score",
    "band_estimate",
    "task1_band",
    "task2_band",
    "teacher_task1_ta",
    "teacher_task2_tr",
    "teacher_comment",
)


class WritingStudentFeedbackHelperTests(unittest.TestCase):
    def test_overall_only_has_no_empty_criterion_tables(self):
        feedback = sp.student_writing_feedback(
            {
                "module": "writing",
                "mode": "full",
                "teacher_band": 6.5,
            }
        )
        self.assertTrue(feedback["scored"])
        self.assertEqual(feedback["overall_label"], "6.5")
        self.assertFalse(feedback["has_comment"])
        self.assertEqual(feedback["comment"], "")
        self.assertIsNone(feedback["task1"])
        self.assertIsNone(feedback["task2"])

    def test_unscored_record_is_pending(self):
        feedback = sp.student_writing_feedback(
            {"module": "writing", "mode": "full", "task1_text": "An essay."}
        )
        self.assertFalse(feedback["scored"])
        self.assertIsNone(feedback["overall_label"])
        self.assertFalse(feedback["has_comment"])
        self.assertIsNone(feedback["task1"])
        self.assertIsNone(feedback["task2"])

    def test_criteria_and_comment_are_exposed_but_auto_scores_are_not(self):
        feedback = sp.student_writing_feedback(
            {
                "module": "writing",
                "mode": "full",
                "teacher_band": 7.0,
                "teacher_task1_band": 6.5,
                "teacher_task2_band": 7.0,
                "teacher_task1_ta": 6.0,
                "teacher_task1_cc": 6.0,
                "teacher_task1_lr": 6.0,
                "teacher_task1_gra": 7.0,
                "teacher_task2_tr": 7.0,
                "teacher_task2_cc": 7.0,
                "teacher_task2_lr": 7.0,
                "teacher_task2_gra": 6.0,
                "teacher_comment": "Clear and organised.",
                "official_score": 9.0,
                "band_estimate": 8.5,
                "task1_band": 9.0,
                "task2_band": 9.0,
            }
        )
        self.assertTrue(feedback["scored"])
        self.assertEqual(feedback["overall_label"], "7")
        self.assertEqual(feedback["task1"]["band_label"], "6.5")
        self.assertEqual(feedback["task2"]["band_label"], "7")
        self.assertEqual(feedback["task1"]["criteria"][0]["code"], "TA")
        self.assertEqual(feedback["task1"]["criteria"][0]["chinese"], "任务完成")
        self.assertEqual(feedback["task2"]["criteria"][0]["code"], "TR")
        self.assertEqual(feedback["task2"]["criteria"][0]["chinese"], "任务回应")
        self.assertEqual(feedback["comment"], "Clear and organised.")
        dumped = json.dumps(feedback)
        for key in AUTO_LEAKS:
            self.assertNotIn(key, feedback)
            self.assertNotIn(key, dumped)

    def test_writing_view_includes_feedback_not_official_score(self):
        prompts = appmod.load_prompts()
        view = sp.writing_view(
            {
                "mode": "full",
                "prompt_set_id": "set-a",
                "task1_text": "Charts.",
                "task2_text": "Essay.",
                "teacher_band": 6.0,
                "teacher_comment": "Needs examples.",
                "official_score": 9.0,
                "band_estimate": 8.0,
            },
            prompts,
        )
        self.assertEqual(view["feedback"]["overall_label"], "6")
        self.assertEqual(view["feedback"]["comment"], "Needs examples.")
        self.assertFalse(sp.writing_has_official_score(view))
        self.assertNotIn("official_score", view)
        self.assertNotIn("band_estimate", view)


class WritingStudentFeedbackRouteTests(StudentPortalTestCase):
    def setUp(self):
        super().setUp()
        os.environ["IELTS_ADMIN_USERNAME"] = TEST_ADMIN_USER
        os.environ["IELTS_ADMIN_PASSWORD"] = TEST_ADMIN_PASS

    def _login_admin(self, client=None):
        client = client or self.client
        return client.post(
            "/admin/login",
            data={"username": TEST_ADMIN_USER, "password": TEST_ADMIN_PASS},
        )

    def _score(self, sid, data, client=None):
        client = client or self.client
        return client.post(f"/admin/submission/{sid}/score", data=data, follow_redirects=True)

    def test_owner_sees_scores_and_comment_on_records_and_paper(self):
        rec = self._create_code()
        self._start(module="writing")
        sid = self._submit_writing().get_json()["id"]
        comment = "Task 2 is stronger, with clearer examples."

        self._login_admin()
        saved = self._score(
            sid,
            {
                "teacher_task1_ta": "6",
                "teacher_task1_cc": "6",
                "teacher_task1_lr": "6",
                "teacher_task1_gra": "7",
                "teacher_task2_tr": "7",
                "teacher_task2_cc": "7",
                "teacher_task2_lr": "7",
                "teacher_task2_gra": "6",
                "teacher_comment": comment,
            },
        )
        self.assertEqual(saved.status_code, 200)

        home = self.client.get("/me")
        self.assertEqual(home.status_code, 200)
        home_html = home.get_data(as_text=True)
        self.assertIn("教师评分 7", home_html)
        self.assertIn("有评语", home_html)
        self.assertNotIn(comment, home_html)
        self.assertNotIn("任务完成", home_html)
        self.assertNotIn("official_score", home_html)

        paper = self.client.get(f"/me/submission/{sid}")
        self.assertEqual(paper.status_code, 200)
        html = paper.get_data(as_text=True)
        self.assertIn("教师评分与评语", html)
        self.assertIn("总分", html)
        self.assertIn("Task 1", html)
        self.assertIn("Task 2", html)
        self.assertIn("TA", html)
        self.assertIn("任务完成", html)
        self.assertIn("TR", html)
        self.assertIn("任务回应", html)
        self.assertIn("CC", html)
        self.assertIn("连贯与衔接", html)
        self.assertIn("LR", html)
        self.assertIn("词汇资源", html)
        self.assertIn("GRA", html)
        self.assertIn("语法多样性及准确性", html)
        self.assertIn("评语 / 批注", html)
        self.assertIn(comment, html)
        self.assertNotIn("official_score", html)
        self.assertNotIn("teacher_task1_ta", html)
        self.assertNotIn("参考分数", html)
        self.assertNotIn("writing-score-form", html)

        payload = self.client.get(f"/api/me/submission/{sid}").get_json()
        raw = self.client.get(f"/api/me/submission/{sid}").get_data(as_text=True)
        feedback = payload["teacher_feedback"]
        self.assertTrue(feedback["scored"])
        self.assertEqual(feedback["overall_label"], "7")
        self.assertEqual(feedback["task1"]["band_label"], "6.5")
        self.assertEqual(feedback["task2"]["band_label"], "7")
        self.assertEqual(feedback["comment"], comment)
        for key in AUTO_LEAKS:
            self.assertNotIn(key, payload)
            self.assertNotIn(key, raw)

        admin = appmod.app.test_client()
        self._login_admin(admin)
        preview_home = admin.get(f"/admin/records/{rec['id']}").get_data(as_text=True)
        self.assertIn("教师评分 7", preview_home)
        self.assertIn("有评语", preview_home)
        self.assertNotIn(comment, preview_home)
        self.assertNotIn("任务完成", preview_home)

        preview_paper = admin.get(f"/admin/records/{rec['id']}/submission/{sid}")
        self.assertEqual(preview_paper.status_code, 200)
        preview_html = preview_paper.get_data(as_text=True)
        self.assertIn(comment, preview_html)
        self.assertIn("任务完成", preview_html)
        self.assertIn("任务回应", preview_html)
        self.assertNotIn("writing-score-form", preview_html)
        self.assertNotIn("official_score", preview_html)

    def test_other_student_and_guest_cannot_see_feedback(self):
        self._create_code(code="ADA01")
        self._create_code(code="BOB01")
        self._login(name="Ada Student", code="ADA01")
        self._start(name="Ada Student", code="ADA01", module="writing")
        sid = self._submit_writing(name="Ada Student").get_json()["id"]
        comment = "Secret comments for Ada only."

        admin = appmod.app.test_client()
        self._login_admin(admin)
        self._score(
            sid,
            {
                "teacher_band": "6.5",
                "teacher_comment": comment,
            },
            client=admin,
        )

        path = appmod.SUBMISSIONS_DIR / f"{sid}.json"
        record = json.loads(path.read_text(encoding="utf-8"))
        record["official_score"] = 9.0
        record["band_estimate"] = 8.5
        path.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")

        bob = appmod.app.test_client()
        bob.post(
            "/me/login",
            data={"candidate_name": "Bob Student", "invite_code": "BOB01"},
        )
        bob_home = bob.get("/me").get_data(as_text=True)
        self.assertNotIn(comment, bob_home)
        self.assertNotIn(sid, bob_home)
        self.assertNotIn("教师评分 6.5", bob_home)
        bob_paper = bob.get(f"/me/submission/{sid}")
        self.assertEqual(bob_paper.status_code, 404)
        bob_html = bob_paper.get_data(as_text=True)
        self.assertNotIn(comment, bob_html)
        self.assertNotIn("教师评分与评语", bob_html)
        bob_api = bob.get(f"/api/me/submission/{sid}")
        self.assertEqual(bob_api.status_code, 404)
        bob_raw = bob_api.get_data(as_text=True)
        self.assertNotIn(comment, bob_raw)
        self.assertNotIn("official_score", bob_raw)

        guest = appmod.app.test_client()
        guest_paper = guest.get(f"/me/submission/{sid}", follow_redirects=False)
        self.assertEqual(guest_paper.status_code, 302)
        self.assertIn("/me", guest_paper.headers.get("Location", ""))
        self.assertNotIn(comment, guest_paper.get_data(as_text=True))
        guest_api = guest.get(f"/api/me/submission/{sid}")
        self.assertEqual(guest_api.status_code, 401)
        self.assertNotIn(comment, guest_api.get_data(as_text=True))
        self.assertNotIn("official_score", guest_api.get_data(as_text=True))

        # Owner still sees teacher feedback, but not the hidden auto score.
        self._login(name="Ada Student", code="ADA01")
        owner_paper = self.client.get(f"/me/submission/{sid}").get_data(as_text=True)
        self.assertIn(comment, owner_paper)
        self.assertIn("总分", owner_paper)
        self.assertIn("6.5", owner_paper)
        self.assertNotIn("official_score", owner_paper)
        self.assertNotIn("8.5", owner_paper)
        self.assertNotIn("任务完成", owner_paper)
        owner_home = self.client.get("/me").get_data(as_text=True)
        self.assertIn("教师评分 6.5", owner_home)
        self.assertIn("有评语", owner_home)
        self.assertNotIn(comment, owner_home)
        self.assertNotIn("official_score", owner_home)

    def test_old_overall_only_record_renders_without_empty_tables(self):
        rec = self._create_code()
        self._login()
        self._start(module="writing")
        sid = self._submit_writing().get_json()["id"]
        path = appmod.SUBMISSIONS_DIR / f"{sid}.json"
        record = json.loads(path.read_text(encoding="utf-8"))
        record["teacher_band"] = 6.0
        record["official_score"] = 9.0
        path.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
        index = json.loads(appmod.INDEX_PATH.read_text(encoding="utf-8"))
        for row in index.get("submissions") or []:
            if row.get("id") == sid:
                row["teacher_band"] = 6.0
                row["official_score"] = 9.0
        appmod.save_index(index)

        home = self.client.get("/me").get_data(as_text=True)
        self.assertIn("教师评分 6", home)
        self.assertNotIn("有评语", home)
        self.assertNotIn("official_score", home)

        paper = self.client.get(f"/me/submission/{sid}").get_data(as_text=True)
        self.assertIn("教师评分与评语", paper)
        self.assertIn("总分", paper)
        self.assertIn(">6</strong>", paper)
        self.assertNotIn("任务完成", paper)
        self.assertNotIn("任务回应", paper)
        self.assertNotIn("评语 / 批注", paper)
        self.assertNotIn("official_score", paper)
        self.assertNotIn("待评分", paper)

        payload = self.client.get(f"/api/me/submission/{sid}").get_json()
        feedback = payload["teacher_feedback"]
        self.assertTrue(feedback["scored"])
        self.assertEqual(feedback["overall_label"], "6")
        self.assertFalse(feedback["has_comment"])
        self.assertIsNone(feedback["task1"])
        self.assertIsNone(feedback["task2"])
        self.assertNotIn("official_score", payload)

        admin = appmod.app.test_client()
        self._login_admin(admin)
        preview = admin.get(f"/admin/records/{rec['id']}/submission/{sid}").get_data(as_text=True)
        self.assertIn("总分", preview)
        self.assertIn(">6</strong>", preview)
        self.assertNotIn("评语 / 批注", preview)
        self.assertNotIn("任务完成", preview)
        self.assertNotIn("official_score", preview)

    def test_unscored_writing_stays_pending(self):
        self._create_code()
        self._start(module="writing")
        sid = self._submit_writing().get_json()["id"]
        home = self.client.get("/me").get_data(as_text=True)
        self.assertIn("待评分", home)
        self.assertNotIn("有评语", home)
        paper = self.client.get(f"/me/submission/{sid}").get_data(as_text=True)
        self.assertIn("教师评分：待评分", paper)
        self.assertNotIn("评语 / 批注", paper)
        self.assertNotIn("任务完成", paper)
        payload = self.client.get(f"/api/me/submission/{sid}").get_json()
        self.assertFalse(payload["teacher_feedback"]["scored"])
        self.assertIsNone(payload["teacher_feedback"]["overall_label"])


if __name__ == "__main__":
    unittest.main()
