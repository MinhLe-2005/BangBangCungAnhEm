import {tankDisplayStats} from './m8_garage.js';
import {settingKeyName} from './m81_settings.js';
import {roboHudAsset, roboPortrait} from './m7_robo_hud.js';

const GAMEPLAY_UI = '/rez/zh_CN/gui_summer/controls/gameplay';

const ASSETS = Object.freeze({
  pvpBroad: `${GAMEPLAY_UI}/6ab9f5e348b3c31ba5644078ccaa451a.png`,
  pvpBox2: `${GAMEPLAY_UI}/069ad1ed1633b7fe01226c29f8f52307.png`,
  avatarBlue: `${GAMEPLAY_UI}/b5b2bef39c21067f3147532bffd32dfe.png`,
  avatarRed: `${GAMEPLAY_UI}/1d4e902683b988fc52fd09ea98034379.png`,
  wordPlayer: `${GAMEPLAY_UI}/ebdf7ac036cb033c8528038d892689ee.png`,
  wordKda: `${GAMEPLAY_UI}/ea0df49eea865a712340b3adfbfe280d.png`,
  ranks: Object.freeze({
    1: `${GAMEPLAY_UI}/232f4eba8ad9fb7721cd64148bd28205.png`,
    2: `${GAMEPLAY_UI}/b17f9ed91668a2d224d6b369f38efeef.png`,
    3: `${GAMEPLAY_UI}/17820adebfe1d61cc88f95c39345d69d.png`,
    4: `${GAMEPLAY_UI}/8a5daae10a8bf364bd56af051886e606.png`,
    5: `${GAMEPLAY_UI}/390e43b23ffcb0502b891d38fbeb564b.png`,
  }),
  battleLevels: Object.freeze({
    1: `${GAMEPLAY_UI}/battlelevelicon/bd0b31f5fdc90bd52784b6739488824b.png`,
    2: `${GAMEPLAY_UI}/battlelevelicon/728478ca3924d4689c7e4d27a7f6e6fe.png`,
    3: `${GAMEPLAY_UI}/battlelevelicon/753524f32a8a9f5f5f9281cba3498422.png`,
    4: `${GAMEPLAY_UI}/battlelevelicon/cbaf990a4f787ac85855be5147d17fc3.png`,
    5: `${GAMEPLAY_UI}/battlelevelicon/c3e51ce86f17638113a22d6f851345c5.png`,
    6: `${GAMEPLAY_UI}/battlelevelicon/1fac1e5814edeb61594dfe48c6cbde28.png`,
    7: `${GAMEPLAY_UI}/battlelevelicon/71e4cc0b235375c05a6a04338dcd78ff.png`,
  }),
});

export const SIGNAL_DEFS = Object.freeze({
  atk: Object.freeze({
    kind: 'atk',
    code: 1,
    action: 90,
    defaultKey: 'Z',
    label: 'Tấn công',
    shortLabel: 'Công',
    chatVerb: 'phát tín hiệu TẤN CÔNG!',
    assetName: 'btn_signal_atk',
    color: '#ff5d3d',
    ring: 'rgba(255, 93, 61, 0.92)',
    glow: 'rgba(255, 68, 36, 0.34)',
  }),
  bak: Object.freeze({
    kind: 'bak',
    code: 2,
    action: 88,
    defaultKey: 'X',
    label: 'Rút lui',
    shortLabel: 'Rút lui',
    chatVerb: 'phát tín hiệu RÚT LUI!',
    assetName: 'btn_signal_bak',
    color: '#ffd23f',
    ring: 'rgba(255, 210, 63, 0.94)',
    glow: 'rgba(255, 196, 32, 0.34)',
  }),
  mst: Object.freeze({
    kind: 'mst',
    code: 3,
    action: 67,
    defaultKey: 'C',
    label: 'Tập hợp',
    shortLabel: 'Tập hợp',
    chatVerb: 'phát tín hiệu TẬP HỢP!',
    assetName: 'btn_signal_mst',
    color: '#38e8ff',
    ring: 'rgba(56, 232, 255, 0.94)',
    glow: 'rgba(32, 206, 255, 0.34)',
  }),
});

const BASE_MAPS = new Set([12, 14, 50, 169]);
const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const formatInt = value => Math.round(finite(value)).toLocaleString('vi-VN');

function keyBadgeText(bindings, actionCode, fallback) {
  const code = bindings?.[actionCode] ?? actionCode;
  if (code === 32) return 'Space';
  if (code === 1000) return 'M1';
  if (code === 1001) return 'M2';
  return settingKeyName(code) || fallback;
}

function makeEl(doc, tag, className, textContent = null) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (textContent != null) node.textContent = String(textContent);
  return node;
}

function safeImg(doc, src, className = '') {
  const img = makeEl(doc, 'img', className);
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.addEventListener('error', () => { img.hidden = true; }, {once: true});
  if (src) img.src = src;
  else img.hidden = true;
  return img;
}

function resolveTankName(catalog, hudCatalog, actor, character) {
  const tankId = actor?.tankId ?? character?.tankId;
  if (Number(tankId) === 10000056) return 'Quan Vũ';
  const ext = actor?.externalId ?? character?.externalId;
  return hudCatalog?.skinNames?.[String(ext)]
    || catalog?.tanks?.[String(tankId)]?.name
    || catalog?.tanks?.[String(tankId)]?.base?.szName
    || (tankId ? `Tank #${tankId}` : 'Tank');
}

function computeLiveHonors(rows, mapId) {
  const honors = new Map();
  const push = (accountId, iconName, title) => {
    if (!accountId) return;
    if (!honors.has(accountId)) honors.set(accountId, []);
    honors.get(accountId).push({iconName, title});
  };
  let bestKill = null;
  let bestAssist = null;
  let bestMvp = null;
  let bestDemolish = null;
  for (const row of rows) {
    if (row.tankKills > 0 && (!bestKill || row.tankKills > bestKill.tankKills
        || (row.tankKills === bestKill.tankKills && row.deaths < bestKill.deaths))) {
      bestKill = row;
    }
    if (row.assists > 0 && (!bestAssist || row.assists > bestAssist.assists
        || (row.assists === bestAssist.assists && row.deaths < bestAssist.deaths))) {
      bestAssist = row;
    }
    const mvpScore = row.tankKills * 3 + row.assists * 1.5 + row.totalKills * 0.25 - row.deaths * 1.2 + row.heroDamage / 5000;
    if ((row.tankKills > 0 || row.assists > 0 || row.totalKills > 0)
        && (!bestMvp || mvpScore > bestMvp.mvpScore)) {
      bestMvp = {...row, mvpScore};
    }
    if (BASE_MAPS.has(Number(mapId)) && row.baseDamage > 0
        && (!bestDemolish || row.baseDamage > bestDemolish.baseDamage)) {
      bestDemolish = row;
    }
  }
  if (bestMvp) push(bestMvp.accountId, 'technique_allRound', 'MVP tạm tính');
  if (bestKill) push(bestKill.accountId, 'technique_kill', 'Kẻ tàn sát (Hạ nhiều nhất)');
  if (bestAssist) push(bestAssist.accountId, 'technique_assist', 'Hỗ trợ xuất sắc');
  if (bestDemolish) push(bestDemolish.accountId, 'technique_demolish', 'Chuyên gia công phá');
  return honors;
}

function buildScoreboardTeams(state, catalog, hudCatalog, now) {
  const self = state?.actors?.[String(state.selfObjectId)];
  if (!self) return null;
  const chars = new Map((state.characters || []).map(c => [Number(c.accountId), c]));
  const seenAccounts = new Set();
  const actors = [];
  const ordered = state.actorOrder?.length ? state.actorOrder : Object.keys(state.actors || {});
  for (const id of ordered) {
    const actor = state.actors[String(id)];
    if (!actor || actor.removed || !Number.isInteger(actor.accountId)) continue;
    if (actor.camp !== 1 && actor.camp !== 2) continue;
    seenAccounts.add(actor.accountId);
    actors.push(actor);
  }
  for (const char of state.characters || []) {
    const accId = Number(char.accountId);
    if (!accId || seenAccounts.has(accId) || (char.camp !== 1 && char.camp !== 2)) continue;
    seenAccounts.add(accId);
    actors.push({
      objectId: state.accountObjects?.[String(accId)] ?? 0,
      accountId: accId,
      camp: char.camp,
      name: char.name,
      tankId: char.tankId,
      tankLevel: char.tankLevel,
      externalId: char.externalId,
      skinFrameType: char.skinFrameType,
      vipLevel: char.vipLevel,
      hp: 0,
      maxHp: 1,
      dead: true,
    });
  }

  const rows = actors.map(actor => {
    const char = chars.get(actor.accountId) || null;
    const statEntry = state.stats?.[String(actor.accountId)] || null;
    const stats = statEntry?.stats || [];
    const isSelf = actor.accountId === state.selfAccountId;
    const deaths = statEntry ? finite(stats[0]) : (isSelf ? finite(state.selfKda?.deaths) : 0);
    const tankKills = statEntry ? finite(stats[1]) : (isSelf ? finite(state.selfKda?.kills) : 0);
    const totalKills = statEntry ? finite(stats[2]) : tankKills;
    const assists = statEntry ? finite(stats[3]) : (isSelf ? finite(state.selfKda?.assists) : 0);
    const heroDamage = statEntry ? finite(stats[6]) : 0;
    const baseDamage = statEntry ? finite(stats[7]) : 0;
    const battleLevel = Math.max(1, Math.min(7, Math.trunc(
      finite(actor.battleLevel || statEntry?.battleLevel || 1)
    )));
    const dead = Boolean(actor.dead || actor.hp <= 0);
    const respawn = dead ? state.respawns?.[String(actor.accountId)] : null;
    const respawnSec = respawn && Number.isFinite(respawn.expiresAt)
      ? Math.max(0, Math.ceil((respawn.expiresAt - now) / 1000))
      : null;
    return {
      accountId: actor.accountId,
      objectId: actor.objectId,
      camp: actor.camp,
      isSelf,
      ally: actor.camp === self.camp,
      name: actor.name || char?.name || `Người chơi ${actor.accountId}`,
      vipLevel: finite(actor.vipLevel ?? char?.vipLevel),
      tankId: actor.tankId ?? char?.tankId,
      tankLevel: Math.max(1, finite(actor.star ?? actor.tankLevel ?? char?.tankLevel ?? 1)),
      tankName: resolveTankName(catalog, hudCatalog, actor, char),
      battleLevel,
      dead,
      respawnSec,
      hp: Math.max(0, finite(actor.hp)),
      maxHp: Math.max(1, finite(actor.maxHp)),
      tankKills,
      totalKills,
      deaths,
      assists,
      heroDamage,
      baseDamage,
      portrait: roboPortrait(catalog, hudCatalog, actor, char),
    };
  });

  const compare = (a, b) => (b.totalKills - a.totalKills)
    || (b.tankKills - a.tankKills)
    || (a.deaths - b.deaths)
    || (b.assists - a.assists)
    || (a.accountId - b.accountId);

  const own = rows.filter(r => r.camp === self.camp).sort(compare);
  const enemy = rows.filter(r => r.camp !== self.camp).sort(compare);
  own.forEach((r, idx) => { r.rank = idx + 1; });
  enemy.forEach((r, idx) => { r.rank = idx + 1; });

  const honors = computeLiveHonors(rows, state.mapId);
  return {own, enemy, honors, selfCamp: self.camp};
}

export class BattlePanels {
  constructor({hud, onInteraction = null}) {
    this.hud = hud;
    this.doc = hud.document;
    this.onInteraction = onInteraction;
    this.scoreToggled = false;
    this.scoreHeld = false;
    this.attrOpen = false;
    this.lastScoreKey = '';
    this.lastAttrKey = '';
    this.garageCatalog = null;
    this.garageLoading = false;

    this.scoreRoot = makeEl(this.doc, 'section', 'm7-scoreboard-panel');
    this.scoreRoot.hidden = true;
    this.scoreRoot.setAttribute('aria-label', 'Thông tin chiến trường');

    this.attrRoot = makeEl(this.doc, 'section', 'm7-tank-attr-panel');
    this.attrRoot.hidden = true;
    this.attrRoot.setAttribute('aria-label', 'Thuộc tính Tank');

    this.countdownRoot = makeEl(this.doc, 'div', 'm7-start-countdown');
    this.countdownRoot.hidden = true;
    this.countdownRoot.setAttribute('aria-live', 'polite');
    this.countdownNum = makeEl(this.doc, 'div', 'm7-start-countdown-num');
    this.countdownSub = makeEl(this.doc, 'div', 'm7-start-countdown-sub');
    this.countdownRoot.append(this.countdownNum, this.countdownSub);
    this.countdownSceneId = null;
    this.countdownStartedAt = 0;
    this.countdownStage = '';

    hud.root.append(this.scoreRoot, this.attrRoot, this.countdownRoot);
  }

  get scoreVisible() {
    return Boolean(this.scoreToggled || this.scoreHeld);
  }

  setGarageCatalog(garageCatalog) {
    if (garageCatalog && this.garageCatalog !== garageCatalog) {
      this.garageCatalog = garageCatalog;
      this.lastAttrKey = '';
    }
  }

  ensureGarageCatalog() {
    if (this.garageCatalog || this.garageLoading) return;
    this.garageLoading = true;
    fetch('./m8_garage_catalog.json', {cache: 'force-cache'})
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data) {
          this.garageCatalog = data;
          this.lastAttrKey = '';
        }
      })
      .catch(() => {})
      .finally(() => { this.garageLoading = false; });
  }

  toggleScoreboard() {
    this.scoreToggled = !this.scoreToggled;
    this.syncVisibility();
    if (!this.scoreRoot.hidden && this.hud.last) this.update(this.hud.last, this.hud.last.metaState);
    return this.scoreVisible;
  }

  setHoldScoreboard(held) {
    const next = Boolean(held);
    if (this.scoreHeld === next) return;
    this.scoreHeld = next;
    this.syncVisibility();
    if (!this.scoreRoot.hidden && this.hud.last) this.update(this.hud.last, this.hud.last.metaState);
  }

  toggleTankAttr() {
    this.attrOpen = !this.attrOpen;
    if (this.attrOpen) this.ensureGarageCatalog();
    this.syncVisibility();
    if (!this.attrRoot.hidden && this.hud.last) this.update(this.hud.last, this.hud.last.metaState);
    return this.attrOpen;
  }

  closeAll() {
    const hadAny = this.scoreToggled || this.scoreHeld || this.attrOpen;
    this.scoreToggled = false;
    this.scoreHeld = false;
    this.attrOpen = false;
    this.syncVisibility();
    return hadAny;
  }

  clear() {
    this.scoreToggled = false;
    this.scoreHeld = false;
    this.attrOpen = false;
    this.lastScoreKey = '';
    this.lastAttrKey = '';
    this.scoreRoot.hidden = true;
    this.attrRoot.hidden = true;
    this.countdownRoot.hidden = true;
    this.countdownSceneId = null;
    this.countdownStage = '';
    this.scoreRoot.replaceChildren();
    this.attrRoot.replaceChildren();
  }

  syncVisibility() {
    const hasResult = Boolean(this.hud.last?.state?.result);
    this.scoreRoot.hidden = hasResult || !this.scoreVisible;
    this.attrRoot.hidden = hasResult || !this.attrOpen;
  }

  paintPortraitThumb(portrait, size = 40) {
    const wrap = makeEl(this.doc, 'div', 'm7-panel-portrait');
    wrap.style.setProperty('--thumb-size', `${size}px`);
    const scale = size / 200;
    const inner = makeEl(this.doc, 'div', 'm7-panel-portrait-inner');
    inner.style.transform = `scale(${scale})`;
    const url = portrait?.asset?.url;
    if (url && !String(url).endsWith('.swf')) {
      const img = safeImg(this.doc, url);
      const offset = portrait.bitmapOffset || [0, 0];
      img.style.left = `${offset[0]}px`;
      img.style.top = `${offset[1]}px`;
      inner.append(img);
    } else if (portrait?.animation?.asset?.url || portrait?.animation?.pages?.[0]?.url) {
      const seq = portrait.animation;
      const frame = seq.frames?.[0] || seq.layers?.[0]?.frames?.[0];
      const pageUrl = seq.pages?.[frame?.page ?? 0]?.url || seq.asset?.url;
      if (frame && pageUrl) {
        const sp = makeEl(this.doc, 'span', 'm7-panel-portrait-sprite');
        const rScale = Number(seq.rasterScale) > 0 ? Number(seq.rasterScale) : 1;
        sp.style.width = `${(frame.nativeW ?? frame.w / rScale)}px`;
        sp.style.height = `${(frame.nativeH ?? frame.h / rScale)}px`;
        sp.style.left = `${(frame.offsetX || 0) + (portrait.bitmapOffset?.[0] || 0)}px`;
        sp.style.top = `${(frame.offsetY || 0) + (portrait.bitmapOffset?.[1] || 0)}px`;
        sp.style.backgroundImage = `url("${pageUrl}")`;
        sp.style.backgroundPosition = `${-frame.sx / rScale}px ${-frame.sy / rScale}px`;
        inner.append(sp);
      }
    }
    wrap.append(inner);
    return wrap;
  }

  update(options, metaState = null) {
    const {state, catalog, hudCatalog, now, keyBindings, mapTitle} = options || {};
    if (!state || state.result) {
      this.scoreRoot.hidden = true;
      this.attrRoot.hidden = true;
      this.countdownRoot.hidden = true;
      return;
    }
    this.updateStartCountdown(state, now, mapTitle);
    this.syncVisibility();
    if (!this.scoreRoot.hidden) {
      this.renderScoreboard(options);
    }
    if (!this.attrRoot.hidden) {
      this.renderTankAttr(state, catalog, hudCatalog, keyBindings, metaState);
    }
  }

  updateStartCountdown(state, now, mapTitle = '') {
    const currentNow = Number.isFinite(now) ? now : performance.now();
    if (state.sceneId != null && this.countdownSceneId !== state.sceneId) {
      this.countdownSceneId = state.sceneId;
      this.countdownStartedAt = currentNow;
      this.countdownStage = '';
    }
    if (!this.countdownStartedAt) {
      this.countdownRoot.hidden = true;
      return;
    }
    const elapsed = currentNow - this.countdownStartedAt;
    if (elapsed < 0 || elapsed >= 3400) {
      this.countdownRoot.hidden = true;
      return;
    }
    const stage = elapsed < 850 ? '3' : elapsed < 1700 ? '2' : elapsed < 2550 ? '1' : 'GO';
    this.countdownRoot.hidden = false;
    if (stage !== this.countdownStage) {
      this.countdownStage = stage;
      const isGo = stage === 'GO';
      this.countdownRoot.classList.toggle('is-go', isGo);
      this.countdownNum.textContent = isGo ? 'CHIẾN!' : stage;
      this.countdownSub.textContent = isGo
        ? (mapTitle ? `Xuất kích · ${mapTitle}` : 'Xuất kích tiêu diệt mục tiêu!')
        : 'Chuẩn bị xuất trận…';
      this.countdownNum.classList.remove('m7-cd-pop');
      void this.countdownNum.offsetWidth;
      this.countdownNum.classList.add('m7-cd-pop');
    }
  }

  renderScoreboard(options) {
    const {state, catalog, hudCatalog, now, keyBindings, mapTitle, objectiveText} = options;
    const model = buildScoreboardTeams(state, catalog, hudCatalog, now);
    if (!model) return;

    const scoreOwn = model.selfCamp === 1 ? (state.scores?.camp1 ?? 0) : (state.scores?.camp2 ?? 0);
    const scoreEnemy = model.selfCamp === 1 ? (state.scores?.camp2 ?? 0) : (state.scores?.camp1 ?? 0);
    const keyG = keyBadgeText(keyBindings, 71, 'G');

    const serializeRow = r => [
      r.accountId, r.rank, r.name, r.vipLevel, r.tankName, r.battleLevel,
      r.dead, r.respawnSec, r.tankKills, r.totalKills, r.deaths, r.assists,
      r.heroDamage, r.baseDamage, r.portrait?.externalId,
    ];
    const nextKey = JSON.stringify([
      mapTitle, objectiveText, scoreOwn, scoreEnemy, this.hud.clock?.textContent,
      keyG, model.own.map(serializeRow), model.enemy.map(serializeRow),
    ]);
    if (nextKey === this.lastScoreKey) return;
    this.lastScoreKey = nextKey;

    const doc = this.doc;
    const bg = safeImg(doc, ASSETS.pvpBroad, 'm7-sb-bg-art');

    const header = makeEl(doc, 'header', 'm7-sb-header');
    const titleWrap = makeEl(doc, 'div', 'm7-sb-title-wrap');
    titleWrap.append(
      makeEl(doc, 'strong', 'm7-sb-title', mapTitle || 'Thông tin chiến trường'),
      makeEl(doc, 'span', 'm7-sb-subtitle', objectiveText || 'Đấu trường Bang Bang'),
    );

    const vsPill = makeEl(doc, 'div', 'm7-sb-score-pill');
    vsPill.append(
      makeEl(doc, 'span', 'm7-sb-team-tag is-ally', 'PHE TA'),
      makeEl(doc, 'strong', 'm7-sb-score-num is-ally', scoreOwn),
      makeEl(doc, 'span', 'm7-sb-clock', this.hud.clock?.textContent || '—:—'),
      makeEl(doc, 'strong', 'm7-sb-score-num is-enemy', scoreEnemy),
      makeEl(doc, 'span', 'm7-sb-team-tag is-enemy', 'PHE ĐỊCH'),
    );

    const actions = makeEl(doc, 'div', 'm7-sb-actions');
    actions.append(makeEl(doc, 'span', 'm7-sb-hint', `[${keyG}] Bật/Tắt · Giữ [Tab]`));
    const closeBtn = makeEl(doc, 'button', 'm7-panel-close', '×');
    closeBtn.type = 'button';
    closeBtn.title = `Đóng (${keyG} / Esc)`;
    closeBtn.setAttribute('aria-label', 'Đóng bảng điểm');
    closeBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.onInteraction?.(); });
    closeBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.scoreToggled = false;
      this.scoreHeld = false;
      this.syncVisibility();
    });
    actions.append(closeBtn);
    header.append(titleWrap, vsPill, actions);

    const grid = makeEl(doc, 'div', 'm7-sb-grid');
    grid.append(
      this.buildTeamColumn(model.own, true, model.honors, hudCatalog),
      this.buildTeamColumn(model.enemy, false, model.honors, hudCatalog),
    );

    const footer = makeEl(doc, 'footer', 'm7-sb-footer');
    const sumKills = list => list.reduce((s, r) => s + r.tankKills, 0);
    const sumDmg = list => list.reduce((s, r) => s + r.heroDamage, 0);
    footer.append(
      makeEl(doc, 'span', 'is-ally', `Tổng hạ Tank phe ta: ${sumKills(model.own)} · Sát thương: ${formatInt(sumDmg(model.own))}`),
      makeEl(doc, 'span', 'm7-sb-footer-tip', 'Mẹo: Nhấn H xem Thuộc tính Tank · Z/X/C phát tín hiệu đồng đội'),
      makeEl(doc, 'span', 'is-enemy', `Tổng hạ Tank phe địch: ${sumKills(model.enemy)} · Sát thương: ${formatInt(sumDmg(model.enemy))}`),
    );

    this.scoreRoot.replaceChildren(bg, header, grid, footer);
  }

  buildTeamColumn(rows, isAlly, honors, hudCatalog) {
    const doc = this.doc;
    const col = makeEl(doc, 'div', `m7-sb-col ${isAlly ? 'is-ally' : 'is-enemy'}`);

    const colHead = makeEl(doc, 'div', 'm7-sb-col-head');
    const colPlayer = makeEl(doc, 'span', 'm7-sb-th-player');
    colPlayer.append(safeImg(doc, ASSETS.wordPlayer, 'm7-sb-word-art'));
    colPlayer.append(makeEl(doc, 'span', '', isAlly ? 'Đội Của Bạn' : 'Đội Đối Thủ'));

    const colKda = makeEl(doc, 'span', 'm7-sb-th-kda', 'Hạ / Chết / Trợ');
    colKda.title = 'Số Tank hạ gục / Số lần chết / Số lần trợ công';
    const colBlow = makeEl(doc, 'span', 'm7-sb-th-blow', 'Diệt');
    colBlow.title = 'Tổng mục tiêu tiêu diệt (gồm Robo/Lính)';
    const colDmg = makeEl(doc, 'span', 'm7-sb-th-dmg', 'S.Thương');
    colDmg.title = 'Tổng sát thương gây lên Tank địch';
    colHead.append(colPlayer, colKda, colBlow, colDmg);
    col.append(colHead);

    const body = makeEl(doc, 'div', 'm7-sb-rows');
    for (let i = 0; i < Math.max(5, rows.length); i++) {
      const row = rows[i];
      if (!row) {
        body.append(makeEl(doc, 'div', 'm7-sb-row is-empty'));
        continue;
      }
      const tr = makeEl(doc, 'div', `m7-sb-row${row.isSelf ? ' is-self' : ''}${row.dead ? ' is-dead' : ''}`);
      const rankCell = makeEl(doc, 'div', 'm7-sb-rank');
      const rankUrl = ASSETS.ranks[row.rank];
      if (rankUrl) rankCell.append(safeImg(doc, rankUrl, 'm7-sb-rank-img'));
      else rankCell.textContent = `#${row.rank}`;

      const avatarWrap = makeEl(doc, 'div', 'm7-sb-avatar-wrap');
      avatarWrap.append(
        safeImg(doc, isAlly ? ASSETS.avatarBlue : ASSETS.avatarRed, 'm7-sb-avatar-hex'),
        this.paintPortraitThumb(row.portrait, 38),
      );
      if (row.dead) {
        avatarWrap.append(makeEl(
          doc,
          'span',
          'm7-sb-respawn',
          row.respawnSec != null && row.respawnSec > 0 ? `${row.respawnSec}s` : '✕',
        ));
      }

      const lvImg = safeImg(doc, ASSETS.battleLevels[row.battleLevel], 'm7-sb-blv');
      lvImg.title = `Cấp trong trận: Lv.${row.battleLevel}`;

      const identity = makeEl(doc, 'div', 'm7-sb-identity');
      const nameLine = makeEl(doc, 'div', 'm7-sb-name-line');
      const pName = makeEl(doc, 'strong', `m7-sb-pname${row.vipLevel > 0 ? ' is-vip' : ''}`, row.name);
      pName.title = row.name;
      nameLine.append(pName);
      if (row.vipLevel > 0) {
        nameLine.append(makeEl(doc, 'span', 'm7-sb-vip-tag', `VIP${row.vipLevel % 100}`));
      }

      const subLine = makeEl(doc, 'div', 'm7-sb-sub-line');
      subLine.append(lvImg, makeEl(doc, 'span', 'm7-sb-tname', row.tankName));
      for (const honor of honors.get(row.accountId) || []) {
        const asset = roboHudAsset(hudCatalog, honor.iconName);
        if (asset?.url) {
          const medal = safeImg(doc, asset.url, 'm7-sb-honor-icon');
          medal.title = honor.title;
          subLine.append(medal);
        }
      }
      identity.append(nameLine, subLine);

      const kdaCell = makeEl(doc, 'div', 'm7-sb-kda-cell');
      kdaCell.append(
        makeEl(doc, 'span', 'k', row.tankKills),
        makeEl(doc, 'span', 'sep', '/'),
        makeEl(doc, 'span', 'd', row.deaths),
        makeEl(doc, 'span', 'sep', '/'),
        makeEl(doc, 'span', 'a', row.assists),
      );

      const blowCell = makeEl(doc, 'div', 'm7-sb-blow-cell', row.totalKills);
      const dmgCell = makeEl(doc, 'div', 'm7-sb-dmg-cell', formatInt(row.heroDamage));

      tr.append(rankCell, avatarWrap, identity, kdaCell, blowCell, dmgCell);
      body.append(tr);
    }
    col.append(body);
    return col;
  }

  renderTankAttr(state, catalog, hudCatalog, keyBindings, metaState) {
    const self = state.actors?.[String(state.selfObjectId)];
    if (!self) return;
    const char = (state.characters || []).find(c => c.accountId === self.accountId) || null;
    const tankId = self.tankId ?? char?.tankId;
    const ownedTanks = metaState?.meta?.tanks || metaState?.tanks || [];
    const owned = ownedTanks.find(t => Number(t.tankId) === Number(tankId) && Number(t.containerType) === 0)
      || ownedTanks.find(t => Number(t.tankId) === Number(tankId))
      || null;
    const starLevel = Math.max(1, finite(self.star ?? owned?.level ?? self.tankLevel ?? char?.tankLevel ?? 1));
    const strengthLevel = Math.max(0, finite(owned?.strengthenLevel ?? 0));
    const battleLevel = Math.max(1, Math.min(7, Math.trunc(
      finite(self.battleLevel || state.stats?.[String(self.accountId)]?.battleLevel || 1)
    )));
    const baseStats = this.garageCatalog && tankId
      ? tankDisplayStats(this.garageCatalog, {tankId: Number(tankId), level: starLevel, strengthenLevel: strengthLevel})
      : null;

    const liveSpeed = finite(self.speed ?? state.selfSpeed ?? baseStats?.iSpeed);
    const liveFireRate = finite(self.fireRate ?? state.selfFireRate);
    const keyH = keyBadgeText(keyBindings, 72, 'H');
    const tankName = resolveTankName(catalog, hudCatalog, self, char);

    const nextKey = JSON.stringify([
      tankId, tankName, starLevel, strengthLevel, battleLevel, self.battleExp,
      self.hp, self.maxHp, self.mp, self.maxMp, self.shield,
      liveSpeed, liveFireRate, Boolean(baseStats), keyH,
      this.hud.skillRows?.map(r => [r.key, r.skill?.skillId, r.name]),
    ]);
    if (nextKey === this.lastAttrKey) return;
    this.lastAttrKey = nextKey;

    const doc = this.doc;
    const bg = safeImg(doc, ASSETS.pvpBox2, 'm7-attr-bg-art');

    const head = makeEl(doc, 'header', 'm7-attr-header');
    head.append(makeEl(doc, 'strong', 'm7-attr-title', 'THUỘC TÍNH TANK'));
    const rightHead = makeEl(doc, 'div', 'm7-attr-head-right');
    rightHead.append(makeEl(doc, 'span', 'm7-sb-hint', `[${keyH}] Đóng`));
    const closeBtn = makeEl(doc, 'button', 'm7-panel-close', '×');
    closeBtn.type = 'button';
    closeBtn.title = `Đóng (${keyH} / Esc)`;
    closeBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.onInteraction?.(); });
    closeBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.attrOpen = false;
      this.syncVisibility();
    });
    rightHead.append(closeBtn);
    head.append(rightHead);

    const hero = makeEl(doc, 'div', 'm7-attr-hero');
    const portraitWrap = makeEl(doc, 'div', 'm7-sb-avatar-wrap m7-attr-avatar');
    portraitWrap.append(
      safeImg(doc, ASSETS.avatarBlue, 'm7-sb-avatar-hex'),
      this.paintPortraitThumb(roboPortrait(catalog, hudCatalog, self, char), 48),
    );
    const heroMeta = makeEl(doc, 'div', 'm7-attr-hero-meta');
    const nameRow = makeEl(doc, 'div', 'm7-attr-tank-name-row');
    nameRow.append(
      makeEl(doc, 'strong', 'm7-attr-tank-name', tankName),
      makeEl(doc, 'span', 'm7-attr-star-badge', `★ Lv.${starLevel}${strengthLevel > 0 ? ` +${strengthLevel}` : ''}`),
    );
    const blvRow = makeEl(doc, 'div', 'm7-attr-blv-row');
    blvRow.append(
      safeImg(doc, ASSETS.battleLevels[battleLevel], 'm7-sb-blv'),
      makeEl(doc, 'span', '', `Cấp chiến trường: Lv.${battleLevel}`),
    );
    if (self.battleExp != null) {
      blvRow.append(makeEl(doc, 'span', 'm7-attr-exp', `· EXP ${self.battleExp}`));
    }
    heroMeta.append(nameRow, blvRow);
    hero.append(portraitWrap, heroMeta);

    const vitals = makeEl(doc, 'div', 'm7-attr-vitals');
    const hpText = `${formatInt(self.hp)} / ${formatInt(self.maxHp)}${self.shield > 0 ? ` (+${formatInt(self.shield)} Khiên)` : ''}`;
    vitals.append(this.buildVitalRow('HP hiện tại', hpText, self.hp / Math.max(1, self.maxHp), 'is-hp'));
    if (self.maxMp > 0) {
      vitals.append(this.buildVitalRow('Năng lượng (MP)', `${formatInt(self.mp)} / ${formatInt(self.maxMp)}`, self.mp / Math.max(1, self.maxMp), 'is-mp'));
    }

    const hpBonus = baseStats ? Math.round(self.maxHp - finite(baseStats.iHp)) : 0;
    const speedDelta = baseStats ? Math.round(liveSpeed - finite(baseStats.iSpeed)) : 0;
    const fireText = liveFireRate > 0
      ? `${(liveFireRate / 1000).toFixed(2)}s (${(1000 / liveFireRate).toFixed(2)} phát/s)`
      : '—';

    const statPairs = [
      ['HP tối đa', `${formatInt(self.maxHp)}${hpBonus > 0 ? ` (+${formatInt(hpBonus)})` : ''}`, hpBonus > 0 ? 'is-buff' : ''],
      ['Tốc độ di chuyển', `${liveSpeed || '—'}${speedDelta ? ` (${speedDelta > 0 ? '+' : ''}${speedDelta})` : ''}`, speedDelta > 0 ? 'is-buff' : speedDelta < 0 ? 'is-debuff' : ''],
      ['Công vật lý', baseStats ? formatInt(baseStats.iAttack) : 'Theo server', ''],
      ['Công năng lượng', baseStats ? formatInt(baseStats.iEgAtk) : 'Theo server', ''],
      ['Giáp vật lý', baseStats ? formatInt(baseStats.iArmor) : 'Theo server', ''],
      ['Kháng năng lượng', baseStats ? formatInt(baseStats.iEgArmor) : 'Theo server', ''],
      ['Xuyên giáp', baseStats ? formatInt(baseStats.iCentesis) : 'Theo server', ''],
      ['Xuyên năng lượng', baseStats ? formatInt(baseStats.iEgCtsis) : 'Theo server', ''],
      ['Nhịp bắn cơ bản', fireText, 'is-wide'],
    ];

    const grid = makeEl(doc, 'div', 'm7-attr-grid');
    for (const [label, value, mod] of statPairs) {
      const item = makeEl(doc, 'div', `m7-attr-cell${mod ? ` ${mod}` : ''}`);
      item.append(
        makeEl(doc, 'span', 'm7-attr-label', label),
        makeEl(doc, 'strong', 'm7-attr-val', value),
      );
      grid.append(item);
    }

    const skillsStrip = makeEl(doc, 'div', 'm7-attr-skills');
    for (const row of this.hud.skillRows || []) {
      const chip = makeEl(doc, 'div', `m7-attr-skill-chip${row.locked ? ' is-locked' : ''}`);
      if (row.icon?.url) chip.append(safeImg(doc, row.icon.url, 'm7-attr-skill-icon'));
      const meta = makeEl(doc, 'div', 'm7-attr-skill-meta');
      const cdSec = finite(row.template?.iCoolTime) > 0 ? `${(finite(row.template.iCoolTime) / 1000).toFixed(1)}s` : 'Nội tại';
      const mpCost = finite(row.template?.iMpCost) > 0 ? ` · ${row.template.iMpCost} MP` : '';
      meta.append(
        makeEl(doc, 'strong', '', `[${row.key}] ${row.name}`),
        makeEl(doc, 'span', '', row.locked ? 'Chưa trang bị' : `Hồi: ${cdSec}${mpCost}`),
      );
      chip.append(meta);
      skillsStrip.append(chip);
    }

    this.attrRoot.replaceChildren(bg, head, hero, vitals, grid, skillsStrip);
  }

  buildVitalRow(label, valueText, fraction, colorClass) {
    const doc = this.doc;
    const row = makeEl(doc, 'div', `m7-attr-vital ${colorClass}`);
    const top = makeEl(doc, 'div', 'm7-attr-vital-head');
    top.append(makeEl(doc, 'span', '', label), makeEl(doc, 'strong', '', valueText));
    const track = makeEl(doc, 'div', 'm7-attr-vital-track');
    const fill = makeEl(doc, 'div', 'm7-attr-vital-fill');
    fill.style.width = `${Math.max(0, Math.min(100, fraction * 100)).toFixed(1)}%`;
    track.append(fill);
    row.append(top, track);
    return row;
  }
}

const signalIconCache = new Map();
function getSignalImage(hudCatalog, assetName) {
  const asset = roboHudAsset(hudCatalog, assetName);
  const url = asset?.url;
  if (!url) return null;
  let record = signalIconCache.get(url);
  if (!record && typeof Image === 'function') {
    const img = new Image();
    record = {img, ready: false};
    img.onload = () => { record.ready = true; };
    img.src = url;
    signalIconCache.set(url, record);
  }
  return record?.ready ? record.img : null;
}

export function playSignalBeep(audioEnabled = true) {
  if (!audioEnabled) return;
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioCtx) return;
  try {
    playSignalBeep.ctx ||= new AudioCtx();
    const ctx = playSignalBeep.ctx;
    if (ctx.state === 'suspended') return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, t0);
    osc.frequency.exponentialRampToValueAtTime(1320, t0 + 0.09);
    gain.gain.setValueAtTime(0.08, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.23);
  } catch {
    // Ignore WebAudio autoplay restrictions cleanly.
  }
}

export function drawBattleSignals(view, state, now) {
  const signals = (state?.signals || []).filter(item => now < item.expiresAt);
  if (!signals.length || !view?.context || !view.geometry) return;
  const c = view.context;
  const hudCatalog = view.prepared?.roboHudCatalog;

  c.save();
  for (const sig of signals) {
    const def = SIGNAL_DEFS[sig.kind] || SIGNAL_DEFS.atk;
    const age = Math.max(0, now - sig.receivedAt);
    const life = Math.max(1, sig.expiresAt - sig.receivedAt);
    const fade = age > life - 650 ? Math.max(0, (life - age) / 650) : 1;
    const pulse = (age % 950) / 950;
    const pulse2 = ((age + 475) % 950) / 950;
    const icon = getSignalImage(hudCatalog, def.assetName);
    const screen = view.screenPoint(sig.x, sig.y);
    const margin = 44;
    const onScreen = screen.x >= margin && screen.x <= view.width - margin
      && screen.y >= margin && screen.y <= view.height - margin;

    if (onScreen) {
      c.save();
      c.globalAlpha = fade;
      for (const p of [pulse, pulse2]) {
        const radius = (18 + p * 54) * view.camera.zoom;
        c.strokeStyle = def.ring;
        c.lineWidth = Math.max(1.5, (1 - p) * 3.2);
        c.globalAlpha = fade * (1 - p) * 0.9;
        c.beginPath();
        c.ellipse(screen.x, screen.y, radius, radius * 0.62, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.globalAlpha = fade;
      c.fillStyle = def.glow;
      c.beginPath();
      c.ellipse(screen.x, screen.y, 24 * view.camera.zoom, 15 * view.camera.zoom, 0, 0, Math.PI * 2);
      c.fill();

      const bounce = Math.sin(age / 140) * 5;
      const iconY = screen.y - 26 - bounce;
      if (icon) {
        c.drawImage(icon, screen.x - 16, iconY - 16, 32, 32);
      } else {
        c.fillStyle = def.color;
        c.beginPath();
        c.arc(screen.x, iconY, 12, 0, Math.PI * 2);
        c.fill();
      }

      const tag = sig.senderName ? `[${def.shortLabel}] ${sig.senderName}` : def.label;
      c.font = 'bold 12px Tahoma, Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(0, 8, 20, 0.92)';
      c.fillStyle = def.color;
      c.strokeText(tag, screen.x, iconY - 19);
      c.fillText(tag, screen.x, iconY - 19);
      c.restore();
    } else {
      const cx = view.width / 2;
      const cy = view.height / 2;
      const dx = screen.x - cx;
      const dy = screen.y - cy;
      const angle = Math.atan2(dy, dx);
      const halfW = Math.max(80, cx - 56);
      const halfH = Math.max(60, cy - 86);
      const scale = Math.min(
        Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : Infinity,
        Math.abs(dy) > 0.001 ? halfH / Math.abs(dy) : Infinity,
      );
      const ex = cx + dx * scale;
      const ey = cy + dy * scale;

      c.save();
      c.globalAlpha = fade * (0.72 + 0.28 * Math.sin(age / 120));
      c.translate(ex, ey);
      c.rotate(angle);
      c.fillStyle = def.color;
      c.strokeStyle = '#09111d';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(22, 0);
      c.lineTo(6, -10);
      c.lineTo(10, 0);
      c.lineTo(6, 10);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();

      if (icon) {
        c.save();
        c.globalAlpha = fade;
        c.drawImage(icon, ex - 14, ey - 14, 28, 28);
        c.restore();
      }
    }

    // Minimap radar ping
    const mini = view.roboActive
      ? {left: 0, top: view.height - 211, size: 200}
      : {left: view.width - 124, top: view.height - 124, size: 112};
    const mx = mini.left + (sig.x / view.geometry.width) * mini.size;
    const my = mini.top + (sig.y / view.geometry.height) * mini.size;
    c.save();
    for (const p of [pulse, pulse2]) {
      const r = 3 + p * 17;
      c.globalAlpha = fade * (1 - p);
      c.strokeStyle = def.color;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(mx, my, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = fade;
    c.fillStyle = def.color;
    c.strokeStyle = '#000';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(mx, my, 4, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }
  c.restore();
}
