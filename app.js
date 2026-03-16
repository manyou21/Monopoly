/* เกมเศรษฐี 2D (ออฟไลน์) - โค้ดเดียวจบ */

const STORAGE_KEY = "thai-monopoly-2d-save-v1";

const fmtMoney = (n) => {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(n));
  return `${sign}${abs.toLocaleString("th-TH")}฿`;
};

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (el.hidden = true), 1600);
}

function logLine(html) {
  const log = document.getElementById("log");
  const div = document.createElement("div");
  div.className = "logEntry";
  div.innerHTML = html;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
}

function buildBoard() {
  // บอร์ด 24 ช่องรอบๆ (7x7) ด้วยตำแหน่งบนกริด
  // ลำดับการเดิน: เริ่มจากมุมล่างขวา แล้ววนทวนเข็ม (สไตล์เกมเศรษฐีทั่วไป)
  const T = (id, name, kind, extra = {}) => ({ id, name, kind, ...extra });

  const tiles = [
    T(0, "เริ่มต้น", "start"),
    T(1, "ถนนสีฟ้า\n(ตลาดนัด)", "property", { price: 200, rent: 40, group: "ฟ้า" }),
    T(2, "การ์ดสุ่ม", "chance"),
    T(3, "ถนนสีฟ้า\n(ร้านกาแฟ)", "property", { price: 240, rent: 50, group: "ฟ้า" }),
    T(4, "ภาษีเมือง", "tax", { amount: 150 }),
    T(5, "สถานีรถไฟ", "property", { price: 300, rent: 70, group: "พิเศษ" }),
    T(6, "ถนนสีเขียว\n(สวนสาธารณะ)", "property", { price: 320, rent: 80, group: "เขียว" }),
    T(7, "คุก (แวะเยี่ยม)", "jail"),
    T(8, "ถนนสีเขียว\n(โรงหนัง)", "property", { price: 360, rent: 95, group: "เขียว" }),
    T(9, "การ์ดสุ่ม", "chance"),
    T(10, "ถนนสีเขียว\n(ห้างเล็ก)", "property", { price: 400, rent: 110, group: "เขียว" }),
    T(11, "ค่าปรับจราจร", "tax", { amount: 120 }),
    T(12, "ถนนสีม่วง\n(คอนโด)", "property", { price: 450, rent: 125, group: "ม่วง" }),
    T(13, "ที่จอดฟรี", "free"),
    T(14, "ถนนสีม่วง\n(โรงแรมเล็ก)", "property", { price: 520, rent: 145, group: "ม่วง" }),
    T(15, "การ์ดสุ่ม", "chance"),
    T(16, "ถนนสีม่วง\n(ห้างใหญ่)", "property", { price: 600, rent: 170, group: "ม่วง" }),
    T(17, "สถานีเรือ", "property", { price: 420, rent: 95, group: "พิเศษ" }),
    T(18, "ถนนสีแดง\n(สนามกีฬา)", "property", { price: 680, rent: 200, group: "แดง" }),
    T(19, "ไปคุก!", "goToJail"),
    T(20, "ถนนสีแดง\n(โรงพยาบาล)", "property", { price: 720, rent: 220, group: "แดง" }),
    T(21, "ภาษีทรัพย์สิน", "tax", { amount: 220 }),
    T(22, "ถนนสีแดง\n(ตึกสำนักงาน)", "property", { price: 780, rent: 250, group: "แดง" }),
    T(23, "โบนัสพิเศษ", "bonus", { amount: 180 }),
  ];

  // ตำแหน่งบนกริด 7x7 สำหรับ 24 ช่อง (เว้นกลางกระดานไว้)
  const pos = [
    [6, 6],
    [6, 5],
    [6, 4],
    [6, 3],
    [6, 2],
    [6, 1],
    [6, 0],
    [5, 0],
    [4, 0],
    [3, 0],
    [2, 0],
    [1, 0],
    [0, 0],
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [0, 5],
    [0, 6],
    [1, 6],
    [2, 6],
    [3, 6],
    [4, 6],
    [5, 6],
  ];

  return { tiles, pos };
}

const BOARD = buildBoard();

const TOKEN_COLORS = ["#4f8cff", "#ff5c7c", "#38d39f", "#ffd166"];
const PLAYER_NAMES = ["ผู้เล่น 1", "ผู้เล่น 2", "ผู้เล่น 3", "ผู้เล่น 4"];

const defaultState = () => ({
  version: 1,
  started: false,
  turn: 1,
  current: 0,
  phase: "idle", // idle | moved | needAction | canEnd
  dice: null,
  selectedTile: 0,
  tiles: BOARD.tiles.map((t) => ({
    owner: null,
    ...t,
  })),
  players: Array.from({ length: 2 }).map((_, i) => ({
    id: i,
    name: PLAYER_NAMES[i],
    color: TOKEN_COLORS[i],
    pos: 0,
    money: 2000,
    jailed: 0, // จำนวนตาที่ต้องหยุด (0 = ไม่ติดคุก)
    bankrupt: false,
  })),
});

let state = defaultState();
let pending = null; // { type, tileId, info }

function activePlayer() {
  return state.players[state.current];
}

function isGameOver() {
  const alive = state.players.filter((p) => !p.bankrupt);
  return state.started && alive.length <= 1;
}

function winner() {
  const alive = state.players.filter((p) => !p.bankrupt);
  return alive[0] ?? null;
}

function setPlayerCount(n) {
  const count = clamp(n, 2, 4);
  const newPlayers = Array.from({ length: count }).map((_, i) => {
    const old = state.players[i];
    return (
      old ?? {
        id: i,
        name: PLAYER_NAMES[i],
        color: TOKEN_COLORS[i],
        pos: 0,
        money: 2000,
        jailed: 0,
        bankrupt: false,
      }
    );
  });
  state.players = newPlayers;
  state.current = clamp(state.current, 0, state.players.length - 1);
}

function resetGame({ keepPlayerCount = true } = {}) {
  const count = keepPlayerCount ? state.players.length : 2;
  state = defaultState();
  setPlayerCount(count);
  pending = null;
  renderAll();
  toast("รีเซ็ตเกมแล้ว");
}

function saveGame() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    toast("บันทึกเกมแล้ว");
  } catch {
    toast("บันทึกไม่สำเร็จ");
  }
}

function loadGame() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    toast("ยังไม่มีไฟล์บันทึก");
    return;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) throw new Error("bad version");
    state = parsed;
    pending = null;
    state.selectedTile = state.selectedTile ?? 0;
    renderAll();
    toast("โหลดเกมแล้ว");
  } catch {
    toast("โหลดไม่สำเร็จ");
  }
}

function clearLog() {
  document.getElementById("log").innerHTML = "";
  toast("ล้างบันทึกแล้ว");
}

function ensureStarted() {
  if (state.started) return true;
  toast("กด “เริ่มเกม” ก่อน");
  return false;
}

function nextAliveIndex(from) {
  const n = state.players.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n;
    if (!state.players[i].bankrupt) return i;
  }
  return from;
}

function pay(playerId, amount, toPlayerId = null) {
  const p = state.players[playerId];
  if (p.bankrupt) return;
  p.money -= amount;
  if (toPlayerId != null) {
    const to = state.players[toPlayerId];
    if (!to.bankrupt) to.money += amount;
  }
  if (p.money < 0) {
    bankruptPlayer(playerId);
  }
}

function bankruptPlayer(playerId) {
  const p = state.players[playerId];
  if (p.bankrupt) return;
  p.bankrupt = true;
  p.money = 0;
  p.jailed = 0;
  // คืนทรัพย์สินให้เป็นว่าง
  for (const t of state.tiles) {
    if (t.kind === "property" && t.owner === playerId) t.owner = null;
  }
  logLine(`<b>${p.name}</b> ล้มละลาย! ทรัพย์สินถูกคืนให้ว่าง`);
  toast(`${p.name} ล้มละลาย`);
}

function startGame() {
  state.started = true;
  state.turn = 1;
  state.current = 0;
  state.phase = "idle";
  state.dice = null;
  pending = null;
  logLine(`เริ่มเกม: ผู้เล่น ${state.players.length} คน`);
  renderAll();
  toast("เริ่มเกมแล้ว");
}

function rollDice() {
  if (!ensureStarted()) return;
  if (isGameOver()) return;
  const p = activePlayer();
  if (state.phase !== "idle") {
    toast("ตานี้ทอยไปแล้ว");
    return;
  }
  if (p.bankrupt) {
    endTurn();
    return;
  }
  if (p.jailed > 0) {
    p.jailed -= 1;
    state.dice = null;
    state.phase = "canEnd";
    pending = { type: "jailSkip", info: "ติดคุก: ข้ามตา" };
    logLine(`<b>${p.name}</b> ติดคุก ข้ามตา (เหลือ ${p.jailed} ตา)`);
    renderAll();
    toast("ติดคุก: ข้ามตา");
    return;
  }

  const d1 = randInt(1, 6);
  const d2 = randInt(1, 6);
  const total = d1 + d2;
  state.dice = { d1, d2, total };

  const oldPos = p.pos;
  const newPos = (p.pos + total) % state.tiles.length;
  p.pos = newPos;

  if (newPos < oldPos) {
    // ผ่านเริ่มต้น
    p.money += 200;
    logLine(`<b>${p.name}</b> ผ่าน “เริ่มต้น” รับโบนัส <b>${fmtMoney(200)}</b>`);
  }

  state.phase = "moved";
  state.selectedTile = newPos;
  logLine(`<b>${p.name}</b> ทอยได้ <b>${total}</b> ( ${d1}+${d2} ) ไปที่ “${state.tiles[newPos].name.replaceAll("\n", " ")}”`);

  resolveLanding();
  renderAll();
}

function resolveLanding() {
  const p = activePlayer();
  const tile = state.tiles[p.pos];
  pending = null;

  if (tile.kind === "start") {
    state.phase = "canEnd";
    return;
  }

  if (tile.kind === "bonus") {
    p.money += tile.amount;
    logLine(`<b>${p.name}</b> ได้รับโบนัส <b>${fmtMoney(tile.amount)}</b>`);
    state.phase = "canEnd";
    return;
  }

  if (tile.kind === "tax") {
    pay(state.current, tile.amount);
    logLine(`<b>${p.name}</b> จ่าย “${tile.name.replaceAll("\n", " ")}” <b>${fmtMoney(tile.amount)}</b>`);
    state.phase = "canEnd";
    return;
  }

  if (tile.kind === "free") {
    logLine(`<b>${p.name}</b> พักที่ “ที่จอดฟรี”`);
    state.phase = "canEnd";
    return;
  }

  if (tile.kind === "jail") {
    logLine(`<b>${p.name}</b> มาเยี่ยม “คุก”`);
    state.phase = "canEnd";
    return;
  }

  if (tile.kind === "goToJail") {
    sendToJail(state.current, "ไปคุก!");
    state.phase = "canEnd";
    return;
  }

  if (tile.kind === "chance") {
    pending = { type: "chance" };
    state.phase = "needAction";
    return;
  }

  if (tile.kind === "property") {
    if (tile.owner == null) {
      pending = { type: "buy", tileId: tile.id };
      state.phase = "needAction";
      return;
    }
    if (tile.owner === state.current) {
      logLine(`<b>${p.name}</b> ลงช่องของตัวเอง`);
      state.phase = "canEnd";
      return;
    }
    const rent = calcRent(tile);
    pay(state.current, rent, tile.owner);
    const owner = state.players[tile.owner];
    logLine(`<b>${p.name}</b> จ่ายค่าเช่าให้ <b>${owner.name}</b> จำนวน <b>${fmtMoney(rent)}</b>`);
    state.phase = "canEnd";
    return;
  }

  state.phase = "canEnd";
}

function calcRent(tile) {
  // ค่าเช่าแบบง่าย: rent + โบนัสถ้าเจ้าของมีหลายที่ในกลุ่มเดียวกัน
  if (tile.kind !== "property") return 0;
  const base = tile.rent ?? 0;
  if (tile.owner == null) return base;
  const group = tile.group ?? "";
  if (!group || group === "พิเศษ") return base;
  const allInGroup = state.tiles.filter((t) => t.kind === "property" && t.group === group);
  const ownedInGroup = allInGroup.filter((t) => t.owner === tile.owner);
  const bonus = ownedInGroup.length >= 2 ? Math.round(base * 0.35) : 0;
  return base + bonus;
}

function sendToJail(playerId, reason) {
  const p = state.players[playerId];
  p.pos = 7; // tile id ของคุก
  p.jailed = 1; // ข้าม 1 ตา
  state.selectedTile = 7;
  logLine(`<b>${p.name}</b> ถูกส่งไป “คุก” (${reason})`);
  toast("ไปคุก!");
}

function doAction() {
  if (!ensureStarted()) return;
  if (!pending) {
    toast("ไม่มีการกระทำ");
    return;
  }
  if (isGameOver()) return;

  const p = activePlayer();
  if (p.bankrupt) {
    pending = null;
    state.phase = "canEnd";
    renderAll();
    return;
  }

  if (pending.type === "buy") {
    const tile = state.tiles[pending.tileId];
    const price = tile.price ?? 0;
    if (tile.owner != null) {
      toast("ช่องนี้มีเจ้าของแล้ว");
      pending = null;
      state.phase = "canEnd";
      renderAll();
      return;
    }
    if (p.money < price) {
      toast("เงินไม่พอซื้อ");
      logLine(`<b>${p.name}</b> เงินไม่พอซื้อ “${tile.name.replaceAll("\n", " ")}”`);
      pending = null;
      state.phase = "canEnd";
      renderAll();
      return;
    }
    p.money -= price;
    tile.owner = state.current;
    logLine(`<b>${p.name}</b> ซื้อ “${tile.name.replaceAll("\n", " ")}” ราคา <b>${fmtMoney(price)}</b>`);
    toast("ซื้อสำเร็จ");
    pending = null;
    state.phase = "canEnd";
    renderAll();
    return;
  }

  if (pending.type === "chance") {
    drawChance();
    pending = null;
    state.phase = "canEnd";
    renderAll();
    return;
  }

  if (pending.type === "jailSkip") {
    pending = null;
    state.phase = "canEnd";
    renderAll();
    return;
  }
}

function drawChance() {
  const p = activePlayer();
  const cards = [
    { t: "รับโบนัสวันเกิด", kind: "money", amount: 200 },
    { t: "จ่ายค่าซ่อมรถ", kind: "money", amount: -150 },
    { t: "ได้ทุนการศึกษา", kind: "money", amount: 250 },
    { t: "จ่ายค่าอาหาร", kind: "money", amount: -120 },
    { t: "ไปช่องเริ่มต้น (รับโบนัสผ่านเริ่ม)", kind: "move", pos: 0 },
    { t: "ไปคุก!", kind: "jail" },
    { t: "ไปที่จอดฟรี", kind: "move", pos: 13 },
    { t: "เลื่อนไปข้างหน้า 3 ช่อง", kind: "moveStep", step: 3 },
  ];
  const card = cards[randInt(0, cards.length - 1)];
  logLine(`<b>${p.name}</b> จั่วการ์ด: <b>${card.t}</b>`);

  if (card.kind === "money") {
    if (card.amount >= 0) {
      p.money += card.amount;
      toast(`รับ ${fmtMoney(card.amount)}`);
    } else {
      pay(state.current, -card.amount);
      toast(`จ่าย ${fmtMoney(-card.amount)}`);
    }
    return;
  }

  if (card.kind === "jail") {
    sendToJail(state.current, "การ์ดสุ่ม");
    return;
  }

  if (card.kind === "move") {
    const oldPos = p.pos;
    p.pos = card.pos;
    if (card.pos < oldPos) {
      p.money += 200;
      logLine(`<b>${p.name}</b> ผ่าน “เริ่มต้น” รับโบนัส <b>${fmtMoney(200)}</b>`);
    }
    state.selectedTile = p.pos;
    resolveLanding();
    toast("ย้ายตำแหน่งแล้ว");
    return;
  }

  if (card.kind === "moveStep") {
    const oldPos = p.pos;
    p.pos = (p.pos + card.step) % state.tiles.length;
    if (p.pos < oldPos) {
      p.money += 200;
      logLine(`<b>${p.name}</b> ผ่าน “เริ่มต้น” รับโบนัส <b>${fmtMoney(200)}</b>`);
    }
    state.selectedTile = p.pos;
    resolveLanding();
    toast("เดินเพิ่มแล้ว");
    return;
  }
}

function endTurn() {
  if (!ensureStarted()) return;
  if (isGameOver()) return;
  if (state.phase !== "canEnd") {
    toast("ยังจบตาไม่ได้");
    return;
  }
  pending = null;
  const prev = state.current;
  state.current = nextAliveIndex(state.current);
  if (state.current <= prev) state.turn += 1;
  state.phase = "idle";
  state.dice = null;

  renderAll();
  const p = activePlayer();
  toast(`ถึงตา ${p.name}`);

  if (isGameOver()) {
    const w = winner();
    if (w) {
      logLine(`จบเกม! ผู้ชนะคือ <b>${w.name}</b>`);
      toast(`ผู้ชนะ: ${w.name}`);
    }
  }
}

function canShowActionButton() {
  if (!pending) return false;
  if (pending.type === "buy") return true;
  if (pending.type === "chance") return true;
  if (pending.type === "jailSkip") return false;
  return false;
}

function actionButtonLabel() {
  if (!pending) return "การกระทำ";
  if (pending.type === "buy") {
    const tile = state.tiles[pending.tileId];
    const price = tile.price ?? 0;
    return `ซื้อ (${fmtMoney(price)})`;
  }
  if (pending.type === "chance") return "จั่วการ์ด";
  return "การกระทำ";
}

function renderBoard() {
  const board = document.getElementById("board");
  if (!board.childElementCount) {
    board.innerHTML = "";
    for (let i = 0; i < state.tiles.length; i++) {
      const [r, c] = BOARD.pos[i];
      const tile = state.tiles[i];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tile${isCorner(i) ? " tile--corner" : ""}`;
      btn.style.gridRow = String(r + 1);
      btn.style.gridColumn = String(c + 1);
      btn.dataset.tileId = String(i);
      btn.setAttribute("role", "gridcell");
      btn.addEventListener("click", () => {
        state.selectedTile = i;
        renderAll();
      });

      btn.innerHTML = `
        <div class="tile__badge">${tileBadge(tile)}</div>
        <div class="tile__name"></div>
        <div class="tile__meta"></div>
        <div class="tokens"></div>
      `;
      board.appendChild(btn);
    }
  }

  for (const el of board.querySelectorAll(".tile")) {
    const id = Number(el.dataset.tileId);
    const tile = state.tiles[id];
    el.classList.toggle("tile--selected", id === state.selectedTile);
    el.querySelector(".tile__name").textContent = tile.name;
    el.querySelector(".tile__meta").textContent = tileMeta(tile);
    el.querySelector(".tile__badge").textContent = tileBadge(tile);

    // tokens
    const tokens = el.querySelector(".tokens");
    tokens.innerHTML = "";
    for (const p of state.players) {
      if (p.pos !== id) continue;
      const t = document.createElement("div");
      t.className = `token${p.bankrupt ? " token--bankrupt" : ""}`;
      t.title = p.name;
      t.style.background = p.color;
      tokens.appendChild(t);
    }
  }
}

function isCorner(i) {
  return i === 0 || i === 6 || i === 12 || i === 18;
}

function tileBadge(tile) {
  const m = {
    start: "เริ่ม",
    property: "ซื้อขาย",
    chance: "สุ่ม",
    tax: "ภาษี",
    jail: "คุก",
    free: "ฟรี",
    goToJail: "ไปคุก",
    bonus: "โบนัส",
  };
  return m[tile.kind] ?? "ช่อง";
}

function tileMeta(tile) {
  if (tile.kind === "property") {
    const owner = tile.owner == null ? "ว่าง" : state.players[tile.owner]?.name ?? "—";
    return `ราคา ${fmtMoney(tile.price ?? 0)} • ค่าเช่า ${fmtMoney(calcRent(tile))} • เจ้าของ ${owner}`;
  }
  if (tile.kind === "tax") return `จ่าย ${fmtMoney(tile.amount ?? 0)}`;
  if (tile.kind === "bonus") return `รับ ${fmtMoney(tile.amount ?? 0)}`;
  if (tile.kind === "chance") return "กด “จั่วการ์ด” เมื่อถึงตา";
  if (tile.kind === "goToJail") return "ถูกส่งไปคุกและข้าม 1 ตา";
  if (tile.kind === "jail") return "ถ้า “ไปคุก” จะมาที่นี่";
  if (tile.kind === "start") return "ผ่านรับ 200฿";
  if (tile.kind === "free") return "พักฟรี";
  return "";
}

function renderPlayers() {
  const wrap = document.getElementById("players");
  wrap.innerHTML = "";
  for (const p of state.players) {
    const row = document.createElement("div");
    row.className = `playerRow${p.id === state.current ? " playerRow--active" : ""}`;
    const tile = state.tiles[p.pos];
    row.innerHTML = `
      <div class="playerLeft">
        <div class="dot" style="background:${p.color}"></div>
        <div style="min-width:0">
          <div class="playerName">${p.name}${p.bankrupt ? " (ล้มละลาย)" : ""}</div>
          <div class="small">อยู่ที่: ${tile.name.replaceAll("\n", " ")}${p.jailed > 0 ? ` • ติดคุก(${p.jailed})` : ""}</div>
        </div>
      </div>
      <div class="money">${fmtMoney(p.money)}</div>
    `;
    wrap.appendChild(row);
  }
}

function renderTileDetails() {
  const el = document.getElementById("tileDetails");
  const tile = state.tiles[state.selectedTile];
  const owner =
    tile.kind === "property"
      ? tile.owner == null
        ? null
        : state.players[tile.owner]
      : null;
  const canBuy =
    state.started &&
    pending?.type === "buy" &&
    pending.tileId === tile.id &&
    activePlayer().pos === tile.id;

  const lines = [];
  lines.push(`<div class="row"><div><b>${tile.name.replaceAll("\n", " ")}</b></div><div class="tag">${tileBadge(tile)}</div></div>`);
  lines.push(`<div class="muted">${tileMeta(tile)}</div>`);
  lines.push(`<div class="hr"></div>`);

  if (tile.kind === "property") {
    lines.push(`<div class="row"><div>ราคา</div><div><b>${fmtMoney(tile.price ?? 0)}</b></div></div>`);
    lines.push(`<div class="row"><div>ค่าเช่า (โดยประมาณ)</div><div><b>${fmtMoney(calcRent(tile))}</b></div></div>`);
    lines.push(`<div class="row"><div>กลุ่มสี</div><div><b>${tile.group ?? "-"}</b></div></div>`);
    if (owner) {
      lines.push(
        `<div class="row"><div>เจ้าของ</div><div class="ownerTag"><span class="dot" style="background:${owner.color}"></span><b>${owner.name}</b></div></div>`
      );
    } else {
      lines.push(`<div class="row"><div>เจ้าของ</div><div><b>ยังไม่มี</b></div></div>`);
    }
    if (canBuy) {
      lines.push(`<div class="muted">คุณสามารถกด “${actionButtonLabel()}” เพื่อซื้อช่องนี้</div>`);
    }
  }

  if (pending?.type === "chance" && tile.kind === "chance" && activePlayer().pos === tile.id) {
    lines.push(`<div class="muted">กด “จั่วการ์ด” เพื่อสุ่มเหตุการณ์</div>`);
  }

  el.innerHTML = lines.join("");
}

function renderHud() {
  const pillTurn = document.getElementById("pillTurn");
  const pillDice = document.getElementById("pillDice");
  const pillHint = document.getElementById("pillHint");

  const p = activePlayer();
  pillTurn.textContent = state.started ? `ตา ${state.turn} • ${p.name}` : "ตา: -";
  pillDice.textContent = state.dice ? `เต๋า: ${state.dice.total} ( ${state.dice.d1}+${state.dice.d2} )` : "เต๋า: -";

  let hint = "แตะช่องเพื่อดูรายละเอียด";
  if (!state.started) hint = "เลือกจำนวนผู้เล่นแล้วกด “เริ่มเกม”";
  else if (isGameOver()) hint = `จบเกมแล้ว • ผู้ชนะ: ${winner()?.name ?? "-"}`;
  else if (state.phase === "idle") hint = "กด “ทอยเต๋า”";
  else if (state.phase === "needAction") hint = "กด “การกระทำ” เพื่อทำสิ่งที่ต้องทำ";
  else if (state.phase === "canEnd") hint = "กด “จบตา” เพื่อเปลี่ยนผู้เล่น";
  pillHint.textContent = hint;
}

function renderButtons() {
  const btnRoll = document.getElementById("btnRoll");
  const btnAction = document.getElementById("btnAction");
  const btnEnd = document.getElementById("btnEndTurn");

  const started = state.started;
  const over = isGameOver();

  btnRoll.disabled = !started || over || state.phase !== "idle";
  btnAction.disabled = !started || over || state.phase !== "needAction" || !canShowActionButton();
  btnEnd.disabled = !started || over || state.phase !== "canEnd";
  btnAction.textContent = actionButtonLabel();
}

function renderAll() {
  renderBoard();
  renderPlayers();
  renderTileDetails();
  renderHud();
  renderButtons();

  const pc = document.getElementById("playerCount");
  pc.value = String(state.players.length);
}

function bindUi() {
  document.getElementById("btnStart").addEventListener("click", () => startGame());
  document.getElementById("playerCount").addEventListener("change", (e) => {
    setPlayerCount(Number(e.target.value));
    renderAll();
  });
  document.getElementById("btnRoll").addEventListener("click", rollDice);
  document.getElementById("btnAction").addEventListener("click", doAction);
  document.getElementById("btnEndTurn").addEventListener("click", endTurn);
  document.getElementById("btnNewGame").addEventListener("click", () => resetGame({ keepPlayerCount: true }));
  document.getElementById("btnSave").addEventListener("click", saveGame);
  document.getElementById("btnLoad").addEventListener("click", loadGame);
  document.getElementById("btnClearLog").addEventListener("click", clearLog);

  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === "r") rollDice();
    if (key === "e") endTurn();
    if (key === "b") doAction();
    if (key === "n") resetGame({ keepPlayerCount: true });
  });
}

function init() {
  bindUi();
  renderAll();
  logLine("พร้อมเล่น! เลือกจำนวนผู้เล่น แล้วกด <b>เริ่มเกม</b>.");
}

init();

