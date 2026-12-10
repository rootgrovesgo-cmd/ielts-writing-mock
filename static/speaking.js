(() => {
  const PART1_SECONDS = 5 * 60;
  const PREP_SECONDS = 60;
  const SPEAK_SECONDS = 2 * 60;
  const PART3_SECONDS = 5 * 60;
  const PART1_PER_SET = 4;

  const el = {
    setupPanel: document.getElementById("setupPanel"),
    pickPanel: document.getElementById("pickPanel"),
    scenarioPickPanel: document.getElementById("scenarioPickPanel"),
    practicePanel: document.getElementById("practicePanel"),
    scenarioPanel: document.getElementById("scenarioPanel"),
    donePanel: document.getElementById("donePanel"),
    candidateName: document.getElementById("candidateName"),
    inviteCode: document.getElementById("inviteCode"),
    topicSelect: document.getElementById("topicSelect"),
    topicSelectLabel: document.getElementById("topicSelectLabel"),
    pickTitle: document.getElementById("pickTitle"),
    pickLead: document.getElementById("pickLead"),
    btnBegin: document.getElementById("btnBegin"),
    setupError: document.getElementById("setupError"),
    btnStart: document.getElementById("btnStart"),
    modeLabel: document.getElementById("modeLabel"),
    timerWrap: document.getElementById("timerWrap"),
    timerLabel: document.getElementById("timerLabel"),
    timer: document.getElementById("timer"),
    statusBanner: document.getElementById("statusBanner"),
    stageLabel: document.getElementById("stageLabel"),
    stageHint: document.getElementById("stageHint"),
    questionBox: document.getElementById("questionBox"),
    hintPanel: document.getElementById("hintPanel"),
    btnQuit: document.getElementById("btnQuit"),
    btnSkipPart: document.getElementById("btnSkipPart"),
    btnNext: document.getElementById("btnNext"),
    btnAgain: document.getElementById("btnAgain"),
    doneBanner: document.getElementById("doneBanner"),
    btnRecord: document.getElementById("btnRecord"),
    btnDownloadRec: document.getElementById("btnDownloadRec"),
    recStatus: document.getElementById("recStatus"),
    tab1: document.getElementById("tab1"),
    tab2: document.getElementById("tab2"),
    tab3: document.getElementById("tab3"),
    bankModeBlock: document.getElementById("bankModeBlock"),
    aboutBlock: document.getElementById("aboutBlock"),
    scenarioIntro: document.getElementById("scenarioIntro"),
    setupLead: document.getElementById("setupLead"),
    setupFootnote: document.getElementById("setupFootnote"),
    topEyebrow: document.getElementById("topEyebrow"),
    topTitle: document.getElementById("topTitle"),
    railBank: document.getElementById("railBank"),
    railScenario: document.getElementById("railScenario"),
    scenarioSceneGrid: document.getElementById("scenarioSceneGrid"),
    btnScenarioBack: document.getElementById("btnScenarioBack"),
    btnScenarioStart: document.getElementById("btnScenarioStart"),
    scenarioStageLabel: document.getElementById("scenarioStageLabel"),
    scenarioSetting: document.getElementById("scenarioSetting"),
    chatLog: document.getElementById("chatLog"),
    chatForm: document.getElementById("chatForm"),
    chatInput: document.getElementById("chatInput"),
    btnChatSend: document.getElementById("btnChatSend"),
    scenarioHintPanel: document.getElementById("scenarioHintPanel"),
    scenarioObjectCard: document.getElementById("scenarioObjectCard"),
    scenarioObjectPanel: document.getElementById("scenarioObjectPanel"),
    btnScenarioQuit: document.getElementById("btnScenarioQuit"),
    btnScenarioRestart: document.getElementById("btnScenarioRestart"),
    btnHoldTalk: document.getElementById("btnHoldTalk"),
    voiceOrbLabel: document.getElementById("voiceOrbLabel"),
    voiceStatus: document.getElementById("voiceStatus"),
    voiceFallback: document.getElementById("voiceFallback"),
    voiceOrbCanvas: document.getElementById("voiceOrbCanvas"),
    listeningAurora: document.getElementById("listeningAurora"),
    hintSheet: document.getElementById("hintSheet"),
    hintSheetBackdrop: document.getElementById("hintSheetBackdrop"),
    hintSheetClose: document.getElementById("hintSheetClose"),
    hintSheetTitle: document.getElementById("hintSheetTitle"),
    hintSheetKicker: document.getElementById("hintSheetKicker"),
    hintSheetBody: document.getElementById("hintSheetBody"),
    objectsDockChip: document.getElementById("objectsDockChip"),
  };

  let bank = null;
  let scenarios = null;
  let selectedSceneId = "";
  let chatHistory = [];
  let chatScene = null;
  let scenarioTips = { expressions: [], slang: [], objects: [] };
  const guided = { step: 0, answered: false, done: false };
  let voice = {
    recognition: null,
    holding: false,
    supported: false,
    interim: "",
    finalText: "",
    sending: false,
    raf: 0,
    energy: 0,
    phase: 0,
  };
  let tickId = null;
  let remaining = 0;
  let timerKind = "";
  const rec = { stream: null, recorder: null, chunks: [], blob: null, recording: false };

  function show(node) { if (node) node.classList.remove("hidden"); }
  function hide(node) { if (node) node.classList.add("hidden"); }

  function selectedValue(name) {
    const input = document.querySelector(`input[name="${name}"]:checked`);
    return input ? input.value : "";
  }

  function setTrack(track) {
    document.querySelectorAll('input[name="track"]').forEach((input) => {
      input.checked = input.value === track;
    });
    if (el.railBank) el.railBank.classList.toggle("is-active", track === "bank");
    if (el.railScenario) el.railScenario.classList.toggle("is-active", track === "scenario");
    const isScenario = track === "scenario";
    if (el.bankModeBlock) el.bankModeBlock.classList.toggle("hidden", isScenario);
    if (el.aboutBlock) el.aboutBlock.classList.toggle("hidden", isScenario);
    if (el.scenarioIntro) el.scenarioIntro.classList.toggle("hidden", !isScenario);
    if (el.topEyebrow) el.topEyebrow.textContent = isScenario ? "Scenario dialogue" : "Speaking practice";
    if (el.topTitle) el.topTitle.textContent = isScenario ? "口语情景对话" : "口语题库练习";
    if (el.setupLead) {
      el.setupLead.textContent = isScenario
        ? "填写姓名和邀请码后，选择日常生活、科研或对谈情景，与练习伙伴用英文自由聊天。这是练习，不是计分考试。"
        : "填写姓名和邀请码后开始练习。可进行完整 Part 1–3，也可只练 Part 1 或 Part 3。这是练习，不是计分考试，结束后不会给出分数或答案。";
    }
    if (el.setupFootnote) {
      el.setupFootnote.textContent = isScenario
        ? "对话伙伴会用英文回应并追问；侧栏提供场景俚语、表达与常见物品词。无需付费接口即可本地预览。"
        : "计时参照正式口语考试：Part 1 约 4–5 分钟，Part 2 准备 1 分钟、陈述 2 分钟，Part 3 约 4–5 分钟。单项练习只计时该部分。题目来自 2026 年 9–12 月公开回忆题库，并非官方材料。";
    }
    if (el.btnStart) el.btnStart.textContent = isScenario ? "进入情景选择" : "开始练习";
  }

  function wirePills(groupId) {
    const group = document.getElementById(groupId);
    if (!group) return;
    group.addEventListener("change", () => {
      group.querySelectorAll("label").forEach((label) => {
        const input = label.querySelector("input");
        label.classList.toggle("active", !!(input && input.checked));
      });
    });
  }

  function showSetupError(msg) {
    el.setupError.textContent = msg;
    show(el.setupError);
  }
  function hideSetupError() { hide(el.setupError); }

  function showBanner(msg, kind) {
    el.statusBanner.textContent = msg;
    el.statusBanner.className = `banner ${kind || "info"}`;
    show(el.statusBanner);
  }
  function hideBanner() { hide(el.statusBanner); }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function renderTimer() {
    el.timer.textContent = formatTime(remaining);
    el.timer.classList.toggle("warn", remaining <= 60 && remaining > 15);
    el.timer.classList.toggle("danger", remaining <= 15);
  }

  function stopTimer() {
    if (tickId) {
      clearInterval(tickId);
      tickId = null;
    }
  }

  function startTimer(seconds, kind, onEnd) {
    stopTimer();
    timerKind = kind;
    remaining = seconds;
    show(el.timerWrap);
    renderTimer();
    tickId = setInterval(() => {
      remaining -= 1;
      renderTimer();
      if (remaining <= 0) {
        remaining = 0;
        renderTimer();
        stopTimer();
        if (onEnd) onEnd();
      }
    }, 1000);
  }

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function tipFields(topicOrCard) {
    return {
      slang: (topicOrCard && topicOrCard.slang) || [],
      expressions: (topicOrCard && topicOrCard.expressions) || [],
    };
  }

  function takeQuestions(topic, count) {
    const tips = tipFields(topic);
    const qs = (topic.questions || []).slice(0, count);
    return qs.map((text) => ({
      topic: topic.topic,
      topic_id: topic.id,
      topic_zh: topic.topic_zh,
      text,
      slang: tips.slang,
      expressions: tips.expressions,
    }));
  }

  function allQuestions(topic) {
    const tips = tipFields(topic);
    return (topic.questions || []).map((text) => ({
      topic: topic.topic,
      topic_id: topic.id,
      topic_zh: topic.topic_zh,
      text,
      slang: tips.slang,
      expressions: tips.expressions,
    }));
  }

  function coreTopic(status) {
    const want = status === "work" ? "p1-work" : "p1-study";
    return (bank.part1 || []).find((t) => t.id === want) || (bank.part1 || [])[0];
  }

  function topicSets() {
    return (bank.part1 || []).filter((t) => t.category !== "core");
  }

  function buildPart1(status) {
    const intro = coreTopic(status);
    const extras = shuffle(topicSets()).slice(0, 2);
    const questions = [];
    let introQs = intro.questions || [];
    if (intro.id === "p1-study") {
      introQs = introQs.filter((q) => q !== "Do you work or are you a student?");
    }
    const introTips = tipFields(intro);
    questions.push(...introQs.slice(0, PART1_PER_SET).map((text) => ({
      topic: intro.topic,
      topic_id: intro.id,
      topic_zh: intro.topic_zh,
      text,
      slang: introTips.slang,
      expressions: introTips.expressions,
    })));
    extras.forEach((set) => questions.push(...takeQuestions(set, PART1_PER_SET)));
    return { sets: [intro, ...extras], questions };
  }

  function findPart1Topic(id) {
    return (bank.part1 || []).find((t) => t.id === id) || null;
  }

  function findCard(id) {
    return (bank.part2 || []).find((c) => c.id === id) || null;
  }

  function randomCard() {
    const cards = bank.part2 || [];
    if (!cards.length) return null;
    return cards[Math.floor(Math.random() * cards.length)];
  }

  function isPart1Only() {
    return !!(session && session.mode === "part1");
  }

  function isPart3Only() {
    return !!(session && session.mode === "part3");
  }

  function buildSession() {
    const status = selectedValue("status") || "study";
    const mode = selectedValue("mode") || "full";

    if (mode === "part1") {
      const chosen = el.topicSelect.value;
      let part1;
      if (chosen && chosen !== "random") {
        const set = findPart1Topic(chosen);
        part1 = set ? { sets: [set], questions: allQuestions(set) } : buildPart1(status);
      } else {
        part1 = buildPart1(status);
      }
      return {
        mode,
        status,
        part1,
        card: null,
        part3: [],
        p1Index: 0,
        p3Index: 0,
        phase: "part1",
      };
    }

    if (mode === "part3") {
      let card = findCard(el.topicSelect.value);
      if (!card) card = randomCard();
      return {
        mode,
        status,
        part1: { sets: [], questions: [] },
        card,
        part3: (card && card.part3) || [],
        p1Index: 0,
        p3Index: 0,
        phase: "part3",
      };
    }

    const part1 = buildPart1(status);
    let card = null;
    if (mode === "topic") {
      card = findCard(el.topicSelect.value);
    }
    if (!card) card = randomCard();
    return {
      mode,
      status,
      part1,
      card,
      part3: (card && card.part3) || [],
      p1Index: 0,
      p3Index: 0,
      phase: "part1",
    };
  }

  let session = null;

  function asTip(item) {
    if (item && typeof item === "object") {
      return { en: String(item.en || item.text || "").trim(), zh: String(item.zh || "").trim() };
    }
    const en = String(item || "").trim();
    return { en, zh: "" };
  }

  function tipButton(tip, idx) {
    const t = asTip(tip);
    if (!t.en) return "";
    const zh = t.zh
      ? `<span class="tip-zh">${escapeHtml(t.zh)}</span>`
      : `<span class="tip-zh tip-peek">英式表达 · 点击展开释义</span>`;
    return `<button type="button" class="tip-chip" data-tip-idx="${idx}" aria-expanded="false">
      <span class="tip-en">${escapeHtml(t.en)}</span>${zh}
    </button>`;
  }

  function renderRevealTips(items, emptyMsg) {
    const list = (items || []).map(asTip).filter((t) => t.en);
    if (!list.length) return `<p class="muted">${escapeHtml(emptyMsg || "暂无提示。")}</p>`;
    return `<div class="hint-list">${list.map((t, i) => tipButton(t, i)).join("")}</div>`;
  }

  function bindTipReveals(root) {
    if (!root) return;
    root.querySelectorAll(".tip-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const open = btn.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
      });
    });
  }

  function renderHintLists(slang, expressions) {
    const slangBlock = (slang || []).length
      ? `<p class="hint-kicker">Slang / natural</p>${renderRevealTips(slang)}`
      : "";
    const exprBlock = (expressions || []).length
      ? `<p class="hint-kicker">Useful expressions</p>${renderRevealTips(expressions)}`
      : "";
    if (!slangBlock && !exprBlock) {
      return `<p class="muted">暂无本话题提示。</p>`;
    }
    return `${slangBlock}${exprBlock}`;
  }

  // —— Poker-style topic hint cards (话题提示卡) ——
  const tipDeckState = { topicId: "", flipped: new Set(), activeStage: 0 };

  function tipCardsFor(topicId) {
    const data = bank && bank.tip_cards;
    if (!data || !data.topics || !topicId) return null;
    return data.topics[topicId] || null;
  }

  function tipChainFor(chainId) {
    const data = bank && bank.tip_cards;
    return (data && data.chains && data.chains[chainId]) || [];
  }

  function pokerCardHtml(c, i, total) {
    const flipped = tipDeckState.flipped.has(i);
    const suit = c.stage_no % 2 === 0 ? "◇" : "♠";
    return `
      <button type="button" class="poker-card${flipped ? " is-flipped" : ""}" data-card="${i}" data-stage="${c.stage_no}"
        aria-pressed="${flipped ? "true" : "false"}"
        aria-label="${escapeHtml(`${c.stage_no}. ${c.stage_zh} · ${c.phrase}`)}">
        <span class="poker-inner">
          <span class="poker-face poker-front">
            <span class="poker-corner poker-corner-tl"><b>${String(i + 1).padStart(2, "0")}</b><i>${suit}</i></span>
            <span class="poker-corner poker-corner-br" aria-hidden="true"><b>${String(i + 1).padStart(2, "0")}</b><i>${suit}</i></span>
            <span class="poker-stage-pill">${c.stage_no} · ${escapeHtml(c.stage_zh)}<em>${escapeHtml(c.stage_en)}</em></span>
            <span class="poker-phrase">${escapeHtml(c.phrase)}</span>
            <span class="poker-phrase-zh">${escapeHtml(c.phrase_zh || "")}</span>
            <span class="poker-tap">点击翻面 · Tap to flip</span>
          </span>
          <span class="poker-face poker-back">
            <span class="poker-back-head">
              <span class="poker-back-stage">${c.stage_no} · ${escapeHtml(c.stage_zh)} <em>${escapeHtml(c.stage_en)}</em></span>
              <span class="poker-count">${i + 1}/${total}</span>
            </span>
            <span class="poker-back-phrase"><b>${escapeHtml(c.phrase)}</b><span class="poker-zh">${escapeHtml(c.phrase_zh || "")}</span></span>
            <span class="poker-row"><span class="poker-label">英文释义 <em>Definition</em></span><span class="poker-val poker-en">${escapeHtml(c.def_en || "")}</span></span>
            <span class="poker-row"><span class="poker-label">表达 <em>Expression</em></span><span class="poker-val"><span class="poker-en">${escapeHtml(c.expression || "")}</span><span class="poker-zh">${escapeHtml(c.expression_zh || "")}</span></span></span>
            <span class="poker-row"><span class="poker-label">地道表达 <em>British idiom</em></span><span class="poker-val"><span class="poker-en poker-idiom">${escapeHtml(c.idiom || "")}</span><span class="poker-zh">${escapeHtml(c.idiom_zh || "")}</span></span></span>
            <span class="poker-row poker-explain"><span class="poker-label">讲解 <em>How to use</em></span><span class="poker-val"><span class="poker-en">${escapeHtml(c.explain_en || "")}</span><span class="poker-zh">${escapeHtml(c.explain_zh || "")}</span></span></span>
          </span>
        </span>
      </button>`;
  }

  function renderTipChain(chain, cards) {
    const chainEl = document.getElementById("tipChain");
    if (!chainEl) return;
    const counts = {};
    cards.forEach((c) => { counts[c.stage_no] = (counts[c.stage_no] || 0) + 1; });
    chainEl.innerHTML = chain.map((st, idx) => {
      const no = idx + 1;
      return `<li class="tip-chain-step" data-stage="${no}">
        <button type="button" class="tip-chain-btn" data-stage="${no}">
          <span class="tip-chain-no">${no}</span>
          <span class="tip-chain-copy"><b>${escapeHtml(st.zh)}</b><em>${escapeHtml(st.en)}</em></span>
          <span class="tip-chain-count">${counts[no] || 0}</span>
        </button>
        ${idx < chain.length - 1 ? '<span class="tip-chain-arrow" aria-hidden="true">→</span>' : ""}
      </li>`;
    }).join("");
    chainEl.querySelectorAll(".tip-chain-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const stage = Number(btn.getAttribute("data-stage"));
        const rail = el.hintPanel;
        const target = rail && rail.querySelector(`.poker-card[data-stage="${stage}"]`);
        if (target && rail) {
          rail.scrollTo({ left: target.offsetLeft - rail.offsetLeft - 8, behavior: "smooth" });
        }
        chainEl.querySelectorAll(".tip-chain-step").forEach((li) => li.classList.toggle("is-active", Number(li.getAttribute("data-stage")) === stage));
      });
    });
  }

  function bindPokerCards(root) {
    root.querySelectorAll(".poker-card").forEach((card) => {
      card.addEventListener("click", () => {
        const i = Number(card.getAttribute("data-card"));
        const open = card.classList.toggle("is-flipped");
        card.setAttribute("aria-pressed", open ? "true" : "false");
        if (open) tipDeckState.flipped.add(i); else tipDeckState.flipped.delete(i);
      });
    });
  }

  function syncChainToScroll() {
    const rail = el.hintPanel;
    const chainEl = document.getElementById("tipChain");
    if (!rail || !chainEl) return;
    const cards = Array.from(rail.querySelectorAll(".poker-card"));
    if (!cards.length) return;
    const left = rail.scrollLeft + 12;
    let current = cards[0];
    for (const c of cards) {
      if (c.offsetLeft - rail.offsetLeft <= left + c.offsetWidth / 2) current = c;
    }
    const stage = Number(current.getAttribute("data-stage"));
    chainEl.querySelectorAll(".tip-chain-step").forEach((li) => li.classList.toggle("is-active", Number(li.getAttribute("data-stage")) === stage));
  }

  function renderPokerDeck(topicId, fallbackSlang, fallbackExpressions) {
    const rail = el.hintPanel;
    if (!rail) return;
    const set = tipCardsFor(topicId);
    const titleEl = document.getElementById("tipDeckTitle");
    if (!set || !(set.cards || []).length) {
      rail.innerHTML = renderHintLists(fallbackSlang, fallbackExpressions);
      bindTipReveals(rail);
      const chainEl = document.getElementById("tipChain");
      if (chainEl) chainEl.innerHTML = "";
      return;
    }
    if (tipDeckState.topicId !== topicId) {
      tipDeckState.topicId = topicId;
      tipDeckState.flipped = new Set();
    }
    if (titleEl) {
      titleEl.textContent = `话题提示 · ${set.title_zh || ""}${set.title ? " · " + set.title : ""}`.replace(/ · $/, "");
    }
    const cards = set.cards;
    rail.innerHTML = `<div class="poker-deck">${cards.map((c, i) => pokerCardHtml(c, i, cards.length)).join("")}</div>`;
    bindPokerCards(rail);
    renderTipChain(tipChainFor(set.chain), cards);
    rail.scrollTo({ left: 0 });
    syncChainToScroll();
    if (!rail.dataset.chainSync) {
      rail.dataset.chainSync = "1";
      rail.addEventListener("scroll", () => window.requestAnimationFrame(syncChainToScroll), { passive: true });
    }
  }

  function updateBankHints(slang, expressions, topicId) {
    if (!el.hintPanel) return;
    renderPokerDeck(topicId, slang, expressions);
  }

  function openHintSheet(kind) {
    if (!el.hintSheet) return;
    const titles = {
      expressions: { kicker: "Scene language", title: "场景表达" },
      slang: { kicker: "Natural British", title: "俚语" },
      objects: { kicker: "Real-life props", title: "常见物品" },
    };
    const meta = titles[kind] || titles.expressions;
    const items = scenarioTips[kind] || [];
    if (el.hintSheetKicker) el.hintSheetKicker.textContent = meta.kicker;
    if (el.hintSheetTitle) el.hintSheetTitle.textContent = meta.title;
    if (el.hintSheetBody) {
      el.hintSheetBody.innerHTML = renderRevealTips(items, "这个情景暂无此项。");
      bindTipReveals(el.hintSheetBody);
    }
    el.hintSheet.classList.add("is-open", "is-half");
    el.hintSheet.setAttribute("aria-hidden", "false");
  }

  function closeHintSheet() {
    if (!el.hintSheet) return;
    el.hintSheet.classList.remove("is-open", "is-half");
    el.hintSheet.setAttribute("aria-hidden", "true");
  }

  function setTabs(part) {
    const show1 = !isPart3Only();
    const show2 = !isPart1Only() && !isPart3Only();
    const show3 = !isPart1Only();
    el.tab1.classList.toggle("hidden", !show1);
    el.tab2.classList.toggle("hidden", !show2);
    el.tab3.classList.toggle("hidden", !show3);
    el.tab1.classList.toggle("active", part === 1 && show1);
    el.tab2.classList.toggle("active", part === 2 && show2);
    el.tab3.classList.toggle("active", part === 3 && show3);
  }

  function discussionLabel() {
    if (!session || !session.card) return "Discussion";
    const zh = session.card.title_zh || "";
    const en = session.card.title || "";
    if (zh && en) return `${zh} · ${en}`;
    return zh || en || "Discussion";
  }

  function renderPart1() {
    const q = session.part1.questions[session.p1Index];
    const total = session.part1.questions.length;
    setTabs(1);
    el.modeLabel.textContent = "Part 1";
    el.timerLabel.textContent = "Part 1 remaining";
    el.stageLabel.textContent = "Part 1 · Interview";
    el.stageHint.textContent = "Answer in a few sentences, as you would with an examiner.";
    el.questionBox.innerHTML = `
      <p class="question-kicker">${escapeHtml(q.topic)}${q.topic_zh ? " · " + escapeHtml(q.topic_zh) : ""}</p>
      <p class="question-text">${escapeHtml(q.text)}</p>
      <p class="progress-meta">Question ${session.p1Index + 1} of ${total}</p>
    `;
    updateBankHints(q.slang, q.expressions, q.topic_id);
    const last = session.p1Index === total - 1;
    if (isPart1Only()) {
      el.btnNext.textContent = last ? "Finish practice" : "Next";
      show(el.btnSkipPart);
      el.btnSkipPart.textContent = "结束练习";
    } else {
      el.btnNext.textContent = last ? "Enter Part 2" : "Next";
      show(el.btnSkipPart);
      el.btnSkipPart.textContent = "进入 Part 2";
    }
    if (!tickId && remaining > 0) {
      startTimer(remaining, "part1", onPart1TimeUp);
    } else if (!tickId) {
      startTimer(PART1_SECONDS, "part1", onPart1TimeUp);
    }
  }

  function onPart1TimeUp() {
    if (isPart1Only()) {
      showBanner("Part 1 时间到。你可以结束练习，或先答完当前问题。", "warn");
    } else {
      showBanner("Part 1 时间到。你可以进入 Part 2，或先答完当前问题。", "warn");
    }
  }

  function renderPart2Prep() {
    const card = session.card;
    setTabs(2);
    session.phase = "part2-prep";
    el.modeLabel.textContent = "Part 2 · Preparation";
    el.timerLabel.textContent = "Preparation";
    el.stageLabel.textContent = "Part 2 · Long turn";
    el.stageHint.textContent = "You have 1 minute to prepare. You may write notes. The card stays visible when you speak.";
    el.questionBox.innerHTML = cueCardHtml(card, true);
    updateBankHints(card.slang, card.expressions, card.id);
    el.btnNext.textContent = "开始陈述";
    show(el.btnSkipPart);
    el.btnSkipPart.textContent = "跳过准备，直接陈述";
    hideBanner();
    startTimer(PREP_SECONDS, "prep", () => beginPart2Speak(true));
  }

  function beginPart2Speak(fromTimer) {
    const card = session.card;
    session.phase = "part2-speak";
    setTabs(2);
    el.modeLabel.textContent = "Part 2 · Speaking";
    el.timerLabel.textContent = "Speaking time";
    el.stageLabel.textContent = "Part 2 · Long turn";
    el.stageHint.textContent = "Speak for up to 2 minutes. The cue card remains visible.";
    const notes = document.getElementById("prepNotes");
    const kept = notes ? notes.value : "";
    el.questionBox.innerHTML = cueCardHtml(card, true, kept, true);
    updateBankHints(card.slang, card.expressions, card.id);
    el.btnNext.textContent = "Enter Part 3";
    show(el.btnSkipPart);
    el.btnSkipPart.textContent = "进入 Part 3";
    if (fromTimer) showBanner("准备时间结束，请开始陈述。", "info");
    else hideBanner();
    startTimer(SPEAK_SECONDS, "speak", () => {
      showBanner("Part 2 陈述时间到。请进入 Part 3。", "warn");
    });
  }

  function renderPart3() {
    const questions = session.part3;
    const q = questions[session.p3Index];
    const card = session.card || {};
    setTabs(3);
    session.phase = "part3";
    el.modeLabel.textContent = "Part 3";
    el.timerLabel.textContent = "Part 3 remaining";
    el.stageLabel.textContent = "Part 3 · Discussion";
    el.stageHint.textContent = "Discuss the question. Give reasons and examples, not only personal stories.";
    el.questionBox.innerHTML = `
      <p class="question-kicker">${escapeHtml(discussionLabel())}</p>
      <p class="question-text">${escapeHtml(q)}</p>
      <p class="progress-meta">Question ${session.p3Index + 1} of ${questions.length}</p>
    `;
    updateBankHints(card.slang, card.expressions, card.id);
    el.btnNext.textContent = session.p3Index === questions.length - 1 ? "Finish practice" : "Next";
    show(el.btnSkipPart);
    el.btnSkipPart.textContent = "结束练习";
    if (timerKind !== "part3" || !tickId) {
      startTimer(PART3_SECONDS, "part3", () => {
        showBanner("Part 3 时间到。你可以结束练习，或先答完当前问题。", "warn");
      });
    }
  }

  function cueCardHtml(card, withNotes, notesValue, readOnly) {
    const bullets = (card.bullets || []).map((b) => `<li>${escapeHtml(b)}</li>`).join("");
    const notes = withNotes
      ? `<label class="notes-label" for="prepNotes">Notes</label>
         <textarea id="prepNotes" class="notes-box" ${readOnly ? "readonly" : ""} placeholder="Write brief notes here…">${escapeHtml(notesValue || "")}</textarea>`
      : "";
    return `
      <div class="cue-card">
        <h3>${escapeHtml(card.title)}</h3>
        <p class="you-should">You should say:</p>
        <ul>${bullets}</ul>
      </div>
      ${notes}
    `;
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function goPart2() {
    hideBanner();
    renderPart2Prep();
  }

  function goPart3() {
    hideBanner();
    session.p3Index = 0;
    renderPart3();
  }

  function finishPractice() {
    stopTimer();
    hide(el.timerWrap);
    hide(el.practicePanel);
    hide(el.scenarioPanel);
    if (el.doneBanner) {
      if (isPart1Only()) {
        el.doneBanner.textContent = "You have finished this Part 1 practice session. No score is given for speaking practice.";
      } else if (isPart3Only()) {
        el.doneBanner.textContent = "You have finished this Part 3 practice session. No score is given for speaking practice.";
      } else {
        el.doneBanner.textContent = "You have finished this Part 1–3 practice session. No score is given for speaking practice.";
      }
    }
    show(el.donePanel);
    el.modeLabel.textContent = "Finished";
    hideBanner();
  }

  function onNext() {
    if (!session) return;
    if (session.phase === "part1") {
      if (session.p1Index < session.part1.questions.length - 1) {
        session.p1Index += 1;
        renderPart1();
      } else if (isPart1Only()) {
        finishPractice();
      } else {
        goPart2();
      }
      return;
    }
    if (session.phase === "part2-prep") {
      beginPart2Speak(false);
      return;
    }
    if (session.phase === "part2-speak") {
      goPart3();
      return;
    }
    if (session.phase === "part3") {
      if (session.p3Index < session.part3.length - 1) {
        session.p3Index += 1;
        renderPart3();
      } else {
        finishPractice();
      }
    }
  }

  function onSkipPart() {
    if (!session) return;
    if (session.phase === "part1") {
      if (isPart1Only()) finishPractice();
      else goPart2();
    } else if (session.phase === "part2-prep") beginPart2Speak(false);
    else if (session.phase === "part2-speak") goPart3();
    else if (session.phase === "part3") finishPractice();
  }

  function optionLabel(zh, en) {
    if (zh && en) return `${zh} — ${en}`;
    return zh || en || "";
  }

  function fillPart2Select(includeRandom) {
    const cards = bank.part2 || [];
    const randomOpt = includeRandom
      ? `<option value="random">随机抽取话题</option>`
      : "";
    el.topicSelect.innerHTML = randomOpt + cards
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(optionLabel(c.title_zh, c.title))}</option>`)
      .join("");
  }

  function fillPart1Select() {
    const topics = bank.part1 || [];
    const groups = [
      { key: "core", label: "常考开场" },
      { key: "new", label: "本季新题" },
      { key: "retained", label: "保留题目" },
    ];
    const used = new Set(groups.map((g) => g.key));
    const other = topics.filter((t) => !used.has(t.category));
    if (other.length) groups.push({ key: "__other", label: "其他" });

    const parts = [`<option value="random">随机抽取 · 开场问答 + 两个话题</option>`];
    groups.forEach((group) => {
      const items = group.key === "__other"
        ? other
        : topics.filter((t) => t.category === group.key);
      if (!items.length) return;
      const opts = items
        .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(optionLabel(t.topic_zh, t.topic))}</option>`)
        .join("");
      parts.push(`<optgroup label="${escapeHtml(group.label)}">${opts}</optgroup>`);
    });
    el.topicSelect.innerHTML = parts.join("");
  }

  function configurePickPanel(mode) {
    if (mode === "part1") {
      el.pickTitle.textContent = "选择 Part 1 话题";
      el.pickLead.textContent = "可随机抽取一组 Part 1 题目，或指定一个话题集练习。练习结束后不会进入 Part 2 或 Part 3。";
      el.topicSelectLabel.textContent = "Part 1 topic";
      el.btnBegin.textContent = "开始 Part 1";
      fillPart1Select();
      return;
    }
    if (mode === "part3") {
      el.pickTitle.textContent = "选择讨论话题";
      el.pickLead.textContent = "Part 3 讨论题与 Part 2 话题配套。选定或随机抽取一个话题后，直接练习对应的讨论题，无需先做 Part 2。";
      el.topicSelectLabel.textContent = "Part 2 topic · matching Part 3 set";
      el.btnBegin.textContent = "开始 Part 3";
      fillPart2Select(true);
      return;
    }
    el.pickTitle.textContent = "选择 Part 2 话题";
    el.pickLead.textContent = "选定话题后，会配上相应的 Part 3 讨论题，并从本季 Part 1 题库抽题。";
    el.topicSelectLabel.textContent = "Part 2 topic";
    el.btnBegin.textContent = "开始 Part 1";
    fillPart2Select(false);
  }

  async function startSession(modeOverride) {
    const name = (el.candidateName.value || "").trim();
    const code = (el.inviteCode.value || "").trim();
    if (!name) {
      showSetupError("Please enter your name before starting.");
      el.candidateName.focus();
      return null;
    }
    if (!code) {
      showSetupError("Please enter your invitation code before starting.");
      el.inviteCode.focus();
      return null;
    }
    hideSetupError();
    const mode = modeOverride || selectedValue("mode") || "full";
    const res = await fetch("/api/session/start", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        candidate_name: name,
        invite_code: code,
        module: "speaking",
        mode,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      showSetupError(data.error || "邀请码无效或已失效");
      return null;
    }
    return data;
  }

  async function loadBank() {
    const res = await fetch("/api/speaking/bank", { credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showSetupError((data && data.error) || "题库加载失败，请重试。");
      return false;
    }
    if (!(data.part1 && data.part1.length) || !(data.part2 && data.part2.length)) {
      showSetupError("题库不完整，请稍后重试。");
      return false;
    }
    bank = data;
    fillPart2Select(false);
    return true;
  }

  async function loadScenarios() {
    const res = await fetch("/api/speaking/scenarios", { credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      showSetupError((data && data.error) || "情景加载失败，请重试。");
      return false;
    }
    scenarios = data;
    return true;
  }

  function renderScenarioGrid() {
    if (!scenarios || !el.scenarioSceneGrid) return;
    const type = selectedValue("scenarioType") || "daily";
    const scenes = (scenarios.scenes || []).filter((s) => s.type === type);
    selectedSceneId = "";
    if (el.btnScenarioStart) el.btnScenarioStart.disabled = true;
    el.scenarioSceneGrid.innerHTML = scenes.map((s) => `
      <button type="button" class="scenario-scene-card liquid-glass" data-scene-id="${escapeHtml(s.id)}">
        <h3>${escapeHtml(s.title)}</h3>
        <p class="scene-zh">${escapeHtml(s.title_zh || "")}</p>
        <p class="scene-meta">${escapeHtml(s.partner_name || "")} · ${escapeHtml(s.partner_role || "")}</p>
      </button>
    `).join("") || `<p class="muted">该类型暂无情景。</p>`;
  }

  function selectSceneCard(sceneId) {
    selectedSceneId = sceneId;
    if (el.btnScenarioStart) el.btnScenarioStart.disabled = !sceneId;
    if (!el.scenarioSceneGrid) return;
    el.scenarioSceneGrid.querySelectorAll(".scenario-scene-card").forEach((card) => {
      card.classList.toggle("is-selected", card.getAttribute("data-scene-id") === sceneId);
    });
  }

  // —— Coach loop: correction gates, nudge, end review ——
  const coach = { mode: "medium", notes: {} };

  function coachNoteHtml(note) {
    if (!note || !note.upgrades || !note.upgrades.length) return "";
    const label = note.mode === "strict" ? "精修 · Sentence by sentence" : "中档纠错 · Two points";
    const rows = note.upgrades.map((u) => `<li><span class="coach-orig">${escapeHtml(u.original)}</span><span class="coach-arrow" aria-hidden="true">→</span><span class="coach-better">${escapeHtml(u.better)}</span>${u.why_zh ? `<span class="coach-why">${escapeHtml(u.why_zh)}</span>` : ""}</li>`).join("");
    return `<aside class="coach-note liquid-glass"><p class="coach-note-kicker">${label}</p><ul class="coach-note-list">${rows}</ul><p class="coach-note-shadow">跟读一遍地道说法 · Say the better version once</p></aside>`;
  }

  function renderChatLog() {
    if (!el.chatLog) return;
    const name = (chatScene && chatScene.partner_name) || "Partner";
    const flow = (chatScene && chatScene.flow) || [];
    el.chatLog.innerHTML = (chatHistory || []).map((turn, idx) => {
      const who = turn.role === "partner" ? name : "You";
      const klass = turn.role === "partner" ? "partner" : "student";
      let tag = "";
      if (flow.length && turn.role === "partner" && typeof turn.step === "number") {
        const f = flow[turn.step] || {};
        if (turn.kind === "question") {
          tag = `<span class="flow-tag">Q${turn.step + 1}/${flow.length} · Part ${f.part || 1}${f.topic_zh ? " · " + escapeHtml(f.topic_zh) : ""}</span>`;
        } else if (turn.kind === "closing") {
          tag = `<span class="flow-tag">对话结束 · End</span>`;
        }
      } else if (flow.length && turn.role === "partner" && !turn.kind) {
        tag = `<span class="flow-tag">寒暄 · Small talk</span>`;
      }
      const zh = turn.zh ? `<span class="chat-zh">${escapeHtml(turn.zh)}</span>` : "";
      const note = turn.role === "student" && coach.notes[idx] ? coachNoteHtml(coach.notes[idx]) : "";
      return `<div class="chat-bubble ${klass}${turn.kind === "question" ? " is-question" : ""}">${tag}<span class="chat-who">${escapeHtml(who)}</span>${escapeHtml(turn.text)}${zh}</div>${note}`;
    }).join("");
    el.chatLog.scrollTop = el.chatLog.scrollHeight;
  }

  function renderScenarioHints(scene) {
    scenarioTips = {
      expressions: scene.expressions || [],
      slang: scene.slang || [],
      objects: scene.objects || [],
    };
    if (el.objectsDockChip) {
      el.objectsDockChip.classList.toggle("hidden", !(scenarioTips.objects || []).length);
    }
    // keep legacy panels filled but hidden (tests / fallback)
    if (el.scenarioHintPanel) {
      el.scenarioHintPanel.innerHTML = renderHintLists(scene.slang, scene.expressions);
      bindTipReveals(el.scenarioHintPanel);
    }
    if (el.scenarioObjectCard) el.scenarioObjectCard.classList.add("hidden");
    if (el.scenarioObjectPanel) {
      el.scenarioObjectPanel.innerHTML = renderRevealTips(scene.objects || []);
      bindTipReveals(el.scenarioObjectPanel);
    }
  }

  async function openScenarioChat() {
    if (!selectedSceneId) return;
    el.btnScenarioStart.disabled = true;
    try {
      const res = await fetch("/api/speaking/chat/start", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scene_id: selectedSceneId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showSetupError(data.error || "无法开始对话");
        show(el.scenarioPickPanel);
        return;
      }
      chatScene = data.scene;
      chatHistory = data.history || [];
      coach.notes = {};
      hideCoachNudge();
      hide(el.setupPanel);
      hide(el.scenarioPickPanel);
      hide(el.donePanel);
      hide(el.practicePanel);
      show(el.scenarioPanel);
      el.modeLabel.textContent = "Scenario";
      el.scenarioStageLabel.textContent = `${chatScene.title_zh || ""} · ${chatScene.title || ""}`.replace(/^ · | · $/g, "");
      el.scenarioSetting.textContent = chatScene.setting || "";
      renderScenarioHints(chatScene);
      guided.step = 0;
      guided.answered = false;
      guided.done = false;
      renderChatLog();
      renderGuidedProgress();
      if (el.chatInput) el.chatInput.value = "";
      setupVoiceInput();
      setVoiceStatus("按住中心光球说话 · 松开发送");
      startVoiceOrb();
    } catch (err) {
      console.error(err);
      showSetupError("无法开始对话，请重试。");
    } finally {
      el.btnScenarioStart.disabled = !selectedSceneId;
    }
  }

  async function sendChat(event, overrideMessage) {
    if (event) event.preventDefault();
    if (!chatScene || voice.sending) return;
    const message = String(overrideMessage != null ? overrideMessage : (el.chatInput && el.chatInput.value) || "").trim();
    if (!message) return;
    voice.sending = true;
    if (el.btnChatSend) el.btnChatSend.disabled = true;
    setVoiceStatus("练习伙伴正在回应…");
    try {
      const res = await fetch("/api/speaking/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scene_id: chatScene.id,
          message,
          history: chatHistory,
          step: guidedFlow().length ? guided.step : undefined,
          coach_mode: coach.mode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showBanner(data.error || "发送失败，请重试。", "error");
        setVoiceStatus("发送失败，按住再试一次");
        return;
      }
      chatHistory = data.history || [];
      if (data.coach) {
        for (let i = chatHistory.length - 1; i >= 0; i -= 1) {
          if (chatHistory[i].role === "student") { coach.notes[i] = data.coach; break; }
        }
      }
      hideCoachNudge();
      chatScene = data.scene || chatScene;
      if (guidedFlow().length) {
        guided.answered = true;
        if (typeof data.step === "number") guided.step = data.step;
      }
      renderChatLog();
      renderGuidedProgress();
      if (el.chatInput) el.chatInput.value = "";
      setVoiceStatus(guidedFlow().length && !guided.done ? "点击「下一题」继续 · 或按住光球补充回答" : "按住中心光球说话 · 松开发送");
    } catch (err) {
      console.error(err);
      showBanner("发送失败，请检查网络。", "error");
      setVoiceStatus("网络异常，请重试");
    } finally {
      voice.sending = false;
      if (el.btnChatSend) el.btnChatSend.disabled = false;
    }
  }


  function hideCoachNudge() {
    const box = document.getElementById("coachNudge");
    if (box) { box.classList.add("hidden"); box.innerHTML = ""; }
  }

  async function askNudge() {
    const box = document.getElementById("coachNudge");
    if (!box || !chatScene) return;
    try {
      const res = await fetch("/api/speaking/nudge", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scene_id: chatScene.id, step: guidedFlow().length ? guided.step : undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) return;
      const kws = (data.keywords || []).map((k) => `<span class="coach-kw">${escapeHtml(k)}</span>`).join("");
      const prev = (data.previous || []).filter((p) => p.better).map((p) => `<li>${p.original ? `<span class="coach-orig">${escapeHtml(p.original)}</span><span class="coach-arrow" aria-hidden="true">→</span>` : ""}<span class="coach-better">${escapeHtml(p.better)}</span></li>`).join("");
      box.innerHTML = `<p class="coach-nudge-kicker">拉我一把 · Just a nudge</p>
        <p class="coach-nudge-line">关键词：${kws || "<span class='muted'>—</span>"}</p>
        <p class="coach-nudge-line">开头可以这样：<span class="coach-better">${escapeHtml(data.opening || "")}</span></p>
        ${prev ? `<p class="coach-nudge-line">上次卡住的表达，这次试着用上：</p><ul class="coach-note-list">${prev}</ul>` : ""}
        <p class="coach-note-shadow">只给提示，句子由你自己接完。</p>`;
      box.classList.remove("hidden");
    } catch (e) { /* nudge is optional */ }
  }

  async function loadCoachReview() {
    const box = document.getElementById("coachReview");
    if (!box) return;
    const hasStudent = (chatHistory || []).some((t) => t.role === "student");
    if (!chatScene || !hasStudent) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    try {
      const res = await fetch("/api/speaking/review", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scene_id: chatScene.id, history: chatHistory, coach_mode: coach.mode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) return;
      const ups = (data.upgrades || []).map((u) => `<li><span class="coach-orig">${escapeHtml(u.original)}</span><span class="coach-arrow" aria-hidden="true">→</span><span class="coach-better">${escapeHtml(u.better)}</span></li>`).join("");
      box.innerHTML = `<p class="coach-note-kicker">本场极简复盘 · Quick review</p>
        <div class="coach-review-block"><h3>今天最值得记住的升级</h3>${ups ? `<ul class="coach-note-list">${ups}</ul>` : `<p class="muted">这次没有抓到典型的中式表达。</p>`}</div>
        <div class="coach-review-block"><h3>今天最明显的 1 个老毛病</h3><p>${escapeHtml(data.habit || "")}</p></div>
        <div class="coach-review-block"><h3>明天的 60 秒热身题</h3><p>${escapeHtml(data.warmup || "")}</p></div>
        ${data.saved_to_notebook ? `<p class="coach-note-shadow">已存进错题本的「口语表达」。</p>` : ""}`;
      box.classList.remove("hidden");
    } catch (e) { /* review is optional */ }
  }

  document.querySelectorAll(".coach-mode").forEach((btn) => {
    btn.addEventListener("click", () => {
      coach.mode = btn.getAttribute("data-coach") || "medium";
      document.querySelectorAll(".coach-mode").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-checked", on ? "true" : "false");
      });
    });
  });
  document.getElementById("btnNudge")?.addEventListener("click", askNudge);

  // —— Guided scenario flow: 6–8 questions, click to advance ——
  function guidedFlow() {
    return (chatScene && Array.isArray(chatScene.flow) && chatScene.flow) || [];
  }

  function renderGuidedProgress() {
    const box = document.getElementById("scenarioFlow");
    const nextBtn = document.getElementById("btnScenarioNext");
    const flow = guidedFlow();
    if (!box) return;
    if (!flow.length) {
      box.hidden = true;
      if (nextBtn) nextBtn.classList.add("hidden");
      return;
    }
    box.hidden = false;
    const cur = Math.min(guided.step, flow.length - 1);
    const f = flow[cur] || {};
    const count = document.getElementById("scenarioFlowCount");
    const map = document.getElementById("scenarioFlowMap");
    const dots = document.getElementById("scenarioFlowDots");
    const topics = document.getElementById("scenarioTopics");
    if (count) count.textContent = guided.done ? `完成 · ${flow.length}/${flow.length}` : `第 ${cur + 1} / ${flow.length} 题`;
    if (map) map.textContent = `Part ${f.part || 1} · ${f.topic_zh || ""}${f.topic_en ? " · " + f.topic_en : ""}`;
    if (dots) {
      dots.innerHTML = flow.map((_, i) => {
        const cls = guided.done || i < cur ? "is-done" : i === cur ? "is-current" : "";
        return `<span class="flow-dot ${cls}"></span>`;
      }).join("");
    }
    if (topics) {
      const list = (chatScene && chatScene.topics) || [];
      topics.innerHTML = list.map((t) =>
        `<span class="topic-chip${Number(t.part) === Number(f.part) && !guided.done ? " is-active" : ""}">P${t.part} · ${escapeHtml(t.zh || "")}<em>${escapeHtml(t.en || "")}</em></span>`
      ).join("");
    }
    if (nextBtn) {
      nextBtn.classList.remove("hidden");
      if (guided.done) {
        nextBtn.innerHTML = `再练一次 <span aria-hidden="true">↻</span>`;
      } else if (cur >= flow.length - 1 && guided.answered) {
        nextBtn.innerHTML = `结束对话 <span aria-hidden="true">✓</span>`;
      } else {
        nextBtn.innerHTML = `下一题 <span aria-hidden="true">→</span>`;
      }
      nextBtn.disabled = !guided.answered && !guided.done;
      nextBtn.classList.toggle("is-ready", guided.answered && !guided.done);
    }
  }

  async function advanceGuided() {
    if (!chatScene) return;
    const flow = guidedFlow();
    if (!flow.length) return;
    if (guided.done) {
      openScenarioChat();
      return;
    }
    const nextBtn = document.getElementById("btnScenarioNext");
    if (nextBtn) nextBtn.disabled = true;
    try {
      const res = await fetch("/api/speaking/chat/next", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scene_id: chatScene.id, history: chatHistory, step: guided.step }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showBanner(data.error || "无法进入下一题", "error");
        return;
      }
      chatHistory = data.history || chatHistory;
      chatScene = data.scene || chatScene;
      if (typeof data.step === "number") guided.step = data.step;
      guided.done = !!data.done;
      guided.answered = false;
      renderChatLog();
      renderGuidedProgress();
      setVoiceStatus(guided.done ? "本情景已完成 · 可以再练一次" : "按住中心光球回答 · 松开发送");
    } catch (err) {
      console.error(err);
      showBanner("网络异常，请重试。", "error");
    }
  }

  function setVoiceStatus(text) {
    if (el.voiceStatus) el.voiceStatus.textContent = text;
  }

  function setListeningChrome(on) {
    if (el.btnHoldTalk) el.btnHoldTalk.classList.toggle("is-listening", !!on);
    if (el.btnHoldTalk) el.btnHoldTalk.classList.toggle("is-holding", !!on);
    if (el.listeningAurora) el.listeningAurora.classList.toggle("is-on", !!on);
    voice.energy = on ? 0.85 : 0.18;
  }

  function setupVoiceInput() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      voice.supported = false;
      if (el.voiceFallback) {
        el.voiceFallback.textContent = "当前浏览器不支持语音识别（建议 Chrome / Edge）。可改用桌面 Chrome 按住说话。";
        el.voiceFallback.classList.remove("hidden");
      }
      if (el.voiceOrbLabel) el.voiceOrbLabel.textContent = "不可用";
      setVoiceStatus("语音识别不可用");
      return;
    }
    voice.supported = true;
    if (el.voiceFallback) el.voiceFallback.classList.add("hidden");
    if (voice.recognition) {
      try { voice.recognition.abort(); } catch (e) { /* ignore */ }
    }
    const recogs = new SR();
    recogs.lang = "en-GB";
    recogs.interimResults = true;
    recogs.continuous = true;
    recogs.onresult = (ev) => {
      let interim = "";
      let finalText = voice.finalText || "";
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const piece = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalText = `${finalText} ${piece}`.trim();
        else interim += piece;
      }
      voice.finalText = finalText;
      voice.interim = interim;
      const live = `${finalText} ${interim}`.trim();
      if (live) setVoiceStatus(live);
      voice.energy = Math.min(1, 0.45 + live.length * 0.02);
    };
    recogs.onerror = (ev) => {
      if (ev.error === "not-allowed") {
        setVoiceStatus("请允许麦克风权限后重试");
        if (el.voiceFallback) {
          el.voiceFallback.textContent = "浏览器拦截了麦克风。请在地址栏允许麦克风后刷新。";
          el.voiceFallback.classList.remove("hidden");
        }
      }
    };
    recogs.onend = () => {
      if (voice.holding) {
        try { recogs.start(); } catch (e) { /* ignore */ }
      }
    };
    voice.recognition = recogs;
  }

  function beginHoldTalk(ev) {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    if (!chatScene || voice.sending) return;
    if (!voice.supported) {
      setupVoiceInput();
      if (!voice.supported) return;
    }
    voice.holding = true;
    voice.finalText = "";
    voice.interim = "";
    setListeningChrome(true);
    if (el.voiceOrbLabel) el.voiceOrbLabel.textContent = "松开发送";
    setVoiceStatus("正在听你说…");
    try {
      voice.recognition.start();
    } catch (e) {
      /* already started */
    }
  }

  async function endHoldTalk(ev) {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    if (!voice.holding) return;
    voice.holding = false;
    setListeningChrome(false);
    if (el.voiceOrbLabel) el.voiceOrbLabel.textContent = "按住说话";
    try {
      voice.recognition && voice.recognition.stop();
    } catch (e) { /* ignore */ }
    const message = `${voice.finalText || ""} ${voice.interim || ""}`.trim();
    voice.finalText = "";
    voice.interim = "";
    if (!message) {
      setVoiceStatus("没听清，请按住再试一次");
      return;
    }
    if (el.chatInput) el.chatInput.value = message;
    await sendChat(null, message);
  }

  function startVoiceOrb() {
    const canvas = el.voiceOrbCanvas;
    if (!canvas || voice.raf) return;
    const ctx = canvas.getContext("2d");
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const paint = (ts) => {
      voice.phase = (ts || 0) * 0.001;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 360;
      const h = canvas.clientHeight || 280;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.46;
      const energy = voice.energy || 0.2;
      const breath = 0.5 + 0.5 * Math.sin(voice.phase * 2.2);
      const R = 54 + energy * 18 + breath * 4;
      // soft ice→cobalt bloom (no purple)
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, R * 2.4);
      g.addColorStop(0, `rgba(215,240,255,${0.22 + energy * 0.25})`);
      g.addColorStop(0.45, `rgba(126,182,232,${0.14 + energy * 0.18})`);
      g.addColorStop(1, "rgba(58,111,191,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 2.4, 0, Math.PI * 2);
      ctx.fill();
      const n = reduce ? 24 : 72;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + voice.phase * (0.7 + (i % 5) * 0.03);
        const wobble = Math.sin(voice.phase * 3 + i) * (4 + energy * 10);
        const rr = R + wobble;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr * 0.92;
        const alpha = 0.25 + energy * 0.45;
        ctx.fillStyle = i % 3 === 0
          ? `rgba(215,240,255,${alpha})`
          : `rgba(126,182,232,${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(x, y, i % 4 === 0 ? 2.2 : 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      voice.raf = requestAnimationFrame(paint);
    };
    voice.raf = requestAnimationFrame(paint);
  }

  function stopVoiceOrb() {
    if (voice.raf) cancelAnimationFrame(voice.raf);
    voice.raf = 0;
  }

  async function startPractice() {
    el.btnStart.disabled = true;
    const track = selectedValue("track") || "bank";
    try {
      if (track === "scenario") {
        const started = await startSession("scenario");
        if (!started) return;
        const loaded = await loadScenarios();
        if (!loaded) return;
        hide(el.setupPanel);
        hide(el.donePanel);
        hide(el.practicePanel);
        hide(el.scenarioPanel);
        show(el.scenarioPickPanel);
        el.modeLabel.textContent = "Choose a scene";
        renderScenarioGrid();
        return;
      }

      const started = await startSession();
      if (!started) return;
      const loaded = await loadBank();
      if (!loaded) return;
    } catch (err) {
      console.error(err);
      showSetupError("无法开始练习，请检查网络后重试。");
      return;
    } finally {
      el.btnStart.disabled = false;
    }
    hide(el.setupPanel);
    hide(el.donePanel);
    hide(el.practicePanel);
    hide(el.scenarioPanel);
    hide(el.scenarioPickPanel);
    const mode = selectedValue("mode") || "full";
    if (mode === "topic" || mode === "part1" || mode === "part3") {
      configurePickPanel(mode);
      show(el.pickPanel);
      el.modeLabel.textContent = "Choose a topic";
      return;
    }
    beginSession();
  }

  function sessionIsReady(s) {
    if (!s) return false;
    if (s.mode === "part1") return !!(s.part1 && s.part1.questions.length);
    if (s.mode === "part3") return !!(s.card && (s.part3 || []).length);
    return !!(s.card && s.part1.questions.length && s.part3.length);
  }

  function beginSession() {
    session = buildSession();
    if (!sessionIsReady(session)) {
      const msg = session && session.mode === "part1"
        ? "未能生成 Part 1 练习，请重试。"
        : session && session.mode === "part3"
          ? "未能生成 Part 3 练习，请重试。"
          : "未能生成完整的 Part 1–3 练习，请重试。";
      showSetupError(msg);
      hide(el.pickPanel);
      show(el.setupPanel);
      session = null;
      return;
    }
    hide(el.setupPanel);
    hide(el.pickPanel);
    hide(el.donePanel);
    hide(el.scenarioPanel);
    hide(el.scenarioPickPanel);
    show(el.practicePanel);
    if (isPart3Only()) {
      session.phase = "part3";
      session.p3Index = 0;
      remaining = 0;
      timerKind = "";
      stopTimer();
      renderPart3();
      return;
    }
    session.phase = "part1";
    session.p1Index = 0;
    remaining = 0;
    timerKind = "";
    stopTimer();
    renderPart1();
  }

  function resetToSetup() {
    voice.holding = false;
    setListeningChrome(false);
    stopVoiceOrb();
    closeHintSheet();
    stopTimer();
    stopRecording(true);
    session = null;
    chatHistory = [];
    chatScene = null;
    selectedSceneId = "";
    remaining = 0;
    timerKind = "";
    hide(el.timerWrap);
    hide(el.practicePanel);
    hide(el.pickPanel);
    hide(el.scenarioPickPanel);
    hide(el.scenarioPanel);
    hide(el.donePanel);
    hideBanner();
    show(el.setupPanel);
    el.modeLabel.textContent = "Ready";
    el.timer.textContent = "--:--";
    el.timer.classList.remove("warn", "danger");
    el.tab1.classList.remove("hidden");
    el.tab2.classList.remove("hidden");
    el.tab3.classList.remove("hidden");
    el.tab1.classList.add("active");
    el.tab2.classList.remove("active");
    el.tab3.classList.remove("active");
    if (el.doneBanner) {
      el.doneBanner.textContent = "You have finished this Part 1–3 practice session. No score is given for speaking practice.";
    }
    setTrack(selectedValue("track") || "bank");
  }

  async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.recStatus.textContent = "当前浏览器不支持录音，可直接口头练习。";
      return;
    }
    try {
      rec.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      rec.chunks = [];
      rec.blob = null;
      rec.recorder = new MediaRecorder(rec.stream);
      rec.recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size) rec.chunks.push(ev.data);
      };
      rec.recorder.onstop = () => {
        rec.blob = new Blob(rec.chunks, { type: rec.recorder.mimeType || "audio/webm" });
        show(el.btnDownloadRec);
        el.recStatus.textContent = "录音已停，可下载到本机。";
      };
      rec.recorder.start();
      rec.recording = true;
      el.btnRecord.textContent = "停止录音";
      el.btnRecord.classList.add("recording");
      el.recStatus.textContent = "正在录音…（仅保存在本机）";
    } catch (err) {
      el.recStatus.textContent = "无法使用麦克风，可继续口头练习。";
    }
  }

  function stopRecording(silent) {
    if (rec.recorder && rec.recording) {
      try { rec.recorder.stop(); } catch (err) { /* ignore */ }
    }
    rec.recording = false;
    el.btnRecord.textContent = "开始录音";
    el.btnRecord.classList.remove("recording");
    if (rec.stream) {
      rec.stream.getTracks().forEach((t) => t.stop());
      rec.stream = null;
    }
    if (!silent && !rec.blob) el.recStatus.textContent = "";
  }

  function downloadRecording() {
    if (!rec.blob) return;
    const url = URL.createObjectURL(rec.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ielts-speaking-practice.webm";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function finishScenario() {
    voice.holding = false;
    setListeningChrome(false);
    stopVoiceOrb();
    closeHintSheet();
    try { voice.recognition && voice.recognition.abort(); } catch (e) { /* ignore */ }
    stopTimer();
    hide(el.timerWrap);
    hide(el.scenarioPanel);
    if (el.doneBanner) {
      el.doneBanner.textContent = "You have finished this scenario dialogue practice. No score is given for speaking practice.";
    }
    show(el.donePanel);
    loadCoachReview();
    el.modeLabel.textContent = "Finished";
  }

  wirePills("statusPills");
  wirePills("modePills");
  wirePills("scenarioTypePills");


  async function openScenarioFromDock() {
    setTrack("scenario");
    let loaded = false;
    try {
      const res = await fetch("/api/speaking/scenarios", { credentials: "same-origin" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        scenarios = data;
        loaded = true;
      }
    } catch (_) {
      loaded = false;
    }
    if (!loaded) {
      resetToSetup();
      setTrack("scenario");
      return;
    }
    voice.holding = false;
    setListeningChrome(false);
    stopVoiceOrb();
    closeHintSheet();
    stopTimer();
    stopRecording(true);
    session = null;
    chatHistory = [];
    chatScene = null;
    selectedSceneId = "";
    hide(el.timerWrap);
    hide(el.practicePanel);
    hide(el.pickPanel);
    hide(el.scenarioPanel);
    hide(el.donePanel);
    hide(el.setupPanel);
    hideBanner();
    show(el.scenarioPickPanel);
    el.modeLabel.textContent = "Choose a scene";
    renderScenarioGrid();
  }

  if (el.railBank) {
    el.railBank.addEventListener("click", () => {
      setTrack("bank");
      resetToSetup();
    });
  }
  if (el.railScenario) {
    el.railScenario.addEventListener("click", () => {
      openScenarioFromDock();
    });
  }

  document.getElementById("scenarioTypePills")?.addEventListener("change", () => {
    renderScenarioGrid();
  });
  el.scenarioSceneGrid?.addEventListener("click", (ev) => {
    const card = ev.target.closest(".scenario-scene-card");
    if (!card) return;
    selectSceneCard(card.getAttribute("data-scene-id"));
  });

  el.btnStart.addEventListener("click", startPractice);
  el.btnBegin.addEventListener("click", beginSession);
  el.btnNext.addEventListener("click", onNext);
  el.btnSkipPart.addEventListener("click", onSkipPart);
  el.btnQuit.addEventListener("click", resetToSetup);
  el.btnAgain.addEventListener("click", resetToSetup);
  el.btnRecord.addEventListener("click", () => {
    if (rec.recording) stopRecording(false);
    else startRecording();
  });
  el.btnDownloadRec.addEventListener("click", downloadRecording);
  el.btnScenarioBack?.addEventListener("click", () => {
    hide(el.scenarioPickPanel);
    show(el.setupPanel);
    el.modeLabel.textContent = "Ready";
  });
  el.btnScenarioStart?.addEventListener("click", openScenarioChat);
  el.chatForm?.addEventListener("submit", sendChat);
  document.querySelectorAll(".hint-dock-chip").forEach((chip) => {
    chip.addEventListener("click", () => openHintSheet(chip.getAttribute("data-sheet") || "expressions"));
  });
  el.hintSheetBackdrop?.addEventListener("click", closeHintSheet);
  el.hintSheetClose?.addEventListener("click", closeHintSheet);
  document.getElementById("btnScenarioNext")?.addEventListener("click", advanceGuided);
  if (el.btnHoldTalk) {
    const start = (ev) => beginHoldTalk(ev);
    const end = (ev) => endHoldTalk(ev);
    el.btnHoldTalk.addEventListener("pointerdown", start);
    el.btnHoldTalk.addEventListener("pointerup", end);
    el.btnHoldTalk.addEventListener("pointercancel", end);
    el.btnHoldTalk.addEventListener("pointerleave", (ev) => {
      if (voice.holding) endHoldTalk(ev);
    });
    el.btnHoldTalk.addEventListener("contextmenu", (ev) => ev.preventDefault());
  }
  el.btnScenarioQuit?.addEventListener("click", finishScenario);
  el.btnScenarioRestart?.addEventListener("click", () => {
    hide(el.scenarioPanel);
    show(el.scenarioPickPanel);
    el.modeLabel.textContent = "Choose a scene";
    renderScenarioGrid();
  });


  // Dinggao WebGL stage (pointer-damped refraction field)
  try {
    const stageHost = document.getElementById("dinggaoStage");
    if (stageHost && typeof window.mountDinggaoStage === "function") {
      window.mountDinggaoStage(stageHost, {
        earthUrl: stageHost.getAttribute("data-earth") || "/static/images/earth-globe.webp",
      });
    }
  } catch (_) { /* keep practice usable if stage fails */ }

  setTrack("bank");
})();
