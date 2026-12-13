// =============================================
// 日本の観光地クイズ（写真を見て名前を4択で当てる）
// ・スタート画面で出題の種類（モード）を選べる。記録はモードに関係なく共通
// ・1日10問のノルマ制
// ・連続日数、今日の正解数、通算の正答率をブラウザの中に記録する
// ・開くとスタート画面。左上の「日本の観光地クイズ」でいつでもスタート画面に戻れる
// =============================================

// 設定
const DATA_FILE = "data/spots.json"; // 問題データの場所
const IMAGE_FOLDER = "images/";       // 写真を入れるフォルダ
const CHOICE_COUNT = 4;               // 選択肢の数（4択）
const DAILY_COUNT = 10;               // 1日に出題する問題数
const REVIEW_MAX_PER_DAY = 5;         // 1日の問題のうち、復習問題を最大何問入れるか
const PRACTICE_COUNT = 10;            // 「もう10問練習する」で出題する問題数
const STORAGE_KEY = "touristQuiz.record"; // ブラウザに記録を保存するときの名前

// 出題の種類（モード）。id は data/spots.json の "mode" と同じ文字
// question はクイズ中に写真の下に出す問いかけ
const MODES = [
  { id: "all", label: "すべて" },
  { id: "heritage", label: "世界遺産", question: "この世界遺産の名前は？" },
  { id: "castle", label: "城", question: "この城の名前は？" },
  { id: "temple", label: "寺社", question: "この寺社の名前は？" },
  { id: "nature", label: "自然・名勝", question: "この場所の名前は？" },
  { id: "town", label: "温泉・町並み", question: "この温泉地・町並みの名前は？" },
];

// 画面の部品を取り出しておく
const photoEl = document.getElementById("photo");
const creditEl = document.getElementById("credit");
const progressEl = document.getElementById("progress");
const choicesEl = document.getElementById("choices");
const resultEl = document.getElementById("result");
const judgeEl = document.getElementById("judge");
const nextButton = document.getElementById("next");
const messageEl = document.getElementById("message");
const quizAreaEl = document.getElementById("quiz-area");
const statsEl = document.getElementById("stats");
const streakEl = document.getElementById("stat-streak");
const todayLabelEl = document.getElementById("stat-today-label");
const todayEl = document.getElementById("stat-today");
const rateEl = document.getElementById("stat-rate");
const startEl = document.getElementById("start");
const startButton = document.getElementById("start-button");
const homeButton = document.getElementById("home-button");
const modeListEl = document.getElementById("mode-list");
const questionEl = document.getElementById("question");

// クイズの状態
let spots = [];    // 全問題
let order = [];    // 今日出題する問題（DAILY_COUNT 問）
let current = 0;   // 今何問目か（0から数える）
let record;        // ブラウザに保存する学習の記録
let practice = null;     // 追加練習中の状態（ノルマ中は null）
let lastPractice = null; // 直前の追加練習の結果（完了画面に表示する）

// ---------------------------------------------
// 日付の計算
// ---------------------------------------------

// 日付を「2026-12-13」の形の文字列にする（パソコンの時計の日付を使う）
function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function todayString() {
  return formatDate(new Date());
}

function yesterdayString() {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return formatDate(date);
}

// ---------------------------------------------
// 学習の記録（ブラウザの localStorage に保存）
// ---------------------------------------------

function emptyRecord() {
  return {
    lastDoneDate: null, // 最後にノルマを完了した日
    streak: 0,          // 連続日数
    totalAnswered: 0,   // これまでに答えた問題数
    totalCorrect: 0,    // これまでに正解した問題数
    reviewList: [],     // 間違えた問題（観光地の名前）。正解するまで残る
    today: null,        // 今日の進み具合
    mode: "all",        // 最後に選んだ出題の種類（初めては「すべて」）
  };
}

function loadRecord() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? { ...emptyRecord(), ...saved } : emptyRecord();
  } catch (error) {
    return emptyRecord(); // 読めないときは新しく始める
  }
}

function saveRecord() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch (error) {
    // 保存できない設定のブラウザでも、クイズ自体は動くようにする
    console.warn("記録を保存できませんでした", error);
  }
}

// 画面に出す連続日数。最後に完了したのが今日か昨日なら続いている。それより前なら0日
function currentStreak() {
  if (record.lastDoneDate === todayString() || record.lastDoneDate === yesterdayString()) {
    return record.streak;
  }
  return 0;
}

// 1日のノルマの問題数
function dailyTarget() {
  return Math.min(DAILY_COUNT, spots.length);
}

// ---------------------------------------------
// 出題の種類（モード）
// ---------------------------------------------

function findMode(id) {
  return MODES.find((m) => m.id === id) || MODES[0];
}

// そのモードで出題する問題の一覧（「すべて」なら全問題）
function spotsInMode(modeId) {
  return modeId === "all" ? spots : spots.filter((spot) => spot.mode === modeId);
}

// 今選んでいるモード（記録に保存してあるもの。知らない値なら「すべて」）
function currentMode() {
  return findMode(record.mode).id;
}

// ---------------------------------------------
// 今日の問題
// ---------------------------------------------

// 日付が変わっていたら、今日の記録を新しくする（問題は「はじめる」を押したときに選ぶ）
function ensureToday() {
  if (!record.today || record.today.date !== todayString()) {
    record.today = {
      date: todayString(),
      questions: [], // 今日のノルマの問題（観光地の名前）
      mode: null,    // 今日のノルマの問題を選んだときのモード
      answered: 0,
      correct: 0,
      practiced: [],
    };
    saveRecord();
  }
  if (!record.today.practiced) record.today.practiced = []; // 古い記録への対応

  // 保存してある名前から問題を取り出す（問題データから消えた名前は除く）
  order = record.today.questions
    .map((name) => spots.find((spot) => spot.name === name))
    .filter(Boolean);
  current = Math.min(record.today.answered, order.length);
}

// 「はじめる」を押したとき、選んだモードで今日のノルマの問題をそろえる。
// ・答えた分はそのまま数える（モードを変えても、今日の10問は共通）
// ・まだ答えていない分は、選んだモードと違えば選び直す
function prepareDaily(modeId) {
  const target = dailyTarget();
  const answered = Math.min(record.today.answered, order.length);
  if (record.today.answered >= target) return; // 今日のノルマは完了済み

  const done = order.slice(0, answered);
  const rest = order.slice(answered);
  const savedMode = record.today.mode || "all"; // モードがなかったころの記録は「すべて」とみなす
  const keep = savedMode === modeId ? rest : [];
  if (keep.length === rest.length && order.length >= target) return; // そのまま続きから

  const extra = pickTodayQuestions(modeId, target - done.length - keep.length, [...done, ...keep]);
  order = [...done, ...keep, ...extra];
  record.today.questions = order.map((spot) => spot.name);
  record.today.mode = modeId;
  current = answered;
  saveRecord();
}

// 追加練習の問題を選ぶ：選んだモードの中から、今日まだ出ていない問題を優先し、
// 足りなければ今日出た問題から選ぶ
function pickPracticeQuestions(modeId, count) {
  const seenToday = [...record.today.questions, ...record.today.practiced];
  const pool = spotsInMode(modeId);
  const notSeen = shuffle(pool.filter((spot) => !seenToday.includes(spot.name)));
  const seen = shuffle(pool.filter((spot) => seenToday.includes(spot.name)));
  return [...notSeen, ...seen].slice(0, count);
}

// 今日の問題を選ぶ：選んだモードの中から、復習リストの問題を先に入れ、残りをほかの問題からランダムに選ぶ
// exclude に渡した問題（今日すでに出した問題など）は選ばない
function pickTodayQuestions(modeId, count, exclude = []) {
  const candidates = spotsInMode(modeId).filter((spot) => !exclude.includes(spot));
  const reviewAlready = exclude.filter((spot) => isInReview(spot)).length;
  const reviewMax = Math.max(0, REVIEW_MAX_PER_DAY - reviewAlready);

  const allReview = shuffle(candidates.filter((spot) => isInReview(spot)));
  const reviewSpots = allReview.slice(0, Math.min(reviewMax, count));

  // 残りは、復習リストに入っていない問題から選ぶ
  // （それでも足りないときだけ、残りの復習問題で補う）
  const notReview = shuffle(candidates.filter((spot) => !isInReview(spot)));
  const leftoverReview = allReview.slice(reviewSpots.length);
  const otherSpots = [...notReview, ...leftoverReview].slice(0, count - reviewSpots.length);

  // 復習問題が最初にかたまらないよう、最後に順番を混ぜる
  return shuffle([...reviewSpots, ...otherSpots]);
}

// この問題が復習リストに入っているか
function isInReview(spot) {
  return record.reviewList.includes(spot.name);
}

// 間違えたら復習リストに入れ、正解したら外す
function updateReviewList(spot, isCorrect) {
  if (isCorrect) {
    record.reviewList = record.reviewList.filter((name) => name !== spot.name);
  } else if (!isInReview(spot)) {
    record.reviewList.push(spot.name);
  }
}

// 1問答えるたびに記録する
function recordAnswer(spot, isCorrect) {
  updateReviewList(spot, isCorrect);

  // 追加練習：正答率と復習リストにだけ反映する（今日のノルマと連続日数は変えない）
  if (practice) {
    record.totalAnswered++;
    if (isCorrect) {
      record.totalCorrect++;
      practice.correct++;
    }
    saveRecord();
    return;
  }

  record.today.answered++;
  record.totalAnswered++;
  if (isCorrect) {
    record.today.correct++;
    record.totalCorrect++;
  }

  // 今日の最後の問題を答えたら「ノルマ完了」として連続日数を更新する
  if (record.today.answered === order.length) {
    const today = todayString();
    if (record.lastDoneDate === yesterdayString()) {
      record.streak++;          // 昨日も完了していた → 1日のばす
    } else if (record.lastDoneDate !== today) {
      record.streak = 1;        // 1日以上空いた（または初めて） → 1日目から
    }
    record.lastDoneDate = today;
  }

  saveRecord();
}

// 通算の正答率（ノルマと練習を合わせた全回答）を「78%」の形で返す
function overallRateText() {
  return record.totalAnswered === 0
    ? "—"
    : `${Math.round((record.totalCorrect / record.totalAnswered) * 100)}%`;
}

// ノルマを今日もう終えたか
function isDailyDone() {
  return record.today.answered >= dailyTarget();
}

// 画面上の記録欄を更新する（ノルマ中は「今日の正解」、追加練習中は「練習の正解」）
function updateStats() {
  streakEl.textContent = `${currentStreak()}日`;
  if (practice) {
    todayLabelEl.textContent = "練習の正解";
    todayEl.textContent = `${practice.correct} / ${practice.questions.length}`;
  } else {
    todayLabelEl.textContent = "今日の正解";
    todayEl.textContent = `${record.today ? record.today.correct : 0} / ${dailyTarget()}`;
  }
  rateEl.textContent = overallRateText();
}

// ---------------------------------------------
// クイズ本体
// ---------------------------------------------

// 配列の順番をランダムに並べ替えた「新しい配列」を返す
function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// 正解の観光地に対して、4つの選択肢（正解1＋不正解3）を作る
function makeChoices(answer) {
  // 不正解の3つは、なるべく正解と同じモードの問題から選ぶ（城の問題なら選択肢も城）。
  // 同じモードの問題が足りないときだけ、ほかのモードから補う
  const others = spots.filter((spot) => spot.name !== answer.name);
  const sameMode = shuffle(others.filter((spot) => spot.mode === answer.mode));
  const otherMode = shuffle(others.filter((spot) => spot.mode !== answer.mode));
  const wrongNames = [...sameMode, ...otherMode]
    .slice(0, CHOICE_COUNT - 1)
    .map((spot) => spot.name);

  return shuffle([answer.name, ...wrongNames]);
}

// 今解いている問題の一覧と、何問目か（ノルマ中と追加練習中で切り替える）
function activeQuestions() {
  return practice ? practice.questions : order;
}

function activeIndex() {
  return practice ? practice.index : current;
}

// 1問を画面に表示する
function showQuestion() {
  const questions = activeQuestions();
  const index = activeIndex();
  const spot = questions[index];

  const label = practice ? "練習" : "今日の";
  const reviewMark = isInReview(spot) ? "（復習）" : "";
  const modeLabel = currentMode() === "all" ? "" : `${findMode(currentMode()).label}｜`;
  progressEl.textContent = `${modeLabel}${label} ${index + 1} / ${questions.length} 問目${reviewMark}`;
  photoEl.src = IMAGE_FOLDER + spot.image;
  photoEl.alt = "問題の写真（名前を当ててください）";
  questionEl.textContent = findMode(spot.mode).question || "この場所の名前は？";
  creditEl.textContent = `出典：${spot.imageSource}／ライセンス：${spot.license}`;

  resultEl.hidden = true;
  choicesEl.innerHTML = "";

  for (const name of makeChoices(spot)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice-button";
    button.textContent = name;
    button.addEventListener("click", () => checkAnswer(button, spot));
    choicesEl.appendChild(button);
  }
}

// ボタンが押されたら答え合わせをする
function checkAnswer(clickedButton, spot) {
  const isCorrect = clickedButton.textContent === spot.name;
  const wasReview = isInReview(spot);
  recordAnswer(spot, isCorrect);
  updateStats();

  // すべてのボタンを押せなくして、正解のボタンに色をつける
  for (const button of choicesEl.querySelectorAll("button")) {
    button.disabled = true;
    if (button.textContent === spot.name) button.classList.add("correct");
  }
  if (!isCorrect) clickedButton.classList.add("wrong");

  // 結果と解説を表示する
  if (isCorrect) {
    judgeEl.textContent = wasReview ? "⭕ 正解！ 復習リストから外しました" : "⭕ 正解！";
  } else {
    judgeEl.textContent = "❌ 不正解（復習リストに入れました）";
  }
  judgeEl.className = "judge " + (isCorrect ? "correct" : "wrong");
  document.getElementById("info-name").textContent = spot.name;
  document.getElementById("info-prefecture").textContent = spot.prefecture;
  document.getElementById("info-category").textContent = spot.category;
  document.getElementById("info-description").textContent = spot.description;

  // 英語の概要（データに入っているときだけ表示する）
  const englishText = (spot.descriptionEn || "").trim();
  document.getElementById("info-description-en").textContent = englishText;
  document.getElementById("english").hidden = englishText === "";

  const isLast = activeIndex() === activeQuestions().length - 1;
  if (!isLast) {
    nextButton.textContent = "次の問題へ";
  } else {
    nextButton.textContent = practice ? "練習の結果を見る" : "今日の結果を見る";
  }
  resultEl.hidden = false;
  resultEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// ---------------------------------------------
// 画面の切り替え（スタート画面・クイズ・完了画面）
// ---------------------------------------------

// どの画面を出すかを切り替える（"start" / "quiz" / "done"）
function showScreen(name) {
  startEl.hidden = name !== "start";
  statsEl.hidden = name === "start";
  quizAreaEl.hidden = name !== "quiz";
  messageEl.hidden = name !== "done";
  if (name !== "quiz") progressEl.textContent = "";
  window.scrollTo({ top: 0 });
}

// スタート画面を出す
function showStart() {
  // クイズの途中で戻ってきたときは、追加練習をやめる（答えた分の記録は保存済み）
  practice = null;
  lastPractice = null;

  // 日付が変わっていたら、今日の記録を新しくする
  ensureToday();

  document.getElementById("start-lead").textContent =
    `世界遺産・城・寺社・自然・温泉など日本の観光地${spots.length}か所を写真で当てる4択クイズ。英語の解説つき`;
  renderModeButtons();
  document.getElementById("start-streak").textContent = `${currentStreak()}日`;
  document.getElementById("start-rate").textContent = overallRateText();

  const statusEl = document.getElementById("start-status");
  if (isDailyDone()) {
    statusEl.textContent = "🎉 今日のノルマ完了";
    statusEl.className = "start-status done";
    startButton.textContent = `${PRACTICE_COUNT}問練習する`;
  } else {
    const answered = record.today.answered;
    const target = dailyTarget();
    const modeChanged = (record.today.mode || "all") !== currentMode();
    if (answered === 0) {
      statusEl.textContent = "";
    } else if (modeChanged) {
      statusEl.textContent =
        `今日は ${answered} / ${target} 問まで解きました。残りの${target - answered}問を「${findMode(currentMode()).label}」から出題します。`;
    } else {
      statusEl.textContent = `今日は ${answered} / ${target} 問まで解きました。続きから始めます。`;
    }
    statusEl.className = "start-status";
    startButton.textContent = `今日の${target}問をはじめる`;
  }

  const reviewEl = document.getElementById("start-review");
  reviewEl.textContent = `復習 ${record.reviewList.length} 問あり`;
  reviewEl.hidden = record.reviewList.length === 0;

  showScreen("start");
}

// スタート画面に、出題の種類（モード）のボタンを並べる。押したボタンが選ばれた状態になる
function renderModeButtons() {
  modeListEl.innerHTML = "";
  for (const mode of MODES) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mode-button";
    button.setAttribute("aria-pressed", String(mode.id === currentMode()));

    const label = document.createElement("span");
    label.textContent = mode.label;
    const count = document.createElement("span");
    count.className = "mode-count";
    count.textContent = `${spotsInMode(mode.id).length}問`;
    button.append(label, count);

    button.addEventListener("click", () => {
      record.mode = mode.id;
      saveRecord();
      showStart();
    });
    modeListEl.appendChild(button);
  }
}

// 今日のノルマを始める（途中までやっていれば続きから。残りの問題は選んだモードから出す）
function startDaily() {
  practice = null;
  prepareDaily(currentMode());
  current = Math.min(record.today.answered, order.length);
  updateStats();
  showScreen("quiz");
  showQuestion();
}

// 追加練習を始める：PRACTICE_COUNT 問出題する
function startPractice() {
  const questions = pickPracticeQuestions(currentMode(), PRACTICE_COUNT);
  record.today.practiced.push(...questions.map((spot) => spot.name));
  saveRecord();

  practice = { questions, index: 0, correct: 0 };
  updateStats();
  showScreen("quiz");
  showQuestion();
}

// 「次の問題へ」ボタン
nextButton.addEventListener("click", () => {
  // 解いている途中で日付が変わっていたら、スタート画面に戻って新しい日の問題を用意する
  if (record.today.date !== todayString()) {
    showStart();
    return;
  }

  // 追加練習中
  if (practice) {
    practice.index++;
    if (practice.index < practice.questions.length) {
      showQuestion();
    } else {
      lastPractice = { count: practice.questions.length, correct: practice.correct };
      practice = null;
      showDailyDone();
    }
    return;
  }

  // ノルマ中
  current++;
  if (current < order.length) {
    showQuestion();
  } else {
    showDailyDone();
  }
});

// スタート画面の大きなボタン（ノルマ前は「今日の10問をはじめる」、完了後は「10問練習する」）
startButton.addEventListener("click", () => {
  if (isDailyDone()) {
    startPractice();
  } else {
    startDaily();
  }
});

// 左上の「日本の観光地クイズ」：いつでもスタート画面に戻る
homeButton.addEventListener("click", () => {
  if (spots.length > 0) showStart();
});

// ノルマや追加練習が終わったら完了画面を表示する
function showDailyDone() {
  updateStats();
  showScreen("done");
  messageEl.innerHTML = "";

  const title = document.createElement("p");
  title.className = "done-title";
  title.textContent = "🎉 今日のノルマ完了！";

  const score = document.createElement("p");
  score.textContent = `今日は ${dailyTarget()} 問中 ${record.today.correct} 問正解でした。`;

  const streak = document.createElement("p");
  streak.textContent = `${currentStreak()}日連続で達成中です。`;

  const review = document.createElement("p");
  review.textContent =
    record.reviewList.length === 0
      ? "復習リストは空です。"
      : `復習リストに ${record.reviewList.length} 問あります。明日の${DAILY_COUNT}問に優先して出題します。`;

  messageEl.append(title, score, streak);

  // 直前に追加練習をしていたら、その結果も出す
  if (lastPractice) {
    const practiceScore = document.createElement("p");
    practiceScore.textContent = `追加練習：${lastPractice.count} 問中 ${lastPractice.correct} 問正解でした。`;
    messageEl.append(practiceScore);
  }

  const practiceButton = document.createElement("button");
  practiceButton.type = "button";
  practiceButton.className = "next-button";
  practiceButton.textContent = `もう${PRACTICE_COUNT}問練習する`;
  practiceButton.addEventListener("click", startPractice);

  const note = document.createElement("p");
  note.className = "done-note";
  note.textContent =
    "追加練習の結果は、通算の正答率と復習リストに反映されます（連続日数は1日1回だけ数えます）。";

  messageEl.append(review, practiceButton, note);
}

// 最初に問題データ（JSON）を読み込み、スタート画面を出す
async function loadData() {
  record = loadRecord();
  try {
    const response = await fetch(DATA_FILE);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    spots = data.spots;
    showStart();
  } catch (error) {
    console.error(error);
    showScreen("done");
    statsEl.hidden = true;
    messageEl.textContent =
      "問題データを読み込めませんでした。index.html を直接ダブルクリックで開いた場合は、" +
      "ローカルサーバーを使って開いてください（README.md を参照）。";
  }
}

loadData();

// ホーム画面に追加したとき、電波がなくても使えるようにする（sw.js を参照）
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((error) => console.error(error));
  });
}
