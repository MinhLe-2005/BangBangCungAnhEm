/* Authentic BangBang Turn-by-Turn Snake Draft Selection Overlay & Chat (cf4vn.bar Image 7) */
import { element } from './m8_ui_helpers.js';
import { liveChat } from './m8_live_chat.js';

const ROLE_GROUP = { 1: 'dps', 2: 'tanker', 3: 'support', 4: 'tanker', 5: 'dps', 6: 'dps' };
const ROLE_LABELS = { dps: 'Sát thương', tanker: 'Chống chịu', support: 'Phụ trợ' };
const SCOPE_LABELS = { room: 'Phòng', team: 'Đội' };

function isMyTurnState(draft, accountId) {
  if (!draft?.enabled) return true;
  return Array.isArray(draft.active_accounts) && draft.active_accounts.includes(accountId);
}

function getTankRoleGroup(ui, tankId) {
  const cls = ui.assets?.garage?.tanks?.[tankId]?.classification;
  return ROLE_GROUP[cls] || 'dps';
}

function computeMissingRolesText(ui, allies) {
  const present = new Set();
  for (const member of allies) {
    if (member?.tankId) present.add(getTankRoleGroup(ui, member.tankId));
  }
  const missing = [];
  if (!present.has('tanker')) missing.push(ROLE_LABELS.tanker);
  if (!present.has('support')) missing.push(ROLE_LABELS.support);
  if (!present.has('dps')) missing.push(ROLE_LABELS.dps);
  return missing;
}

function createSelectionChat() {
  const root = element('div', null, 'm8-selection-chat');
  const log = element('div', null, 'm8-selection-chat-log');
  const row = element('form', null, 'm8-selection-chat-row');
  let scope = 'room';

  const scopeBtn = element('button', SCOPE_LABELS[scope], 'm8-selection-chat-scope');
  scopeBtn.type = 'button';
  scopeBtn.title = 'Đổi kênh chat Phòng / Đội';
  scopeBtn.onclick = () => {
    scope = scope === 'room' ? 'team' : 'room';
    scopeBtn.textContent = SCOPE_LABELS[scope];
    renderMessages();
  };

  const input = element('input', null, 'm8-selection-chat-input');
  input.type = 'text';
  input.maxLength = 120;
  input.placeholder = 'Nhấn Enter để chat chiến thuật với đội…';
  input.addEventListener('keydown', e => e.stopPropagation());
  input.addEventListener('keyup', e => e.stopPropagation());

  const sendBtn = element('button', '↵', 'm8-selection-chat-send');
  sendBtn.type = 'submit';
  sendBtn.title = 'Gửi tin nhắn';

  function renderMessages() {
    if (!log.isConnected) return;
    const msgs = scope === 'team'
      ? liveChat.messagesFor('team').slice(-12)
      : [...liveChat.messagesFor('room'), ...liveChat.messagesFor('team'), ...liveChat.messagesFor('world')]
        .filter((m, idx, arr) => arr.findIndex(x => x.id === m.id) === idx)
        .sort((a, b) => (a.id || 0) - (b.id || 0))
        .slice(-12);
    if (!msgs.length) {
      log.innerHTML = '<div style="color:#8cc8eb;font-style:italic">Hãy trao đổi đội hình (Tanker / Support / DPS) với đồng đội tại đây…</div>';
      return;
    }
    const nodes = msgs.map(m => {
      const line = element('div');
      const tag = m.scope === 'team' ? '[Đội]' : m.scope === 'room' ? '[Phòng]' : '[Tổng]';
      const tagColor = m.scope === 'team' ? '#7dffb2' : m.scope === 'room' ? '#ffe568' : '#70dbff';
      const prefix = element('span', `${tag} `);
      prefix.style.color = tagColor;
      prefix.style.fontWeight = '700';
      const sender = element('span', `${m.sender || 'Người chơi'}: `);
      sender.style.color = '#ffffff';
      sender.style.fontWeight = '700';
      const body = element('span', m.text || '');
      line.append(prefix, sender, body);
      return line;
    });
    log.replaceChildren(...nodes);
    log.scrollTop = log.scrollHeight;
  }

  row.onsubmit = async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    await liveChat.send(scope, text);
    renderMessages();
  };

  row.append(scopeBtn, input, sendBtn);
  root.append(log, row);
  const unsub = liveChat.subscribe(() => {
    if (!root.isConnected) {
      unsub();
      return;
    }
    renderMessages();
  });
  queueMicrotask(renderMessages);
  return { root, destroy: unsub };
}

function ensureDraftChatContext(ui) {
  if (liveChat.getContext?._draftWrapped) return;
  const baseGetCtx = liveChat.getContext;
  const wrapped = () => {
    const ctx = baseGetCtx ? baseGetCtx() : {};
    const flowRoomId = ui.state?.multiplayer?.room?.room_id || ui.state?.flow?.roomId || ui.state?.flow?.selection?.sceneId;
    const selfCamp = (ui.state?.flow?.roster || []).find(c => c.accountId === ui.state?.accountId)?.camp;
    return {
      ...ctx,
      roomId: ctx?.roomId || flowRoomId || 0,
      camp: ctx?.camp || selfCamp || 1,
    };
  };
  wrapped._draftWrapped = true;
  liveChat.bindContext(wrapped);
}

function mountDraftDom(ui) {
  ensureDraftChatContext(ui);
  ui.draftState?.chat?.destroy?.();
  ui.selectionClock.style.display = 'none';
  if (ui.selectionEnemyClock) ui.selectionEnemyClock.style.display = 'none';
  for (const el of ui.content.querySelectorAll('.m8-note')) {
    el.style.display = 'none';
  }

  const turnBanner = element('div', null, 'm8-selection-turn-banner');
  turnBanner.dataset.testid = 'm8-draft-turn-banner';
  const turnText = element('span', 'Chọn tank xuất chiến', 'm8-selection-turn-text');
  const turnClock = element('strong', '28', 'm8-selection-turn-clock');
  turnClock.dataset.testid = 'm8-draft-turn-clock';
  turnBanner.append(turnText, turnClock);

  const splash = element('div', null, 'm8-selection-splash');
  splash.append(element('span', 'Chọn tank xuất chiến'));

  const reminder = element('div', null, 'm8-selection-reminder');
  const waitPill = element('div', null, 'm8-selection-wait-pill');
  const chat = createSelectionChat();

  ui.content.append(turnBanner, splash, reminder, waitPill, chat.root);
  ui.draftState = {
    turnBanner,
    turnText,
    turnClock,
    splash,
    reminder,
    waitPill,
    chat,
    waveKey: '',
    waveDeadlineAt: null,
  };
}

function decoratePlayerCards(ui, s, draft, selfId, selfCamp, lockedSet) {
  const roster = s.flow?.roster || [];
  const activeSet = new Set(draft?.active_accounts || []);
  const byName = new Map(roster.map(c => [c.name, c]));

  const applySide = (container, isEnemySide) => {
    if (!container) return;
    for (const card of container.children) {
      if (!card.classList.contains('m8-selection-player')) continue;
      card.classList.remove('is-active-pick', 'is-hidden-enemy');
      card.querySelector('.m8-selection-mystery')?.remove();
      card.querySelector('.m8-selection-status-badge')?.remove();

      const strongEl = card.querySelector('strong');
      const smallEl = card.querySelector('small');
      const bottomEl = card.querySelector('span:last-child');
      const name = strongEl?.textContent?.trim();
      const seat = byName.get(name);
      if (!seat) continue;

      if (smallEl && card.dataset.origSmall == null) card.dataset.origSmall = smallEl.textContent || '';
      if (bottomEl && card.dataset.origBottom == null && bottomEl !== strongEl && bottomEl !== smallEl) {
        card.dataset.origBottom = bottomEl.textContent || '';
      }

      const locked = lockedSet.has(seat.accountId);
      const picking = Boolean(draft?.enabled && activeSet.has(seat.accountId));
      const enemyCard = isEnemySide || seat.camp !== selfCamp;

      if (enemyCard && draft?.enabled && !locked) {
        card.classList.add('is-hidden-enemy');
        const mystery = element('span', '???', 'm8-selection-mystery');
        card.append(mystery);
        if (smallEl) smallEl.textContent = picking ? 'Đang chọn…' : 'Chờ lượt';
        const badge = element('div', picking ? 'Đang chọn…' : 'Chờ lượt',
          `m8-selection-status-badge ${picking ? 'is-picking' : 'is-queued'}`);
        card.append(badge);
      } else {
        if (smallEl && card.dataset.origSmall != null) smallEl.textContent = card.dataset.origSmall;
        if (picking) {
          card.classList.add('is-active-pick');
          const badge = element('div', seat.accountId === selfId ? 'Lượt của bạn!' : 'Đang chọn…',
            'm8-selection-status-badge is-picking');
          card.append(badge);
        } else if (draft?.enabled && !locked) {
          const badge = element('div', 'Chờ lượt…', 'm8-selection-status-badge is-queued');
          card.append(badge);
        }
      }
    }
  };

  applySide(ui.selectionLeft, false);
  applySide(ui.selectionRight, true);
}

function syncDraftTimer(ui) {
  const ds = ui.draftState;
  const s = ui.state;
  if (!ds || !ds.turnClock?.isConnected) return;
  const draft = s?.multiplayer?.room?.draft;
  let sec = 0;
  if (draft?.enabled && ds.waveDeadlineAt != null) {
    sec = Math.max(0, Math.ceil((ds.waveDeadlineAt - Date.now()) / 1000));
  } else if (s?.flow?.selection?.deadlineAt != null) {
    sec = Math.max(0, Math.ceil((s.flow.selection.deadlineAt - Date.now()) / 1000));
  } else {
    sec = Number(ui.selectionClock?.textContent || 0) || 0;
  }
  ds.turnClock.textContent = String(sec);
}

function syncDraftDom(ui) {
  const ds = ui.draftState;
  const s = ui.state;
  if (!ds || !s?.flow?.selection || !ds.turnBanner?.isConnected) return;

  const roster = s.flow.roster || [];
  const selfId = s.accountId;
  const selfCamp = roster.find(c => c.accountId === selfId)?.camp || 1;
  const lockedSet = new Set([
    ...(s.flow.lockedAccountIds || []),
    ...(s.flow.selection?.lockedAccountIds || []),
  ]);
  const locked = lockedSet.has(selfId);
  const draft = s.multiplayer?.room?.draft || null;
  const isMyTurn = isMyTurnState(draft, selfId);

  if (draft?.enabled) {
    const waveKey = `${draft.wave_index}:${draft.picked_in_wave}:${draft.remaining_ms}`;
    if (waveKey !== ds.waveKey) {
      ds.waveKey = waveKey;
      ds.waveDeadlineAt = Date.now() + Number(draft.remaining_ms || 0);
    }
    const allyTurn = draft.active_camp === selfCamp;
    const teamWord = allyTurn ? 'ta' : 'địch';
    ds.turnText.textContent = `Bên ${teamWord} chọn ${draft.total_in_wave} tank ( ${draft.picked_in_wave}/${draft.total_in_wave} )`;
    ds.turnText.className = `m8-selection-turn-text ${allyTurn ? 'is-ally-turn' : 'is-enemy-turn'}`;

    ui.selectionLeft?.classList.toggle('is-draft-turn-ally', allyTurn);
    ui.selectionLeft?.classList.remove('is-draft-turn-enemy');
    ui.selectionRight?.classList.toggle('is-draft-turn-enemy', !allyTurn);
    ui.selectionRight?.classList.remove('is-draft-turn-ally');

    if (ui.selectionAllyArrow) {
      ui.selectionAllyArrow.className = `m8-art ${allyTurn ? 'm8-selection-arrow-pulse' : 'm8-selection-arrow-idle'}`;
    }
    if (ui.selectionEnemyArrow) {
      ui.selectionEnemyArrow.className = `m8-art ${!allyTurn ? 'm8-selection-arrow-pulse' : 'm8-selection-arrow-idle'}`;
    }
  } else {
    ds.waveKey = '';
    ds.waveDeadlineAt = null;
    ds.turnText.textContent = 'Chọn tank xuất chiến';
    ds.turnText.className = 'm8-selection-turn-text is-ally-turn';
    ui.selectionLeft?.classList.remove('is-draft-turn-ally', 'is-draft-turn-enemy');
    ui.selectionRight?.classList.remove('is-draft-turn-ally', 'is-draft-turn-enemy');
    if (ui.selectionAllyArrow) ui.selectionAllyArrow.className = 'm8-art m8-selection-arrow-pulse';
    if (ui.selectionEnemyArrow) ui.selectionEnemyArrow.className = 'm8-art m8-selection-arrow-idle';
  }

  decoratePlayerCards(ui, s, draft, selfId, selfCamp, lockedSet);

  const allies = roster.filter(c => c.camp === selfCamp);
  const missing = computeMissingRolesText(ui, allies);
  if (missing.length) {
    ds.reminder.className = 'm8-selection-reminder';
    ds.reminder.replaceChildren(
      element('b', 'Nhắc nhở: '),
      document.createTextNode(`Thiếu trận hình ${missing.join(', ')}`)
    );
  } else {
    ds.reminder.className = 'm8-selection-reminder is-balanced';
    ds.reminder.textContent = 'Đội hình cân bằng: Đủ Sát thương, Chống chịu & Phụ trợ ✔';
  }

  if (ui.confirm) {
    const blockedByTurn = Boolean(draft?.enabled && !isMyTurn);
    ui.confirm.disabled = Boolean(locked || blockedByTurn || s.flow.localLoad);
    if (ui.confirmLabel) {
      ui.confirmLabel.style.opacity = blockedByTurn && !locked ? '0.6' : '1';
    }
    ds.waitPill.textContent = locked
      ? 'Đã chốt xuất chiến ✔'
      : blockedByTurn
        ? (draft.active_camp === selfCamp ? 'Chờ đồng đội chọn…' : 'Chờ đối thủ chọn…')
        : (draft?.enabled ? 'Tới lượt bạn · Chọn & Xuất chiến!' : '');
  }

  syncDraftTiles(ui);
  syncDraftTimer(ui);
}

function syncDraftTiles(ui) {
  const s = ui.state;
  const grid = ui.selectionGrid;
  if (!grid?.isConnected || !s?.flow?.selection) return;
  const draft = s.multiplayer?.room?.draft;
  const locked = (s.flow.lockedAccountIds || []).includes(s.accountId)
    || (s.flow.selection?.lockedAccountIds || []).includes(s.accountId);
  const myTurn = isMyTurnState(draft, s.accountId);
  const cannotPick = Boolean(locked || (draft?.enabled && !myTurn));
  for (const tile of grid.querySelectorAll('.m8-select-tank')) {
    tile.disabled = cannotPick;
    tile.title = draft?.enabled && !myTurn && !locked
      ? 'Chưa tới lượt chọn tank của bạn.'
      : '';
  }
}

export function enhanceSelectionUI(ui) {
  if (!ui || ui._draftSelectionEnhanced) return;
  ui._draftSelectionEnhanced = true;
  ensureDraftChatContext(ui);
  const origBuild = ui.buildSelection.bind(ui);
  const origUpdate = ui.updateSelection.bind(ui);
  const origTiles = ui.renderSelectionTiles.bind(ui);
  const origCountdown = ui.updateCountdown.bind(ui);

  ui.buildSelection = () => {
    origBuild();
    mountDraftDom(ui);
  };
  ui.updateSelection = () => {
    origUpdate();
    syncDraftDom(ui);
  };
  ui.renderSelectionTiles = () => {
    origTiles();
    syncDraftTiles(ui);
  };
  ui.updateCountdown = () => {
    origCountdown();
    syncDraftTimer(ui);
  };
}
