// =============================================
// 観光地クイズ（写真を見て名前を4択で当てる）
// =============================================

// 設定
const DATA_FILE = "data/spots.json"; // 問題データの場所
const IMAGE_FOLDER = "images/";       // 写真を入れるフォルダ
const CHOICE_COUNT = 4;               // 選択肢の数（4択）

// 画面の部品を取り出しておく
const photoEl = document.getElementById("photo");
const creditEl = document.getElementById("credit");
const progressEl = document.getElementById("progress");
const choicesEl = document.getElementById("choices");
const resultEl = document.getElementById("result");
const judgeEl = document.getElementById("judge");
const nextButton = document.getElementById("next");
const messageEl = document.getElementById("message");

// クイズの状態
let spots = [];         // 全問題
let extraChoices = [];  // 不正解用に追加で使える名前
let order = [];         // 出題する順番
let current = 0;        // 今何問目か（0から数える）
let score = 0;          // 正解数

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
  // まず、データの中のほかの観光地名から不正解を選ぶ
  const otherNames = spots
    .map((spot) => spot.name)
    .filter((name) => name !== answer.name);
  let wrongNames = shuffle(otherNames).slice(0, CHOICE_COUNT - 1);

  // 問題数が少なくて足りないときは、extraChoices から補う
  if (wrongNames.length < CHOICE_COUNT - 1) {
    const extras = extraChoices.filter(
      (name) => name !== answer.name && !wrongNames.includes(name)
    );
    const needed = CHOICE_COUNT - 1 - wrongNames.length;
    wrongNames = wrongNames.concat(shuffle(extras).slice(0, needed));
  }

  return shuffle([answer.name, ...wrongNames]);
}

// 1問を画面に表示する
function showQuestion() {
  const spot = order[current];

  progressEl.textContent = `${current + 1} / ${order.length} 問目`;
  photoEl.src = IMAGE_FOLDER + spot.image;
  photoEl.alt = "観光地の写真（名前を当ててください）";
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
  if (isCorrect) score++;

  // すべてのボタンを押せなくして、正解のボタンに色をつける
  for (const button of choicesEl.querySelectorAll("button")) {
    button.disabled = true;
    if (button.textContent === spot.name) button.classList.add("correct");
  }
  if (!isCorrect) clickedButton.classList.add("wrong");

  // 結果と解説を表示する
  judgeEl.textContent = isCorrect ? "⭕ 正解！" : "❌ 不正解";
  judgeEl.className = "judge " + (isCorrect ? "correct" : "wrong");
  document.getElementById("info-name").textContent = spot.name;
  document.getElementById("info-prefecture").textContent = spot.prefecture;
  document.getElementById("info-category").textContent = spot.category;
  document.getElementById("info-description").textContent = spot.description;

  const isLast = current === order.length - 1;
  nextButton.textContent = isLast ? "結果を見る" : "次の問題へ";
  resultEl.hidden = false;
  resultEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// 「次の問題へ」ボタン
nextButton.addEventListener("click", () => {
  current++;
  if (current < order.length) {
    showQuestion();
  } else {
    showFinalResult();
  }
});

// 全問終わったら成績を表示する
function showFinalResult() {
  progressEl.textContent = "";
  choicesEl.innerHTML = "";
  resultEl.hidden = true;
  photoEl.removeAttribute("src");
  creditEl.textContent = "";

  judgeEl.className = "judge";
  judgeEl.textContent = "";
  messageEl.hidden = false;
  messageEl.innerHTML = "";

  const text = document.createElement("p");
  text.textContent = `お疲れさまでした！ ${order.length} 問中 ${score} 問正解です。`;
  const again = document.createElement("button");
  again.type = "button";
  again.className = "next-button";
  again.textContent = "もう一度挑戦する";
  again.addEventListener("click", startQuiz);
  messageEl.append(text, again);
}

// クイズを最初から始める（問題の順番は毎回ランダム）
function startQuiz() {
  order = shuffle(spots);
  current = 0;
  score = 0;
  messageEl.hidden = true;
  showQuestion();
}

// 最初に問題データ（JSON）を読み込む
async function loadData() {
  try {
    const response = await fetch(DATA_FILE);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    spots = data.spots;
    extraChoices = data.extraChoices || [];
    startQuiz();
  } catch (error) {
    console.error(error);
    messageEl.hidden = false;
    messageEl.textContent =
      "問題データを読み込めませんでした。index.html を直接ダブルクリックで開いた場合は、" +
      "ローカルサーバーを使って開いてください（README.md を参照）。";
  }
}

loadData();
