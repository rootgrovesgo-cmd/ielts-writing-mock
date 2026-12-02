(function () {
  "use strict";

  var cfg = window.DICTATION_CONFIG || {};
  var setupPanel = document.getElementById("setupPanel");
  var practicePanel = document.getElementById("practicePanel");
  var summaryPanel = document.getElementById("summaryPanel");
  var modePills = document.getElementById("modePills");
  var setupError = document.getElementById("setupError");
  var btnStart = document.getElementById("btnStart");
  var btnPlay = document.getElementById("btnPlay");
  var btnReplay = document.getElementById("btnReplay");
  var btnCheck = document.getElementById("btnCheck");
  var btnNext = document.getElementById("btnNext");
  var btnAgain = document.getElementById("btnAgain");
  var btnBackSetup = document.getElementById("btnBackSetup");
  var answerForm = document.getElementById("answerForm");
  var answerInput = document.getElementById("answerInput");
  var clip = document.getElementById("clip");
  var feedback = document.getElementById("feedback");
  var progressLabel = document.getElementById("progressLabel");
  var practiceEyebrow = document.getElementById("practiceEyebrow");
  var summaryScore = document.getElementById("summaryScore");
  var playHint = document.getElementById("playHint");

  var state = {
    mode: cfg.defaultMode || "mixed",
    items: [],
    index: 0,
    correct: 0,
    judged: false,
  };

  function hide(el) {
    if (el) el.classList.add("hidden");
  }
  function show(el) {
    if (el) el.classList.remove("hidden");
  }

  function selectedMode() {
    var input = document.querySelector('input[name="dictationMode"]:checked');
    return (input && input.value) || state.mode || "mixed";
  }

  if (modePills) {
    modePills.addEventListener("change", function () {
      var labels = modePills.querySelectorAll("label");
      labels.forEach(function (label) {
        var input = label.querySelector("input");
        label.classList.toggle("active", !!(input && input.checked));
      });
    });
  }

  function showSetupError(message) {
    if (!setupError) return;
    setupError.textContent = message || "";
    if (message) show(setupError);
    else hide(setupError);
  }

  function playClip() {
    if (!clip || !clip.src) return;
    var playPromise = clip.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(function () {
        /* Autoplay may be blocked; the student can press 播放. */
      });
    }
  }

  function loadItem() {
    var item = state.items[state.index];
    if (!item) return;
    state.judged = false;
    if (progressLabel) {
      progressLabel.textContent = "第 " + (state.index + 1) + " / " + state.items.length + " 题";
    }
    hide(feedback);
    if (feedback) {
      feedback.classList.remove("is-ok", "is-bad");
      feedback.innerHTML = "";
    }
    hide(btnNext);
    if (answerInput) {
      answerInput.value = "";
      answerInput.disabled = false;
      answerInput.focus();
    }
    if (btnCheck) btnCheck.disabled = false;
    if (clip) {
      clip.pause();
      clip.src = item.audio;
      clip.load();
    }
    playClip();
  }

  function showPractice() {
    hide(setupPanel);
    hide(summaryPanel);
    show(practicePanel);
    loadItem();
  }

  function showSummary() {
    hide(setupPanel);
    hide(practicePanel);
    show(summaryPanel);
    if (summaryScore) {
      summaryScore.textContent = "本轮答对 " + state.correct + " / " + state.items.length + " 题";
    }
  }

  function showSetup() {
    hide(practicePanel);
    hide(summaryPanel);
    show(setupPanel);
  }

  function startRound() {
    showSetupError("");
    var mode = selectedMode();
    state.mode = mode;
    if (btnStart) btnStart.disabled = true;
    fetch(cfg.startUrl || "/api/dictation/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ mode: mode }),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { okHttp: res.ok, data: data };
        });
      })
      .then(function (result) {
        var data = result.data || {};
        if (!result.okHttp || !data.ok) {
          showSetupError((data && data.error) || "无法开始本轮，请稍后再试。");
          return;
        }
        if (data.empty || !data.items || !data.items.length) {
          showSetupError(data.message || "这一类暂时没有可练习的题。");
          return;
        }
        state.items = data.items;
        state.index = 0;
        state.correct = 0;
        if (practiceEyebrow) {
          practiceEyebrow.textContent = data.mode_label || "听写训练";
        }
        showPractice();
      })
      .catch(function () {
        showSetupError("网络异常，请稍后再试。");
      })
      .finally(function () {
        if (btnStart) btnStart.disabled = false;
      });
  }

  function currentItem() {
    return state.items[state.index] || null;
  }

  function checkAnswer(event) {
    if (event) event.preventDefault();
    if (state.judged) {
      goNext();
      return;
    }
    var item = currentItem();
    if (!item) return;
    var answer = answerInput ? answerInput.value : "";
    if (btnCheck) btnCheck.disabled = true;
    fetch(cfg.checkUrl || "/api/dictation/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ id: item.id, answer: answer }),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { okHttp: res.ok, data: data };
        });
      })
      .then(function (result) {
        var data = result.data || {};
        if (!result.okHttp || !data.ok) {
          if (feedback) {
            feedback.classList.remove("is-ok");
            feedback.classList.add("is-bad");
            feedback.textContent = (data && data.error) || "无法判分，请稍后再试。";
            show(feedback);
          }
          if (btnCheck) btnCheck.disabled = false;
          return;
        }
        state.judged = true;
        if (data.correct) state.correct += 1;
        if (answerInput) answerInput.disabled = true;
        if (feedback) {
          feedback.classList.toggle("is-ok", !!data.correct);
          feedback.classList.toggle("is-bad", !data.correct);
          if (data.correct) {
            feedback.innerHTML = "正确。<span class=\"spelling\">标准拼写：<strong></strong></span>";
            feedback.querySelector("strong").textContent = data.answer || "";
          } else {
            var yours = data.your_answer || "未作答";
            feedback.innerHTML =
              "不正确。<span class=\"spelling\">正确答案：<strong></strong><br />你写的是：<span class=\"wrong\"></span></span>";
            feedback.querySelector("strong").textContent = data.answer || "";
            feedback.querySelector(".wrong").textContent = yours;
          }
          show(feedback);
        }
        if (btnCheck) btnCheck.disabled = false;
        show(btnNext);
        if (btnNext) btnNext.focus();
      })
      .catch(function () {
        if (feedback) {
          feedback.classList.remove("is-ok");
          feedback.classList.add("is-bad");
          feedback.textContent = "网络异常，请稍后再试。";
          show(feedback);
        }
        if (btnCheck) btnCheck.disabled = false;
      });
  }

  function goNext() {
    if (!state.judged) return;
    if (state.index + 1 >= state.items.length) {
      showSummary();
      return;
    }
    state.index += 1;
    loadItem();
  }

  if (btnStart) btnStart.addEventListener("click", startRound);
  if (btnPlay) btnPlay.addEventListener("click", playClip);
  if (btnReplay) btnReplay.addEventListener("click", playClip);
  if (answerForm) answerForm.addEventListener("submit", checkAnswer);
  if (btnNext) btnNext.addEventListener("click", goNext);
  if (btnAgain) btnAgain.addEventListener("click", startRound);
  if (btnBackSetup) btnBackSetup.addEventListener("click", showSetup);

  if (playHint && playHint.dataset) {
    /* no-op: keeps older browsers from complaining */
  }

  // If the page was opened as 练习这些错题, start that mode after a click is still
  // required for audio, but auto-start the round list.
  if ((cfg.defaultMode || "") === "mistakes") {
    // Leave the student on the setup screen with 练习错题 already selected so
    // a gesture (开始本轮) can unlock playback.
  }
})();
