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
  root.append(card);

  let localSession = null;
  let rankedStartedAt = 0;
  let lastBeepSec = -1;
  let renderedTankKey = '';
  let timerId = null;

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
      localSession.committing = true;
      localSession.resolve(true);
      sync();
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

    const visible = Boolean(localSession || rankedActive);
    root.hidden = !visible;
    if (!visible) {
      stopTicker();
      return;
    }

    ensureTicker();
    ensureAvatar();

    const now = Date.now();
    if (localSession) {
      const elapsedSec = Math.floor((now - localSession.startedAt) / 1000);
      if (elapsedSec !== lastBeepSec) {
        lastBeepSec = elapsedSec;
        if (!ui.menuAudio?.muted) playMatchTick(elapsedSec >= localSession.targetSec ? 960 : 720);
      }
      setText(headerBadge, localSession.badge);
      setText(wordSub, elapsedSec >= localSession.targetSec ? 'Đã ghép đội hoàn tất! Đang vào chọn Tank…' : localSession.subtitle);
      setText(timerDigits, formatMMSS(elapsedSec));
      setText(estLabel, `Dự kiến: 00:0${Math.max(1, localSession.targetSec)}`);
      setText(tipLine, localSession.tip);
      cancelBtn.disabled = Boolean(localSession.committing);
      readyBtn.style.display = 'inline-flex';
      readyBtn.textContent = 'XUẤT CHIẾN';
      cancelBtn.style.display = localSession.committing ? 'none' : 'block';
      cancelCaption.style.display = localSession.committing ? 'none' : 'flex';
    } else if (rankedActive) {
      const elapsedSec = Math.floor((now - rankedStartedAt) / 1000);
      if (elapsedSec !== lastBeepSec) {
        lastBeepSec = elapsedSec;
        if (!ui.menuAudio?.muted) playMatchTick(queue.status === 'reserved' ? 980 : 740);
      }
      const rem = rankQueueSeconds(state, now);
      setText(headerBadge, 'ĐẤU XẾP HẠNG · TÌM ĐỐI THỦ');
      setText(wordSub, queue.status === 'reserved'
        ? 'Đã tìm thấy trận đấu! Bấm Xuất Chiến hoặc đang vào trận…'
        : 'Đang dò tìm người chơi cùng bậc xếp hạng…');
      setText(timerDigits, formatMMSS(elapsedSec));
      setText(estLabel, queue.status === 'reserved' ? 'Đã ghép thành công!' : `Tự động bổ sung đội hình sau: 00:0${Math.min(9, rem)}`);
      setText(tipLine, 'Mẹo: Có thể bấm nút Đỏ bên phải hoặc nhấn phím Esc để hủy ghép bất kỳ lúc nào.');
      cancelBtn.disabled = Boolean(state.play?.busy || queue.status === 'reserved');
      readyBtn.style.display = queue.status === 'reserved' ? 'inline-flex' : 'none';
      readyBtn.textContent = 'XUẤT CHIẾN';
      cancelBtn.style.display = queue.status === 'reserved' ? 'none' : 'block';
      cancelCaption.style.display = queue.status === 'reserved' ? 'none' : 'flex';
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
        session.committing = true;
        sync();
        resolve(true);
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
