(function () {
  "use strict";

  let paper = window.READING_PAPER || null;
  const LS_KEY = "rosette-reading-exam-v1";
  const RESUME_LS_KEY = "rosette-reading-resume-v1";
  const DURATIONS = {
    full: 60 * 60,
    passage1: 20 * 60,
    passage2: 20 * 60,
    passage3: 20 * 60,
  };
  const MODE_LABELS = {
    full: "Academic Reading · Full test",
    passage1: "Academic Reading · Passage 1",
    passage2: "Academic Reading · Passage 2",
    passage3: "Academic Reading · Passage 3",
  };
  let MODE_RANGES = {
    full: [1, 40],
    passage1: [1, 13],
    passage2: [14, 26],
    passage3: [27, 40],
  };
  const SET_MODE_RANGES = {
    "set-a": { full: [1, 40], passage1: [1, 13], passage2: [14, 26], passage3: [27, 40] },
    "set-b": { full: [1, 40], passage1: [1, 14], passage2: [15, 27], passage3: [28, 40] },
    "set-c": { full: [1, 40], passage1: [1, 13], passage2: [14, 26], passage3: [27, 40] },
    "set-d": { full: [1, 42], passage1: [1, 14], passage2: [15, 28], passage3: [29, 42] },
    "set-e": { full: [1, 40], passage1: [1, 13], passage2: [14, 26], passage3: [27, 40] },
    "set-f": { full: [1, 40], passage1: [1, 13], passage2: [14, 26], passage3: [27, 40] },
    "set-g": { full: [1, 40], passage1: [1, 13], passage2: [14, 26], passage3: [27, 40] },
    "set-h": { full: [1, 40], passage1: [1, 13], passage2: [14, 26], passage3: [27, 40] },
    "set-i": { full: [1, 40], passage1: [1, 13], passage2: [14, 26], passage3: [27, 40] },
  };
  const THEME_CLASS = "reading-theme-c";
  const SET_C_ID = "set-c";
  const SET_C_EXTEND_SECONDS = 30 * 60;
  const SET_C_EXTEND_PREVIEW_PARAM = "setcExtendPreview";
  const SET_C_EXTEND_PREVIEW_SECONDS = 8;

  function applyReadingTheme(setId) {
    const id = setId || (paper && paper.id) || state.setId || selectedSetId() || "";
    document.body.classList.toggle(THEME_CLASS, id === "set-c");
  }


  const el = {
    setup: document.getElementById("setupPanel"),
    exam: document.getElementById("examPanel"),
    done: document.getElementById("donePanel"),
    footer: document.getElementById("siteFooter"),
    timer: document.getElementById("timer"),
    modeLabel: document.getElementById("modeLabel"),
    btnStart: document.getElementById("btnStart"),
    btnPause: document.getElementById("btnPause"),
    btnSubmit: document.getElementById("btnSubmit"),
    btnResumeSubmit: document.getElementById("btnResumeSubmit"),
    btnQuit: document.getElementById("btnQuit"),
    btnAgain: document.getElementById("btnAgain"),
    btnReviewMistakes: document.getElementById("btnReviewMistakes"),
    btnReviewPaper: document.getElementById("btnReviewPaper"),
    reviewModeBanner: document.getElementById("reviewModeBanner"),
    reviewModeMeta: document.getElementById("reviewModeMeta"),
    btnPrev: document.getElementById("btnPrev"),
    btnNext: document.getElementById("btnNext"),
    btnFlag: document.getElementById("btnFlag"),
    btnReview: document.getElementById("btnReview"),
    btnBackToTest: document.getElementById("btnBackToTest"),
    teacherPause: document.getElementById("teacherPause"),
    candidateName: document.getElementById("candidateName"),
    inviteCode: document.getElementById("inviteCode"),
    modePills: document.getElementById("modePills"),
    promptSet: document.getElementById("promptSet"),
    nameError: document.getElementById("nameError"),
    resumeBanner: document.getElementById("resumeBanner"),
    statusBanner: document.getElementById("statusBanner"),
    doneMsg: document.getElementById("doneMsg"),
    doneResult: document.getElementById("doneResult"),
    doneScore: document.getElementById("doneScore"),
    doneBand: document.getElementById("doneBand"),
    doneParts: document.getElementById("doneParts"),
    passageLabel: document.getElementById("passageLabel"),
    passageGuidance: document.getElementById("passageGuidance"),
    passageTitle: document.getElementById("passageTitle"),
    passageBody: document.getElementById("passageBody"),
    passageScroll: document.getElementById("passageScroll"),
    questionScroll: document.getElementById("questionScroll"),
    paletteNums: document.getElementById("paletteNums"),
    reviewScreen: document.getElementById("reviewScreen"),
    reviewList: document.getElementById("reviewList"),
    readingSplit: document.getElementById("readingSplit"),
    splitter: document.getElementById("splitter"),
    passagePane: document.getElementById("passagePane"),
    questionPane: document.getElementById("questionPane"),
    paneToggle: document.getElementById("paneToggle"),
    btnHighlight: document.getElementById("btnHighlight"),
    btnClearHighlight: document.getElementById("btnClearHighlight"),
    btnAddNote: document.getElementById("btnAddNote"),
    hlMenu: document.getElementById("hlMenu"),
    noteModal: document.getElementById("noteModal"),
    noteText: document.getElementById("noteText"),
    btnNoteSave: document.getElementById("btnNoteSave"),
    btnNoteCancel: document.getElementById("btnNoteCancel"),
    timeUpModal: document.getElementById("timeUpModal"),
    btnExtendTime: document.getElementById("btnExtendTime"),
    btnSubmitNow: document.getElementById("btnSubmitNow"),
  };

  const state = {
    running: false,
    paused: false,
    submitted: false,
    mode: "full",
    remaining: 0,
    duration: 0,
    pausedTotal: 0,
    pauseStartedAt: null,
    tickId: null,
    name: "",
    setId: "set-a",
    currentQ: 1,
    questions: [],
    answers: {},
    flags: {},
    passageHtml: {},
    questionHtml: "",
    currentPassage: 0,
    partTimes: { 1: 0, 2: 0, 3: 0 },
    activePart: 0,
    partTickAt: null,
    hlSeq: 0,
    warned5: false,
    warned1: false,
    reviewing: false,
    attemptReview: false,
    mistakesOnly: false,
    reviewByQ: {},
    reviewMistakeQs: [],
    reviewHighlights: { passage: {}, questions: [] },
    allowPause: false,
    pendingNoteRange: null,
    pendingNoteMark: null,
    extendedOnce: false,
    timeUpPromptOpen: false,
    resumeContinue: false,
    resumeSid: "",
    lockedQuestions: {},
    resumeTimeUsed: 0,
  };

  el.modePills.addEventListener("change", (e) => {
    if (e.target.name !== "mode") return;
    el.modePills.querySelectorAll("label").forEach((lab) => {
      lab.classList.toggle("active", lab.querySelector("input").checked);
    });
  });

  function hideSetupError() {
    if (el.nameError) el.nameError.classList.add("hidden");
  }

  function showSetupError(msg) {
    if (!el.nameError) return;
    el.nameError.textContent = msg || "Please enter your name and invitation code before starting.";
    el.nameError.classList.remove("hidden");
  }

  el.candidateName.addEventListener("input", hideSetupError);
  if (el.inviteCode) el.inviteCode.addEventListener("input", hideSetupError);

  function selectedMode() {
    const r = document.querySelector('input[name="mode"]:checked');
    return r ? r.value : "full";
  }

  function questionList(mode) {
    const range = MODE_RANGES[mode] || MODE_RANGES.full;
    const list = [];
    for (let i = range[0]; i <= range[1]; i++) list.push(i);
    return list;
  }

  function applyModeRanges(ranges) {
    if (!ranges) return;
    MODE_RANGES = Object.assign({}, MODE_RANGES, ranges);
    updateModePillLabels();
  }

  function applyModeRangesFromPaper(p) {
    if (!p || !p.groups) return;
    const ranges = {};
    let fullLo = Infinity;
    let fullHi = -Infinity;
    (p.groups || []).forEach((g) => {
      const pid = Number(g.passage);
      if (!pid || g.from == null || g.to == null) return;
      const key = "passage" + pid;
      if (!ranges[key]) ranges[key] = [g.from, g.to];
      else {
        ranges[key][0] = Math.min(ranges[key][0], g.from);
        ranges[key][1] = Math.max(ranges[key][1], g.to);
      }
      fullLo = Math.min(fullLo, g.from);
      fullHi = Math.max(fullHi, g.to);
    });
    if (fullLo !== Infinity) ranges.full = [fullLo, fullHi];
    applyModeRanges(ranges);
  }

  function updateModePillLabels() {
    if (!el.modePills) return;
    const names = {
      full: "Full test · 60 min",
      passage1: "Passage 1 only · 20 min",
      passage2: "Passage 2 only · 20 min",
      passage3: "Passage 3 only · 20 min",
    };
    el.modePills.querySelectorAll('input[name="mode"]').forEach((input) => {
      const lab = input.closest("label");
      if (!lab) return;
      let node = input.nextSibling;
      while (node) {
        const next = node.nextSibling;
        node.remove();
        node = next;
      }
      let text = names[input.value] || input.value;
      const range = MODE_RANGES[input.value];
      if (range) text += " · Q" + range[0] + "–" + range[1];
      input.after(document.createTextNode(" " + text));
    });
  }

  function selectedSetId() {
    if (el.promptSet && el.promptSet.value) return el.promptSet.value;
    return "set-a";
  }

  function passageForQuestion(q) {
    for (let id = 1; id <= 3; id++) {
      const range = MODE_RANGES["passage" + id];
      if (range && q >= range[0] && q <= range[1]) return id;
    }
    return 1;
  }

  function findPassage(id) {
    return (paper.passages || []).find((p) => p.id === id);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function formatDuration(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    if (sec < 60) return sec + "s";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + "min" + s + "s";
  }

  function emptyPartTimes() {
    return { 1: 0, 2: 0, 3: 0 };
  }

  function creditPartTime() {
    const now = Date.now();
    if (state.partTickAt == null) {
      state.partTickAt = now;
      return;
    }
    const started = state.partTickAt;
    if (!state.activePart || state.paused || !state.running || state.submitted) {
      state.partTickAt = now;
      return;
    }
    const delta = Math.floor((now - started) / 1000);
    if (delta > 0) {
      const id = state.activePart;
      state.partTimes[id] = (state.partTimes[id] || 0) + delta;
      state.partTickAt = started + delta * 1000;
    }
  }

  function setActivePart(id) {
    creditPartTime();
    state.activePart = id || 0;
  }

  function isAnswered(q) {
    const v = state.answers[q];
    return v != null && String(v).trim() !== "";
  }

  function formatInstruction(text) {
    return escapeHtml(text)
      .replace(/ONE WORD ONLY/g, "<span class=\"emph\">ONE WORD ONLY</span>")
      .replace(/NO MORE THAN TWO WORDS/g, "<span class=\"emph\">NO MORE THAN TWO WORDS</span>")
      .replace(/NO MORE THAN THREE WORDS/g, "<span class=\"emph\">NO MORE THAN THREE WORDS</span>")
      .replace(/A, B, C or D/g, "<span class=\"emph\">A, B, C or D</span>")
      .replace(/TWO letters/g, "<span class=\"emph\">TWO letters</span>")
      .replace(/A–H/g, "<span class=\"emph\">A–H</span>")
      .replace(/A–F/g, "<span class=\"emph\">A–F</span>")
      .replace(/A–E/g, "<span class=\"emph\">A–E</span>")
      .replace(/A–D/g, "<span class=\"emph\">A–D</span>")
      .replace(/A–C/g, "<span class=\"emph\">A–C</span>");
  }

  function renderTimer() {
    el.timer.textContent = formatTime(state.remaining);
    el.timer.classList.toggle("warn", state.remaining <= 300 && state.remaining > 60);
    el.timer.classList.toggle("danger", state.remaining <= 60);
  }

  function showBanner(msg, kind) {
    el.statusBanner.textContent = msg;
    el.statusBanner.className = "banner " + (kind || "info") + " reading-status";
    el.statusBanner.classList.remove("hidden");
  }

  function isQuestionLocked(q) {
    if (state.attemptReview) return true;
    if (state.resumeContinue && state.lockedQuestions && state.lockedQuestions[q]) return true;
    return false;
  }

  function lockAttr(q) {
    return isQuestionLocked(q) ? " disabled" : "";
  }

  function persistResume() {
    if (!state.resumeContinue || !state.resumeSid) return;
    const payload = {
      sid: state.resumeSid,
      answers: state.answers,
      flags: state.flags,
      passageHtml: snapshotPassageHtml(),
      questionHtml: snapshotQuestionHtml(),
      currentQ: state.currentQ,
      hlSeq: state.hlSeq,
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(RESUME_LS_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn("localStorage resume save failed", err);
    }
  }

  function loadResumePersist(sid) {
    try {
      const raw = localStorage.getItem(RESUME_LS_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (!saved || saved.sid !== sid) return null;
      return saved;
    } catch (err) {
      return null;
    }
  }

  function clearResumePersist() {
    try {
      localStorage.removeItem(RESUME_LS_KEY);
    } catch (err) {
      /* ignore */
    }
  }

  function persist() {
    if (state.attemptReview) return;
    if (state.resumeContinue) {
      persistResume();
      return;
    }
    if (!state.running || state.submitted) return;
    creditPartTime();
    const payload = {
      running: true,
      mode: state.mode,
      setId: state.setId,
      name: state.name,
      remaining: state.remaining,
      duration: state.duration,
      pausedTotal: state.pausedTotal,
      paused: state.paused,
      savedAt: Date.now(),
      allowPause: state.allowPause,
      answers: state.answers,
      flags: state.flags,
      currentQ: state.currentQ,
      passageHtml: snapshotPassageHtml(),
      questionHtml: snapshotQuestionHtml(),
      partTimes: Object.assign({}, state.partTimes),
      activePart: state.activePart,
      hlSeq: state.hlSeq,
      warned5: state.warned5,
      warned1: state.warned1,
      extendedOnce: !!state.extendedOnce,
      timeUpPromptOpen: !!state.timeUpPromptOpen,
    };
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn("localStorage save failed", err);
    }
  }

  function clearPersist() {
    try {
      localStorage.removeItem(LS_KEY);
    } catch (err) {
      /* ignore */
    }
  }

  function loadPersist() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function snapshotPassageHtml() {
    const map = Object.assign({}, state.passageHtml);
    if (state.currentPassage && el.passageBody) {
      map[state.currentPassage] = el.passageBody.innerHTML;
    }
    return map;
  }

  function snapshotQuestionHtml() {
    if (el.questionScroll) return el.questionScroll.innerHTML;
    return state.questionHtml || "";
  }

  function syncAnswersToInputs() {
    state.questions.forEach((q) => {
      const val = state.answers[q] != null ? String(state.answers[q]) : "";
      const input = document.getElementById("ans-" + q);
      if (input) {
        input.value = val;
        return;
      }
      const radios = el.questionScroll
        ? el.questionScroll.querySelectorAll('input[type="radio"][data-q="' + q + '"]')
        : [];
      radios.forEach((r) => {
        r.checked = r.value === val || r.value === val.toUpperCase();
      });
    });
  }

  function restoreQuestionHtml(html) {
    if (!html || !el.questionScroll) return false;
    el.questionScroll.innerHTML = html;
    syncAnswersToInputs();
    bindQuestionInputs();
    checkMatchingDups();
    updateCurrentHighlight();
    return true;
  }

  function passageParagraphHtml(p) {
    const lettered = !!(p && p.lettered);
    let letterIndex = 0;
    return (p.paragraphs || [])
      .map((para) => {
        if (para && typeof para === "object") {
          const heading = para.heading;
          if (heading) {
            return '<h3 class="passage-subheading">' + escapeHtml(heading) + "</h3>";
          }
          return "";
        }
        const body = escapeHtml(para == null ? "" : String(para));
        if (!lettered) return "<p>" + body + "</p>";
        const letter = String.fromCharCode(65 + letterIndex);
        letterIndex += 1;
        return (
          "<p><strong class=\"para-label\">" +
          letter +
          "</strong> " +
          body +
          "</p>"
        );
      })
      .join("");
  }

  function renderPassage(id, forceClean) {
    if (state.resumeContinue && (forceClean || !state.passageHtml[id])) {
      const p = findPassage(id);
      if (!p) return;
      if (state.currentPassage && el.passageBody && state.currentPassage !== id) {
        state.passageHtml[state.currentPassage] = el.passageBody.innerHTML;
      }
      state.currentPassage = id;
      setActivePart(id);
      el.passageLabel.textContent = p.label || ("Reading Passage " + id);
      el.passageGuidance.textContent = p.time_guidance || "";
      el.passageTitle.textContent = p.title || "";
      el.passageBody.innerHTML = passageParagraphHtml(p);
      applyReviewHighlightsTo(el.passageBody, reviewHighlightTexts("passage", id));
      state.passageHtml[id] = el.passageBody.innerHTML;
      el.passageScroll.scrollTop = 0;
      return;
    }
    if (state.attemptReview) {
      const p = findPassage(id);
      if (!p) return;
      state.currentPassage = id;
      setActivePart(id);
      el.passageLabel.textContent = p.label || ("Reading Passage " + id);
      el.passageGuidance.textContent = p.time_guidance || "";
      el.passageTitle.textContent = p.title || "";
      el.passageBody.innerHTML = passageParagraphHtml(p);
      applyReviewHighlightsTo(el.passageBody, reviewHighlightTexts("passage", id));
      el.passageScroll.scrollTop = 0;
      return;
    }
    if (state.currentPassage && el.passageBody && state.currentPassage !== id) {
      state.passageHtml[state.currentPassage] = el.passageBody.innerHTML;
    }
    const p = findPassage(id);
    if (!p) return;
    state.currentPassage = id;
    setActivePart(id);
    el.passageLabel.textContent = p.label || ("Reading Passage " + id);
    el.passageGuidance.textContent = p.time_guidance || "";
    el.passageTitle.textContent = p.title || "";
    if (!forceClean && state.passageHtml[id]) {
      el.passageBody.innerHTML = state.passageHtml[id];
    } else {
      el.passageBody.innerHTML = passageParagraphHtml(p);
    }
    el.passageScroll.scrollTop = 0;
  }

  function renderBlank(q) {
    const val = escapeHtml(state.answers[q] || "");
    return (
      '<span class="blank" data-q="' +
      q +
      '"><span class="qnum">' +
      q +
      '</span><input type="text" id="ans-' +
      q +
      '" data-q="' +
      q +
      '" value="' +
      val +
      '" maxlength="40" autocomplete="off" spellcheck="false" aria-label="Question ' +
      q +
      '"' +
      lockAttr(q) +
      " /></span>"
    );
  }

  function renderParts(parts, selectOptions) {
    return (parts || [])
      .map((part) => {
        if (part && typeof part === "object" && part.q) {
          if (selectOptions && selectOptions.length) return renderSelect(part.q, selectOptions);
          return renderBlank(part.q);
        }
        return escapeHtml(part == null ? "" : String(part));
      })
      .join("");
  }

  function renderNotes(notes) {
    let html = '<div class="notes-box">';
    if (notes.title) html += '<div class="notes-title">' + escapeHtml(notes.title) + "</div>";
    (notes.sections || []).forEach((sec) => {
      if (sec.heading) html += '<div class="notes-heading">' + escapeHtml(sec.heading) + "</div>";
      html += "<ul>";
      (sec.items || []).forEach((item) => {
        html += "<li>";
        if (item.parts) html += renderParts(item.parts);
        else if (item.text) html += escapeHtml(item.text);
        if (item.children && item.children.length) {
          html += "<ul>";
          item.children.forEach((ch) => {
            html += "<li>" + renderParts(ch.parts || []) + "</li>";
          });
          html += "</ul>";
        }
        html += "</li>";
      });
      html += "</ul>";
    });
    html += "</div>";
    return html;
  }

  function renderLegend(legend) {
    let html = '<div class="legend-box">';
    (legend || []).forEach((row) => {
      html +=
        '<div class="legend-row"><span class="val">' +
        escapeHtml(row.value) +
        '</span><span>' +
        escapeHtml(row.meaning) +
        "</span></div>";
    });
    html += "</div>";
    return html;
  }

  function renderSelect(q, options) {
    const cur = (state.answers[q] || "").toUpperCase();
    let html =
      '<select class="q-select" id="ans-' +
      q +
      '" data-q="' +
      q +
      '" aria-label="Question ' +
      q +
      '"' +
      lockAttr(q) +
      ">";
    html += '<option value="">Select…</option>';
    options.forEach((opt) => {
      const sel = cur === String(opt).toUpperCase() ? " selected" : "";
      html += '<option value="' + opt + '"' + sel + ">" + opt + "</option>";
    });
    html += "</select>";
    return html;
  }

  function renderTfngLike(group) {
    const opts = (group.legend || []).map((r) => r.value);
    let html = "";
    (group.items || []).forEach((item) => {
      if (!state.questions.includes(item.q)) return;
      html +=
        '<div class="q-item" id="q-' +
        item.q +
        '" data-q="' +
        item.q +
        '"><div class="q-stem"><span class="q-no">' +
        item.q +
        '</span><span class="q-stem-text">' +
        escapeHtml(item.stem) +
        "</span></div>" +
        renderSelect(item.q, opts) +
        "</div>";
    });
    return html;
  }

  function renderMcq(group) {
    let html = "";
    (group.items || []).forEach((item) => {
      if (!state.questions.includes(item.q)) return;
      const cur = (state.answers[item.q] || "").toUpperCase();
      html +=
        '<div class="q-item" id="q-' +
        item.q +
        '" data-q="' +
        item.q +
        '"><div class="q-stem"><span class="q-no">' +
        item.q +
        '</span><span class="q-stem-text">' +
        escapeHtml(item.stem) +
        "</span></div><ul class='mcq-options'>";
      Object.keys(item.options || {}).forEach((letter) => {
        const checked = cur === letter ? " checked" : "";
        html +=
          "<li><label><input type='radio' name='q" +
          item.q +
          "' value='" +
          letter +
          "' data-q='" +
          item.q +
          "'" +
          checked +
          lockAttr(item.q) +
          " /><span class='mcq-letter'>" +
          letter +
          "</span><span>" +
          escapeHtml(item.options[letter]) +
          "</span></label></li>";
      });
      html += "</ul></div>";
    });
    return html;
  }

  function renderMatching(group) {
    let html = '<div class="endings-box"><ol>';
    Object.keys(group.endings || {}).forEach((letter) => {
      html +=
        '<li><span class="end-letter">' +
        letter +
        "</span><span>" +
        escapeHtml(group.endings[letter]) +
        "</span></li>";
    });
    html += "</ol></div>";
    const letters = Object.keys(group.endings || {});
    (group.items || []).forEach((item) => {
      if (!state.questions.includes(item.q)) return;
      html +=
        '<div class="q-item" id="q-' +
        item.q +
        '" data-q="' +
        item.q +
        '"><div class="q-stem"><span class="q-no">' +
        item.q +
        '</span><span class="q-stem-text">' +
        escapeHtml(item.stem) +
        "</span></div>" +
        renderSelect(item.q, letters) +
        '<div class="dup-hint">This ending is already used. In the real test each letter is usually used once.</div></div>';
    });
    return html;
  }

  function renderSummary(group) {
    const summary = group && group.summary ? group.summary : group || {};
    const options = (group && group.options) || summary.options;
    let html = "";
    if (options) {
      html += '<div class="endings-box features-box">';
      if (group && group.box_title) {
        html += '<div class="endings-title">' + escapeHtml(group.box_title) + "</div>";
      }
      html += "<ol>";
      Object.keys(options).forEach((letter) => {
        html +=
          '<li><span class="end-letter">' +
          letter +
          "</span><span>" +
          escapeHtml(options[letter]) +
          "</span></li>";
      });
      html += "</ol></div>";
    }
    html += '<div class="summary-box">';
    if (summary && summary.title) {
      html += '<div class="summary-title">' + escapeHtml(summary.title) + "</div>";
    }
    const letters = options ? Object.keys(options) : null;
    html += '<div class="summary-text">' + renderParts((summary && summary.parts) || [], letters) + "</div>";
    html += "</div>";
    return html;
  }

  function cellParts(cell) {
    if (Array.isArray(cell)) return cell;
    if (cell && typeof cell === "object" && cell.parts) return cell.parts;
    return [cell == null ? "" : cell];
  }

  function renderTable(table) {
    let html = '<div class="table-box"><table class="completion-table">';
    const headers = (table && table.headers) || [];
    if (headers.length) {
      html += "<thead><tr>";
      headers.forEach((h) => {
        html += "<th>" + escapeHtml(h) + "</th>";
      });
      html += "</tr></thead>";
    }
    html += "<tbody>";
    ((table && table.rows) || []).forEach((row) => {
      const cells = Array.isArray(row) ? row : (row && row.cells) || [];
      html += "<tr>";
      cells.forEach((cell) => {
        html += "<td>" + renderParts(cellParts(cell)) + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table></div>";
    return html;
  }

  function chosenPairLetters(from, to) {
    return [state.answers[from], state.answers[to]]
      .map((v) => (v || "").toString().toUpperCase())
      .filter(Boolean);
  }

  function renderChooseTwo(group) {
    const from = group.from;
    const to = group.to;
    const selected = chosenPairLetters(from, to);
    const ro = isQuestionLocked(from) || isQuestionLocked(to) ? " disabled" : "";
    const options = group.options || {};
    let html =
      '<div class="choose-two-box q-item" id="q-' +
      from +
      '" data-q="' +
      from +
      '" data-from="' +
      from +
      '" data-to="' +
      to +
      '"><div class="choose-two-stem"><span class="q-no">' +
      from +
      "–" +
      to +
      '</span><span class="q-stem-text">' +
      escapeHtml(group.stem || "") +
      '</span></div><ul class="mcq-options choose-two-options">';
    Object.keys(options).forEach((letter) => {
      const id = "ans-" + from + "-" + to + "-" + letter;
      const chk = selected.indexOf(letter) >= 0 ? " checked" : "";
      html +=
        "<li><label for='" +
        id +
        "'><input type='checkbox' id='" +
        id +
        "' data-pair-from='" +
        from +
        "' data-pair-to='" +
        to +
        "' value='" +
        escapeHtml(letter) +
        "'" +
        chk +
        ro +
        " /><span class='mcq-letter'>" +
        escapeHtml(letter) +
        "</span><span>" +
        escapeHtml(options[letter]) +
        "</span></label></li>";
    });
    html += "</ul></div>";
    return html;
  }

  function renderFeatureMatching(group) {
    let html = '<div class="endings-box features-box">';
    if (group.box_title) {
      html += '<div class="endings-title">' + escapeHtml(group.box_title) + "</div>";
    }
    html += "<ol>";
    Object.keys(group.options || {}).forEach((letter) => {
      html +=
        '<li><span class="end-letter">' +
        letter +
        "</span><span>" +
        escapeHtml(group.options[letter]) +
        "</span></li>";
    });
    html += "</ol></div>";
    const letters = Object.keys(group.options || {});
    (group.items || []).forEach((item) => {
      if (!state.questions.includes(item.q)) return;
      html +=
        '<div class="q-item" id="q-' +
        item.q +
        '" data-q="' +
        item.q +
        '"><div class="q-stem"><span class="q-no">' +
        item.q +
        '</span><span class="q-stem-text">' +
        escapeHtml(item.stem) +
        "</span></div>" +
        renderSelect(item.q, letters);
      if (group.type === "matching_headings") {
        html += '<div class="dup-hint">This heading is already used. In the real test each heading is usually used once.</div>';
      }
      html += "</div>";
    });
    return html;
  }

  function matchingInfoLetters(group) {
    const passage = findPassage(group.passage);
    const paras = (passage && passage.paragraphs) || [];
    if (passage && passage.lettered && paras.length) {
      const count = paras.filter((para) => typeof para === "string").length;
      const letters = [];
      for (let i = 0; i < count; i++) letters.push(String.fromCharCode(65 + i));
      if (letters.length) return letters;
    }
    const letters = [];
    for (let i = 0; i < 8; i++) letters.push(String.fromCharCode(65 + i));
    return letters;
  }

  function renderMatchingInfo(group) {
    const letters = matchingInfoLetters(group);
    let html = "";
    (group.items || []).forEach((item) => {
      if (!state.questions.includes(item.q)) return;
      html +=
        '<div class="q-item" id="q-' +
        item.q +
        '" data-q="' +
        item.q +
        '"><div class="q-stem"><span class="q-no">' +
        item.q +
        '</span><span class="q-stem-text">' +
        escapeHtml(item.stem) +
        "</span></div>" +
        renderSelect(item.q, letters) +
        "</div>";
    });
    return html;
  }

  function renderQuestions() {
    const groups = paper.groups || [];
    let html = "";
    groups.forEach((g) => {
      const overlap = state.questions.some((q) => q >= g.from && q <= g.to);
      if (!overlap) return;
      html += '<section class="q-group" data-group="' + escapeHtml(g.id) + '">';
      html += '<h3 class="q-group-heading">' + escapeHtml(g.heading) + "</h3>";
      html += '<div class="q-instructions">';
      (g.instructions || []).forEach((line) => {
        html += "<p>" + formatInstruction(line) + "</p>";
      });
      html += "</div>";
      if (g.type === "notes") html += renderNotes(g.notes || {});
      else if (g.type === "summary") html += renderSummary(g);
      else if (g.type === "table") html += renderTable(g.table || {});
      else if (g.type === "choose_two") html += renderChooseTwo(g);
      else if (g.type === "tfng" || g.type === "ynng") {
        html += renderLegend(g.legend);
        html += renderTfngLike(g);
      } else if (g.type === "mcq") html += renderMcq(g);
      else if (g.type === "matching_endings") html += renderMatching(g);
      else if (g.type === "matching_features" || g.type === "matching_headings") html += renderFeatureMatching(g);
      else if (g.type === "matching_info") html += renderMatchingInfo(g);
      html += "</section>";
    });
    el.questionScroll.innerHTML = html;
    bindQuestionInputs();
    checkMatchingDups();
    if (state.attemptReview) {
      applyReviewHighlightsTo(el.questionScroll, reviewHighlightTexts("questions"));
      decorateReviewKeys();
    } else if (state.resumeContinue) {
      applyReviewHighlightsTo(el.questionScroll, reviewHighlightTexts("questions"));
    }
    updateCurrentHighlight();
  }

  function bindQuestionInputs() {
    el.questionScroll.querySelectorAll("input[data-q], select[data-q]").forEach((node) => {
      const handler = () => {
        if (state.attemptReview) return;
        const q = Number(node.getAttribute("data-q"));
        if (isQuestionLocked(q)) return;
        let val = "";
        if (node.type === "radio") {
          if (!node.checked) return;
          val = node.value;
        } else {
          val = node.value;
        }
        state.answers[q] = val;
        setCurrent(q, false);
        checkMatchingDups();
        updatePalette();
        persist();
      };
      node.addEventListener("input", handler);
      node.addEventListener("change", handler);
      node.addEventListener("focus", () => setCurrent(Number(node.getAttribute("data-q")), false));
    });
    el.questionScroll.querySelectorAll(".q-item").forEach((item) => {
      item.addEventListener("click", () => {
        const q = Number(item.getAttribute("data-q"));
        if (q) setCurrent(q, false);
      });
    });
    bindChooseTwo();
  }

  function bindChooseTwo() {
    if (!el.questionScroll) return;
    el.questionScroll.querySelectorAll("input[type=checkbox][data-pair-from]").forEach((node) => {
      node.addEventListener("change", () => {
        if (state.attemptReview) return;
        const from = Number(node.getAttribute("data-pair-from"));
        const to = Number(node.getAttribute("data-pair-to"));
        if (isQuestionLocked(from) || isQuestionLocked(to)) return;
        const box = node.closest(".choose-two-box");
        if (!box) return;
        const boxes = Array.prototype.slice.call(box.querySelectorAll("input[type=checkbox]"));
        if (node.checked) node.setAttribute("data-picked-at", String(Date.now()));
        else node.removeAttribute("data-picked-at");
        let checked = boxes.filter((b) => b.checked);
        if (checked.length > 2) {
          checked.sort(function (a, b) {
            return Number(a.getAttribute("data-picked-at") || 0) - Number(b.getAttribute("data-picked-at") || 0);
          });
          const drop = checked.find((b) => b !== node) || checked[0];
          drop.checked = false;
          drop.removeAttribute("data-picked-at");
          checked = boxes.filter((b) => b.checked);
        }
        const letters = checked.map((b) => b.value);
        state.answers[from] = letters[0] || "";
        state.answers[to] = letters[1] || "";
        setCurrent(from, false);
        updatePalette();
        persist();
      });
      node.addEventListener("focus", () => setCurrent(Number(node.getAttribute("data-pair-from")), false));
    });
  }

  function matchingOnceGroups() {
    return (paper.groups || []).filter((x) => x.type === "matching_endings" || x.type === "matching_headings");
  }

  function checkMatchingDups() {
    matchingOnceGroups().forEach((g) => {
      const qs = state.questions.filter((q) => q >= g.from && q <= g.to);
      const used = {};
      qs.forEach((q) => {
        const v = String(state.answers[q] || "").trim().toUpperCase();
        if (!v) return;
        (used[v] || (used[v] = [])).push(q);
      });
      qs.forEach((q) => {
        const item = document.getElementById("q-" + q);
        const sel = item ? item.querySelector("select") : null;
        const v = String(state.answers[q] || "").trim().toUpperCase();
        const dup = !!(v && used[v] && used[v].length > 1);
        if (sel) sel.classList.toggle("dup-warn", dup);
        if (item) item.classList.toggle("select-warn", dup);
      });
    });
  }

  function renderPalette() {
    const qs = state.questions;
    let html = "";
    qs.forEach((q, i) => {
      const prev = qs[i - 1];
      if (prev && passageForQuestion(q) !== passageForQuestion(prev)) {
        html += '<span class="pal-sep" aria-hidden="true"></span>';
      }
      html +=
        '<button type="button" class="pal-btn" data-q="' +
        q +
        '" id="pal-' +
        q +
        '" aria-label="Question ' +
        q +
        '">' +
        q +
        "</button>";
    });
    el.paletteNums.innerHTML = html;
    el.paletteNums.querySelectorAll(".pal-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        leaveReview();
        setCurrent(Number(btn.getAttribute("data-q")), true);
        showMobilePane("questions");
      });
    });
    updatePalette();
  }

  function reviewNavList() {
    if (state.attemptReview && state.mistakesOnly && state.reviewMistakeQs.length) {
      return state.reviewMistakeQs;
    }
    return state.questions;
  }

  function updatePalette() {
    state.questions.forEach((q) => {
      const btn = document.getElementById("pal-" + q);
      if (!btn) return;
      btn.classList.toggle("current", q === state.currentQ);
      btn.classList.toggle("answered", isAnswered(q));
      btn.classList.toggle("flagged", !!state.flags[q]);
      if (state.attemptReview) {
        const row = state.reviewByQ[q];
        const ok = !!(row && row.ok);
        btn.classList.toggle("rev-ok", ok);
        btn.classList.toggle("rev-bad", !ok);
      }
    });
    el.btnFlag.classList.toggle("flagged", !!state.flags[state.currentQ]);
    el.btnFlag.textContent = state.flags[state.currentQ] ? "Flagged" : "Flag";
    const nav = reviewNavList();
    const idx = nav.indexOf(state.currentQ);
    el.btnPrev.disabled = idx <= 0;
    el.btnNext.disabled = idx < 0 || idx >= nav.length - 1;
  }

  function updateCurrentHighlight() {
    el.questionScroll.querySelectorAll(".q-item").forEach((item) => {
      const from = Number(item.getAttribute("data-from") || item.getAttribute("data-q"));
      const to = Number(item.getAttribute("data-to") || item.getAttribute("data-q"));
      const on = state.currentQ >= from && state.currentQ <= to;
      item.classList.toggle("current", on);
    });
  }


  function scrollQuestionIntoView(q) {
    const pane = el.questionScroll;
    if (!pane) return;
    const item =
      document.getElementById("q-" + q) ||
      document.getElementById("ans-" + q) ||
      (el.questionScroll &&
        el.questionScroll.querySelector(
          '.choose-two-box[data-from="' + q + '"], .choose-two-box[data-to="' + q + '"]'
        ));
    if (!item) return;
    const group = item.closest(".q-group");
    let target = item;
    if (group) {
      const first = group.querySelector("[data-q]");
      if (first && Number(first.getAttribute("data-q")) === q) target = group;
    }
    const top =
      target.getBoundingClientRect().top -
      pane.getBoundingClientRect().top +
      pane.scrollTop -
      8;
    pane.scrollTo({ top: Math.max(0, top), behavior: "auto" });
  }

  function setCurrent(q, scroll) {
    if (!state.questions.includes(q)) return;
    const needPassage = passageForQuestion(q);
    if (needPassage !== state.currentPassage) renderPassage(needPassage);
    state.currentQ = q;
    updateCurrentHighlight();
    updatePalette();
    if (scroll) {
      scrollQuestionIntoView(q);
      const input = document.getElementById("ans-" + q);
      if (input && typeof input.focus === "function") {
        try {
          input.focus({ preventScroll: true });
        } catch (err) {
          input.focus();
        }
      }
    }
    persist();
  }

  function showMobilePane(which) {
    el.exam.classList.toggle("show-passage", which === "passage");
    el.exam.classList.toggle("show-questions", which === "questions");
    el.paneToggle.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-pane") === which);
    });
  }

  el.paneToggle.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-pane]");
    if (!btn) return;
    showMobilePane(btn.getAttribute("data-pane"));
  });

  function startSplitter() {
    let dragging = false;
    el.splitter.addEventListener("mousedown", (e) => {
      e.preventDefault();
      dragging = true;
      el.splitter.classList.add("dragging");
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    });
    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const rect = el.readingSplit.getBoundingClientRect();
      const min = 240;
      let x = e.clientX - rect.left;
      x = Math.max(min, Math.min(rect.width - min - 6, x));
      el.passagePane.style.flex = "0 0 " + x + "px";
      el.passagePane.style.width = x + "px";
    });
    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      el.splitter.classList.remove("dragging");
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    });
  }

  const UNHIGHLIGHTABLE = "input, textarea, select, button, option";

  function highlightRoots() {
    return [el.passageBody, el.questionScroll].filter(Boolean);
  }

  function nodeIsControl(node) {
    const eln = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!eln || typeof eln.closest !== "function") return true;
    return !!eln.closest(UNHIGHLIGHTABLE);
  }

  function rangeTouchesControl(range) {
    if (nodeIsControl(range.startContainer) || nodeIsControl(range.endContainer)) {
      return true;
    }
    const root = range.commonAncestorContainer;
    const eln = root.nodeType === 1 ? root : root.parentElement;
    if (!eln || !eln.querySelectorAll) return false;
    const controls = eln.querySelectorAll(UNHIGHLIGHTABLE);
    for (let i = 0; i < controls.length; i++) {
      try {
        if (range.intersectsNode(controls[i])) return true;
      } catch (err) {
        /* ignore */
      }
    }
    return false;
  }

  function selectionInHighlightable() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!String(range).trim()) return null;
    const ancestor = range.commonAncestorContainer;
    const node = ancestor.nodeType === 1 ? ancestor : ancestor.parentElement;
    if (!node || typeof node.closest !== "function") return null;
    const root = node.closest("#passageBody, #questionScroll");
    if (!root) return null;
    if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
    if (rangeTouchesControl(range)) return null;
    return { sel, range, root };
  }

  function hideHlMenu() {
    el.hlMenu.classList.add("hidden");
  }

  function showHlMenuNear(clientX, clientY) {
    el.hlMenu.classList.remove("hidden");
    const x = Math.min(clientX, window.innerWidth - 160);
    const y = Math.min(clientY, window.innerHeight - 120);
    el.hlMenu.style.left = x + "px";
    el.hlMenu.style.top = y + "px";
  }

  function applyHighlight(range) {
    if (state.attemptReview) return null;
    const mark = document.createElement("mark");
    mark.className = "hl";
    state.hlSeq += 1;
    mark.dataset.hid = String(state.hlSeq);
    try {
      range.surroundContents(mark);
    } catch (err) {
      mark.appendChild(range.extractContents());
      range.insertNode(mark);
    }
    window.getSelection().removeAllRanges();
    persist();
    return mark;
  }

  function unwrapMark(mark) {
    if (!mark || !mark.parentNode) return;
    const parent = mark.parentNode;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  }

  function marksInRange(range) {
    const marks = [];
    highlightRoots().forEach((root) => {
      root.querySelectorAll("mark.hl").forEach((m) => {
        try {
          if (range.intersectsNode(m)) marks.push(m);
        } catch (err) {
          /* ignore */
        }
      });
    });
    return marks;
  }

  function activeMark() {
    for (const root of highlightRoots()) {
      const found = root.querySelector("mark.hl[data-active='1']");
      if (found) return found;
    }
    return null;
  }

  function doHighlight() {
    if (state.attemptReview) return;
    const ctx = selectionInHighlightable();
    if (!ctx) return;
    applyHighlight(ctx.range);
    hideHlMenu();
  }

  function doClearHighlight() {
    if (state.attemptReview) return;
    const ctx = selectionInHighlightable();
    if (ctx) {
      marksInRange(ctx.range).forEach(unwrapMark);
      window.getSelection().removeAllRanges();
    } else {
      const focused = activeMark();
      if (focused) unwrapMark(focused);
    }
    hideHlMenu();
    persist();
  }

  function openNoteModal(mark, range) {
    state.pendingNoteMark = mark || null;
    state.pendingNoteRange = range || null;
    el.noteText.value = mark && mark.dataset.note ? mark.dataset.note : "";
    el.noteModal.classList.remove("hidden");
    el.noteText.focus();
  }

  function closeNoteModal() {
    el.noteModal.classList.add("hidden");
    state.pendingNoteMark = null;
    state.pendingNoteRange = null;
  }

  function attachNoteToMark(mark, text) {
    const note = (text || "").trim();
    if (!note) {
      delete mark.dataset.note;
      mark.classList.remove("has-note");
      const dot = mark.querySelector(".note-dot");
      if (dot) dot.remove();
      mark.removeAttribute("title");
      return;
    }
    mark.dataset.note = note;
    mark.classList.add("has-note");
    mark.setAttribute("title", note);
    if (!mark.querySelector(".note-dot")) {
      const dot = document.createElement("span");
      dot.className = "note-dot";
      dot.setAttribute("aria-hidden", "true");
      mark.appendChild(dot);
    }
  }

  function doAddNote() {
    if (state.attemptReview) return;
    hideHlMenu();
    const active = activeMark();
    const ctx = selectionInHighlightable();
    if (active && (!ctx || ctx.range.intersectsNode(active))) {
      openNoteModal(active, null);
      return;
    }
    if (ctx) {
      openNoteModal(null, ctx.range);
      return;
    }
    if (active) openNoteModal(active, null);
  }

  el.btnHighlight.addEventListener("click", doHighlight);
  el.btnClearHighlight.addEventListener("click", doClearHighlight);
  el.btnAddNote.addEventListener("click", doAddNote);

  function onHighlightableMouseUp(e) {
    setTimeout(() => {
      const ctx = selectionInHighlightable();
      if (!ctx) {
        hideHlMenu();
        return;
      }
      showHlMenuNear(e.clientX + 8, e.clientY + 8);
    }, 0);
  }

  function onHighlightableClick(e) {
    const root = e.currentTarget;
    const mark = e.target.closest("mark.hl");
    root.querySelectorAll("mark.hl").forEach((m) => m.removeAttribute("data-active"));
    highlightRoots().forEach((other) => {
      if (other !== root) other.querySelectorAll("mark.hl").forEach((m) => m.removeAttribute("data-active"));
    });
    if (mark && root.contains(mark)) {
      mark.dataset.active = "1";
      if (mark.classList.contains("has-note") && !selectionInHighlightable()) {
        openNoteModal(mark, null);
      }
    }
  }

  el.passageBody.addEventListener("mouseup", onHighlightableMouseUp);
  el.questionScroll.addEventListener("mouseup", onHighlightableMouseUp);
  el.passageBody.addEventListener("click", onHighlightableClick);
  el.questionScroll.addEventListener("click", onHighlightableClick);

  el.hlMenu.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const act = btn.getAttribute("data-act");
    if (act === "highlight") doHighlight();
    else if (act === "clear") doClearHighlight();
    else if (act === "note") doAddNote();
  });

  document.addEventListener("mousedown", (e) => {
    if (!el.hlMenu.contains(e.target)) hideHlMenu();
  });

  el.btnNoteSave.addEventListener("click", () => {
    let mark = state.pendingNoteMark;
    if (!mark && state.pendingNoteRange) {
      mark = applyHighlight(state.pendingNoteRange);
    }
    if (mark) attachNoteToMark(mark, el.noteText.value);
    closeNoteModal();
    persist();
  });
  el.btnNoteCancel.addEventListener("click", closeNoteModal);

  function unansweredCount() {
    return state.questions.filter((q) => !isAnswered(q)).length;
  }

  function flaggedCount() {
    return state.questions.filter((q) => state.flags[q]).length;
  }

  function renderReview() {
    const rows = state.questions
      .map((q) => {
        const answered = isAnswered(q);
        const flagged = !!state.flags[q];
        return (
          '<button type="button" class="review-row" data-q="' +
          q +
          '"><span class="rv-q">Q' +
          q +
          '</span><span class="rv-preview">' +
          (answered ? escapeHtml(String(state.answers[q])) : "—") +
          '</span><span class="rv-status ' +
          (answered ? "answered" : "unanswered") +
          '">' +
          (answered ? "Answered" : "Not answered") +
          '</span><span class="rv-flag">' +
          (flagged ? "⚑ Flagged" : "") +
          "</span></button>"
        );
      })
      .join("");
    el.reviewList.innerHTML = rows;
    el.reviewList.querySelectorAll(".review-row").forEach((row) => {
      row.addEventListener("click", () => {
        const q = Number(row.getAttribute("data-q"));
        leaveReview();
        setCurrent(q, true);
        showMobilePane("questions");
      });
    });
  }

  function enterReview() {
    state.reviewing = true;
    document.body.classList.add("reviewing");
    el.reviewScreen.classList.remove("hidden");
    renderReview();
    el.btnReview.textContent = "Questions";
  }

  function leaveReview() {
    if (!state.reviewing) return;
    state.reviewing = false;
    document.body.classList.remove("reviewing");
    el.reviewScreen.classList.add("hidden");
    el.btnReview.textContent = "Review";
  }

  function toggleReview() {
    if (state.reviewing) leaveReview();
    else enterReview();
  }

  function currentSetId() {
    return state.setId || (paper && paper.id) || selectedSetId() || "";
  }

  function isReadingSetC() {
    return currentSetId() === SET_C_ID;
  }

  function canOfferSetCExtension() {
    return isReadingSetC() && !state.extendedOnce && !state.attemptReview && !state.resumeContinue && !state.submitted;
  }

  function setCExtendPreviewSeconds() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get(SET_C_EXTEND_PREVIEW_PARAM) === "1") return SET_C_EXTEND_PREVIEW_SECONDS;
    } catch (err) {
      /* ignore */
    }
    return null;
  }

  function hideTimeUpModal() {
    state.timeUpPromptOpen = false;
    if (el.timeUpModal) el.timeUpModal.classList.add("hidden");
  }

  function showTimeUpModal() {
    if (!el.timeUpModal) return;
    el.timeUpModal.classList.remove("hidden");
    if (el.btnExtendTime) el.btnExtendTime.focus();
  }

  function offerSetCExtension() {
    if (!canOfferSetCExtension()) return false;
    if (state.timeUpPromptOpen && el.timeUpModal && !el.timeUpModal.classList.contains("hidden")) {
      return true;
    }
    state.remaining = 0;
    state.timeUpPromptOpen = true;
    renderTimer();
    persist();
    showBanner("时间到了。请选择加时 30 分钟继续答题，或现在交卷。", "warn");
    showTimeUpModal();
    return true;
  }

  function extendSetCTime() {
    if (state.submitted || state.attemptReview) return;
    if (state.extendedOnce || !isReadingSetC()) return;
    state.extendedOnce = true;
    state.timeUpPromptOpen = false;
    state.remaining = Math.max(0, state.remaining) + SET_C_EXTEND_SECONDS;
    state.duration = (Number(state.duration) || 0) + SET_C_EXTEND_SECONDS;
    hideTimeUpModal();
    showBanner("已加时 30 分钟，请继续留在本页答题。答案和划线都还在。", "info");
    renderTimer();
    persist();
    if (state.running && !state.paused && !state.tickId) {
      state.tickId = setInterval(tick, 1000);
    }
  }

  function submitFromTimeUpModal() {
    if (state.submitted || state.attemptReview) return;
    hideTimeUpModal();
    submitAnswers(false);
  }

  function handleTimeUp() {
    state.remaining = 0;
    renderTimer();
    if (offerSetCExtension()) return;
    showBanner("Time is up. Submitting now…", "warn");
    submitAnswers(true);
  }

  function stopTick() {
    if (state.tickId) {
      clearInterval(state.tickId);
      state.tickId = null;
    }
  }

  function tick() {
    if (!state.running || state.paused || state.submitted) return;
    if (state.timeUpPromptOpen) return;
    creditPartTime();
    state.remaining -= 1;
    renderTimer();
    if (state.remaining % 5 === 0) persist();
    if (!state.warned5 && state.remaining === 300) {
      state.warned5 = true;
      showBanner("5 minutes remaining. Check any unanswered questions.", "warn");
    }
    if (!state.warned1 && state.remaining === 60) {
      state.warned1 = true;
      if (canOfferSetCExtension()) {
        showBanner("还剩 1 分钟。时间到后可以选择加时 30 分钟继续答题，或现在交卷。", "warn");
      } else {
        showBanner("1 minute remaining. The test will be submitted automatically when time is up.", "warn");
      }
    }
    if (state.remaining <= 0) {
      handleTimeUp();
    }
  }

  function enterExamChrome() {
    document.body.classList.add("exam-on");
    el.setup.classList.add("hidden");
    el.done.classList.add("hidden");
    el.exam.classList.remove("hidden");
    if (el.footer) el.footer.classList.add("hidden");
    el.statusBanner.classList.add("hidden");
    showMobilePane("passage");
  }

  function leaveExamChrome() {
    hideTimeUpModal();
    document.body.classList.remove("exam-on", "reviewing", "resume-continue");
    el.exam.classList.add("hidden");
    if (el.footer) el.footer.classList.remove("hidden");
    el.btnPause.classList.add("hidden");
    el.timer.textContent = "--:--";
    el.timer.classList.remove("warn", "danger");
    el.modeLabel.textContent = "Ready";
    setSubmitButtonsDisabled(false);
  }

  function beginFromState() {
    enterExamChrome();
    renderPassage(passageForQuestion(state.currentQ), false);
    renderQuestions();
    if (state.questionHtml) restoreQuestionHtml(state.questionHtml);
    if (!state.paused) state.partTickAt = Date.now();
    else state.partTickAt = null;
    renderPalette();
    setCurrent(state.currentQ, true);
    el.modeLabel.textContent = MODE_LABELS[state.mode] || state.mode;
    el.btnPause.classList.toggle("hidden", !state.allowPause);
    el.btnPause.textContent = state.paused ? "Resume" : "Pause";
    if (state.paused) showBanner("The timer is paused (teacher mode).", "info");
    renderTimer();
    stopTick();
    state.tickId = setInterval(tick, 1000);
    window.onbeforeunload = function () {
      if (state.running && !state.submitted) return "The test is in progress. Are you sure you want to leave?";
    };
    if (state.remaining <= 0) {
      handleTimeUp();
    }
  }

  async function startSession(name, mode) {
    const code = (el.inviteCode && el.inviteCode.value || "").trim();
    if (!name) {
      showSetupError("Please enter your name before starting.");
      el.candidateName.focus();
      return null;
    }
    if (!code) {
      showSetupError("Please enter your invitation code before starting.");
      if (el.inviteCode) el.inviteCode.focus();
      return null;
    }
    hideSetupError();
    const res = await fetch("/api/session/start", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        candidate_name: name,
        invite_code: code,
        module: "reading",
        mode: mode,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      showSetupError(data.error || "邀请码无效或已失效");
      return null;
    }
    return data;
  }

  async function ensurePaper(setId) {
    const id = setId || state.setId || selectedSetId() || "set-a";
    if (paper && paper.groups && paper.id === id) {
      applyModeRangesFromPaper(paper);
      applyReadingTheme(paper.id);
      return true;
    }
    const res = await fetch("/api/reading/paper?set=" + encodeURIComponent(id), {
      credentials: "same-origin",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return false;
    }
    paper = data;
    if (paper && paper.id) state.setId = paper.id;
    applyModeRangesFromPaper(paper);
    applyReadingTheme(paper && paper.id);
    return !!(paper && paper.groups);
  }

  function restoreSaved(saved) {
    state.mode = saved.mode || "full";
    state.setId = saved.setId || "set-a";
    state.name = saved.name || "";
    state.duration = saved.duration || DURATIONS[state.mode];
    state.pausedTotal = saved.pausedTotal || 0;
    state.allowPause = !!saved.allowPause;
    state.answers = saved.answers || {};
    state.flags = saved.flags || {};
    state.passageHtml = saved.passageHtml || {};
    state.questionHtml = saved.questionHtml || "";
    state.partTimes = Object.assign(emptyPartTimes(), saved.partTimes || {});
    state.activePart = saved.activePart || passageForQuestion(saved.currentQ || 1);
    state.hlSeq = saved.hlSeq || 0;
    state.warned5 = !!saved.warned5;
    state.warned1 = !!saved.warned1;
    state.extendedOnce = !!saved.extendedOnce;
    state.timeUpPromptOpen = !!saved.timeUpPromptOpen;
    state.questions = questionList(state.mode);
    state.currentQ = state.questions.includes(saved.currentQ) ? saved.currentQ : state.questions[0];
    state.paused = !!saved.paused;
    if (state.paused) {
      state.remaining = saved.remaining || 0;
      state.partTickAt = null;
    } else {
      const elapsed = Math.floor((Date.now() - (saved.savedAt || Date.now())) / 1000);
      state.remaining = Math.max(0, (saved.remaining || 0) - elapsed);
      if (state.activePart && elapsed > 0) {
        state.partTimes[state.activePart] = (state.partTimes[state.activePart] || 0) + elapsed;
      }
      state.partTickAt = Date.now();
    }
    if (el.candidateName && state.name) el.candidateName.value = state.name;
  }

  async function startExam(fromSaved) {
    if (!fromSaved) {
      const name = (el.candidateName.value || "").trim();
      const mode = selectedMode();
      el.btnStart.disabled = true;
      try {
        const started = await startSession(name, mode);
        if (!started) return;
        const setId = selectedSetId();
        state.setId = setId;
        const loaded = await ensurePaper(setId);
        if (!loaded) {
          showSetupError("试卷加载失败，请重试。");
          return;
        }
      } catch (err) {
        console.error(err);
        showSetupError("无法开始考试，请检查网络后重试。");
        return;
      } finally {
        el.btnStart.disabled = false;
      }
      const saved = loadPersist();
      if (saved && saved.running && saved.name === name) {
        restoreSaved(saved);
        fromSaved = true;
      } else {
        state.name = name;
        state.mode = mode;
        state.setId = selectedSetId();
        state.duration = DURATIONS[state.mode] || DURATIONS.full;
        state.remaining = state.duration;
        const previewSec = setCExtendPreviewSeconds();
        if (previewSec != null && state.setId === SET_C_ID) {
          state.duration = previewSec;
          state.remaining = previewSec;
        }
        state.pausedTotal = 0;
        state.pauseStartedAt = null;
        state.paused = false;
        state.answers = {};
        state.flags = {};
        state.passageHtml = {};
        state.questionHtml = "";
        state.partTimes = emptyPartTimes();
        state.activePart = 0;
        state.partTickAt = null;
        state.hlSeq = 0;
        state.warned5 = false;
        state.warned1 = false;
        state.extendedOnce = false;
        state.timeUpPromptOpen = false;
        state.allowPause = !!(el.teacherPause && el.teacherPause.checked);
        state.questions = questionList(state.mode);
        state.currentQ = state.questions[0];
        state.currentPassage = 0;
      }
    }
    if (!paper || !paper.groups) {
      showSetupError("The reading paper could not be loaded.");
      return;
    }
    state.running = true;
    state.submitted = false;
    state.reviewing = false;
    beginFromState();
    persist();
  }

  async function resumeIfNeeded() {
    const saved = loadPersist();
    if (!saved || !saved.running) return;
    if (el.candidateName && saved.name) el.candidateName.value = saved.name;
    try {
      const loaded = await ensurePaper((saved && saved.setId) || "set-a");
      if (!loaded) {
        if (el.resumeBanner) {
          el.resumeBanner.textContent = "Your test is still in progress. Enter your name and invitation code to continue.";
          el.resumeBanner.classList.remove("hidden");
        }
        return;
      }
    } catch (err) {
      console.error(err);
      if (el.resumeBanner) {
        el.resumeBanner.textContent = "Your test is still in progress. Enter your name and invitation code to continue.";
        el.resumeBanner.classList.remove("hidden");
      }
      return;
    }
    restoreSaved(saved);
    startExam(true);
  }

  function togglePause() {
    if (state.attemptReview) return;
    if (!state.running || state.submitted || !state.allowPause) return;
    if (!state.paused) {
      creditPartTime();
      state.paused = true;
      state.pauseStartedAt = Date.now();
      state.partTickAt = null;
      el.btnPause.textContent = "Resume";
      showBanner("The timer is paused (teacher mode).", "info");
    } else {
      if (state.pauseStartedAt) {
        state.pausedTotal += Math.floor((Date.now() - state.pauseStartedAt) / 1000);
        state.pauseStartedAt = null;
      }
      state.paused = false;
      state.partTickAt = Date.now();
      el.btnPause.textContent = "Pause";
      el.statusBanner.classList.add("hidden");
    }
    persist();
  }

  function toggleFlag() {
    if (state.attemptReview) return;
    const q = state.currentQ;
    if (!q) return;
    if (state.flags[q]) delete state.flags[q];
    else state.flags[q] = true;
    updatePalette();
    if (state.reviewing) renderReview();
    persist();
  }

  function partIdsForMode(mode) {
    if (mode === "passage1") return [1];
    if (mode === "passage2") return [2];
    if (mode === "passage3") return [3];
    return [1, 2, 3];
  }

  function renderDoneResult(data, payload, auto) {
    const name = payload.candidate_name || "";
    el.doneMsg.innerHTML =
      (auto ? "Time is up. Your answers have been submitted automatically." : "Submitted.") +
      (name ? "<br/>Name: " + escapeHtml(name) : "");

    if (!el.doneResult || !el.doneScore || !el.doneParts) return;

    const score = data && data.score;
    const total = data && data.total;
    if (score != null && total != null) {
      el.doneScore.textContent = score + " / " + total;
      if (el.doneBand) {
        const band = data.band_estimate;
        if (band != null && band !== "") {
          const n = Number(band);
          const label = !isNaN(n) && n % 1 === 0 ? String(n) : String(band);
          el.doneBand.textContent = "Reference band: " + label;
        } else if ((payload.mode || data.mode) && (payload.mode || data.mode) !== "full") {
          el.doneBand.textContent = "Single-passage mode: raw score only (no overall band).";
        } else {
          el.doneBand.textContent = "";
        }
      }
    } else {
      el.doneScore.textContent = "—";
      if (el.doneBand) el.doneBand.textContent = "";
    }

    const used =
      data && data.time_used_seconds != null ? data.time_used_seconds : payload.time_used_seconds;
    const parts = (data && data.part_times) || payload.part_times || {};
    const mode = payload.mode || (data && data.mode) || "full";
    const rows = partIdsForMode(mode)
      .map((id) => {
        const sec = Number(parts[id] != null ? parts[id] : parts[String(id)] || 0);
        return (
          "<tr><th>Passage " +
          id +
          "</th><td>" +
          formatDuration(sec) +
          "</td></tr>"
        );
      })
      .join("");
    el.doneParts.innerHTML =
      rows +
      '<tr class="total"><th>Total</th><td>' +
      formatDuration(used) +
      "</td></tr>";
    el.doneResult.classList.remove("hidden");

    const sid = data && data.id;
    if (el.btnReviewPaper) {
      if (sid) {
        el.btnReviewPaper.href = "/me/submission/" + encodeURIComponent(sid);
        el.btnReviewPaper.classList.remove("hidden");
      } else {
        el.btnReviewPaper.classList.add("hidden");
      }
    }
    if (el.btnReviewMistakes) {
      if (sid) {
        el.btnReviewMistakes.href = "/me/submission/" + encodeURIComponent(sid) + "/review";
        el.btnReviewMistakes.classList.remove("hidden");
      } else {
        el.btnReviewMistakes.classList.add("hidden");
      }
    }

    if (window.ScoreCelebrate) {
      window.ScoreCelebrate.play({
        band: data && data.band_estimate,
        submissionId: data && data.id,
      });
    }
  }

  function setSubmitButtonsDisabled(disabled) {
    if (el.btnSubmit) el.btnSubmit.disabled = !!disabled;
    if (el.btnResumeSubmit) el.btnResumeSubmit.disabled = !!disabled;
  }

  async function submitAnswers(auto) {
    if (state.attemptReview) return;
    if (state.submitted) return;
    hideTimeUpModal();
    state.submitted = true;
    state.running = false;
    stopTick();
    window.onbeforeunload = null;
    if (state.pauseStartedAt) {
      state.pausedTotal += Math.floor((Date.now() - state.pauseStartedAt) / 1000);
      state.pauseStartedAt = null;
    }
    creditPartTime();

    const flags = state.questions.filter((q) => state.flags[q]);
    const answers = {};
    state.questions.forEach((q) => {
      answers[String(q)] = state.answers[q] != null ? String(state.answers[q]) : "";
    });

    const payload = {
      candidate_name: state.name || (el.candidateName && el.candidateName.value || "").trim(),
      mode: state.mode,
      prompt_set_id: state.setId || "set-a",
      answers: answers,
      flags: flags,
      duration_seconds: state.duration,
      time_remaining_seconds: Math.max(0, state.remaining),
      time_used_seconds: state.resumeContinue
        ? (state.resumeTimeUsed || 0)
        : Math.max(0, state.duration - state.remaining),
      paused_total_seconds: state.pausedTotal,
      part_times: {
        "1": state.partTimes[1] || 0,
        "2": state.partTimes[2] || 0,
        "3": state.partTimes[3] || 0,
      },
      highlights: {
        passage: snapshotPassageHtml(),
        questions: snapshotQuestionHtml(),
      },
      auto_submitted: !!auto,
    };
    if (state.resumeContinue && state.resumeSid) {
      payload.resume_sid = state.resumeSid;
    }

    setSubmitButtonsDisabled(true);
    try {
      const res = await fetch("/api/reading/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error((data && data.error) || "submit failed");
      if (state.resumeContinue) clearResumePersist();
      else clearPersist();
      const wasResume = state.resumeContinue;
      state.resumeContinue = false;
      leaveExamChrome();
      el.done.classList.remove("hidden");
      renderDoneResult(data, payload, auto);
      if (wasResume && el.doneMsg) {
        const name = payload.candidate_name || "";
        el.doneMsg.innerHTML =
          "再次交卷成功，成绩已更新。" + (name ? "<br/>Name: " + escapeHtml(name) : "");
      }
    } catch (err) {
      state.submitted = false;
      if (state.resumeContinue) {
        state.running = false;
        stopTick();
      } else {
        state.running = true;
        state.tickId = setInterval(tick, 1000);
      }
      showBanner("Submission failed. Please check your connection and try again, or contact your teacher.", "error");
      setSubmitButtonsDisabled(false);
      window.onbeforeunload = function () {
        if (state.running && !state.submitted) return "The test is in progress. Are you sure you want to leave?";
      };
      console.error(err);
    }
  }

  function resetToSetup() {
    if (state.running && !state.submitted) {
      if (!confirm("Quit this test? Your answers on this device will be discarded.")) return;
    }
    stopTick();
    state.running = false;
    state.submitted = false;
    state.reviewing = false;
    window.onbeforeunload = null;
    clearPersist();
    leaveExamChrome();
    el.done.classList.add("hidden");
    if (el.doneResult) el.doneResult.classList.add("hidden");
    el.setup.classList.remove("hidden");
    applyReadingTheme(selectedSetId());
  }

  el.btnStart.addEventListener("click", () => startExam(false));
  el.btnPause.addEventListener("click", togglePause);
  el.btnFlag.addEventListener("click", toggleFlag);
  el.btnReview.addEventListener("click", () => {
    if (state.attemptReview) {
      setMistakesFilter(!state.mistakesOnly);
      return;
    }
    toggleReview();
  });
  el.btnBackToTest.addEventListener("click", leaveReview);
  el.btnPrev.addEventListener("click", () => {
    const nav = reviewNavList();
    const idx = nav.indexOf(state.currentQ);
    if (idx > 0) {
      leaveReview();
      setCurrent(nav[idx - 1], true);
    }
  });
  el.btnNext.addEventListener("click", () => {
    const nav = reviewNavList();
    const idx = nav.indexOf(state.currentQ);
    if (idx >= 0 && idx < nav.length - 1) {
      leaveReview();
      setCurrent(nav[idx + 1], true);
    }
  });
  function confirmAndSubmit() {
    if (state.attemptReview) return;
    const u = unansweredCount();
    const f = flaggedCount();
    let msg = "Are you sure you want to submit? You cannot change your answers after submitting.";
    if (state.resumeContinue) {
      msg = "确定再次交卷吗？同一条记录的成绩会更新，已作答的题目不会被改动。";
    }
    if (u || f) {
      msg += "\n\n";
      if (u) msg += u + " question(s) not answered. ";
      if (f) msg += f + " flagged for review.";
    }
    if (!confirm(msg)) return;
    submitAnswers(false);
  }
  el.btnSubmit.addEventListener("click", confirmAndSubmit);
  if (el.btnResumeSubmit) el.btnResumeSubmit.addEventListener("click", confirmAndSubmit);
  el.btnQuit.addEventListener("click", () => {
    if (state.resumeContinue) {
      window.location.href = reviewBackHref();
      return;
    }
    resetToSetup();
  });
  el.btnAgain.addEventListener("click", resetToSetup);
  if (el.btnExtendTime) el.btnExtendTime.addEventListener("click", extendSetCTime);
  if (el.btnSubmitNow) el.btnSubmitNow.addEventListener("click", submitFromTimeUpModal);


  function reviewRow(q) {
    return state.reviewByQ[q] || state.reviewByQ[String(q)] || null;
  }

  function formatInlineExplanation(text) {
    return escapeHtml(text || "").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  }

  const READING_EXPLAIN_PARTS = [
    ["stem_keywords", "题干关键词"],
    ["locate", "原文定位"],
    ["paraphrase", "关键词替换"],
    ["judgment", "判定点"],
  ];
  const LISTENING_EXPLAIN_PARTS = [
    ["prediction", "预测"],
    ["logic", "考点与原文逻辑替换"],
    ["audio_quote", "跟音"],
  ];

  function parseLabeledExplanation(text) {
    const labels = READING_EXPLAIN_PARTS.concat(LISTENING_EXPLAIN_PARTS);
    const src = (text || "").trim();
    const parts = {};
    labels.forEach(([key]) => {
      parts[key] = "";
    });
    if (!src) return parts;
    const re = /(?:^|\n)(预测|考点与原文逻辑替换|跟音|题干关键词|原文定位|关键词替换|判定点)[：:]/g;
    const matches = [];
    let m;
    while ((m = re.exec(src))) matches.push(m);
    const labelToKey = {};
    labels.forEach(([key, label]) => {
      labelToKey[label] = key;
    });
    matches.forEach((match, i) => {
      const key = labelToKey[match[1]];
      if (!key) return;
      const start = match.index + match[0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index : src.length;
      parts[key] = src.slice(start, end).trim();
    });
    return parts;
  }

  function schemaPartsFromRow(expl, row) {
    const readingFields = {
      stem_keywords: ((row && row.stem_keywords) || "").trim(),
      locate: ((row && row.locate) || "").trim(),
      paraphrase: ((row && row.paraphrase) || "").trim(),
      judgment: ((row && row.judgment) || "").trim(),
    };
    const listeningFields = {
      prediction: ((row && row.prediction) || "").trim(),
      logic: ((row && row.logic) || "").trim(),
      audio_quote: ((row && row.audio_quote) || "").trim(),
    };
    const parsed = parseLabeledExplanation(expl || (row && row.explanation) || "");
    const has = (obj, schema) => schema.some(([key]) => (obj[key] || "").trim());
    if (has(readingFields, READING_EXPLAIN_PARTS)) return [READING_EXPLAIN_PARTS, readingFields];
    if (has(parsed, READING_EXPLAIN_PARTS)) return [READING_EXPLAIN_PARTS, parsed];
    if (has(listeningFields, LISTENING_EXPLAIN_PARTS)) return [LISTENING_EXPLAIN_PARTS, listeningFields];
    if (has(parsed, LISTENING_EXPLAIN_PARTS)) return [LISTENING_EXPLAIN_PARTS, parsed];
    return [null, null];
  }

  function formatExplanation(expl, row) {
    const [schema, parts] = schemaPartsFromRow(expl, row);
    if (!schema) {
      return expl ? "<p>" + escapeHtml(expl) + "</p>" : "";
    }
    let html = '<div class="q-explain-parts">';
    schema.forEach(([key, label]) => {
      const val = (parts[key] || "").trim();
      if (!val) return;
      html +=
        '<div class="explain-part explain-' +
        key +
        '"><h5 class="explain-label">' +
        escapeHtml(label) +
        "</h5><p>" +
        formatInlineExplanation(val) +
        "</p></div>";
    });
    html += "</div>";
    return html;
  }

  function renderReviewKey(q) {
    if (state.resumeContinue || shouldResumeContinue()) return "";
    const row = reviewRow(q);
    if (!row) return "";
    const ok = !!row.ok;
    const student = row.student_blank || !(row.student || "").trim() ? "（未作答）" : escapeHtml(row.student);
    const correct = escapeHtml(row.correct || "");
    const explHtml = formatExplanation(row.explanation || "", row);
    return (
      '<div class="q-review-key ' +
      (ok ? "is-ok" : "is-wrong") +
      '" data-review-q="' +
      q +
      '"><dl>' +
      '<div class="q-rev-student"><dt>你的作答</dt><dd>' +
      student +
      "</dd></div>" +
      "<div><dt>标准答案</dt><dd>" +
      correct +
      "</dd></div></dl>" +
      (explHtml ? '<div class="q-explain"><h4>解析</h4>' + explHtml + "</div>" : "") +
      "</div>"
    );
  }


  function reviewHighlightTexts(kind, passageId) {
    const hl = state.reviewHighlights || {};
    if (kind === "questions") return Array.isArray(hl.questions) ? hl.questions : [];
    const map = hl.passage || {};
    const key = String(passageId);
    return map[key] || map[passageId] || [];
  }

  function normalizeHighlightText(s) {
    return String(s || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }

  function applyReviewHighlightsTo(root, marks) {
    if (!root || !marks || !marks.length) return;
    marks.forEach((raw) => {
      const needle = normalizeHighlightText(raw);
      if (needle) wrapReviewHighlight(root, needle);
    });
  }

  function wrapReviewHighlight(root, needle) {
    const skipSel = "script,style,textarea,select,button,input,mark.hl,.q-review-key,.hl-tools";
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest(skipSel)) return NodeFilter.FILTER_REJECT;
        if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let node;
    while ((node = walker.nextNode())) nodes.push(node);
    if (!nodes.length) return false;

    let orig = "";
    const map = [];
    nodes.forEach((n) => {
      const text = n.nodeValue;
      for (let i = 0; i < text.length; i++) {
        map.push({ node: n, offset: i });
        orig += text[i];
      }
    });

    let norm = "";
    const normMap = [];
    let prevSpace = false;
    for (let i = 0; i < orig.length; i++) {
      const ch = orig[i];
      const isSpace = ch === "\u00a0" || /\s/.test(ch);
      if (isSpace) {
        if (!prevSpace) {
          norm += " ";
          normMap.push(i);
        }
        prevSpace = true;
      } else {
        norm += ch;
        normMap.push(i);
        prevSpace = false;
      }
    }

    const pos = norm.indexOf(needle);
    if (pos < 0) return false;
    const origStart = normMap[pos];
    const origLast = normMap[pos + needle.length - 1];
    const start = map[origStart];
    const end = map[origLast];
    if (!start || !end) return false;
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset + 1);
    const mark = document.createElement("mark");
    mark.className = "hl";
    try {
      range.surroundContents(mark);
    } catch (err) {
      try {
        mark.appendChild(range.extractContents());
        range.insertNode(mark);
      } catch (err2) {
        return false;
      }
    }
    return true;
  }

  function lockReviewInputs() {
    if (!el.questionScroll) return;
    el.questionScroll.querySelectorAll("input, select, textarea").forEach((node) => {
      node.setAttribute("readonly", "readonly");
      node.disabled = true;
      node.tabIndex = -1;
    });
  }

  function decorateReviewKeys() {
    if (state.resumeContinue || shouldResumeContinue()) return;
    if (!state.attemptReview || !el.questionScroll) return;
    const placed = {};
    state.questions.forEach((q) => {
      const html = renderReviewKey(q);
      if (!html) return;
      const item = document.getElementById("q-" + q);
      const wrap = document.createElement("div");
      wrap.innerHTML = html;
      const box = wrap.firstChild;
      const row = reviewRow(q);
      if (item) {
        item.classList.toggle("is-ok", !!(row && row.ok));
        item.classList.toggle("is-wrong", !(row && row.ok));
        item.appendChild(box);
      } else {
        const input = document.getElementById("ans-" + q);
        const notes = input && input.closest(".notes-box, .table-box, .summary-box");
        const group = input && input.closest(".q-group");
        const host = notes || group || (input && input.parentNode);
        if (host) host.insertAdjacentElement("afterend", box);
      }
      if (row && row.ok) placed[q] = "ok";
      else placed[q] = "bad";
    });
    lockReviewInputs();
  }

  function setMistakesFilter(on) {
    state.mistakesOnly = !!on && state.reviewMistakeQs.length > 0;
    document.body.classList.toggle("mistakes-only", state.mistakesOnly);
    if (el.btnReview) {
      el.btnReview.textContent = state.mistakesOnly ? "查看整卷" : "查看错题";
    }
    if (state.mistakesOnly) {
      const nav = reviewNavList();
      if (nav.length && nav.indexOf(state.currentQ) === -1) setCurrent(nav[0], true);
      else updatePalette();
    } else {
      updatePalette();
    }
  }

  function applyReviewChrome(data) {
    document.body.classList.add("attempt-review", "exam-on");
    if (el.reviewModeBanner) el.reviewModeBanner.classList.remove("hidden");
    if (el.reviewModeMeta) {
      const bits = [];
      if (data.score_label) bits.push("成绩 " + data.score_label);
      if (data.band_label) bits.push("参考分数 " + data.band_label);
      else if (data.score_label && data.mode && data.mode !== "full") bits.push("单篇模式仅记原始分");
      if (data.duration) bits.push("用时 " + data.duration);
      if (data.mistake_count != null) bits.push(data.mistake_count + " mistakes");
      el.reviewModeMeta.textContent = bits.join(" · ");
    }
    if (el.modeLabel) el.modeLabel.textContent = "回顾模式";
    if (el.btnPause) el.btnPause.classList.add("hidden");
    if (el.btnSubmit) el.btnSubmit.classList.add("hidden");
    if (el.btnResumeSubmit) el.btnResumeSubmit.classList.add("hidden");
    if (el.btnQuit) el.btnQuit.classList.add("hidden");
    if (el.btnFlag) el.btnFlag.classList.add("hidden");
    if (el.btnReview) {
      el.btnReview.classList.remove("hidden");
      el.btnReview.textContent = "查看错题";
    }
    const tools = document.querySelector(".hl-tools");
    if (tools) tools.classList.add("hidden");
  }


  function reviewConfig() {
    return window.REVIEW_CONFIG || {};
  }

  function reviewApiUrl(sid) {
    const cfg = reviewConfig();
    if (cfg.apiUrl) return cfg.apiUrl;
    return "/api/me/submission/" + encodeURIComponent(sid);
  }

  function reviewAuthRedirect(sid) {
    const cfg = reviewConfig();
    if (cfg.admin) return cfg.backHref || "/admin";
    if (cfg.backHref && String(cfg.backHref).startsWith("/admin")) return cfg.backHref;
    return "/me?next=/me/submission/" + encodeURIComponent(sid);
  }

  function reviewBackHref() {
    const cfg = reviewConfig();
    return cfg.backHref || "/me";
  }

  function reviewBackLabel() {
    const cfg = reviewConfig();
    return cfg.backLabel || "返回我的记录";
  }

  function shouldResumeContinue() {
    const cfg = reviewConfig();
    if (cfg.resumeContinue) return true;
    try {
      const path = (window.location && window.location.pathname) || "";
      return /\/me\/submission\/[^/]+\/continue\/?$/.test(path);
    } catch (err) {
      return false;
    }
  }

  function applyResumeChrome(data) {
    document.body.classList.add("resume-continue", "exam-on");
    document.body.classList.remove("attempt-review");
    if (el.reviewModeBanner) el.reviewModeBanner.classList.remove("hidden");
    const title = document.getElementById("reviewModeTitle");
    if (title) title.textContent = "继续作答";
    if (el.reviewModeMeta) {
      const bits = [];
      const blanks = (data && data.unanswered_count) || 0;
      if (blanks) bits.push("还有 " + blanks + " 题未作答");
      if (data && data.score_label) bits.push("当前成绩 " + data.score_label);
      if (data && data.band_label) bits.push("参考分数 " + data.band_label);
      if (data && data.duration) bits.push("原用时 " + data.duration);
      bits.push("已作答的题目已锁定");
      el.reviewModeMeta.textContent = bits.join(" · ");
    }
    if (el.modeLabel) el.modeLabel.textContent = "继续作答";
    if (el.btnPause) el.btnPause.classList.add("hidden");
    if (el.btnSubmit) {
      el.btnSubmit.classList.remove("hidden");
      el.btnSubmit.disabled = false;
      el.btnSubmit.textContent = "再次交卷";
    }
    if (el.btnResumeSubmit) {
      el.btnResumeSubmit.classList.remove("hidden");
      el.btnResumeSubmit.disabled = false;
      el.btnResumeSubmit.textContent = "再次交卷";
    }
    if (el.btnQuit) {
      el.btnQuit.classList.remove("hidden");
      el.btnQuit.textContent = "返回记录";
    }
    if (el.btnFlag) el.btnFlag.classList.remove("hidden");
    if (el.btnReview) {
      el.btnReview.classList.remove("hidden");
      el.btnReview.textContent = "Review";
    }
    const tools = document.querySelector(".hl-tools");
    if (tools) tools.classList.remove("hidden");
    showBanner("你可以补做未答的题目，然后再次交卷。已经作答的题目不能修改。计时已结束，不会自动交卷。", "info");
  }

  async function enterResumeContinue() {
    const cfg = window.REVIEW_CONFIG || {};
    const sid = cfg.sid;
    if (!sid) return;
    state.resumeContinue = true;
    state.resumeSid = sid;
    state.attemptReview = false;
    state.running = false;
    state.submitted = false;
    state.paused = false;
    state.allowPause = false;
    state.extendedOnce = true;
    state.timeUpPromptOpen = false;
    window.onbeforeunload = null;
    stopTick();
    hideTimeUpModal();
    try {
      const url = reviewApiUrl(sid);
      const join = url.indexOf("?") >= 0 ? "&" : "?";
      const res = await fetch(url + join + "resume=1", { credentials: "same-origin" });
      if (res.status === 401 || res.status === 403) {
        // Never fall through to 查看整卷: that page shows official keys.
        window.location.href = res.status === 403 ? reviewBackHref() : reviewAuthRedirect(sid);
        return;
      }
      if (res.status === 404) {
        document.body.innerHTML = "<p style='padding:24px'>未找到该答卷</p>";
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error((data && data.error) || "resume load failed");
      if (data.questions) data.questions = [];
      paper = data.paper;
      state.name = data.candidate_name || "";
      state.mode = data.mode || "full";
      state.setId = (data.paper && data.paper.id) || data.prompt_set_id || "set-c";
      applyModeRangesFromPaper(paper);
      state.questions = questionList(state.mode);
      state.answers = {};
      state.reviewByQ = {};
      state.reviewMistakeQs = [];
      state.lockedQuestions = {};
      (data.locked_questions || []).forEach((q) => {
        const n = Number(q);
        if (n) state.lockedQuestions[n] = true;
      });
      Object.keys(data.answers || {}).forEach((k) => {
        const q = Number(k);
        const val = data.answers[k] == null ? "" : String(data.answers[k]);
        // Prefill only previously answered (locked) questions with the student's
        // own reply. Unanswered items stay blank — never fill official keys.
        if (state.lockedQuestions[q] && val.trim() !== "") state.answers[q] = val;
        else state.answers[q] = "";
      });
      state.flags = {};
      (data.flags || []).forEach((q) => {
        const n = Number(q);
        if (n) state.flags[n] = true;
      });
      state.passageHtml = {};
      state.questionHtml = "";
      const rh = data.review_highlights || {};
      state.reviewHighlights = {
        passage: rh.passage || {},
        questions: Array.isArray(rh.questions) ? rh.questions : [],
      };
      state.resumeTimeUsed = Number(data.time_used_seconds || 0);
      state.duration = state.resumeTimeUsed;
      state.remaining = 0;
      const local = loadResumePersist(sid);
      if (local) {
        Object.keys(local.answers || {}).forEach((k) => {
          const q = Number(k);
          if (isQuestionLocked(q)) return;
          if (local.answers[k] != null) state.answers[q] = String(local.answers[k]);
        });
        (Object.keys(local.flags || {})).forEach((k) => {
          const n = Number(k);
          if (n && local.flags[k]) state.flags[n] = true;
        });
        if (local.passageHtml) state.passageHtml = local.passageHtml;
        if (local.questionHtml) state.questionHtml = local.questionHtml;
        if (local.hlSeq) state.hlSeq = local.hlSeq;
      }
      const firstBlank = state.questions.find((q) => !isQuestionLocked(q) && !isAnswered(q)) ||
        state.questions.find((q) => !isQuestionLocked(q)) ||
        state.questions[0];
      state.currentQ = local && state.questions.includes(local.currentQ) ? local.currentQ : firstBlank;
      state.currentPassage = 0;
      applyReadingTheme((data.paper && data.paper.id) || state.setId);
      enterExamChrome();
      applyResumeChrome(data);
      renderPassage(passageForQuestion(state.currentQ), false);
      renderQuestions();
      if (state.questionHtml) restoreQuestionHtml(state.questionHtml);
      if (el.questionScroll) {
        el.questionScroll.querySelectorAll(".q-review-key").forEach((node) => node.remove());
      }
      renderPalette();
      setCurrent(state.currentQ, true);
    } catch (err) {
      console.error(err);
      showSetupError("无法打开继续作答，请返回我的记录后重试。");
      if (el.setup) el.setup.classList.remove("hidden");
    }
  }

  async function enterAttemptReview() {
    if (shouldResumeContinue()) return enterResumeContinue();
    const cfg = window.REVIEW_CONFIG || {};
    const sid = cfg.sid;
    if (!sid) return;
    state.attemptReview = true;
    state.running = false;
    state.submitted = true;
    state.paused = false;
    state.allowPause = false;
    window.onbeforeunload = null;
    try {
      const res = await fetch(reviewApiUrl(sid), {
        credentials: "same-origin",
      });
      if (res.status === 401 || res.status === 403) {
        window.location.href = reviewAuthRedirect(sid);
        return;
      }
      if (res.status === 404) {
        document.body.innerHTML = "<p style='padding:24px'>未找到该答卷</p>";
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error((data && data.error) || "review load failed");
      paper = data.paper;
      state.name = "";
      state.mode = data.mode || "full";
      state.setId = (data.paper && data.paper.id) || "set-a";
      applyModeRangesFromPaper(paper);
      state.questions = questionList(state.mode);
      state.answers = {};
      state.reviewByQ = {};
      (data.answers || {});
      Object.keys(data.answers || {}).forEach((k) => {
        const q = Number(k);
        state.answers[q] = data.answers[k] == null ? "" : String(data.answers[k]);
      });
      (data.questions || []).forEach((row) => {
        state.reviewByQ[row.q] = row;
        if (row.student != null && state.answers[row.q] == null) state.answers[row.q] = row.student;
      });
      state.reviewMistakeQs = (data.questions || [])
        .filter((row) => !row.ok || row.student_blank)
        .map((row) => row.q);
      state.flags = {};
      state.passageHtml = {};
      state.questionHtml = "";
      const rh = data.review_highlights || {};
      state.reviewHighlights = {
        passage: rh.passage || {},
        questions: Array.isArray(rh.questions) ? rh.questions : [],
      };
      state.duration = data.time_used_seconds || 0;
      state.remaining = 0;
      state.currentQ = state.questions[0];
      state.currentPassage = 0;
      applyReadingTheme((data.paper && data.paper.id) || state.setId);
      applyReviewChrome(data);
      enterExamChrome();
      renderPassage(passageForQuestion(state.currentQ), true);
      renderQuestions();
      renderPalette();
      const startQ =
        cfg.mistakesOnly && state.reviewMistakeQs.length ? state.reviewMistakeQs[0] : state.questions[0];
      setCurrent(startQ, true);
      if (cfg.mistakesOnly) {
        if (state.reviewMistakeQs.length) setMistakesFilter(true);
        else showBanner("全部答对，没有错题。正在查看整卷。", "info");
      }
    } catch (err) {
      console.error(err);
      showSetupError("无法加载这套已交答卷，请返回我的记录后重试。");
      if (el.setup) el.setup.classList.remove("hidden");
    }
  }

  if (el.promptSet) {
    if (setCExtendPreviewSeconds() != null) {
      el.promptSet.value = SET_C_ID;
    }
    el.promptSet.addEventListener("change", () => {
      const preset = SET_MODE_RANGES[el.promptSet.value];
      if (preset) applyModeRanges(preset);
      applyReadingTheme(el.promptSet.value);
    });
    const preset = SET_MODE_RANGES[el.promptSet.value] || SET_MODE_RANGES["set-a"];
    if (preset) applyModeRanges(preset);
    applyReadingTheme(el.promptSet.value);
  } else {
    updateModePillLabels();
  }

  startSplitter();
  showMobilePane("passage");
  if (window.REVIEW_CONFIG && window.REVIEW_CONFIG.sid) {
    if (shouldResumeContinue()) enterResumeContinue();
    else enterAttemptReview();
  } else {
    resumeIfNeeded();
  }
})();
