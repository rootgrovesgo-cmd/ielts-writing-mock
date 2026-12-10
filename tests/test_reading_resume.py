#!/usr/bin/env python3
"""Resume unfinished Reading Set C / Set D attempts from 我的记录."""

from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TESTS = Path(__file__).resolve().parent
for path in (ROOT, TESTS):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

import access as accessmod  # noqa: E402
import app as appmod  # noqa: E402
import reading_review as rr  # noqa: E402
import reading_scoring as rs  # noqa: E402
import student_portal as sp  # noqa: E402

from test_student_portal import (  # noqa: E402
    TEST_ADMIN_PASS,
    TEST_ADMIN_USER,
    StudentPortalTestCase,
)


def official_for(set_id: str) -> dict[int, str]:
    keys = rr.load_keys_for_set(set_id)
    return rs.official_answers(keys)


def function_body(source: str, name: str) -> str:
    needle = "function " + name + "("
    start = source.find(needle)
    if start < 0:
        raise AssertionError("function %s not found" % name)
    brace = source.find("{", start)
    depth = 0
    for i, ch in enumerate(source[brace:], brace):
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return source[brace : i + 1]
    raise AssertionError("function %s body not closed" % name)


class ReadingResumeHelpersTests(unittest.TestCase):
    def test_only_set_c_and_d_with_blanks_are_resumable(self):
        official = official_for("set-c")
        partial = {"module": "reading", "prompt_set_id": "set-c", "total": 40, "answers": {"1": official[1]}}
        self.assertTrue(sp.is_resumable_reading_set(partial))
        self.assertGreater(sp.reading_unanswered_count(partial), 0)
        self.assertTrue(sp.can_resume_reading(partial))
        self.assertEqual(sp.reading_locked_question_numbers(partial), [1])

        done = {
            "module": "reading",
            "prompt_set_id": "set-c",
            "total": 40,
            "answers": {str(q): a for q, a in official.items()},
        }
        self.assertEqual(sp.reading_unanswered_count(done), 0)
        self.assertFalse(sp.can_resume_reading(done))

        other = {"module": "reading", "prompt_set_id": "set-a", "total": 40, "answers": {"1": ""}}
        self.assertFalse(sp.can_resume_reading(other))
        listening = {"module": "listening", "prompt_set_id": "set-c", "total": 40, "answers": {"1": ""}}
        self.assertFalse(sp.can_resume_reading(listening))

    def test_resume_answers_keep_blanks_empty_and_drop_key_rows(self):
        official = official_for("set-c")
        record = {
            "module": "reading",
            "prompt_set_id": "set-c",
            "mode": "full",
            "total": 40,
            "answers": {str(q): (official[q] if q <= 4 else "") for q in official},
            "marking": {"5": official[5]},
            "questions": [{"q": 5, "correct": official[5], "explanation": "secret key"}],
        }
        answers = sp.reading_resume_answers(record)
        self.assertEqual(answers["1"], official[1])
        self.assertEqual(answers["4"], official[4])
        self.assertEqual(answers.get("5", ""), "")
        self.assertNotEqual(answers.get("5", ""), official[5])
        payload = sp.reading_resume_payload(record, paper={})
        self.assertNotIn("questions", payload)
        self.assertNotIn("marking", payload)
        self.assertEqual(payload["answers"]["5"], "")
        self.assertEqual(payload["locked_questions"], [1, 2, 3, 4])


class ReadingResumeFlowTests(StudentPortalTestCase):
    def _partial_answers(self, set_id: str, filled: int = 5) -> dict[str, str]:
        official = official_for(set_id)
        answers = {str(q): "" for q in official}
        for q, ans in official.items():
            if q <= filled:
                answers[str(q)] = ans
        return answers

    def _submit_set(self, set_id: str, answers, **extra):
        payload = {
            "candidate_name": "Ada Student",
            "mode": "full",
            "prompt_set_id": set_id,
            "answers": answers,
            "duration_seconds": 3600,
            "time_remaining_seconds": 0,
            "time_used_seconds": 3600,
            "part_times": {"1": 1200, "2": 1200, "3": 1200},
            "auto_submitted": True,
        }
        payload.update(extra)
        return self.client.post("/api/reading/submit", json=payload)

    def test_set_c_and_d_show_continue_from_records_after_partial_submit(self):
        self._create_code()
        self._login()
        self._start(module="reading")
        for set_id, label in (("set-c", "Set C · 环境研究文 · 历史考证文 · 多人议论文"), ("set-d", "Set D · P3 专项 · 多人议论文")):
            res = self._submit_set(set_id, self._partial_answers(set_id, 4))
            self.assertEqual(res.status_code, 200, set_id)
            body = res.get_json()
            self.assertTrue(body["ok"])
            sid = body["id"]
            self.assertLess(body["score"], body["total"])

            home = self.client.get("/me").get_data(as_text=True)
            self.assertIn("继续作答", home)
            self.assertIn(f"/me/submission/{sid}/continue", home)
            self.assertIn("查看整卷", home)
            self.assertIn(label, home)

            page = self.client.get(f"/me/submission/{sid}/continue")
            self.assertEqual(page.status_code, 200, set_id)
            html = page.get_data(as_text=True)
            self.assertIn("resumeContinue: true", html)
            self.assertIn("继续作答", html)
            self.assertIn("resume-continue", html)
            self.assertNotIn("attempt-review", html)
            self.assertIn("再次交卷", html)
            self.assertIn('id="btnSubmit"', html)
            self.assertIn("btnResumeSubmit", html)
            # Continue mode must not dump keys into the page shell.
            self.assertNotIn("题干关键词", html)

            api = self.client.get(f"/api/me/submission/{sid}?resume=1")
            self.assertEqual(api.status_code, 200)
            payload = api.get_json()
            self.assertTrue(payload["ok"])
            self.assertTrue(payload["can_resume"])
            self.assertNotIn("questions", payload)
            self.assertNotIn("marking", payload)
            raw = api.get_data(as_text=True)
            self.assertNotIn("题干关键词", raw)
            self.assertNotIn("解析", raw)
            self.assertIn("locked_questions", payload)
            self.assertEqual(sorted(payload["locked_questions"]), [1, 2, 3, 4])
            official = official_for(set_id)
            self.assertEqual(payload["answers"]["1"], official[1])
            self.assertEqual((payload["answers"].get("5") or "").strip(), "")
            for q, ans in official.items():
                got = (payload["answers"].get(str(q)) or "").strip()
                if q <= 4:
                    self.assertEqual(got, ans, f"{set_id} Q{q} should keep the student answer")
                else:
                    self.assertEqual(got, "", f"{set_id} Q{q} must stay blank on resume")
            self.assertNotIn("标准答案", raw)
            page_html = html
            self.assertNotIn("标准答案", page_html)
            self.assertNotIn("q-review-key", page_html)
            self.assertIn("reading.js?v=", page_html)

    def test_completed_set_c_stays_review_only(self):
        self._create_code()
        self._login()
        self._start(module="reading")
        official = official_for("set-c")
        res = self._submit_set("set-c", {str(q): a for q, a in official.items()})
        sid = res.get_json()["id"]
        home = self.client.get("/me").get_data(as_text=True)
        self.assertNotIn(f"/me/submission/{sid}/continue", home)
        self.assertIn(f"/me/submission/{sid}", home)
        self.assertIn("查看整卷", home)
        cont = self.client.get(f"/me/submission/{sid}/continue", follow_redirects=False)
        self.assertEqual(cont.status_code, 302)
        self.assertTrue(cont.headers["Location"].endswith(f"/me/submission/{sid}"))
        blocked = self.client.get(f"/api/me/submission/{sid}?resume=1")
        self.assertEqual(blocked.status_code, 403)

    def test_other_sets_remain_review_only(self):
        self._create_code()
        self._login()
        self._start(module="reading")
        for set_id in ("set-a", "set-b", "set-e"):
            official = official_for(set_id)
            answers = {str(q): (official[q] if q <= 2 else "") for q in official}
            res = self._submit_set(set_id, answers)
            self.assertEqual(res.status_code, 200, set_id)
            sid = res.get_json()["id"]
            home = self.client.get("/me").get_data(as_text=True)
            self.assertNotIn(f"/me/submission/{sid}/continue", home, set_id)
            self.assertIn("查看整卷", home)
            page = self.client.get(f"/me/submission/{sid}")
            self.assertEqual(page.status_code, 200)
            html = page.get_data(as_text=True)
            self.assertIn("attempt-review", html)
            self.assertNotIn("resumeContinue: true", html)
            self.assertEqual(self.client.get(f"/me/submission/{sid}/continue").status_code, 302)
            self.assertEqual(self.client.get(f"/api/me/submission/{sid}?resume=1").status_code, 403)

    def test_resubmit_updates_same_record_score_and_keeps_locked_answers(self):
        self._create_code()
        self._login()
        self._start(module="reading")
        official = official_for("set-c")
        first = self._submit_set(
            "set-c",
            self._partial_answers("set-c", 3),
            highlights={
                "passage": {"1": '<p>keep <mark class="hl">spiral-horned</mark></p>'},
                "questions": "",
            },
        )
        self.assertEqual(first.status_code, 200)
        body = first.get_json()
        sid = body["id"]
        score1 = body["score"]
        total = body["total"]
        self.assertGreater(score1, 0)
        self.assertLess(score1, total)

        # Try to overwrite a locked answer and fill several blanks with official keys.
        mixed = {str(q): official[q] for q in official}
        mixed["1"] = "WRONG-LOCKED"
        mixed["2"] = "WRONG-LOCKED"
        resub = self.client.post(
            "/api/reading/submit",
            json={
                "candidate_name": "Ada Student",
                "mode": "full",
                "prompt_set_id": "set-c",
                "resume_sid": sid,
                "answers": mixed,
                "duration_seconds": 9999,
                "time_used_seconds": 12,
            },
        )
        self.assertEqual(resub.status_code, 200)
        out = resub.get_json()
        self.assertTrue(out["ok"])
        self.assertEqual(out["id"], sid)
        self.assertGreater(out["score"], score1)
        self.assertEqual(out["score"], total)
        self.assertEqual(out["time_used_seconds"], 3600)

        saved = appmod.load_submission(sid)
        self.assertEqual(saved["id"], sid)
        self.assertEqual(saved["answers"]["1"], official[1])
        self.assertEqual(saved["answers"]["2"], official[2])
        self.assertNotIn("WRONG-LOCKED", saved["answers"].values())
        self.assertEqual(saved["score"], total)
        self.assertIn("updated_at", saved)
        # First-submit timestamp is preserved.
        self.assertEqual(saved["timestamp"], body["timestamp"] if "timestamp" in body else saved["timestamp"])

        index = appmod.load_index()
        row = next(item for item in index["submissions"] if item["id"] == sid)
        self.assertEqual(row["score"], total)
        self.assertEqual(len([item for item in index["submissions"] if item["id"] == sid]), 1)

        home = self.client.get("/me").get_data(as_text=True)
        self.assertNotIn(f"/me/submission/{sid}/continue", home)
        self.assertIn(f"{total}/{total}", home)

    def test_resubmit_after_filling_remaining_can_leave_some_blank(self):
        """Students may click 再次交卷 after continuing, even if some items stay blank."""
        self._create_code()
        self._login()
        self._start(module="reading")
        official = official_for("set-d")
        first = self._submit_set("set-d", self._partial_answers("set-d", 2))
        self.assertEqual(first.status_code, 200)
        body = first.get_json()
        sid = body["id"]
        stamp = appmod.load_submission(sid)["timestamp"]
        used = appmod.load_submission(sid)["time_used_seconds"]
        score1 = body["score"]

        filled = self._partial_answers("set-d", 2)
        # Fill the next few blanks the way a student would after 继续作答.
        filled["3"] = official[3]
        filled["4"] = official[4]
        # Leave the rest unanswered; current design still allows 再次交卷.
        resub = self.client.post(
            "/api/reading/submit",
            json={
                "candidate_name": "Ada Student",
                "mode": "full",
                "prompt_set_id": "set-d",
                "resume_sid": sid,
                "answers": filled,
                "time_used_seconds": 1,
            },
        )
        self.assertEqual(resub.status_code, 200)
        out = resub.get_json()
        self.assertTrue(out["ok"])
        self.assertEqual(out["id"], sid)
        self.assertGreater(out["score"], score1)
        self.assertLess(out["score"], out["total"])

        saved = appmod.load_submission(sid)
        self.assertEqual(saved["timestamp"], stamp)
        self.assertEqual(saved["time_used_seconds"], used)
        self.assertEqual(saved["answers"]["1"], official[1])
        self.assertEqual(saved["answers"]["2"], official[2])
        self.assertEqual(saved["answers"]["3"], official[3])
        self.assertEqual(saved["answers"]["4"], official[4])
        self.assertEqual((saved["answers"].get("5") or "").strip(), "")
        self.assertTrue(sp.can_resume_reading(saved))
        home = self.client.get("/me").get_data(as_text=True)
        self.assertIn(f"/me/submission/{sid}/continue", home)

        page = self.client.get(f"/me/submission/{sid}/continue")
        self.assertEqual(page.status_code, 200)
        html = page.get_data(as_text=True)
        self.assertIn("再次交卷", html)
        self.assertIn("btnResumeSubmit", html)
        self.assertIn('id="btnSubmit"', html)
        # The banner button is visible in continue mode (not hidden).
        self.assertRegex(html, r'id="btnResumeSubmit"[^>]*class="btn ok sm"')
        self.assertNotIn('id="btnResumeSubmit" class="btn ok sm hidden"', html)

    def test_highlights_are_returned_on_resume_payload(self):
        self._create_code()
        self._login()
        self._start(module="reading")
        paper = rr.load_paper_for_set("set-c")
        # Use a short phrase that appears in passage 1 if possible; otherwise still store highlights.
        phrase = "the"
        res = self._submit_set(
            "set-c",
            self._partial_answers("set-c", 2),
            highlights={"passage": {"1": f'<p>x <mark class="hl">{phrase}</mark></p>'}, "questions": ""},
        )
        sid = res.get_json()["id"]
        payload = self.client.get(f"/api/me/submission/{sid}?resume=1").get_json()
        self.assertIn("review_highlights", payload)
        rh = payload["review_highlights"]
        self.assertTrue(rh.get("passage") or rh.get("questions") is not None)

    def test_auth_and_ownership_unchanged(self):
        self._create_code()
        self._login()
        self._start(module="reading")
        sid = self._submit_set("set-d", self._partial_answers("set-d", 2)).get_json()["id"]

        anon = appmod.app.test_client()
        login_page = anon.get(f"/me/submission/{sid}/continue", follow_redirects=False)
        self.assertIn(login_page.status_code, (302, 200))
        # Unauthenticated visitors must not see the exam paper.
        self.assertNotIn("resumeContinue: true", login_page.get_data(as_text=True))
        self.assertEqual(anon.get(f"/api/me/submission/{sid}?resume=1").status_code, 401)
        steal = anon.post(
            "/api/reading/submit",
            json={"resume_sid": sid, "prompt_set_id": "set-d", "answers": {"3": "x"}},
        )
        self.assertIn(steal.status_code, (400, 401, 403))

        other = appmod.app.test_client()
        self._create_code(code="OTHERCODE")
        other.post("/me/login", data={"candidate_name": "Lin Student", "invite_code": "OTHERCODE"})
        self.assertEqual(other.get(f"/me/submission/{sid}/continue").status_code, 404)
        self.assertEqual(other.get(f"/api/me/submission/{sid}?resume=1").status_code, 404)
        denied = other.post(
            "/api/reading/submit",
            json={
                "candidate_name": "Lin Student",
                "prompt_set_id": "set-d",
                "resume_sid": sid,
                "answers": {"5": "hack"},
            },
        )
        self.assertEqual(denied.status_code, 404)

    def test_review_submit_still_blocked_and_set_a_cannot_use_resume_sid(self):
        self._create_code()
        self._login()
        self._start(module="reading")
        official = official_for("set-a")
        answers = {str(q): (official[q] if q <= 2 else "") for q in official}
        sid = self._submit_set("set-a", answers).get_json()["id"]
        blocked = self.client.post(
            "/api/reading/submit",
            json={"resume_sid": sid, "review_mode": True, "answers": official_for("set-a")},
        )
        self.assertEqual(blocked.status_code, 403)
        self.assertIn("回顾模式", blocked.get_json()["error"])

        no_flag = self.client.post(
            "/api/reading/submit",
            json={
                "candidate_name": "Ada Student",
                "prompt_set_id": "set-a",
                "resume_sid": sid,
                "answers": {str(q): official[q] for q in official},
            },
        )
        self.assertEqual(no_flag.status_code, 403)
        self.assertIn("不可继续作答", no_flag.get_json()["error"])

    def test_review_mode_still_shows_keys_for_unanswered_items(self):
        """查看整卷 / 查看错题 may still show official keys; only 继续作答 must not."""
        self._create_code()
        self._login()
        self._start(module="reading")
        official = official_for("set-c")
        sid = self._submit_set("set-c", self._partial_answers("set-c", 4)).get_json()["id"]
        review = self.client.get(f"/api/me/submission/{sid}")
        self.assertEqual(review.status_code, 200)
        payload = review.get_json()
        self.assertTrue(payload["ok"])
        self.assertIn("questions", payload)
        rows = {int(row["q"]): row for row in payload["questions"]}
        self.assertEqual((rows[5].get("student") or "").strip(), "")
        self.assertTrue(rows[5].get("student_blank") or rows[5].get("correct"))
        self.assertEqual((rows[5].get("correct") or "").strip(), official[5].strip())
        page = self.client.get(f"/me/submission/{sid}")
        self.assertEqual(page.status_code, 200)
        html = page.get_data(as_text=True)
        self.assertIn("attempt-review", html)
        self.assertNotIn("resumeContinue: true", html)
        self.assertIn("reading.js?v=", html)

    def test_admin_preview_stays_review_only(self):
        os.environ["IELTS_ADMIN_USERNAME"] = TEST_ADMIN_USER
        os.environ["IELTS_ADMIN_PASSWORD"] = TEST_ADMIN_PASS
        rec = self._create_code()
        self._login()
        self._start(module="reading")
        sid = self._submit_set("set-c", self._partial_answers("set-c", 3)).get_json()["id"]

        admin = appmod.app.test_client()
        login = admin.post(
            "/admin/login",
            data={"username": TEST_ADMIN_USER, "password": TEST_ADMIN_PASS},
        )
        self.assertIn(login.status_code, (200, 302))
        html = admin.get(f"/admin/records/{rec['id']}").get_data(as_text=True)
        self.assertIn("查看整卷", html)
        # Help text may mention the student feature, but the teacher gets no continue button.
        self.assertNotIn(">继续作答</a>", html)
        self.assertNotIn(f"/me/submission/{sid}/continue", html)
        self.assertNotIn("/continue", html)
        exam = admin.get(f"/admin/records/{rec['id']}/submission/{sid}")
        self.assertEqual(exam.status_code, 200)
        exam_html = exam.get_data(as_text=True)
        self.assertIn("attempt-review", exam_html)
        self.assertNotIn("resumeContinue: true", exam_html)


class ReadingResumeClientTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.js = (ROOT / "static" / "reading.js").read_text(encoding="utf-8")
        cls.html = (ROOT / "templates" / "reading.html").read_text(encoding="utf-8")
        cls.home = (ROOT / "templates" / "student_home.html").read_text(encoding="utf-8")

    def test_records_button_and_continue_flag(self):
        self.assertIn("继续作答", self.home)
        self.assertIn("student_submission_continue", self.home)
        self.assertIn("item.can_resume and not admin_preview", self.home)
        self.assertIn("resumeContinue", self.html)
        self.assertIn("resume-continue", self.html)
        self.assertIn("reading.js", self.html)
        self.assertIn("reading_js_v", self.html)

    def test_resume_does_not_use_timer_or_set_c_extension(self):
        offer = function_body(self.js, "canOfferSetCExtension")
        self.assertIn("!state.resumeContinue", offer)
        enter = function_body(self.js, "enterResumeContinue")
        self.assertIn("state.running = false", enter)
        self.assertIn("stopTick()", enter)
        self.assertIn("hideTimeUpModal()", enter)
        self.assertIn("state.extendedOnce = true", enter)
        self.assertNotIn("setInterval(tick", enter)
        self.assertIn('join + "resume=1"', enter)
        # First-time Set C +30 path is still present for live (unsubmitted) attempts.
        self.assertIn("function handleTimeUp()", self.js)
        self.assertIn("SET_C_EXTEND_SECONDS", self.js)

    def test_resume_locks_answered_items_and_resubmits_same_record(self):
        lock = function_body(self.js, "isQuestionLocked")
        self.assertIn("state.lockedQuestions", lock)
        submit = function_body(self.js, "submitAnswers")
        self.assertIn("payload.resume_sid = state.resumeSid", submit)
        self.assertIn("clearResumePersist()", submit)
        extend = function_body(self.js, "extendSetCTime")
        self.assertIn("state.attemptReview", extend)

    def test_continue_mode_does_not_fill_or_show_keys_on_blanks(self):
        should = function_body(self.js, "shouldResumeContinue")
        self.assertIn("cfg.resumeContinue", should)
        self.assertIn("/continue", should)
        decorate = function_body(self.js, "decorateReviewKeys")
        self.assertIn("shouldResumeContinue()", decorate)
        self.assertIn("state.resumeContinue", decorate)
        render_key = function_body(self.js, "renderReviewKey")
        self.assertIn("shouldResumeContinue()", render_key)
        enter = function_body(self.js, "enterResumeContinue")
        self.assertIn("state.lockedQuestions[q] && val.trim() !== """, enter)
        self.assertIn('state.answers[q] = ""', enter)
        self.assertIn("state.reviewByQ = {}", enter)
        self.assertIn('.q-review-key', enter)
        self.assertIn("reviewBackHref()", enter)
        self.assertNotIn('"/me/submission/" + encodeURIComponent(sid)', enter)
        review = function_body(self.js, "enterAttemptReview")
        self.assertIn("if (shouldResumeContinue()) return enterResumeContinue()", review)
        self.assertIn("shouldResumeContinue()", self.js)
        self.assertIn("if (shouldResumeContinue()) enterResumeContinue()", self.js)

    def test_css_resume_rules_do_not_revert_yellow_highlights(self):
        css = (ROOT / "static" / "reading.css").read_text(encoding="utf-8")
        self.assertIn("body.reading-page.resume-continue.exam-on", css)
        self.assertIn("body.reading-page.reading-theme-c .passage-body mark.hl", css)

    def test_resume_submit_buttons_stay_visible_and_wired(self):
        """After finishing remaining questions, 再次交卷 must stay clickable."""
        css = (ROOT / "static" / "reading.css").read_text(encoding="utf-8")
        # Flex layout fills leftover viewport; a fixed 64+48 offset clips the palette
        # when the resume banner wraps taller than 48px.
        self.assertIn("body.reading-page.exam-on", css)
        self.assertIn("display: flex", css)
        self.assertIn("flex-direction: column", css)
        resume_shell = css.split("body.reading-page.resume-continue.exam-on .reading-shell")[1].split("}")[0]
        self.assertIn("flex: 1 1 auto", resume_shell)
        self.assertIn("height: auto", resume_shell)
        self.assertNotIn("64px - 48px", resume_shell)
        self.assertIn("body.resume-continue #btnResumeSubmit", css)

        self.assertIn('id="btnResumeSubmit"', self.html)
        self.assertIn("再次交卷", self.html)
        self.assertIn("confirmAndSubmit", self.js)
        chrome = function_body(self.js, "applyResumeChrome")
        self.assertIn('el.btnSubmit.textContent = "再次交卷"', chrome)
        self.assertIn("el.btnSubmit.disabled = false", chrome)
        self.assertIn("el.btnResumeSubmit", chrome)
        self.assertIn("classList.remove(\"hidden\")", chrome)
        confirm = function_body(self.js, "confirmAndSubmit")
        self.assertIn("submitAnswers(false)", confirm)
        self.assertIn("if (state.attemptReview) return", confirm)
        self.assertIn("el.btnSubmit.addEventListener(\"click\", confirmAndSubmit)", self.js)
        self.assertIn("el.btnResumeSubmit.addEventListener(\"click\", confirmAndSubmit)", self.js)
        submit = function_body(self.js, "submitAnswers")
        self.assertIn("payload.resume_sid = state.resumeSid", submit)
        self.assertIn("setSubmitButtonsDisabled(true)", submit)


if __name__ == "__main__":
    unittest.main()
