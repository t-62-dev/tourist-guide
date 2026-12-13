// 出典一覧ページ：data/spots.json を読み込んで、写真ごとの作者とライセンスを並べる

const listEl = document.getElementById("credits-list");

// "作者 / Wikimedia Commons: URL" の形の文字から、作者とURLを取り出す
function splitSource(text) {
  const match = text.match(/^(.*?)\s*\/\s*Wikimedia Commons:\s*(https?:\/\/\S+)\s*$/);
  if (match) return { author: match[1], url: match[2] };
  return { author: text, url: "" };
}

async function showCredits() {
  try {
    const response = await fetch("data/spots.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    // 見出しに件数を出す（問題を増やすと自動で増える）
    document.querySelector(".credits-title").textContent = `写真の出典・ライセンス一覧（${data.spots.length}件）`;

    data.spots.forEach((spot) => {
      const { author, url } = splitSource(spot.imageSource);

      const item = document.createElement("li");
      item.className = "credits-item";

      const img = document.createElement("img");
      img.src = `images/${spot.image}`;
      img.alt = spot.name;
      img.loading = "lazy";
      img.className = "credits-thumb";

      const body = document.createElement("div");
      body.className = "credits-body";

      const name = document.createElement("p");
      name.className = "credits-name";
      name.textContent = spot.name;

      const authorLine = document.createElement("p");
      authorLine.append("作者：");
      if (url) {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = author;
        authorLine.append(link, "（Wikimedia Commons）");
      } else {
        authorLine.append(author);
      }

      const license = document.createElement("p");
      license.textContent = `ライセンス：${spot.license}`;

      body.append(name, authorLine, license);
      item.append(img, body);
      listEl.append(item);
    });
  } catch (error) {
    console.error(error);
    listEl.outerHTML = "<p>一覧を読み込めませんでした。サーバー経由で開いてください（README.md を参照）。</p>";
  }
}

showCredits();
