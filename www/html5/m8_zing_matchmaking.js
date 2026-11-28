import {element, setText} from './m8_ui_helpers.js';
import {selectedPrimaryTank} from './m8_meta_state.js';
import {rankQueueSeconds} from './m81337_rooms_ui.js';

const MATCH_REZ = Object.freeze({
  waitBg: '/rez/zh_CN/gui_summer/controls/gameroom/ead5c04b7fdaa8467014fcc1674c5f57.png',
  matchingBtn: '/rez/zh_CN/gui_summer/controls/gameroom/c7473f2717eb41932dcee9eed47ddb8f.png',
  stopBtn: '/rez/zh_CN/gui_summer/controls/gameroom/dd79466f0198fd6d9d91887928c1729e.png',
  wordMatching: '/rez/zh_CN/gui_summer/controls/gameroom/902bd27519551c6258924a991e164b7d.png',
  wordTip: '/rez/zh_CN/gui_summer/controls/gameroom/08f78f4a36d0ec8e61c623ca4f3ebf1e.png',
  wordCancel: '/rez/zh_CN/gui_summer/controls/gameroom/9b54f7bc5d7139fb33985ab087905968.png',
});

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
    // Audio is strictly optional.
  }
}

function rezArt(src, className = '') {
  const img = element('img', null, `m8-art ${className}`.trim());
  img.alt = '';
  img.draggable = false;
  img.src = src;
  img.addEventListener('error', () => { img.hidden = true; }, {once: true});
  return img;
}

function formatMMSS(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function createZingMatchmakingOverlay(ui) {
  const root = element('aside', null, 'm8-zing-match-shade');
  root.hidden = true;
  root.dataset.testid = 'zing-matchmaking-overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Đang ghép trận');

  const card = element('div', null, 'm8-zing-match-card');
  const bg = rezArt(MATCH_REZ.waitBg, 'm8-zing-match-bg');

  const radarWrap = element('div', null, 'm8-zing-match-radar');
  const ring1 = element('span', null, 'm8-zing-radar-ring ring-1');
  const ring2 = element('span', null, 'm8-zing-radar-ring ring-2');
  const sweep = element('span', null, 'm8-zing-radar-sweep');
  const avatarHost = element('div', null, 'm8-zing-match-avatar');
  const tankBadge = element('span', null, 'm8-zing-match-tank-name');
  radarWrap.append(ring1, ring2, sweep, avatarHost, tankBadge);

  const info = element('div', null, 'm8-zing-match-info');
  const headerBadge = element('div', null, 'm8-zing-match-mode');
  const wordRow = element('div', null, 'm8-zing-match-words');
  wordRow.append(rezArt(MATCH_REZ.wordMatching, 'm8-zing-word-main'), element('span', 'Đang tìm đối thủ xứng tầm…', 'm8-zing-word-text'));
  const wordSub = wordRow.lastChild;

  const timerWrap = element('div', null, 'm8-zing-match-timer-box');
  const timerLabel = element('span', 'THỜI GIAN ĐỢI', 'm8-zing-timer-caption');
  const timerDigits = element('strong', '00:00', 'm8-zing-timer-digits');
  const estLabel = element('span', 'Dự kiến: ~00:03', 'm8-zing-timer-est');
  timerWrap.append(timerLabel, timerDigits, estLabel);

  const tipLine = element('p', 'Hệ thống đang tự động cân bằng đội hình 5v5…', 'm8-zing-match-tip');
  info.append(headerBadge, wordRow, timerWrap, tipLine);

  const cancelWrap = element('div', null, 'm8-zing-match-cancel-wrap');
  const cancelBtn = element('button', null, 'm8-image-button m8-zing-match-cancel');
  cancelBtn.type = 'button';
  cancelBtn.dataset.testid = 'zing-matchmaking-cancel';
  cancelBtn.title = 'Hủy ghép trận (Esc)';
  cancelBtn.setAttribute('aria-label', 'Hủy ghép trận');
  cancelBtn.append(rezArt(MATCH_REZ.stopBtn, 'm8-zing-stop-img'));
  const cancelCaption = element('span', null, 'm8-zing-cancel-caption');
  cancelCaption.append(rezArt(MATCH_REZ.wordCancel, 'm8-zing-cancel-word'), element('span', 'Hủy ghép'));

  const readyBtn = element('button', 'XUẤT CHIẾN', 'm8-zing-ready-btn');
  readyBtn.type = 'button';
  readyBtn.dataset.testid = 'zing-matchmaking-ready';
  readyBtn.title = 'Ấn Sẵn Sàng để xuất chiến ngay!';
  readyBtn.style.display = 'none';

  cancelWrap.append(cancelBtn, cancelCaption, readyBtn);

  card.append(bg, radarWrap, info, cancelWrap);

  // 10-Player Ready Accept (Lien Quan / ZingMe Style)
  const readyCard = element('div', null, 'm8-zing-ready-card');
  readyCard.style.display = 'none';

  const readyHeader = element('div', null, 'm8-zing-ready-header');
  const readyTitle = element('h3', 'ĐÃ TÌM THẤY TRẬN ĐẤU', 'm8-zing-ready-title');
  const readyMode = element('span', '5V5 ĐẤU HẠNG', 'm8-zing-ready-mode');
  const readyTimerBox = element('div', null, 'm8-zing-ready-timer-box');
  const readyTimerText = element('strong', '15', 'm8-zing-ready-timer-num');
  readyTimerBox.append(element('span', 'GIÂY', 'm8-zing-ready-timer-label'), readyTimerText);
  readyHeader.append(readyMode, readyTitle, readyTimerBox);

  const readySlotsWrap = element('div', null, 'm8-zing-ready-slots-wrap');
  const teamBlue = element('div', null, 'm8-zing-ready-team blue');
  const vsBadge = element('div', 'VS', 'm8-zing-ready-vs');
  const teamRed = element('div', null, 'm8-zing-ready-team red');

  const slots = [];
  for (let i = 0; i < 10; i++) {
    const slot = element('div', null, `m8-zing-ready-slot ${i === 0 ? 'is-self' : ''}`);
    const slotIcon = element('span', i === 0 ? 'Bạn' : `P${i + 1}`, 'm8-zing-ready-slot-text');
    const checkBadge = element('span', '✔', 'm8-zing-ready-check');
    checkBadge.style.display = 'none';
    slot.append(slotIcon, checkBadge);
    slots.push({ slot, checkBadge, slotIcon, ready: false });
    if (i < 5) teamBlue.append(slot);
    else teamRed.append(slot);
  }
  readySlotsWrap.append(teamBlue, vsBadge, teamRed);

  const readyStatus = element('div', null, 'm8-zing-ready-status');
  const readyCounter = element('span', 'Chờ người chơi sẵn sàng: 0/10', 'm8-zing-ready-counter');
  readyStatus.append(readyCounter);

  const readyActionBtn = element('button', 'SẴN SÀNG', 'm8-zing-ready-confirm-btn');
  readyActionBtn.type = 'button';
  readyActionBtn.dataset.testid = 'zing-ready-confirm-btn';

  readyCard.append(readyHeader, readySlotsWrap, readyStatus, readyActionBtn);
  root.append(card, readyCard);

  let localSession = null;
  let rankedStartedAt = 0;
  let lastBeepSec = -1;
  let renderedTankKey = '';
  let timerId = null;
  let matchFound = null; // { mode, expiresAt, userReady, readyCount, botTimers, onComplete, onCancel }

  function resetMatchFound() {
    if (matchFound?.botTimers) {
      for (const t of matchFound.botTimers) clearTimeout(t);
    }
    matchFound = null;
    readyCard.style.display = 'none';
    card.style.display = 'flex';
  }

  function startMatchFound({ mode = 'ranked', onComplete, onCancel }) {
    if (matchFound) return;
    card.style.display = 'none';
    readyCard.style.display = 'flex';
    readyMode.textContent = mode === 'ranked' ? '5V5 ĐẤU HẠNG' : '5V5 ĐẤU SO TÀI';
    readyTitle.textContent = 'ĐÃ TÌM THẤY TRẬN ĐẤU';
    readyCounter.textContent = 'Chờ người chơi sẵn sàng: 0/10';
    readyActionBtn.className = 'm8-zing-ready-confirm-btn';
    readyActionBtn.textContent = 'SẴN SÀNG';
    readyActionBtn.disabled = false;
    for (let i = 0; i < 10; i++) {
      slots[i].ready = false;
      slots[i].slot.classList.remove('ready');
      slots[i].checkBadge.style.display = 'none';
      slots[i].slotIcon.style.display = 'inline';
    }
    matchFound = {
      mode,
      expiresAt: Date.now() + 15000,
      userReady: false,
      readyCount: 0,
      botTimers: [],
      onComplete,
      onCancel,
    };
    if (!ui.menuAudio?.muted) {
      playMatchTick(880, 0.15, 0.1);
      setTimeout(() => playMatchTick(1100, 0.18, 0.14), 100);
    }
  }

  readyActionBtn.addEventListener('click', event => {
    event.stopPropagation();
    if (!matchFound || matchFound.userReady) return;
    matchFound.userReady = true;
    readyActionBtn.disabled = true;
    readyActionBtn.classList.add('is-confirmed');
    readyActionBtn.textContent = '✔ BẠN ĐÃ SẴN SÀNG';
    slots[0].ready = true;
    slots[0].slot.classList.add('ready');
    slots[0].checkBadge.style.display = 'block';
    slots[0].slotIcon.style.display = 'none';
    matchFound.readyCount = 1;
    readyCounter.textContent = 'Đã sẵn sàng: 1/10';
    if (!ui.menuAudio?.muted) playMatchTick(980, 0.15, 0.08);

    const botDelays = [150, 300, 460, 640, 820, 1010, 1200, 1390, 1580];
    for (let b = 0; b < 9; b++) {
      const slotIdx = b + 1;
      const t = setTimeout(() => {
        if (!matchFound || !matchFound.userReady) return;
        slots[slotIdx].ready = true;
        slots[slotIdx].slot.classList.add('ready');
        slots[slotIdx].checkBadge.style.display = 'block';
        slots[slotIdx].slotIcon.style.display = 'none';
        matchFound.readyCount++;
        readyCounter.textContent = `Đã sẵn sàng: ${matchFound.readyCount}/10`;
        if (!ui.menuAudio?.muted) playMatchTick(720 + matchFound.readyCount * 36, 0.07, 0.03);
        if (matchFound.readyCount === 10) {
          readyCounter.textContent = '✔ TẤT CẢ 10/10 ĐÃ SẴN SÀNG! ĐANG VÀO CHỌN TANK...';
          if (!ui.menuAudio?.muted) playMatchTick(1160, 0.2, 0.22);
          setTimeout(() => {
            const cb = matchFound?.onComplete;
            resetMatchFound();
            if (cb) cb();
          }, 600);
        }
      }, botDelays[b]);
      matchFound.botTimers.push(t);
    }
  });

  function ensureAvatar() {
    if (!ui.loaded || !ui.state?.meta) return;
    const tank = selectedPrimaryTank(ui.state.meta);
    const key = JSON.stringify(tank);
    if (key === renderedTankKey) return;
    renderedTankKey = key;
    avatarHost.replaceChildren(ui.assets.portraitForTank(tank, {size: 146, animate: true}));
    setText(tankBadge, ui.assets.tankName(tank?.tankId) || 'Tank chủ chiến');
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

  cancelBtn.addEventListener('click', event => {
    event.stopPropagation();
    cancelActive();
  });

  readyBtn.addEventListener('click', event => {
    event.stopPropagation();
    if (localSession && !localSession.cancelled && !localSession.committing) {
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
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !root.hidden) {
        event.stopPropagation();
        cancelActive();
      }
    });
  }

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

    const visible = Boolean(localSession || rankedActive || matchFound);
    root.hidden = !visible;
    if (!visible) {
      stopTicker();
      resetMatchFound();
      return;
    }

    ensureTicker();
    ensureAvatar();

    const now = Date.now();

    if (matchFound) {
      const secLeft = Math.max(0, Math.ceil((matchFound.expiresAt - now) / 1000));
      readyTimerText.textContent = String(secLeft);
      if (secLeft !== lastBeepSec) {
        lastBeepSec = secLeft;
        if (!ui.menuAudio?.muted && !matchFound.userReady) playMatchTick(secLeft <= 3 ? 980 : 800, 0.08, 0.04);
      }
      if (secLeft <= 0 && !matchFound.userReady) {
        const onCancel = matchFound.onCancel;
        resetMatchFound();
        if (onCancel) onCancel();
      }
      return;
    }

    if (localSession) {
      const elapsedSec = Math.floor((now - localSession.startedAt) / 1000);
      if (elapsedSec !== lastBeepSec) {
        lastBeepSec = elapsedSec;
        if (!ui.menuAudio?.muted) playMatchTick(720);
      }
      setText(headerBadge, localSession.badge);
      setText(wordSub, localSession.subtitle);
      setText(timerDigits, formatMMSS(elapsedSec));
      setText(estLabel, `Dự kiến: 00:0${Math.max(1, localSession.targetSec)}`);
      setText(tipLine, localSession.tip);
      cancelBtn.disabled = Boolean(localSession.committing);
      readyBtn.style.display = 'inline-flex';
      readyBtn.textContent = 'XUẤT CHIẾN';
      cancelBtn.style.display = localSession.committing ? 'none' : 'block';
      cancelCaption.style.display = localSession.committing ? 'none' : 'flex';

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
        if (!ui.menuAudio?.muted) playMatchTick(queue.status === 'reserved' ? 980 : 740);
      }
      const rem = rankQueueSeconds(state, now);
      setText(headerBadge, 'ĐẤU XẾP HẠNG · TÌM ĐỐI THỦ');
      setText(wordSub, queue.status === 'reserved'
        ? 'Đã tìm thấy trận đấu! Nhấn Sẵn Sàng để vào trận…'
        : 'Đang dò tìm người chơi cùng bậc xếp hạng…');
      setText(timerDigits, formatMMSS(elapsedSec));
      setText(estLabel, queue.status === 'reserved' ? 'Đã ghép thành công!' : `Tự động bổ sung đội hình sau: 00:0${Math.min(9, rem)}`);
      setText(tipLine, 'Mẹo: Có thể bấm nút Đỏ bên phải hoặc nhấn phím Esc để hủy ghép bất kỳ lúc nào.');
      cancelBtn.disabled = Boolean(state.play?.busy || queue.status === 'reserved');
      readyBtn.style.display = queue.status === 'reserved' ? 'inline-flex' : 'none';
      readyBtn.textContent = 'XUẤT CHIẾN';
      cancelBtn.style.display = queue.status === 'reserved' ? 'none' : 'block';
      cancelCaption.style.display = queue.status === 'reserved' ? 'none' : 'flex';

      if (queue.status === 'reserved' && !matchFound) {
        startMatchFound({
          mode: 'ranked',
          onComplete: () => {
            if (ui.state?.phase === 'ready' && ui.state?.play?.phase === 'room') {
              ui.client.setReady(true);
            }
          },
          onCancel: () => {
            cancelActive();
          },
        });
      }
    }
  }

  /**
   * Show authentic ZingMe matchmaking timer for `durationMs` (default 1900ms)
   * before running `action()`. Skips wait in non-browser/test environments.
   */
  async function runWithCountdown({
    durationMs = 1900,
    badge = 'ĐẤU TRƯỜNG PK · GHÉP ĐỘI',
    subtitle = 'Đang chuẩn bị phòng đấu & đồng bộ đội hình…',
    tip = 'Mẹo: Chuẩn bị chọn Tank chủ lực và bảng Tinh thể phù hợp trước khi xuất trận!',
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
      if (localSession) {
        clearTimeout(localSession.doneTimer);
        localSession = null;
      }
      root.remove();
    },
  };
}
