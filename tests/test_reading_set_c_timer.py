#!/usr/bin/env python3
"""Tests for the Reading Set C +30-minute time-up extension (local preview).

This feature is intentionally separate from the Set C yellow-highlight change.
Do not put highlight-color assertions here; those stay in test_reading_set_c.py.
"""

from __future__ import annotations

import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS_PATH = ROOT / "static" / "reading.js"
HTML_PATH = ROOT / "templates" / "reading.html"
CSS_PATH = ROOT / "static" / "reading.css"


def function_body(source: str, name: str) -> str:
    needle = "function " + name + "("
    start = source.find(needle)
    if start < 0:
        raise AssertionError("function %s not found" % name)
    brace = source.find("{", start)
    if brace < 0:
        raise AssertionError("function %s has no body" % name)
    depth = 0
    for i, ch in enumerate(source[brace:], brace):
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return source[brace : i + 1]
    raise AssertionError("function %s body not closed" % name)


class SetCTimerExtensionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.js = JS_PATH.read_text(encoding="utf-8")
        cls.html = HTML_PATH.read_text(encoding="utf-8")
        cls.css = CSS_PATH.read_text(encoding="utf-8")

    def test_constants_and_set_c_gate(self):
        self.assertIn('const SET_C_ID = "set-c"', self.js)
        self.assertIn("const SET_C_EXTEND_SECONDS = 30 * 60", self.js)
        self.assertIn("function isReadingSetC()", self.js)
        self.assertIn("function canOfferSetCExtension()", self.js)
        body = function_body(self.js, "canOfferSetCExtension")
        self.assertIn("isReadingSetC()", body)
        self.assertIn("!state.extendedOnce", body)
        self.assertIn("!state.attemptReview", body)
        self.assertIn("!state.submitted", body)
        ident = function_body(self.js, "isReadingSetC")
        self.assertIn("currentSetId() === SET_C_ID", ident)
        self.assertNotIn("set-a", ident)
        self.assertNotIn("set-b", ident)
        self.assertNotIn("set-d", ident)
        self.assertNotIn("set-e", ident)

    def test_dialog_markup_and_chinese_labels(self):
        self.assertIn('id="timeUpModal"', self.html)
        self.assertIn('id="btnExtendTime"', self.html)
        self.assertIn('id="btnSubmitNow"', self.html)
        self.assertIn("时间到了", self.html)
        self.assertIn("加时 30 分钟，继续答题", self.html)
        self.assertIn("现在交卷", self.html)
        self.assertIn("继续留在本页答题", self.html)
        self.assertIn("答案、划线和笔记都会保留", self.html)
        self.assertIn('role="dialog"', self.html)
        # Modal is hidden until official time runs out.
        modal = self.html[self.html.find('id="timeUpModal"') : self.html.find("id=\"donePanel\"")]
        self.assertIn("timeup-modal hidden", modal)
        # Other reading pages/templates should not get a copy of this dialog.
        listening = (ROOT / "templates" / "listening.html").read_text(encoding="utf-8")
        writing = (ROOT / "templates" / "exam.html").read_text(encoding="utf-8")
        self.assertNotIn("timeUpModal", listening)
        self.assertNotIn("btnExtendTime", writing)

    def test_time_up_shows_dialog_for_set_c_instead_of_autosubmit(self):
        handle = function_body(self.js, "handleTimeUp")
        self.assertIn("if (offerSetCExtension()) return", handle)
        self.assertIn('showBanner("Time is up. Submitting now…", "warn")', handle)
        self.assertIn("submitAnswers(true)", handle)
        # The immediate auto-submit path is only the fallback after the offer is refused.
        offer_idx = handle.find("offerSetCExtension")
        submit_idx = handle.find("submitAnswers(true)")
        self.assertGreater(submit_idx, offer_idx)

        tick = function_body(self.js, "tick")
        self.assertIn("if (state.timeUpPromptOpen) return", tick)
        self.assertIn("handleTimeUp()", tick)
        self.assertNotIn("submitAnswers(", tick)

        begin = function_body(self.js, "beginFromState")
        self.assertIn("if (state.remaining <= 0)", begin)
        self.assertIn("handleTimeUp()", begin)
        self.assertNotIn("submitAnswers(", begin)

        offer = function_body(self.js, "offerSetCExtension")
        self.assertIn("canOfferSetCExtension()", offer)
        self.assertIn("showTimeUpModal()", offer)
        self.assertNotIn("submitAnswers(", offer)
        self.assertNotIn("leaveExamChrome()", offer)
        self.assertNotIn("clearPersist()", offer)

    def test_other_sets_still_autosubmit_at_time_up(self):
        handle = function_body(self.js, "handleTimeUp")
        self.assertIn("submitAnswers(true)", handle)
        self.assertIn("Time is up. Submitting now…", handle)
        # The 1-minute auto-submit warning remains for papers that cannot extend.
        tick = function_body(self.js, "tick")
        self.assertIn(
            "1 minute remaining. The test will be submitted automatically when time is up.",
            tick,
        )
        self.assertIn("canOfferSetCExtension()", tick)

    def test_extend_keeps_exam_and_adds_thirty_minutes(self):
        body = function_body(self.js, "extendSetCTime")
        self.assertIn("state.remaining = Math.max(0, state.remaining) + SET_C_EXTEND_SECONDS", body)
        self.assertIn("state.duration = (Number(state.duration) || 0) + SET_C_EXTEND_SECONDS", body)
        self.assertIn("state.extendedOnce = true", body)
        self.assertIn("hideTimeUpModal()", body)
        self.assertIn("persist()", body)
        # Stay on the exam page: do not submit, leave, or wipe answers/highlights.
        for banned in (
            "submitAnswers(",
            "leaveExamChrome(",
            "clearPersist(",
            "state.answers = {}",
            "state.flags = {}",
            "state.passageHtml = {}",
            "state.questionHtml = \"\"",
            "hlSeq = 0",
        ):
            self.assertNotIn(banned, body)
        self.assertIn("请继续留在本页答题", body)

    def test_one_extension_per_attempt_and_refresh_persistence(self):
        persist = function_body(self.js, "persist")
        self.assertIn("extendedOnce: !!state.extendedOnce", persist)
        self.assertIn("timeUpPromptOpen: !!state.timeUpPromptOpen", persist)
        # Answers and highlight snapshots are still written on persist.
        self.assertIn("answers: state.answers", persist)
        self.assertIn("passageHtml: snapshotPassageHtml()", persist)
        self.assertIn("questionHtml: snapshotQuestionHtml()", persist)

        restore = function_body(self.js, "restoreSaved")
        self.assertIn("state.extendedOnce = !!saved.extendedOnce", restore)
        self.assertIn("state.timeUpPromptOpen = !!saved.timeUpPromptOpen", restore)
        self.assertIn("state.answers = saved.answers || {}", restore)
        self.assertIn("state.passageHtml = saved.passageHtml || {}", restore)
        self.assertIn("state.questionHtml = saved.questionHtml || \"\"", restore)

        start = function_body(self.js, "startExam")
        self.assertIn("state.extendedOnce = false", start)
        self.assertIn("state.timeUpPromptOpen = false", start)

        # After the single extension is used, a later time-up cannot offer again.
        offer = function_body(self.js, "canOfferSetCExtension")
        self.assertIn("!state.extendedOnce", offer)

    def test_submit_now_from_dialog_still_works(self):
        body = function_body(self.js, "submitFromTimeUpModal")
        self.assertIn("hideTimeUpModal()", body)
        self.assertIn("submitAnswers(false)", body)
        self.assertIn("btnSubmitNow", self.js)
        # The ordinary Submit test button is unchanged.
        self.assertIn('el.btnSubmit.addEventListener("click"', self.js)
        self.assertIn("Are you sure you want to submit?", self.js)

    def test_ignored_dialog_does_not_autosubmit_or_wipe_work(self):
        # The dialog stays open until the student clicks a button.
        offer = function_body(self.js, "offerSetCExtension")
        self.assertNotIn("setTimeout", offer)
        handle = function_body(self.js, "handleTimeUp")
        self.assertNotIn("setTimeout", handle)
        tick = function_body(self.js, "tick")
        self.assertIn("if (state.timeUpPromptOpen) return", tick)
        # Closing the tab and coming back re-opens the dialog via beginFromState.
        begin = function_body(self.js, "beginFromState")
        self.assertIn("handleTimeUp()", begin)

    def test_teacher_review_does_not_offer_extension(self):
        body = function_body(self.js, "canOfferSetCExtension")
        self.assertIn("!state.attemptReview", body)
        # Teacher pause uses the same exam timer, so Set C attempts still get the offer.
        self.assertNotIn("allowPause", body)

    def test_preview_query_flag_is_set_c_only_and_short(self):
        self.assertIn('const SET_C_EXTEND_PREVIEW_PARAM = "setcExtendPreview"', self.js)
        self.assertIn("const SET_C_EXTEND_PREVIEW_SECONDS = 8", self.js)
        preview = function_body(self.js, "setCExtendPreviewSeconds")
        self.assertIn("SET_C_EXTEND_PREVIEW_PARAM", preview)
        start = function_body(self.js, "startExam")
        self.assertIn("previewSec != null && state.setId === SET_C_ID", start)
        self.assertIn("state.duration = previewSec", start)
        self.assertIn("state.remaining = previewSec", start)
        # The preview flag also pre-selects Set C on the setup form.
        self.assertIn("el.promptSet.value = SET_C_ID", self.js)

    def test_modal_css_exists(self):
        self.assertIn(".timeup-modal", self.css)
        self.assertIn(".timeup-modal-card", self.css)
        self.assertIn("body.reading-page.reading-theme-c .timeup-modal-card", self.css)
        # Highlight color is a separate uncommitted change; do not assert it here.
        self.assertIn("body.reading-page.reading-theme-c .passage-body mark.hl", self.css)

if __name__ == "__main__":
    unittest.main()
