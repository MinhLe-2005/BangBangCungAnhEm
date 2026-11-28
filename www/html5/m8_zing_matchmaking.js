/* Authentic BangBang Flash Matchmaking (Image 3) & Battle Confirmation (Image 10) */
import {element, setText} from './m8_ui_helpers.js';

let sharedMatchAudioCtx = null;
function playMatchTick(freq = 740, duration = 0.045, gainVal = 0.035) {
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    sharedMatchAudioCtx ||= new AudioCtx();
    if (sharedMatchAudioCtx.state === 'suspended') return;
    const now = sharedMatchAudioCtx.currentTime;
    const osc = sharedMatchAudioCtx.createOscillator();
    const gain = sharedMatchAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(sharedMatchAudioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch {
    // Audio optional.
  }
}

function formatMMSS(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

const DEFAULT_AVATARS = [
  '/rez/zh_CN/icon/role/3001.png',
  '/rez/zh_CN/icon/role/3002.png',
  '/rez/zh_CN/icon/role/3003.png',
  '/rez/zh_CN/icon/role/3004.png',
  '/rez/zh_CN/icon/role/3005.png',
  '/rez/zh_CN/icon/role/3006.png',
  '/rez/zh_CN/icon/role/3007.png',
  '/rez/zh_CN/icon/role/3008.png',
  '/rez/zh_CN/icon/role/3009.png',
  '/rez/zh_CN/icon/role/3010.png',
];

function resolveAvatarUrl(ui, avatarId, fallbackIndex) {
  const url = avatarId && ui.assets?.chrome?.avatars?.[String(avatarId)];
  return url || DEFAULT_AVATARS[fallbackIndex % DEFAULT_AVATARS.length];
}

export function createZingMatchmakingOverlay(ui) {
  const root = element('aside', null, 'm8-zing-match-shade');
  root.hidden = true;
  root.dataset.testid = 'zing-matchmaking-overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Đang phối hợp');

  // Image 3: Searching Card (ĐANG PHỐI HỢP, HÃY ĐỢI ...)
  const searchCard = element('div', null, 'm8-bangbang-search-card');
  const searchTitle = element('h3', 'ĐANG PHỐI HỢP, HÃY ĐỢI ...', 'm8-bangbang-search-title');
  const searchTimer = element('strong', '00:01', 'm8-bangbang-search-timer');
  const searchCancelBtn = element('button', 'HỦY PHỐI HỢP', 'm8-bangbang-search-cancel-btn');
  searchCancelBtn.type = 'button';
  searchCancelBtn.dataset.testid = 'zing-matchmaking-cancel';
  const searchEst = element('span', 'Dự kiến: 05:00', 'm8-bangbang-search-est');
  searchCard.append(searchTitle, searchTimer, searchCancelBtn, searchEst);

  // Image 10: Battle Confirm Dialog (TÌM THÀNH CÔNG)
  const confirmDialog = element('div', null, 'm8-battle-confirm-dialog');
  confirmDialog.style.display = 'none';
  confirmDialog.dataset.testid = 'zing-matchmaking-confirm-dialog';

  const confirmTitle = element('h3', 'TÌM THÀNH CÔNG', 'm8-battle-confirm-title');
  const confirmSubRow = element('div', null, 'm8-battle-confirm-subrow');
  const confirmCountLabel = element('span', '0/10 đã sắp xếp', 'm8-battle-confirm-count');
  const confirmCountdownLabel = element('span', 'Đếm ngược 29 giây', 'm8-battle-confirm-time');
  confirmSubRow.append(confirmCountLabel, confirmCountdownLabel);

  const confirmGrid = element('div', null, 'm8-battle-confirm-grid');
  const slots = [];
  for (let i = 0; i < 10; i++) {
    const slot = element('div', null, `m8-battle-confirm-slot ${i === 0 ? 'is-self' : ''}`);
    const img = element('img', null, 'm8-battle-confirm-avatar');
    img.alt = `Người chơi ${i + 1}`;
    img.src = DEFAULT_AVATARS[i % DEFAULT_AVATARS.length];
    const check = element('span', '✔', 'm8-battle-confirm-check');
    slot.append(img, check);
    slots.push({slot, img, check, ready: false, seatAccountId: 0});
    confirmGrid.append(slot);
  }

  const enterBtn = element('button', null, 'm8-battle-confirm-enter-btn');
  enterBtn.type = 'button';
  enterBtn.dataset.testid = 'zing-matchmaking-enter';
  enterBtn.title = 'Vào game ngay!';
  enterBtn.setAttribute('aria-label', 'Vào game');

  confirmDialog.append(confirmTitle, confirmSubRow, confirmGrid, enterBtn);
  root.append(searchCard, confirmDialog);

  let localSession = null;
  let rankedStartedAt = 0;
  let lastBeepSec = -1;
  let timerId = null;
  let matchFound = null;

  function resetMatchFound() {
    if (matchFound?.botTimers) {
      for (const t of matchFound.botTimers) clearTimeout(t);
    }
    matchFound = null;
    confirmDialog.style.display = 'none';
    searchCard.style.display = 'flex';
  }

  function cancelActive() {
    if (matchFound) {
      const onCancel = matchFound.onCancel;
      resetMatchFound();
      if (onCancel) onCancel();
      sync();
      return;
    }
    if (localSession) {
      const s = localSession;
      localSession = null;
      clearTimeout(s.doneTimer);
      s.cancelled = true;
      s.resolve(false);
      sync();
      return;
    }
    if (ui.state?.multiplayer?.queue?.active && !ui.state?.play?.busy) {
      ui.run(() => ui.client.cancelRanked());
    }
  }

  searchCancelBtn.addEventListener('click', event => {
    event.stopPropagation();
    cancelActive();
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !root.hidden) {
        event.stopPropagation();
        cancelActive();
      }
    });
  }

  function startMatchFound({mode = 'ranked', room = null, onComplete, onCancel}) {
    if (matchFound) return;
    searchCard.style.display = 'none';
    confirmDialog.style.display = 'flex';

    confirmCountLabel.textContent = '0/10 đã sắp xếp';
    confirmCountdownLabel.textContent = 'Đếm ngược 29 giây';
    enterBtn.disabled = false;

    const myAccount = ui.state?.accountId;
    const myAvatarId = ui.state?.meta?.character?.avatarId || 2801001;
    const orderedSeats = [];
    if (room?.seats) {
      const selfSeat = room.seats.find(s => s && s.account_id === myAccount);
      const otherHumans = room.seats.filter(s => s && s.kind === 'human' && s.account_id !== myAccount);
      const botSeats = room.seats.filter(s => s && s.kind === 'bot');
      if (selfSeat) orderedSeats.push(selfSeat);
      orderedSeats.push(...otherHumans, ...botSeats);
    }

    const humanCount = room?.seats ? room.seats.filter(s => s && s.kind === 'human').length : 1;

    for (let i = 0; i < 10; i++) {
      const seat = orderedSeats[i];
      slots[i].seatAccountId = seat?.account_id || 0;
      if (i === 0) {
        slots[i].img.src = resolveAvatarUrl(ui, seat?.avatar_id || myAvatarId, 0);
      } else {
        slots[i].img.src = resolveAvatarUrl(ui, seat?.avatar_id, i);
      }
      slots[i].ready = false;
      slots[i].slot.classList.remove('ready');
      slots[i].check.style.display = 'none';
    }

    matchFound = {
      mode,
      humanCount,
      expiresAt: Date.now() + 29000,
      userReady: false,
      readyCount: 0,
      botsReady: 0,
      botTimers: [],
      onComplete,
      onCancel,
    };

    if (!ui.menuAudio?.muted) {
      playMatchTick(880, 0.15, 0.1);
      setTimeout(() => playMatchTick(1100, 0.18, 0.14), 100);
    }
  }

  enterBtn.addEventListener('click', event => {
    event.stopPropagation();
    if (!matchFound || matchFound.userReady) return;
    matchFound.userReady = true;
    enterBtn.disabled = true;

    slots[0].ready = true;
    slots[0].slot.classList.add('ready');
    slots[0].check.style.display = 'block';
    matchFound.readyCount = 1;
    confirmCountLabel.textContent = '1/10 đã sắp xếp';
    if (!ui.menuAudio?.muted) playMatchTick(980, 0.15, 0.08);

    // If multi-human ranked match, send ready to server right away so peers see it
    if (matchFound.mode === 'ranked' && matchFound.humanCount > 1) {
      matchFound.onComplete?.();
    }

    const botDelays = [140, 290, 440, 610, 780, 950, 1120, 1300, 1480];
    const startIdx = matchFound.humanCount > 1 ? matchFound.humanCount : 1;
    const totalBots = 10 - startIdx;
    for (let b = 0; b < totalBots; b++) {
      const slotIdx = startIdx + b;
      const t = setTimeout(() => {
        if (!matchFound || !matchFound.userReady) return;
        slots[slotIdx].ready = true;
        slots[slotIdx].slot.classList.add('ready');
        slots[slotIdx].check.style.display = 'block';
        matchFound.botsReady++;
        const checkedTotal = slots.filter(s => s.ready).length;
        matchFound.readyCount = checkedTotal;

        if (checkedTotal >= 10) {
          confirmCountLabel.textContent = '10/10 ĐÃ SẴN SÀNG! VÀO TRẬN...';
          if (!ui.menuAudio?.muted) playMatchTick(1160, 0.2, 0.22);
          if (matchFound.humanCount <= 1) {
            setTimeout(() => {
              const cb = matchFound?.onComplete;
              if (matchFound?.mode !== 'ranked') resetMatchFound();
              cb?.();
            }, 450);
          }
        } else {
          confirmCountLabel.textContent = `${checkedTotal}/10 đã sắp xếp`;
          if (!ui.menuAudio?.muted) playMatchTick(720 + checkedTotal * 36, 0.07, 0.03);
        }
      }, botDelays[b % botDelays.length]);
      matchFound.botTimers.push(t);
    }
  });

  function stopTicker() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function ensureTicker() {
    if (timerId !== null) return;
    timerId = setInterval(() => sync(), 200);
  }

  function sync() {
    const state = ui.state;
    const phase = state?.play?.phase;
    const room = state?.multiplayer?.room;
    const rankedWaiting = Boolean(
      state?.phase === 'ready' && phase === 'room' && room?.ranked && room?.phase === 'waiting',
    );

    if (localSession && (!state || state.phase !== 'ready' || !['lobby', 'room'].includes(phase))) {
      const s = localSession;
      localSession = null;
      clearTimeout(s.doneTimer);
      s.cancelled = true;
      s.resolve(false);
    }

    const queue = state?.multiplayer?.queue;
    const rankedActive = Boolean(state?.phase === 'ready' && phase === 'lobby' && queue?.active);
    if (!rankedActive) rankedStartedAt = 0;
    else if (!rankedStartedAt) {
      rankedStartedAt = Date.now();
      lastBeepSec = -1;
    }

    const visible = Boolean(localSession || rankedActive || rankedWaiting || matchFound);
    root.hidden = !visible;
    if (!visible) {
      stopTicker();
      resetMatchFound();
      return;
    }

    // If transitioned into tank selection or exited ranked waiting while confirm dialog was open
    if (matchFound && matchFound.mode === 'ranked' && !rankedWaiting && !rankedActive) {
      resetMatchFound();
      if (!localSession) {
        root.hidden = true;
        stopTicker();
      }
      return;
    }

    ensureTicker();
    const now = Date.now();

    if (rankedWaiting && !matchFound) {
      startMatchFound({
        mode: 'ranked',
        room,
        onComplete: () => ui.run(() => ui.client.setReady(true)),
        onCancel: () => ui.run(() => ui.client.leaveRoom()),
      });
    }

    if (matchFound) {
      // Sync live human readiness for multi-human ranked games
      if (rankedWaiting && room?.seats && matchFound.humanCount > 1) {
        for (let i = 0; i < 10; i++) {
          const id = slots[i].seatAccountId;
          if (!id) continue;
          const seat = room.seats.find(s => s && s.account_id === id);
          if (seat && seat.kind === 'human' && seat.ready && !slots[i].ready) {
            slots[i].ready = true;
            slots[i].slot.classList.add('ready');
            slots[i].check.style.display = 'block';
          }
        }
        const totalChecked = slots.filter(s => s.ready).length;
        confirmCountLabel.textContent = totalChecked >= 10
          ? '10/10 ĐÃ SẴN SÀNG! VÀO TRẬN...'
          : `${totalChecked}/10 đã sắp xếp`;
      }

      const secLeft = Math.max(0, Math.ceil((matchFound.expiresAt - now) / 1000));
      confirmCountdownLabel.textContent = `Đếm ngược ${secLeft} giây`;
      if (secLeft !== lastBeepSec) {
        lastBeepSec = secLeft;
        if (!ui.menuAudio?.muted && !matchFound.userReady) playMatchTick(secLeft <= 5 ? 980 : 800, 0.08, 0.04);
      }
      if (secLeft <= 0 && !matchFound.userReady) {
        const onCancel = matchFound.onCancel;
        resetMatchFound();
        onCancel?.();
      }
      return;
    }

    if (localSession) {
      const elapsedSec = Math.floor((now - localSession.startedAt) / 1000);
      if (elapsedSec !== lastBeepSec) {
        lastBeepSec = elapsedSec;
        if (!ui.menuAudio?.muted) playMatchTick(720);
      }
      setText(searchTimer, formatMMSS(elapsedSec));
      setText(searchEst, `Dự kiến: 00:0${Math.max(1, localSession.targetSec)}`);

      if (elapsedSec >= localSession.targetSec && !localSession.committing) {
        clearTimeout(localSession.doneTimer);
        startMatchFound({
          mode: 'casual',
          onComplete: () => {
            if (localSession) {
              localSession.committing = true;
              localSession.resolve(true);
            }
          },
          onCancel: () => {
            if (localSession) {
              localSession.cancelled = true;
              localSession.resolve(false);
            }
          },
        });
      }
    } else if (rankedActive) {
      const elapsedSec = Math.floor((now - rankedStartedAt) / 1000);
      if (elapsedSec !== lastBeepSec) {
        lastBeepSec = elapsedSec;
        if (!ui.menuAudio?.muted) playMatchTick(740);
      }
      setText(searchTimer, formatMMSS(elapsedSec));
      setText(searchEst, 'Dự kiến: 05:00');
    }
  }

  async function runWithCountdown({
    durationMs = 1900,
    badge = 'ĐẤU TRƯỜNG PK',
    subtitle = '',
    tip = '',
    action,
  }) {
    if (typeof window === 'undefined' || window.__BB_FAST_LOAD__) {
      return ui.run(action);
    }
    if (localSession || ui.state?.play?.busy || ui.state?.multiplayer?.queue?.active) return;

    const targetSec = Math.max(1, Math.round(durationMs / 1000));
    lastBeepSec = -1;
    const proceed = await new Promise(resolve => {
      const session = {
        startedAt: Date.now(),
        targetSec,
        badge,
        subtitle,
        tip,
        committing: false,
        cancelled: false,
        resolve,
        doneTimer: null,
      };
      session.doneTimer = setTimeout(() => {
        if (localSession !== session || session.cancelled) return;
        startMatchFound({
          mode: 'casual',
          onComplete: () => {
            session.committing = true;
            sync();
            resolve(true);
          },
          onCancel: () => {
            session.cancelled = true;
            sync();
            resolve(false);
          },
        });
      }, durationMs);
      localSession = session;
      sync();
    });

    const finishedSession = localSession;
    localSession = null;
    sync();
    if (!proceed || finishedSession?.cancelled) return;
    return ui.run(action);
  }

  return {
    root,
    update: sync,
    runWithCountdown,
    cancel: cancelActive,
    dispose() {
      stopTicker();
      resetMatchFound();
      if (localSession) {
        clearTimeout(localSession.doneTimer);
        localSession = null;
      }
      root.remove();
    },
  };
}
