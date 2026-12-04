(function () {
  "use strict";

  var cfg = window.DICTATION_CONFIG || {};
  var setupPanel = document.getElementById("setupPanel");
  var practicePanel = document.getElementById("practicePanel");
  var summaryPanel = document.getElementById("summaryPanel");
  var moduleGrid = document.getElementById("moduleGrid");
  var moduleBlock = document.getElementById("moduleBlock");
  var moduleSelected = document.getElementById("moduleSelected");
  var mistakesPills = document.getElementById("mistakesPills");
  var mistakesMode = document.getElementById("mistakesMode");
  var partHint = document.getElementById("partHint");
  var hfBlock = document.getElementById("hfBlock");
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
  var answerField = document.getElementById("answerField");
  var clip = document.getElementById("clip");
  var feedback = document.getElementById("feedback");
  var progressLabel = document.getElementById("progressLabel");
  var practiceEyebrow = document.getElementById("practiceEyebrow");
  var summaryScore = document.getElementById("summaryScore");
  var summaryHint = document.getElementById("summaryHint");
  var playHint = document.getElementById("playHint");
  var hfFormPills = document.getElementById("hfFormPills");
  var hfTypePills = document.getElementById("hfTypePills");
  var hfTypeBlock = document.getElementById("hfTypeBlock");
  var hfGapHint = document.getElementById("hfGapHint");
  var choiceStem = document.getElementById("choiceStem");
  var stemText = document.getElementById("stemText");
  var gapPrompt = document.getElementById("gapPrompt");
  var gapText = document.getElementById("gapText");
  var choiceOptions = document.getElementById("choiceOptions");

  var BAND_TOKEN = { "6.5": "65", "7.0-7.5": "70", "8.0": "80" };
  var WORD_HINT = "点击播放，听完后键入你听到的内容。可以重播。";
  var CHOICE_HINT = "点击播放，听完后选出与题干表达意义对应、并且在录音中出现的一项。可以重播。";
  var GAP_HINT = "点击播放，听完整句后，在空格中键入你听到的单词或词组。可以重播。";
  var WORD_SUMMARY = "本轮对错只作练习记录，不换算分数段。答错的词已写入错题本。掌握前，同一词需在听写里累计答对 2 次。";
  var HF_SUMMARY = "本轮对错只作练习记录，不换算分数段。近期高频答案词练习暂不写入错题本。";

  var state = {
    mode: cfg.defaultMode || "p1-65",
    hfType: cfg.defaultHfType || "all",
    items: [],
    index: 0,
    correct: 0,
    judged: false,
    kind: "word",
  };

  function hide(el) {
    if (el) el.classList.add("hidden");
  }
  function show(el) {
    if (el) el.classList.remove("hidden");
  }

  function syncPillActive(container) {
    if (!container) return;
    var labels = container.querySelectorAll("label");
    labels.forEach(function (label) {
      var input = label.querySelector("input");
      label.classList.toggle("active", !!(input && input.checked));
    });
  }

  function selectedHfForm() {
    var input = document.querySelector('input[name="dictationHfForm"]:checked');
    return (input && input.value) || "";
  }

  function selectedHfType() {
    var input = document.querySelector('input[name="dictationHfType"]:checked');
    return (input && input.value) || "all";
  }

  function selectedModuleInput() {
    return document.querySelector('input[name="dictationModule"]:checked');
  }

  function clearModuleRadios() {
    document.querySelectorAll('input[name="dictationModule"]').forEach(function (input) {
      input.checked = false;
    });
  }

  function restoreLastModule() {
    var current = selectedModuleInput();
    if (current) {
      lastModule = current.value;
      return;
    }
    var restore = document.querySelector('input[name="dictationModule"][value="' + lastModule + '"]');
    if (restore) restore.checked = true;
  }

  function updateHfUi() {
    var form = selectedHfForm();
    if (hfTypeBlock) {
      if (form === "choice") show(hfTypeBlock);
      else hide(hfTypeBlock);
    }
    if (hfGapHint) {
      if (form === "gap") show(hfGapHint);
      else hide(hfGapHint);
    }
    syncPillActive(hfTypePills);
  }

  function clearHfFormQuiet() {
    if (!hfFormPills) return;
    hfFormPills.querySelectorAll('input[name="dictationHfForm"]').forEach(function (input) {
      input.checked = false;
    });
    syncPillActive(hfFormPills);
  }

  function updatePartHint() {
    var hints = cfg.partHints || {};
    var input = selectedModuleInput();
    var part = input && input.getAttribute("data-part");
    var text = (part && (hints[part] || hints[Number(part)])) || "";
    if (partHint) {
      partHint.textContent = text;
      if (text && !(mistakesMode && mistakesMode.checked) && !selectedHfForm()) show(partHint);
      else hide(partHint);
    }
  }

  function updateSelectedLabel() {
    if (!moduleSelected) return;
    if (selectedHfForm()) {
      moduleSelected.textContent = "当前未选择此板块，请点选一个模块，或练习错题。";
      return;
    }
    if (mistakesMode && mistakesMode.checked) {
      moduleSelected.textContent = "已选：练习错题";
      return;
    }
    var input = selectedModuleInput();
    var label = (input && input.getAttribute("data-label")) || "Part 1 · 6.5";
    moduleSelected.textContent = "已选：" + label;
  }

  function syncModuleCells() {
    var moduleOn = !selectedHfForm() && !(mistakesMode && mistakesMode.checked);
    document.querySelectorAll(".module-cell").forEach(function (label) {
      var input = label.querySelector("input");
      label.classList.toggle("is-selected", !!(moduleOn && input && input.checked));
    });
    if (moduleBlock) moduleBlock.classList.toggle("is-active", moduleOn || !!(mistakesMode && mistakesMode.checked));
    if (hfBlock) hfBlock.classList.toggle("is-active", !!selectedHfForm());
    updateSelectedLabel();
    updatePartHint();
  }

  function setTrack(track) {
    // track: "module" | "mistakes" | "hf"
    var hfOn = track === "hf";
    var mistakesOn = track === "mistakes";
    if (mistakesMode) mistakesMode.checked = mistakesOn;
    syncPillActive(mistakesPills);
    if (!hfOn) clearHfFormQuiet();
    if (hfOn || mistakesOn) {
      var current = selectedModuleInput();
      if (current) lastModule = current.value;
      clearModuleRadios();
    } else {
      restoreLastModule();
    }
    updateHfUi();
    syncModuleCells();
  }

  function selectedMode() {
    var form = selectedHfForm();
    if (form === "choice") return "hf-choice";
    if (form === "gap") return "hf-gap";
    if (mistakesMode && mistakesMode.checked) return "mistakes";
    var input = selectedModuleInput();
    if (input && input.value) return input.value;
    return lastModule || "p1-65";
  }

  var lastModule = "p1-65";
  if (cfg.defaultMode && /^p[1-4]-(65|70|80)$/.test(cfg.defaultMode)) {
    lastModule = cfg.defaultMode;
  }

  if (moduleGrid) {
    moduleGrid.addEventListener("change", function () {
      var input = selectedModuleInput();
      if (input) lastModule = input.value;
      setTrack("module");
    });
  }
  if (mistakesMode) {
    mistakesMode.addEventListener("change", function () {
      if (mistakesMode.checked) setTrack("mistakes");
      else setTrack("module");
    });
  }
  if (hfFormPills) {
    hfFormPills.addEventListener("change", function () {
      if (selectedHfForm()) setTrack("hf");
      else setTrack("module");
      syncPillActive(hfFormPills);
      updateHfUi();
    });
  }
  if (hfTypePills) {
    hfTypePills.addEventListener("change", function () {
      syncPillActive(hfTypePills);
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

  function setText(el, value) {
    if (el) el.textContent = value || "";
  }

  function renderOptions(options) {
    if (!choiceOptions) return;
    choiceOptions.innerHTML = "";
    (options || []).forEach(function (option, index) {
      var id = "hfOpt" + index;
      var label = document.createElement("label");
      label.className = "hf-option";
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "hfChoice";
      input.value = option;
      input.id = id;
      var span = document.createElement("span");
      span.textContent = option;
      label.appendChild(input);
      label.appendChild(span);
      label.addEventListener("change", function () {
        choiceOptions.querySelectorAll(".hf-option").forEach(function (row) {
          var rowInput = row.querySelector("input");
          row.classList.toggle("active", !!(rowInput && rowInput.checked));
        });
      });
      choiceOptions.appendChild(label);
    });
  }

  function selectedChoice() {
    var input = document.querySelector('input[name="hfChoice"]:checked');
    return input ? input.value : "";
  }

  function resetPracticeChrome() {
    hide(choiceStem);
    hide(gapPrompt);
    hide(choiceOptions);
    if (choiceOptions) {
      choiceOptions.classList.remove("is-locked");
      choiceOptions.innerHTML = "";
    }
    if (answerField) show(answerField);
    if (answerInput) {
      answerInput.value = "";
      answerInput.disabled = false;
      answerInput.placeholder = "键入听到的单词或词组";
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
    resetPracticeChrome();
    var kind = item.kind || state.kind || "word";
    if (kind === "choice") {
      if (playHint) playHint.textContent = CHOICE_HINT;
      setText(stemText, item.stem || "");
      show(choiceStem);
      show(choiceOptions);
      if (answerField) hide(answerField);
      renderOptions(item.options || []);
    } else if (kind === "gap") {
      if (playHint) playHint.textContent = GAP_HINT;
      setText(gapText, item.blank || "");
      show(gapPrompt);
      if (answerField) show(answerField);
      if (answerInput) {
        answerInput.placeholder = "键入空格中的单词或词组";
        answerInput.disabled = false;
        answerInput.focus();
      }
    } else {
      if (playHint) playHint.textContent = WORD_HINT;
      if (answerInput) {
        answerInput.disabled = false;
        answerInput.focus();
      }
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
    if (summaryHint) {
      summaryHint.textContent = state.kind === "word" ? WORD_SUMMARY : HF_SUMMARY;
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
    var hfType = selectedHfType();
    state.mode = mode;
    state.hfType = hfType;
    if (btnStart) btnStart.disabled = true;
    fetch(cfg.startUrl || "/api/dictation/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ mode: mode, hf_type: hfType }),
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
          showSetupError(data.message || "这一模块暂时没有可练习的题。");
          return;
        }
        state.items = data.items;
        state.index = 0;
        state.correct = 0;
        state.kind = data.kind || (mode === "hf-choice" ? "choice" : mode === "hf-gap" ? "gap" : "word");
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

  function currentKind(item) {
    return (item && item.kind) || state.kind || "word";
  }

  function appendExplain(data) {
    if (!feedback) return;
    var box = document.createElement("div");
    box.className = "hf-explain";
    if (data.kind === "choice") {
      var typeLine = document.createElement("div");
      var typeLabel = document.createElement("span");
      typeLabel.className = "hf-type";
      typeLabel.textContent = data.type_label || data.type || "";
      typeLine.appendChild(document.createTextNode("转换形式："));
      typeLine.appendChild(typeLabel);
      box.appendChild(typeLine);
      var mapLine = document.createElement("div");
      mapLine.appendChild(document.createTextNode("对应关系："));
      var stem = document.createElement("strong");
      stem.textContent = data.mapping_stem || data.stem || "";
      mapLine.appendChild(stem);
      mapLine.appendChild(document.createTextNode(" ↔ "));
      var spoken = document.createElement("strong");
      spoken.textContent = data.mapping_spoken || data.answer || "";
      mapLine.appendChild(spoken);
      box.appendChild(mapLine);
    }
    if (data.sentence) {
      var sentence = document.createElement("span");
      sentence.className = "hf-sentence";
      sentence.appendChild(document.createTextNode("句子原文："));
      var em = document.createElement("span");
      em.textContent = data.sentence;
      sentence.appendChild(em);
      box.appendChild(sentence);
    }
    feedback.appendChild(box);
  }

  function checkAnswer(event) {
    if (event) event.preventDefault();
    if (state.judged) {
      goNext();
      return;
    }
    var item = currentItem();
    if (!item) return;
    var kind = currentKind(item);
    var answer = kind === "choice" ? selectedChoice() : answerInput ? answerInput.value : "";
    if (kind === "choice" && !answer) {
      if (feedback) {
        feedback.classList.remove("is-ok");
        feedback.classList.add("is-bad");
        feedback.textContent = "请先选择一项再提交。";
        show(feedback);
      }
      return;
    }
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
        if (choiceOptions) choiceOptions.classList.add("is-locked");
        if (feedback) {
          feedback.classList.toggle("is-ok", !!data.correct);
          feedback.classList.toggle("is-bad", !data.correct);
          feedback.innerHTML = "";
          var title = document.createElement("div");
          if (data.correct) {
            title.appendChild(document.createTextNode("正确。"));
          } else {
            title.appendChild(document.createTextNode("不正确。"));
          }
          feedback.appendChild(title);
          var spelling = document.createElement("span");
          spelling.className = "spelling";
          if (kind === "choice") {
            spelling.appendChild(document.createTextNode("正确答案："));
            var strong = document.createElement("strong");
            strong.textContent = data.answer || "";
            spelling.appendChild(strong);
            if (!data.correct) {
              spelling.appendChild(document.createElement("br"));
              spelling.appendChild(document.createTextNode("你选的是："));
              var wrong = document.createElement("span");
              wrong.className = "wrong";
              wrong.textContent = data.your_answer || "未作答";
              spelling.appendChild(wrong);
            }
          } else if (data.correct) {
            spelling.appendChild(document.createTextNode("标准拼写："));
            var ok = document.createElement("strong");
            ok.textContent = data.answer || "";
            spelling.appendChild(ok);
          } else {
            spelling.appendChild(document.createTextNode("正确答案："));
            var ans = document.createElement("strong");
            ans.textContent = data.answer || "";
            spelling.appendChild(ans);
            spelling.appendChild(document.createElement("br"));
            spelling.appendChild(document.createTextNode("你写的是："));
            var yours = document.createElement("span");
            yours.className = "wrong";
            yours.textContent = data.your_answer || "未作答";
            spelling.appendChild(yours);
          }
          feedback.appendChild(spelling);
          if (kind === "choice" || kind === "gap") {
            appendExplain(data);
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

  if (cfg.defaultHfForm) {
    setTrack("hf");
  } else if (mistakesMode && mistakesMode.checked) {
    setTrack("mistakes");
  } else {
    setTrack("module");
  }
  updateHfUi();
  syncPillActive(hfFormPills);
  syncPillActive(hfTypePills);

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduceMotion) {
    document.querySelectorAll(".setup-panel.magic-card").forEach(function (panel) {
      panel.addEventListener("pointermove", function (event) {
        var rect = panel.getBoundingClientRect();
        panel.style.setProperty("--glow-x", event.clientX - rect.left + "px");
        panel.style.setProperty("--glow-y", event.clientY - rect.top + "px");
      });
      panel.addEventListener("pointerleave", function () {
        panel.style.setProperty("--glow-x", "50%");
        panel.style.setProperty("--glow-y", "0px");
      });
    });
  }
})();
