const $ = id => document.getElementById(id);

// -------------------------
// 役職一覧
// -------------------------

const roles = [
  // 村人陣営
  { name: "村人", faction: "村人陣営", desc: "特殊能力はありません。" },
  { name: "占い師", faction: "村人陣営", desc: "夜に1人を占い、陣営を確認します。吸血鬼を占うと死亡させます。" },
  { name: "騎士", faction: "村人陣営", desc: "夜に1人を護衛します。自分自身も守れます。" },
  { name: "霊媒師", faction: "村人陣営", desc: "死亡者の役職を確認し、その役職に降霊できます。" },
  { name: "呪術師", faction: "村人陣営", desc: "処刑されたとき、生存者1人を道連れにします。" },
  { name: "恋人", faction: "村人陣営", desc: "恋人同士は互いを知っています。片方が死亡すると、もう片方も後を追います。" },
  { name: "ハンター", faction: "村人陣営", desc: "ゲーム中1度だけ、夜に1人を攻撃できます。" },
  { name: "バカ", faction: "村人陣営", desc: "別の村人役職だと思い込んでいますが、能力は正常に働きません。" },
  { name: "独裁者", faction: "村人陣営", desc: "ゲーム中最大3回、昼の処刑者を独断で指定できます。" },
  { name: "コスプレイヤー", faction: "村人陣営", desc: "夜に1人を護衛します。自分自身も守れます。占い結果は人狼陣営で、人狼の襲撃を受けません。" },

  // 人狼陣営
  { name: "人狼", faction: "人狼陣営", desc: "夜に襲撃先を選びます。" },
  { name: "狂人", faction: "人狼陣営", desc: "人狼陣営です。人狼の襲撃対象になりません。" },
  { name: "サイコキラー", faction: "人狼陣営", desc: "夜に自分の家を訪れたプレイヤーを返り討ちにします。" },
  { name: "工作員", faction: "人狼陣営", desc: "夜に1人を選び、占い師・騎士・ハンターの能力を妨害します。" },
  { name: "黒幕", faction: "人狼陣営", desc: "占い結果は人狼陣営。夜ごとに未使用の特殊能力を選び、次の夜に発動させます。絶対支配・存在抹消・狂乱の夜を各1回使用できます。死亡すると生存中の人狼陣営全員を道連れにします。" },
  { name: "呪われし者", faction: "人狼陣営", desc: "最初は人狼の仲間として表示されず、襲撃投票にも参加しません。通常の人狼が全滅すると人狼に変化します。" },

  // 独立陣営
  { name: "吸血鬼", faction: "独立陣営", desc: "処刑か占いでしか死亡しません。他陣営の勝利時に生存していれば勝利します。" },
  { name: "殉教者", faction: "独立陣営", desc: "人狼の襲撃・道連れ・処刑で死亡した場合、他陣営の勝利時に勝利します。" },
  { name: "復讐者", faction: "独立陣営", desc: "1夜目に復讐対象を1人選び、そのプレイヤーが死亡すると単独勝利します。" },
  { name: "ギャンブラー", faction: "独立陣営", desc: "1夜目に勝利すると予想する陣営を選び、その陣営が勝利すると単独勝利します。" },
  { name: "ゾンビ", faction: "独立陣営", desc: "夜に生存者1人を感染させます。生存者全員を感染させると単独勝利します。" }
];

const roleByName = name => roles.find(role => role.name === name);

let counts = {};

roles
  .filter(role => role.name !== "村人")
  .forEach(role => {
    counts[role.name] = 0;
  });

counts["人狼"] = 1;
counts["占い師"] = 1;

// -------------------------
// ゲーム状態
// -------------------------

let players = [];

let currentIndex = 0;
let nightOrder = [];
let nightIndex = 0;

let wolfVotes = [];
let suspicionVotes = [];
let executionVotes = [];

let protectionTargets = [];
let hunterAttacks = [];
let hunterUsed = [];
let workTargets = [];
let seerTargets = [];
let visitors = [];

let nightDeaths = [];
let executionDeaths = [];
let publicEvents = [];

let dictatorUses = {};
let dictatorTargets = {};

let revengerTarget = null;
let gamblerPrediction = null;
let zombieInfected = [];

// 黒幕の能力管理
let blackMasterNextAbility = {};
let blackMasterUsedAbilities = {};
let blackMasterActiveAbility = null;

let timerInterval = null;
let timerSeconds = 300;
let timerRunning = false;

let dayNumber = 1;
let gameEnded = false;
let deathPhase = "none";

const setupScreen = $("setupScreen");
const revealScreen = $("revealScreen");
const gameScreen = $("gameScreen");
const endScreen = $("endScreen");

// -------------------------
// 共通処理
// -------------------------

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }

  return array;
}

function randomItem(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function livingPlayers() {
  return players.filter(player => player.alive);
}

function findPlayer(name) {
  return players.find(player => player.name === name);
}

function factionOf(player) {
  const role = roleByName(player.role);
  return role ? role.faction : "村人陣営";
}

function isVillage(player) {
  return factionOf(player) === "村人陣営";
}

function isWolfTeam(player) {
  return factionOf(player) === "人狼陣営";
}

function isIndependent(player) {
  return factionOf(player) === "独立陣営";
}

function nightAbilityRole(player) {
  return player.role === "バカ"
    ? player.shownRole
    : player.role;
}

function isBlocked(player) {
  const abilityRole = nightAbilityRole(player);

  // 黒幕の絶対支配
  if (
    blackMasterActiveAbility === "absolute" &&
    isVillage(player)
  ) {
    return true;
  }

  // 工作員の妨害
  return workTargets.includes(player.name) &&
    ["占い師", "騎士", "ハンター"].includes(abilityRole);
}

function recordVisit(visitor, target) {
  if (!visitor || !target || visitor === target) return;

  visitors.push({
    visitor: visitor.name,
    target: target.name
  });
}

// -------------------------
// 初期設定
// -------------------------

function createPlayerInputs() {
  const old = [...$("playerNames").querySelectorAll("input")]
    .map(input => input.value);

  $("playerNames").innerHTML = "";

  const count = Math.max(
    3,
    Math.min(15, Number($("playerCount").value) || 5)
  );

  for (let i = 0; i < count; i++) {
    const input = document.createElement("input");

    input.placeholder = `プレイヤー${i + 1}`;
    input.value = old[i] || `プレイヤー${i + 1}`;
    input.maxLength = 12;

    $("playerNames").appendChild(input);
  }

  updateTotal();
}

function createRoleSettings() {
  $("roleSettings").innerHTML = "";

  const factionOrder = {
    "人狼陣営": 0,
    "村人陣営": 1,
    "独立陣営": 2
  };

  let currentFaction = "";

  roles
    .filter(role => role.name !== "村人")
    .sort((a, b) =>
      factionOrder[a.faction] - factionOrder[b.faction]
    )
    .forEach(role => {

      // 陣営が切り替わったら小見出しを追加
      if (currentFaction !== role.faction) {
        currentFaction = role.faction;

        const heading = document.createElement("h3");
        heading.textContent = `【${role.faction}】`;
        heading.style.margin = "20px 0 12px";
        heading.style.paddingBottom = "6px";
        heading.style.borderBottom = "1px solid rgba(215, 185, 149, 0.4)";

        $("roleSettings").appendChild(heading);
      }

      const row = document.createElement("div");
      row.className = "role-setting";
      row.style.display = "flex";
      row.style.alignItems = "flex-start";
      row.style.justifyContent = "space-between";
      row.style.gap = "12px";
      row.style.padding = "12px";
      row.style.marginBottom = "10px";
      row.style.border = "1px solid rgba(215, 185, 149, 0.25)";
      row.style.borderRadius = "10px";

      const info = document.createElement("div");
      info.style.display = "flex";
      info.style.flexDirection = "column";
      info.style.alignItems = "flex-start";
      info.style.flex = "1";
      info.style.minWidth = "0";

      const name = document.createElement("button");
      name.type = "button";
      name.className = "role-name";
      name.textContent = role.name;
      name.style.padding = "0";
      name.style.border = "0";
      name.style.background = "transparent";
      name.style.color = "inherit";
      name.style.font = "inherit";
      name.style.fontWeight = "bold";
      name.style.cursor = "pointer";
      name.style.textAlign = "left";

      const faction = document.createElement("span");
      faction.className = "faction";
      faction.textContent = role.faction;
      faction.style.fontSize = "0.8em";
      faction.style.opacity = "0.7";

      const detail = document.createElement("p");
      detail.textContent = role.desc;
      detail.hidden = true;
      detail.style.margin = "8px 0 0";
      detail.style.fontSize = "0.9em";
      detail.style.lineHeight = "1.5";
      detail.style.whiteSpace = "normal";

      name.setAttribute("aria-expanded", "false");
      name.addEventListener("click", () => {
        detail.hidden = !detail.hidden;
        name.setAttribute("aria-expanded", String(!detail.hidden));
      });

      info.append(name, faction, detail);

      const controls = document.createElement("div");
      controls.style.display = "flex";
      controls.style.alignItems = "center";
      controls.style.gap = "6px";
      controls.style.flexShrink = "0";

      const input = document.createElement("input");
      input.type = "number";
      input.min = 0;
      input.max = 15;
      input.value = counts[role.name] || 0;
      input.dataset.role = role.name;
      input.setAttribute("aria-label", `${role.name}の人数`);
      input.style.width = "48px";
      input.style.textAlign = "center";
      input.style.padding = "6px 2px";

      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "－";
      minus.setAttribute("aria-label", `${role.name}を1人減らす`);
      minus.style.minWidth = "34px";
      minus.style.padding = "6px";

      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "＋";
      plus.setAttribute("aria-label", `${role.name}を1人増やす`);
      plus.style.minWidth = "34px";
      plus.style.padding = "6px";

      minus.addEventListener("click", () => {
        input.value = Math.max(0, (Number(input.value) || 0) - 1);
        updateTotal();
      });

      plus.addEventListener("click", () => {
        input.value = Math.min(15, (Number(input.value) || 0) + 1);
        updateTotal();
      });

      input.addEventListener("input", () => {
        input.value = Math.max(0, Math.min(15, Number(input.value) || 0));
        updateTotal();
      });

      controls.append(minus, input, plus);
      row.append(info, controls);
      $("roleSettings").appendChild(row);
    });

  updateTotal();
}

function updateTotal() {
  let total = 0;

  $("roleSettings").querySelectorAll("input[data-role]").forEach(input => {
    total += Math.max(
      0,
      Math.min(15, Number(input.value) || 0)
    );
  });

  const count = Math.max(
    3,
    Math.min(15, Number($("playerCount").value) || 5)
  );

  $("roleTotal").textContent =
    `役職合計：${total}人 / ${count}人　｜　村人：${count - total}人`;

  $("roleTotal").style.color =
    total > count ? "#ff7777" : "#d7b995";
}

// -------------------------
// ゲーム開始
// -------------------------

function startGame() {
  $("message").textContent = "";

  const names = [...$("playerNames").querySelectorAll("input")]
    .map(input => input.value.trim());

  if (names.some(name => !name)) {
    $("message").textContent = "全員の名前を入力してください。";
    return;
  }

  if (new Set(names).size !== names.length) {
    $("message").textContent = "プレイヤー名が重複しています。";
    return;
  }

  const deck = [];
  counts = {};

  $("roleSettings").querySelectorAll("input").forEach(input => {
    const amount = Math.max(
      0,
      Math.min(15, Number(input.value) || 0)
    );

    counts[input.dataset.role] = amount;

    for (let i = 0; i < amount; i++) {
      deck.push(input.dataset.role);
    }
  });

  const availableVillageDisguises = roles
  .filter(role =>
    role.faction === "村人陣営" &&
    !["村人", "恋人", "バカ"].includes(role.name) &&
    (counts[role.name] || 0) > 0
  )
  .map(role => role.name);

  if (counts["バカ"] > 0 && availableVillageDisguises.length === 0) {
    $("message").textContent =
      "バカの偽装対象になる村人役職を1人以上設定してください。";
    return;
  }

  if (deck.length > names.length) {
    $("message").textContent = "役職の人数が参加人数を超えています。";
    return;
  }

  if (!counts["人狼"]) {
    $("message").textContent = "人狼を最低1人設定してください。";
    return;
  }

  if (counts["恋人"] % 2 !== 0) {
    $("message").textContent = "恋人は0人、または偶数人数にしてください。";
    return;
  }

  while (deck.length < names.length) {
    deck.push("村人");
  }

  shuffle(deck);

  players = names.map((name, i) => {
    const role = deck[i];

    return {
      name,
      role,
      shownRole: role === "バカ"
        ? randomItem(availableVillageDisguises)
        : null,
      alive: true,
      lover: null,
      martyrQualified: false,
      revealed: false,
      isCursedWolf: false
    };
  });

  // 恋人を2人ずつペアにする
  const lovers = players.filter(player => player.role === "恋人");

  for (let i = 0; i < lovers.length; i += 2) {
    lovers[i].lover = lovers[i + 1].name;
    lovers[i + 1].lover = lovers[i].name;
  }

  shuffle(players);

  currentIndex = 0;
  dayNumber = 1;
  gameEnded = false;

  hunterUsed = [];
  publicEvents = [];
  dictatorUses = {};
  dictatorTargets = {};

  revengerTarget = null;
  gamblerPrediction = null;
  zombieInfected = [];

  blackMasterNextAbility = {};
  blackMasterUsedAbilities = {};

  setupScreen.classList.add("hidden");
  gameScreen.classList.add("hidden");
  endScreen.classList.add("hidden");
  revealScreen.classList.remove("hidden");

  showRolePlayer();
}

// -------------------------
// 役職確認
// -------------------------

function showRolePlayer() {
  $("currentPlayer").textContent =
    players[currentIndex].name + "さん";

  $("playerProgress").textContent =
    `PLAYER ${currentIndex + 1} / ${players.length}`;

  $("confirmArea").classList.remove("hidden");
  $("roleArea").classList.add("hidden");

  $("revealedRole").textContent = "";
  $("roleDescription").textContent = "";
}

function showRole() {
  const player = players[currentIndex];

  const displayRole = player.role === "バカ"
    ? player.shownRole
    : player.role;

  const role = roleByName(displayRole);

  $("revealedRole").textContent = displayRole;

  let description = role
    ? role.desc
    : "特殊な能力はありません。";

  if (player.lover) {
    description += `\nあなたの恋人は ${player.lover} さんです。`;
  }

  // 人狼の仲間表示
  if (player.role === "人狼") {
    const allies = players
      .filter(p =>
        p.role === "人狼" &&
        p !== player &&
        p.alive
      )
      .map(p => p.name);

    description += allies.length
      ? `\n仲間の人狼：${allies.join("、")} さん`
      : "\n仲間の人狼はいません。";
  }

  $("roleDescription").textContent = description;

  // 人狼に黒幕を知らせる
  if (player.role === "人狼") {
    const blackMaster = players.find(
      p => p.role === "黒幕" && p.alive
    );

    if (blackMaster) {
      const warning = document.createElement("div");
      warning.className = "blackmaster-warning";
      warning.textContent =
        `黒幕は${blackMaster.name}さんです。\n守り抜きましょう。さもなければ、あなたも命を落とすことになります。`;

      $("roleDescription").appendChild(warning);
    }
  }

  // 黒幕に人狼陣営全員を役職別に表示
  if (player.role === "黒幕") {
    const section = document.createElement("div");
    section.className = "blackmaster-warning";

    const heading = document.createElement("div");
    heading.textContent = "人狼陣営の仲間";
    section.appendChild(heading);

    roles
      .filter(r => r.faction === "人狼陣営")
      .forEach(roleData => {
        const members = players.filter(
          p => p.role === roleData.name && p.alive
        );

        const item = document.createElement("div");
        item.style.marginTop = "10px";

        const names = members.map(p =>
          p === player
            ? `${p.name}（あなた）`
            : p.name
        );

        item.textContent =
          `${roleData.name}：${names.length ? names.join("、") : "該当者なし"}`;

        section.appendChild(item);
      });

    $("roleDescription").appendChild(section);
  }

  $("confirmArea").classList.add("hidden");
  $("roleArea").classList.remove("hidden");
}

function nextRolePlayer() {
  currentIndex++;

  if (currentIndex >= players.length) {
    startNight();
    return;
  }

  showRolePlayer();
}

// -------------------------
// 画面共通
// -------------------------

function showGame(title, message = "", phase = "") {
  revealScreen.classList.add("hidden");
  setupScreen.classList.add("hidden");
  endScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");

  $("phaseLabel").textContent = phase;
  $("gameTitle").textContent = title;
  $("gameMessage").textContent = message;
  $("gameContent").innerHTML = "";
}

function addButton(label, callback, parent = $("gameContent")) {
  const button = document.createElement("button");

  button.textContent = label;
  button.addEventListener("click", callback);

  parent.appendChild(button);

  return button;
}

function choosePlayer(message, candidates, callback) {
  $("gameMessage").textContent = message;
  $("gameContent").innerHTML = "";

  const list = document.createElement("div");
  list.className = "choice-list";

  candidates.forEach(player => {
    const button = document.createElement("button");

    button.textContent = player.name;

    button.addEventListener("click", () => {
      callback(player);
    });

    list.appendChild(button);
  });

  $("gameContent").appendChild(list);
}

// -------------------------
// 夜
// -------------------------

function startNight() {
  clearInterval(timerInterval);
  timerRunning = false;
  timerInterval = null;

  wolfVotes = [];
  suspicionVotes = [];

  protectionTargets = [];
  hunterAttacks = [];
  workTargets = [];
  seerTargets = [];
  visitors = [];

  nightDeaths = [];
  publicEvents = [];

  deathPhase = "night";

    // 黒幕の予約能力を発動
  blackMasterActiveAbility = null;

  const blackMaster = livingPlayers().find(
    p => p.role === "黒幕"
  );

  if (blackMaster) {
    blackMasterActiveAbility =
      blackMasterNextAbility[blackMaster.name] || null;

    blackMasterNextAbility[blackMaster.name] = null;
  }

  nightOrder = shuffle(livingPlayers().slice());

  // 工作員を先に行動させる
  nightOrder.sort((a, b) => {
    return Number(b.role === "工作員") -
      Number(a.role === "工作員");
  });

  // 通常の人狼が全滅したら呪われし者が変化
const livingWolves = livingPlayers().filter(
  p => p.role === "人狼"
);

  if (livingWolves.length === 0) {
  livingPlayers()
    .filter(p => p.role === "呪われし者")
    .forEach(p => {
      p.isCursedWolf = true;
      p.role = "人狼";
    });
  }

  nightIndex = 0;

  showGame(
    `第${dayNumber}夜`,
    "夜になりました。",
    "NIGHT PHASE"
  );

  showNightPlayer();
}

function showNightPlayer() {
  $("gameContent").innerHTML = "";

  if (nightIndex >= nightOrder.length) {
    finishNight();
    return;
  }

  const player = nightOrder[nightIndex];

  if (!player.alive) {
    nightIndex++;
    showNightPlayer();
    return;
  }

  showGame(
    `第${dayNumber}夜`,
    `${player.name}さんですか？\n夜の行動を確認してください。`,
    "NIGHT PHASE"
  );

  addButton("確認する", () => {
    showPrivateNightAction(player);
  });
}

function hasNightAbility(player) {
  const role = nightAbilityRole(player);

  if (role === "人狼") return true;

  if (
    player.role === "復讐者" &&
    dayNumber === 1
  ) return true;

  if (
    player.role === "ギャンブラー" &&
    dayNumber === 1
  ) return true;

  if (player.role === "ゾンビ") return true;

  if (
    ["占い師", "騎士", "コスプレイヤー", "霊媒師", "工作員"].includes(role)
  ) return true;

  if (role === "ハンター" && !hunterUsed.includes(player.name)) {
    return true;
  }

  return false;
}

// 独裁者
function dictatorAction(player) {
  if ((dictatorUses[player.name] || 0) >= 3) {
    suspicionAction(player, nextNightPlayer);
    return;
  }

  showGame(
    `第${dayNumber}夜`,
    "独裁を行いますか？",
    "DICTATOR"
  );

  addButton("独裁する", () => {
    const candidates = livingPlayers().filter(p => p !== player);

    const list = document.createElement("div");
    list.className = "choice-list";

    candidates.forEach(target => {
      const button = document.createElement("button");
      button.textContent = target.name;

      button.addEventListener("click", () => {
        dictatorTargets[player.name] = target.name;
        dictatorUses[player.name] =
          (dictatorUses[player.name] || 0) + 1;

        nextNightPlayer();
      });

      list.appendChild(button);
    });

    const cancelButton = document.createElement("button");
    cancelButton.textContent = "やっぱりしない";

    cancelButton.addEventListener("click", () => {
      suspicionAction(player, nextNightPlayer);
    });

    list.appendChild(cancelButton);
    $("gameContent").innerHTML = "";
    $("gameContent").appendChild(list);
  });

  addButton("独裁しない", () => {
    suspicionAction(player, nextNightPlayer);
  });
}

// 黒幕
function blackMasterAction(player) {

  // 存在抹消が今夜発動している場合
  if (blackMasterActiveAbility === "erase") {
    const candidates = livingPlayers().filter(
      p => p !== player
    );

    if (!candidates.length) {
      showBlackMasterChoices(player);
      return;
    }

    choosePlayer(
      "存在を抹消するプレイヤーを選んでください。",
      candidates,
      target => {
        target.role = "村人";
        target.shownRole = null;

        showGame(
          "存在抹消",
          `${target.name}さんの役職を村人に変更しました。`,
          "BLACK MASTER"
        );

        addButton("次へ", () => {
          showBlackMasterChoices(player);
        });
      }
    );

    return;
  }

  showBlackMasterChoices(player);
}

// 次の夜に発動する能力を選択
function showBlackMasterChoices(player) {
  const abilities = [
    {
      id: "absolute",
      name: "絶対支配"
    },
    {
      id: "erase",
      name: "存在抹消"
    },
    {
      id: "狂乱",
      name: "狂乱の夜"
    }
  ];

  const used = blackMasterUsedAbilities[player.name] || [];
  const available = abilities.filter(
    a => !used.includes(a.id)
  );

  if (!available.length) {
    suspicionAction(player, nextNightPlayer);
    return;
  }

  showGame(
    `第${dayNumber}夜`,
    "次の夜に発動させる能力を選んでください。",
    "BLACK MASTER"
  );

  const list = document.createElement("div");
  list.className = "choice-list";

  available.forEach(ability => {
    const button = document.createElement("button");
    button.textContent = ability.name;

    button.addEventListener("click", () => {
      blackMasterNextAbility[player.name] = ability.id;

      if (!blackMasterUsedAbilities[player.name]) {
        blackMasterUsedAbilities[player.name] = [];
      }

      blackMasterUsedAbilities[player.name].push(ability.id);

      nextNightPlayer();
    });

    list.appendChild(button);
  });

  const skipButton = document.createElement("button");
  skipButton.textContent = "使わない";

  skipButton.addEventListener("click", () => {
    blackMasterNextAbility[player.name] = null;
    suspicionAction(player, nextNightPlayer);
  });

  list.appendChild(skipButton);

  $("gameContent").innerHTML = "";
  $("gameContent").appendChild(list);
}

function showPrivateNightAction(player) {
  showGame(
    `第${dayNumber}夜`,
    `${player.name}さんのターンです。`,
    "PRIVATE ACTION"
  );

  // 1夜目は黒幕と復讐者以外、疑いアンケートだけ
  if (
    dayNumber === 1 &&
    player.role !== "黒幕" &&
    player.role !== "復讐者" &&
    player.role !== "ギャンブラー" &&
    player.role !== "ゾンビ"
  ) {
    suspicionAction(player, nextNightPlayer);
    return;
  }

  // 独裁者
  if (player.role === "独裁者") {
    dictatorAction(player);

  // 黒幕
  } else if (player.role === "黒幕") {
    blackMasterAction(player);

  // 人狼
  } else if (player.role === "人狼") {
    wolfAction(player);

  // その他の夜能力を持つ役職
  } else if (hasNightAbility(player)) {
    roleAction(player);

  // 能力がない役職
  } else {
    suspicionAction(player, nextNightPlayer);
  }
}

function nextNightPlayer() {
  nightIndex++;
  showNightPlayer();
}

// 村人陣営の疑い票
function suspicionAction(player, callback) {
  const candidates = livingPlayers().filter(p => p !== player);

  if (!candidates.length) {
    callback();
    return;
  }

  choosePlayer(
    "人狼だと思う相手を1人選んでください。",
    candidates,
    target => {
      suspicionVotes.push(target.name);
      callback();
    }
  );
}

// 人狼の襲撃投票
function wolfAction(player) {
  const candidates = livingPlayers().filter(p =>
    p.role !== "人狼" &&
    p.role !== "狂人" &&
    p.role !== "黒幕"
  );

  if (!candidates.length) {
    finishPlayerNight(player);
    return;
  }

  // 狂乱の夜は2人選択
  if (blackMasterActiveAbility === "狂乱") {
    if (candidates.length < 2) {
      finishPlayerNight(player);
      return;
    }

    choosePlayer(
      "1人目の襲撃先を選んでください。",
      candidates,
      firstTarget => {
        const secondCandidates = candidates.filter(
          p => p !== firstTarget
        );

        choosePlayer(
          "2人目の襲撃先を選んでください。",
          secondCandidates,
          secondTarget => {
            wolfVotes.push({
              voter: player.name,
              target: firstTarget.name
            });

            wolfVotes.push({
              voter: player.name,
              target: secondTarget.name
            });

            finishPlayerNight(player);
          }
        );
      }
    );

    return;
  }

  // 通常の夜は1人選択
  choosePlayer(
    "襲撃する相手を選んでください。",
    candidates,
    target => {
      wolfVotes.push({
        voter: player.name,
        target: target.name
      });

      finishPlayerNight(player);
    }
  );
}

// 役職別行動
function roleAction(player) {
  if (isBlocked(player)) {
    const message =
      blackMasterActiveAbility === "absolute" && isVillage(player)
        ? "黒幕の絶対支配によって、今夜の能力が無効化されました。"
        : "工作員によって、今夜の能力が妨害されました。";

    showGame(
      "能力妨害",
      message,
      "PRIVATE RESULT"
    );

    addButton("確認して次へ", () => finishPlayerNight(player));
    return;
  }

  if (player.role === "工作員") {
    workAgentAction(player);
    return;
  }

  if (player.role === "復讐者" && dayNumber === 1) {
    revengerAction(player);
    return;
  }

  if (player.role === "ゾンビ") {
    zombieAction(player);
    return;
  }

  if (player.role === "ギャンブラー" && dayNumber === 1) {
    gamblerAction(player);
    return;
  }

  const role = nightAbilityRole(player);
  const isBaka = player.role === "バカ";

  if (role === "占い師") {
    seerAction(player, isBaka);
   } else if (role === "騎士" || role === "コスプレイヤー") {
    knightAction(player, isBaka);
  } else if (role === "霊媒師") {
    mediumAction(player, isBaka);
  } else if (role === "ハンター" && !hunterUsed.includes(player.name)) {
    hunterAction(player, isBaka);
  } else {
    finishPlayerNight(player);
  }
}

// 工作員
function workAgentAction(player) {
  const candidates = livingPlayers().filter(p => p !== player);

  if (!candidates.length) {
    finishPlayerNight(player);
    return;
  }

  choosePlayer(
    "能力を妨害する相手を1人選んでください。",
    candidates,
    target => {
      workTargets.push(target.name);
      recordVisit(player, target);

      showGame(
        "工作員",
        `${target.name}さんを妨害対象にしました。`,
        "PRIVATE RESULT"
      );

      addButton("次へ", () => finishPlayerNight(player));
    }
  );
}

// 復讐者
function revengerAction(player) {
  const candidates = livingPlayers().filter(p => p !== player);

  if (!candidates.length) {
    finishPlayerNight(player);
    return;
  }

  choosePlayer(
    "復讐対象を1人選んでください。",
    candidates,
    target => {
      revengerTarget = target.name;
      recordVisit(player, target);

      showGame(
        "復讐者",
        `${target.name}さんを復讐対象に選びました。`,
        "PRIVATE RESULT"
      );

      addButton("確認して次へ", () => finishPlayerNight(player));
    }
  );
}

// ギャンブラー
function gamblerAction(player) {
  showGame(
    "ギャンブラー",
    "勝利すると予想する陣営を選んでください。",
    "PRIVATE ACTION"
  );

  addButton("村人陣営", () => {
    gamblerPrediction = "村人陣営";
    showGame(
      "予想完了",
      "村人陣営の勝利に賭けました。",
      "PRIVATE RESULT"
    );
    addButton("確認して次へ", () => finishPlayerNight(player));
  });

  addButton("人狼陣営", () => {
    gamblerPrediction = "人狼陣営";
    showGame(
      "予想完了",
      "人狼陣営の勝利に賭けました。",
      "PRIVATE RESULT"
    );
    addButton("確認して次へ", () => finishPlayerNight(player));
  });
}

// ゾンビ
function zombieAction(player) {
  // ゾンビ以外の未感染の生存者を候補にする
  const candidates = livingPlayers().filter(
    p =>
      p.role !== "ゾンビ" &&
      !zombieInfected.includes(p.name)
  );

  if (!candidates.length) {
    finishPlayerNight(player);
    return;
  }

  choosePlayer(
    "感染させる相手を1人選んでください。",
    candidates,
    target => {
      zombieInfected.push(target.name);

      // ゾンビ以外の生存者を確認
      const survivors = livingPlayers().filter(
        p => p.role !== "ゾンビ"
      );

      // 全員感染したらゾンビ陣営の勝利
      if (
        survivors.every(p => zombieInfected.includes(p.name))
      ) {
        endGame(["ゾンビの勝利"]);
        return;
      }

      showGame(
        "ゾンビ",
        `${target.name}さんを感染させました。`,
        "PRIVATE RESULT"
      );

      addButton("確認して次へ", () => finishPlayerNight(player));
    }
  );
}

// 占い師
function seerAction(player, isBaka) {
  const candidates = livingPlayers().filter(p => p !== player);

  if (!candidates.length) {
    finishPlayerNight(player);
    return;
  }

  choosePlayer(
    "占う相手を選んでください。",
    candidates,
    target => {
      recordVisit(player, target);

      let result;

      if (isBaka) {
        result = randomItem([
          "人狼陣営です。",
          "村人です。",
          "独立陣営です。"
        ]);
      } else {
        if (target.role === "吸血鬼") {
        result = "吸血鬼でした。";
      } else if (
        target.role === "バカ" ||
        target.role === "狂人"
      ) {
        result = "村人陣営です。";
      } else if (target.role === "コスプレイヤー") {
        result = "人狼陣営です。";
      } else if (isWolfTeam(target)) {
        result = "人狼陣営です。";
      } else if (isVillage(target)) {
        result = "村人陣営です。";
      } else {
        result = "独立陣営です。";
      }
      }

      showGame(
        "占い結果",
        `${target.name}さんの結果：${result}`,
        "PRIVATE RESULT"
      );

      // 吸血鬼は占われると死亡する
      if (!isBaka && target.role === "吸血鬼") {
        killPlayer(target, "占い");
      }

      addButton("確認して次へ", () => finishPlayerNight(player));
    }
  );
}

// 騎士
function knightAction(player, isBaka) {
  // 自分自身も護衛対象にできる
  const candidates = livingPlayers();

  if (!candidates.length) {
    finishPlayerNight(player);
    return;
  }

  choosePlayer(
    "守る相手を選んでください。",
    candidates,
    target => {
      if (!isBaka) {
        protectionTargets.push(target.name);
      }

      recordVisit(player, target);

      showGame(
      isBaka
      ? player.shownRole
      : player.role,
      isBaka
    ? `${target.name}さんを守ることにしました。`
    : `${target.name}さんを護衛します。`,
    "PRIVATE RESULT"
);

      addButton("次へ", () => finishPlayerNight(player));
    }
  );
}

// 霊媒師
function mediumAction(player, isBaka) {
  const dead = players.filter(p => !p.alive);

  if (!dead.length) {
    showGame(
      "霊媒師",
      "現在、確認できる死亡者はいません。",
      "PRIVATE ACTION"
    );

    addButton("次へ", () => finishPlayerNight(player));
    return;
  }

  choosePlayer(
    "役職を確認する死亡者を選んでください。",
    dead,
    target => {
      const resultRole = isBaka
        ? randomItem(roles.map(role => role.name))
        : target.role;

      showGame(
        "霊媒結果",
        `${target.name}さんの役職は「${resultRole}」でした。`,
        "PRIVATE RESULT"
      );

      addButton(
        isBaka ? "この役職に降霊する" : "この役職に降霊する",
        () => {
          if (isBaka) {
            showGame(
              "降霊失敗",
              "何も起こりませんでした。",
              "PRIVATE RESULT"
            );

            addButton("次へ", () => finishPlayerNight(player));
            return;
          }

          // 霊媒師から死亡者の役職へ完全に変化
          player.role = target.role === "バカ"
            ? "村人"
            : target.role;

          player.shownRole = null;

          showGame(
            "降霊完了",
            `次の夜から「${target.role}」になります。\nあなたは霊媒師ではなくなりました。`,
            "PRIVATE RESULT"
          );

          addButton("次へ", () => finishPlayerNight(player));
        }
      );

      addButton(
        "霊媒師のままでいる",
        () => finishPlayerNight(player)
      );
    }
  );
}

// ハンター
function hunterAction(player, isBaka) {
  const candidates = livingPlayers().filter(p => p !== player);

  if (!candidates.length) {
    finishPlayerNight(player);
    return;
  }

  showGame(
    "ハンター",
    "今夜、1度だけの攻撃能力を使用できます。",
    "PRIVATE ACTION"
  );

  addButton("今回は使わない", () => finishPlayerNight(player));

  const list = document.createElement("div");
  list.className = "choice-list";

  candidates.forEach(target => {
    const button = document.createElement("button");
    button.textContent = target.name;

    button.addEventListener("click", () => {
      hunterUsed.push(player.name);

      recordVisit(player, target);

      if (!isBaka) {
        hunterAttacks.push({
          hunter: player.name,
          target: target.name
        });
      }

      showGame(
        "ハンター",
        `${target.name}さんを選びました。`,
        "PRIVATE RESULT"
      );

      addButton("次へ", () => finishPlayerNight(player));
    });

    list.appendChild(button);
  });

  $("gameContent").appendChild(list);
}

function finishPlayerNight(player) {
  showGame(
    "行動完了",
    `${player.name}さんの夜の確認が終わりました。`,
    "PRIVATE ACTION"
  );

  addButton("次の人へ", nextNightPlayer);
}

// -------------------------
// 死亡処理
// -------------------------

function killPlayer(player, reason, options = {}) {
  if (!player || !player.alive) return false;

  // 吸血鬼は処刑と占い以外では死亡しない
  if (
    player.role === "吸血鬼" &&
    reason !== "処刑" &&
    reason !== "占い"
  ) {
    if (options.chain && !player.revealed) {
      player.revealed = true;

      publicEvents.push(
        `${player.name}さんは吸血鬼だと判明しました。`
      );
    }

    return false;
  }

    // コスプレイヤーは人狼の襲撃を受けない
  if (
    player.role === "コスプレイヤー" &&
    reason === "人狼の襲撃"
  ) {
    return false;
  }

  player.alive = false;

  const death = {
    name: player.name,
    role: player.role,
    reason
  };

  if (deathPhase === "execution") {
    executionDeaths.push(death);
  } else if (deathPhase === "night") {
    nightDeaths.push(death);
  }

  // 殉教者の勝利資格
  if (
    player.role === "殉教者" &&
    [
      "人狼の襲撃",
      "恋人の後追い",
      "呪術師の道連れ",
      "処刑"
    ].includes(reason)
  ) {
    player.martyrQualified = true;
  }

    // 黒幕の死亡時能力
  if (player.role === "黒幕") {
    const wolfMembers = livingPlayers().filter(
      p => isWolfTeam(p)
    );

    wolfMembers.forEach(member => {
      killPlayer(
        member,
        "黒幕の道連れ",
        { chain: true }
      );
    });
  }

  // 恋人の後追い
  if (player.lover) {
    const lover = findPlayer(player.lover);

    if (lover && lover.alive) {
      killPlayer(
        lover,
        "恋人の後追い",
        { chain: true }
      );
    }
  }

  return true;
}

// -------------------------
// 夜の結果処理
// -------------------------

function finishNight() {

    // ハンターの攻撃（サイコキラーへの攻撃は後回し）
  hunterAttacks.forEach(attack => {
    const target = findPlayer(attack.target);

    if (
      target &&
      target.alive &&
      target.role !== "サイコキラー" &&
      !protectionTargets.includes(target.name)
    ) {
      killPlayer(target, "ハンターの襲撃");
    }
  });

  // 人狼の襲撃先を決める
  let wolfTargets = [];

  if (wolfVotes.length) {
    const tally = {};

    wolfVotes.forEach(vote => {
      const voter = findPlayer(vote.voter);

      if (!voter || !voter.alive) return;

      tally[vote.target] = (tally[vote.target] || 0) + 1;
    });

    const ranked = Object.entries(tally)
      .sort((a, b) => b[1] - a[1]);

    const targetCount =
      blackMasterActiveAbility === "狂乱" ? 2 : 1;

    while (wolfTargets.length < targetCount && ranked.length) {
      const max = ranked[0][1];

      const tied = ranked.filter(
        entry => entry[1] === max
      );

      const selected = randomItem(tied);
      const target = findPlayer(selected[0]);

      if (target) {
        wolfTargets.push(target);
      }

      const index = ranked.findIndex(
        entry => entry[0] === selected[0]
      );

      ranked.splice(index, 1);
    }

    // 襲撃先への投票者を訪問者として記録
    wolfTargets.forEach(target => {
      wolfVotes
        .filter(vote => {
          const voter = findPlayer(vote.voter);
          return (
            vote.target === target.name &&
            voter &&
            voter.alive
          );
        })
        .forEach(vote => {
          visitors.push({
            visitor: vote.voter,
            target: target.name
          });
        });
    });
  }

  // サイコキラーへの訪問者を返り討ちにする
  const psychos = players.filter(
    p => p.alive && p.role === "サイコキラー"
  );

  psychos.forEach(psycho => {
    const attackers = visitors.filter(visit => {
      const visitor = findPlayer(visit.visitor);

      return (
        visit.target === psycho.name &&
        visitor &&
        visitor.alive
      );
    });

    const alreadyKilled = new Set();

    attackers.forEach(visit => {
      if (alreadyKilled.has(visit.visitor)) return;

      alreadyKilled.add(visit.visitor);

      killPlayer(
        findPlayer(visit.visitor),
        "サイコキラーの反撃"
      );
    });
  });

  // サイコキラーへのハンター攻撃
  // 反撃でハンターが死亡していたら攻撃は不成立
  hunterAttacks
    .filter(attack => {
      const target = findPlayer(attack.target);
      return target && target.role === "サイコキラー";
    })
    .forEach(attack => {
      const hunter = findPlayer(attack.hunter);
      const target = findPlayer(attack.target);

      if (
        hunter &&
        hunter.alive &&
        target &&
        target.alive &&
        !protectionTargets.includes(target.name)
      ) {
        killPlayer(target, "ハンターの襲撃");
      }
    });

  // 占いによる吸血鬼の死亡
  seerTargets.forEach(name => {
    killPlayer(findPlayer(name), "占い");
  });

  // 人狼の襲撃
  wolfTargets.forEach(target => {
    if (
      target.alive &&
      !protectionTargets.includes(target.name)
    ) {
      killPlayer(target, "人狼の襲撃");
    }
  });

  const suspicionTally = {};

  suspicionVotes.forEach(name => {
    suspicionTally[name] = (suspicionTally[name] || 0) + 1;
  });

  const maxSuspicion = Object.keys(suspicionTally).length
    ? Math.max(...Object.values(suspicionTally))
    : 0;

  const mostSuspected = Object.keys(suspicionTally)
    .filter(name => suspicionTally[name] === maxSuspicion);

  const deaths = nightDeaths.slice();

  deathPhase = "none";

  // 朝を迎える
  morningReport(deaths, mostSuspected, maxSuspicion);
}

// -------------------------
// 朝
// -------------------------

function morningReport(deaths, suspected, votes) {
  showGame(
    `第${dayNumber}日目の朝`,
    "夜が明けました。",
    "MORNING"
  );

  let message = "";

  if (deaths.length) {
    message += "死亡者：\n";

    deaths.forEach(death => {
      message += `${death.name}さん\n`;
    });
  } else {
    message += "昨夜の死亡者はいません。\n";
  }

  if (votes > 0) {
    message += "\n最も疑われている人：\n";
    message += suspected.join("、");
    message += `（${votes}票）`;
  } else {
    message += "\n疑い票はありませんでした。";
  }

  $("gameMessage").textContent = message;

  publicEvents.forEach(eventText => {
    const event = document.createElement("div");
    event.className = "public-event";
    event.textContent = eventText;

    $("gameContent").appendChild(event);
  });

  addButton("昼の議論へ", () => {
    const result = checkWinner();

    if (result) {
      endGame(result);
    } else {
      startDay();
    }
  });
}

// -------------------------
// 昼の議論タイマー
// -------------------------

function startDay() {
  timerSeconds = 300;
  timerRunning = false;
  timerInterval = null;

  showGame(
    `第${dayNumber}日目`,
    "議論を開始できます。",
    "DAY PHASE"
  );

  const settings = document.createElement("div");
  settings.className = "timer-settings";

  const minutes = document.createElement("input");
  minutes.type = "number";
  minutes.min = 0;
  minutes.max = 99;
  minutes.value = 5;
  minutes.placeholder = "分";

  const seconds = document.createElement("input");
  seconds.type = "number";
  seconds.min = 0;
  seconds.max = 59;
  seconds.value = 0;
  seconds.placeholder = "秒";

  settings.append(minutes, seconds);
  $("gameContent").appendChild(settings);

  const timer = document.createElement("div");
  timer.className = "timer";
  timer.textContent = "05:00";

  $("gameContent").appendChild(timer);

  function updateTimer() {
    timer.textContent =
      `${String(Math.floor(timerSeconds / 60)).padStart(2, "0")}:` +
      `${String(timerSeconds % 60).padStart(2, "0")}`;
  }

  addButton("開始 / 再開", () => {
    if (timerRunning) return;

    if (timerSeconds === 300 && !timerInterval) {
      timerSeconds = Math.max(
        0,
        Number(minutes.value) * 60 + Number(seconds.value)
      );

      updateTimer();
    }

    timerRunning = true;

    timerInterval = setInterval(() => {
      timerSeconds--;
      updateTimer();

      if (timerSeconds <= 0) {
        clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;
        showDayFinished();
      }
    }, 1000);
  });

  addButton("一時停止", () => {
    clearInterval(timerInterval);
    timerInterval = null;
    timerRunning = false;
  });

  addButton("リセット", () => {
    clearInterval(timerInterval);
    timerInterval = null;
    timerRunning = false;

    timerSeconds = Math.max(
      0,
      Number(minutes.value) * 60 + Number(seconds.value)
    );

    updateTimer();
  });

  addButton("議論を終了して投票へ", () => {
    clearInterval(timerInterval);
    timerInterval = null;
    timerRunning = false;
    showDayFinished();
  });
}

function showDayFinished() {
  clearInterval(timerInterval);
  timerInterval = null;
  timerRunning = false;

  showGame(
    "議論終了",
    "処刑投票を開始します。",
    "VOTING"
  );

  addButton("投票へ進む", () => {
    const dictatorTarget = Object.values(dictatorTargets)
      .find(name => {
        const target = findPlayer(name);
        return target && target.alive;
      });

    if (dictatorTarget) {
      const target = findPlayer(dictatorTarget);

      // 指定を消去して、次の日に持ち越さない
      dictatorTargets = {};

      showGame(
        "独裁執行",
        `${target.name}さんが独裁者によって処刑されます。`,
        "DICTATOR"
      );

      addButton("処刑を実行", () => {
      processExecution(target);
      });
      
      return;
    }

    // 生存している指定対象がいなければ通常投票
    dictatorTargets = {};
    startExecutionVote();
  });
}

// -------------------------
// 処刑投票
// -------------------------

function startExecutionVote() {
  executionVotes = [];
  executionDeaths = [];
  publicEvents = [];

  showGame(
    "処刑投票",
    "生存者が順番に投票します。",
    "EXECUTION VOTE"
  );

  executionVotePlayer(0);
}

function executionVotePlayer(index) {
  const alive = livingPlayers();

  if (index >= alive.length) {
    finishExecutionVote();
    return;
  }

  const voter = alive[index];
  const candidates = alive.filter(p => p !== voter);

  showGame(
    "処刑投票",
    `${voter.name}さんですか？\n投票する相手を確認してください。`,
    `VOTE ${index + 1}/${alive.length}`
  );

  addButton("投票する", () => {
    choosePlayer(
      "処刑する相手を1人選んでください。",
      candidates,
      target => {
        executionVotes.push(target.name);

        showGame(
          "投票完了",
          `${voter.name}さんの投票を受け付けました。`,
          "PRIVATE VOTE"
        );

        addButton(
          "次の人へ",
          () => executionVotePlayer(index + 1)
        );
      }
    );
  });
}

function finishExecutionVote() {
  const tally = {};

  executionVotes.forEach(name => {
    tally[name] = (tally[name] || 0) + 1;
  });

  const max = Math.max(...Object.values(tally));

  const tied = Object.keys(tally)
    .filter(name => tally[name] === max);

  if (tied.length > 1) {
    showGame(
      "投票結果",
      `同票になりました。\n${tied.join("、")}\n今回は処刑なしです。`,
      "VOTE RESULT"
    );

    addButton("次の夜へ", () => {
      dayNumber++;
      startNight();
    });

    return;
  }

  const executed = findPlayer(tied[0]);
  processExecution(executed);
}

// 処刑共通処理
function processExecution(executed) {
  deathPhase = "execution";

  killPlayer(executed, "処刑");

  // 呪術師なら道連れを発動
  if (
    executed.role === "呪術師" &&
    livingPlayers().length > 0
  ) {
    showGame(
      "呪術師の能力",
      `${executed.name}さんは呪術師でした。\n道連れにする相手を選んでください。`,
      "SPECIAL ABILITY"
    );

    choosePlayer(
      "道連れにする相手を選んでください。",
      livingPlayers(),
      target => {
        killPlayer(
          target,
          "呪術師の道連れ",
          { chain: true }
        );

        afterExecution();
      }
    );

    return;
  }

  afterExecution();
}

function afterExecution() {
  deathPhase = "none";

  const deaths = executionDeaths.slice();

  showGame(
    "処刑結果",
    deaths.length
      ? deaths.map(d => `${d.name}さんが死亡しました。`).join("\n")
      : "処刑結果を確定しました。",
    "EXECUTION RESULT"
  );

  publicEvents.forEach(eventText => {
    const event = document.createElement("div");
    event.className = "public-event";
    event.textContent = eventText;

    $("gameContent").appendChild(event);
  });

  addButton("勝敗を確認", () => {
    const result = checkWinner();

    if (result) {
      endGame(result);
    } else {
      dayNumber++;
      startNight();
    }
  });
}

// -------------------------
// 勝敗判定
// -------------------------

function checkWinner() {
  const alive = livingPlayers();

  const werewolves = alive.filter(
    p => p.role === "人狼"
  ).length;

  const wolfTeam = alive.filter(
    p => isWolfTeam(p)
  ).length;

  const village = alive.filter(
    p => isVillage(p)
  ).length;

  // 人狼が全滅したら村人陣営の勝利
  let factionWinner = null;

  // 生存中の呪われし者を確認
  const livingCursed = alive.some(
    p => p.role === "呪われし者"
  );

  // 復讐者は復讐対象が死亡すると単独勝利
  const revenger = alive.find(
    p => p.role === "復讐者"
  );

  if (
    revenger &&
    revengerTarget &&
    players.some(
      p => p.name === revengerTarget && !p.alive
    )
  ) {
    return ["復讐者の勝利"];
  }

if (werewolves === 0 && !livingCursed) {
    factionWinner = "村人陣営の勝利";
  } else if (wolfTeam >= village) {
    factionWinner = "人狼陣営の勝利";
  }

if (!factionWinner) {
  return null;
}

// ギャンブラーは予想した陣営が勝利すると単独勝利
if (
  gamblerPrediction &&
  factionWinner === `${gamblerPrediction}の勝利`
) {
  return ["ギャンブラーの勝利"];
}

// 吸血鬼は生存していれば単独勝利
if (alive.some(p => p.role === "吸血鬼")) {
  return ["吸血鬼の勝利"];
}

// 殉教者は条件を満たして死亡していれば単独勝利
if (players.some(
  p => p.role === "殉教者" &&
    !p.alive &&
    p.martyrQualified
)) {
  return ["殉教者の勝利"];
}

return [factionWinner];
}

// -------------------------
// ゲーム終了
// -------------------------

function endGame(winners) {
  clearInterval(timerInterval);
  timerInterval = null;
  gameEnded = true;

  gameScreen.classList.add("hidden");
  endScreen.classList.remove("hidden");

  $("winner").textContent = winners.join("\n");

  $("finalPlayers").innerHTML = "";

  players.forEach(player => {
    const row = document.createElement("div");
    row.className = "player-result";

    let roleText = player.role;

    if (zombieInfected.includes(player.name)) {
      roleText += "：感染";
    }

    if (player.role === "バカ") {
      roleText += `（偽装役職：${player.shownRole}）`;
    }

    row.textContent =
      `${player.name}：${roleText}（${player.alive ? "生存" : "死亡"}）`;

    row.classList.add(player.alive ? "alive" : "dead");

    $("finalPlayers").appendChild(row);
  });
}

// -------------------------
// ボタン接続
// -------------------------

$("playerMinus").style.minWidth = "34px";
$("playerMinus").style.padding = "6px";

$("playerPlus").style.minWidth = "34px";
$("playerPlus").style.padding = "6px";

$("playerCount").style.width = "48px";
$("playerCount").style.textAlign = "center";
$("playerCount").style.padding = "6px 2px";

$("playerMinus").addEventListener("click", () => {
  const count = Number($("playerCount").value) || 5;
  $("playerCount").value = Math.max(3, count - 1);
  createPlayerInputs();
});

$("playerPlus").addEventListener("click", () => {
  const count = Number($("playerCount").value) || 5;
  $("playerCount").value = Math.min(15, count + 1);
  createPlayerInputs();
});

$("playerCount").addEventListener("change", () => {
  $("playerCount").value = Math.max(
    3,
    Math.min(15, Number($("playerCount").value) || 5)
  );

  createPlayerInputs();
});

$("startButton").addEventListener("click", startGame);

$("showRoleButton").addEventListener("click", showRole);

$("nextPlayerButton").addEventListener("click", nextRolePlayer);

$("restartButton").addEventListener("click", () => {
  clearInterval(timerInterval);
  timerInterval = null;

  endScreen.classList.add("hidden");
  gameScreen.classList.add("hidden");
  revealScreen.classList.add("hidden");
  setupScreen.classList.remove("hidden");
});

// -------------------------
// 起動
// -------------------------

function initializeGame() {
  createPlayerInputs();
  createRoleSettings();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeGame);
} else {
  initializeGame();
}