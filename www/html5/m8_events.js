/* Interactive BangBang Events Hub & Online Friends Modal - backed by GATE 60012/60013 */
import {createNativePanel} from './m81_native_panel.js';
import {element, actionButton, textInput, setText, numberText} from './m8_ui_helpers.js';

const REWARDS_LINE = rewards => (rewards || []).map(r => r.label).join(' · ');
const uiState = ui => ui?.state || ui?.snapshot || null;
const uiHost = ui => ui?.content || ui?.host?.closest?.('.m8-stage') || ui?.host || null;
function syncUiAfterAction(ui) {
  if (ui && 'snapshot' in ui && ui.client?.snapshot) {
    ui.snapshot = ui.client.snapshot() || ui.snapshot;
    ui.render?.();
  }
}
const ONLINE_STATUS_VI = {
  lobby: 'Ở sảnh',
  room: 'Trong phòng chờ',
  waiting: 'Trong phòng chờ',
  selecting: 'Đang chọn tank',
  battle: 'Đang chiến đấu',
  rank_queue: 'Đang tìm trận Rank',
  rank_reserved: 'Đã ghép Rank',
  casual_queue: 'Đang tìm trận Thường',
  casual_reserved: 'Đã ghép trận Thường',
};

const ICON_URLS = {
  checkin: '/rez/zh_CN/gui_summer/controls/main/bcb1580c215bfb14931e975210e9fcad.png',
  newbie: '/rez/zh_CN/gui_summer/controls/main/96b26cba29d53c84f359d0c162d747e3.png',
  daily: '/rez/zh_CN/gui_summer/controls/main/959bbb649aca016cbb221bbb1f7aa9d5.png',
  giftcode: '/rez/zh_CN/gui_summer/controls/main/644befe786ce955084a371c2211391ed.png',
  wheel: '/rez/zh_CN/gui_summer/controls/main/9d9928cfdd94db5365794099e8f72ed3.png',
  quests: '/rez/zh_CN/gui_summer/controls/main/d60c99ed729cca3f1970fd2116a71bac.png',
  worldboss: '/rez/zh_CN/gui_summer/controls/main/6392b66b5b3b4889c14e38383f8a82d4.png',
  friends: '/rez/zh_CN/gui_summer/controls/main/c1c0e9addb3733574d97855c61852b78.png',
};

export const LOBBY_EVENT_BUTTONS = Object.freeze([
  {tab: 'newbie', label: 'Quà Newbie', icon: ICON_URLS.newbie, labelImg: '/rez/zh_CN/gui_summer/controls/main/c6f5f7e16c1cde4c0b49db69303e9fab.png', fallback: '🎁'},
  {tab: 'daily', label: 'Quà Mỗi Ngày', icon: ICON_URLS.daily, labelImg: '/rez/zh_CN/gui_summer/controls/main/9b5bc67e3e25c01a7793e72a6abf25d1.png', fallback: '🎉'},
  {tab: 'daily', label: 'Vui Đổi Thưởng', icon: ICON_URLS.giftcode, labelImg: '/rez/zh_CN/gui_summer/controls/main/5ac037a024c75246b837b119efff0241.png', testId: 'm8-lobby-event-code', fallback: '🎫'},
  {tab: '', action: 'worldboss', label: 'Boss Thế Giới', icon: ICON_URLS.worldboss, testId: 'm8-lobby-event-boss', fallback: '👾'},
  {tab: '', action: 'friends', label: 'Bạn Online', icon: ICON_URLS.friends, testId: 'm8-lobby-event-friends', fallback: '👥'},
  {tab: 'checkin', placement: 'left', label: 'Báo Danh', icon: ICON_URLS.checkin, fallback: '📅'},
  {tab: 'wheel', placement: 'left', label: 'Vòng Quay', icon: ICON_URLS.wheel, fallback: '🎡'},
  {tab: 'quests', placement: 'left', label: 'Nhiệm Vụ', icon: ICON_URLS.quests, fallback: '📜'},
]);

function eventIcon(url, fallback) {
  const img = element('img');
  img.alt = '';
  img.src = url;
  img.addEventListener('error', () => {
    const span = element('span', fallback);
    span.style.fontSize = '22px';
    img.replaceWith(span);
  }, {once: true});
  return img;
}

export function openEventsDialog(ui, initialTab = 'checkin') {
  const host = uiHost(ui);
  const initState = uiState(ui);
  if (!host || !initState || initState.phase !== 'ready' || !['lobby', 'room'].includes(initState.play?.phase)) return;
  if (ui.eventsShade) {
    ui.eventsShade.remove();
    ui.eventsShade = null;
  }

  let activeTab = initialTab;
  let busy = false;
  let noticeText = '';
  let noticeErr = false;
  let wheelRotation = 0;
  let spinning = false;
  let fetchedAt = Date.now();
  let lastOnlineRefresh = null;

  const shade = element('div', null, 'm8-events-shade');
  shade.dataset.testid = 'm8-events-modal';
  shade.setAttribute('role', 'dialog');
  shade.setAttribute('aria-modal', 'true');
  shade.setAttribute('aria-label', 'Sự kiện & Phúc lợi');
  ui.eventsShade = shade;

  for (const child of host.children) child.inert = true;

  let timer = null;
  const close = () => {
    if (busy || spinning) return;
    if (timer) clearInterval(timer);
    shade.remove();
    if (ui.eventsShade === shade) ui.eventsShade = null;
    for (const child of host.children) child.inert = false;
  };

  const panel = createNativePanel({
    assets: {...ui.assets.ui.assets, ...ui.assets.panels.assets},
    width: 820,
    height: 540,
    kind: 'box1',
    state: 'CONFIRM',
    close: {asset: 'public.close', x: 774, y: 15, label: 'Đóng'},
    onClose: close,
  });
  panel.root.classList.add('m8-events-panel');

  const title = element('h2', 'SỰ KIỆN & PHÚC LỢI BANG BANG', 'm8-events-title');
  const tabsRow = element('nav', null, 'm8-events-tabs');
  const body = element('div', null, 'm8-events-body');
  const notice = element('div', 'Chọn mục bên trên để nhận thưởng trực tiếp vào tài khoản.', 'm8-events-notice');
  panel.content.append(title, tabsRow, body, notice);
  shade.append(panel.root);
  host.append(shade);

  const setNotice = (text, err = false) => {
    noticeText = text;
    noticeErr = err;
    notice.textContent = text;
    notice.classList.toggle('is-error', err);
  };

  const runAction = async (action, values = {}) => {
    if (busy || spinning) return null;
    busy = true;
    render();
    try {
      const res = await ui.client.eventsCommand(action, values);
      fetchedAt = Date.now();
      syncUiAfterAction(ui);
      if (res?.notice) setNotice(res.notice, false);
      return res;
    } catch (err) {
      setNotice(err?.message || 'Chưa nhận được phản hồi từ server.', true);
      return null;
    } finally {
      busy = false;
      render();
    }
  };

  const renderCheckin = ev => {
    const todayChecked = ev.checked_days.includes(ev.today_day);
    const head = element('div', null, 'm8-checkin-head');
    const left = element('div');
    left.append(
      element('h3', `Quà Đăng Nhập Tháng ${ev.month}/${ev.year} (Đã báo danh ${ev.checked_days.length} ngày)`),
      element('div', `Quà hôm nay: ${REWARDS_LINE(ev.checkin_daily_rewards)} · +1 lượt Vòng Quay`, 'm8-checkin-reward-preview'),
    );
    const btn = actionButton(todayChecked ? 'XONG · ĐÃ BÁO DANH' : 'BÁO DANH NGAY', () => runAction('checkin'), {
      className: `m8-events-claim-btn${todayChecked ? ' is-done' : ''}`,
      disabled: busy || todayChecked,
      testId: 'events-checkin-btn',
    });
    head.append(left, btn);
    body.append(head);

    const grid = element('div', null, 'm8-calendar-grid');
    for (const d of ['CHỦ NHẬT', 'THỨ 2', 'THỨ 3', 'THỨ 4', 'THỨ 5', 'THỨ 6', 'THỨ 7']) {
      grid.append(element('div', d, 'm8-calendar-dow'));
    }
    const firstDow = new Date(ev.year, ev.month - 1, 1).getDay();
    for (let i = 0; i < firstDow; i++) {
      grid.append(element('div', null, 'm8-calendar-cell is-empty'));
    }
    for (let day = 1; day <= ev.days_in_month; day++) {
      const checked = ev.checked_days.includes(day);
      const isToday = day === ev.today_day;
      const cell = element('div', null, `m8-calendar-cell${checked ? ' is-checked' : ''}${isToday ? ' is-today' : ''}`);
      cell.title = `Ngày ${day}: ${REWARDS_LINE(ev.checkin_daily_rewards)}`;
      cell.append(element('span', String(day), 'm8-calendar-daynum'));
      if (checked) {
        const tick = element('img', null, 'm8-calendar-tick');
        tick.alt = 'Đã nhận';
        tick.src = '/rez/zh_CN/gui_summer/controls/signin/875be6c208e73744e0982b7354cd8f2f.png';
        cell.append(tick);
      } else {
        cell.append(element('span', isToday ? '★ Nhận' : '🎁', 'm8-calendar-mark'));
      }
      grid.append(cell);
    }
    body.append(grid);

    const mRow = element('div', null, 'm8-milestones-row');
    for (const m of ev.milestones || []) {
      const card = element('div', null, 'm8-milestone-card');
      card.append(element('strong', m.label), element('span', REWARDS_LINE(m.rewards)));
      const mBtn = actionButton(m.claimed ? 'Đã nhận' : m.ready ? 'Nhận quà' : `Thiếu ${m.target - ev.checked_days.length} ngày`,
        () => runAction('checkin_milestone', {target: m.target}), {
          className: 'm8-events-claim-btn',
          disabled: busy || m.claimed || !m.ready,
        });
      card.append(mBtn);
      mRow.append(card);
    }
    body.append(mRow);
  };

  const renderNewbie = ev => {
    const grid = element('div', null, 'm8-events-card-grid');
    for (const item of ev.newbie_days || []) {
      const card = element('div', null, 'm8-events-card');
      const info = element('div', null, 'm8-events-card-info');
      info.append(
        element('strong', `Quà Tân Thủ · Ngày ${item.day}`),
        element('span', REWARDS_LINE(item.rewards)),
        element('small', item.unlocked ? 'Đã mở khóa' : `Đăng nhập đến ngày thứ ${item.day} để nhận`),
      );
      const btn = actionButton(item.claimed ? 'Đã nhận' : item.unlocked ? 'NHẬN QUÀ' : 'Chưa mở',
        () => runAction('newbie_claim', {day: item.day}), {
          className: 'm8-events-claim-btn',
          disabled: busy || item.claimed || !item.unlocked,
        });
      card.append(info, btn);
      grid.append(card);
    }
    body.append(grid);
  };

  const renderDaily = ev => {
    const liveElapsed = (ev.online_elapsed_sec || 0) + Math.floor((Date.now() - fetchedAt) / 1000);
    const grid = element('div', null, 'm8-events-card-grid');
    for (const t of ev.online_tiers || []) {
      const ready = t.ready || liveElapsed >= t.required_seconds;
      const rem = Math.max(0, t.required_seconds - liveElapsed);
      const mm = String(Math.floor(rem / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      const card = element('div', null, 'm8-events-card');
      const info = element('div', null, 'm8-events-card-info');
      info.append(
        element('strong', t.label),
        element('span', REWARDS_LINE(t.rewards)),
        element('small', t.claimed ? 'Đã nhận hôm nay' : ready ? 'Đủ điều kiện nhận ngay!' : `Còn ${mm}:${ss} để mở khóa`),
      );
      const btn = actionButton(t.claimed ? 'Đã nhận' : ready ? 'NHẬN QUÀ' : `${mm}:${ss}`,
        () => runAction('online_claim', {tier: t.tier}), {
          className: 'm8-events-claim-btn',
          disabled: busy || t.claimed || !ready,
        });
      card.append(info, btn);
      grid.append(card);
    }
    body.append(grid);

    const codeBox = element('div', null, 'm8-giftcode-box');
    codeBox.append(element('h4', 'NHẬP GIFTCODE NHẬN THƯỞNG TRỰC TIẾP'));
    const row = element('div', null, 'm8-giftcode-row');
    const codeInput = textInput('', {placeholder: 'Nhập mã Giftcode (VD: BANGBANGAE)', maxLength: 24});
    const redeemBtn = actionButton('ĐỔI MÃ', async () => {
      const code = codeInput.value.trim().toUpperCase();
      if (!code) { setNotice('Hãy nhập Giftcode trước khi đổi.', true); return; }
      const res = await runAction('redeem_code', {code});
      if (res?.ok) codeInput.value = '';
    }, {className: 'm8-events-claim-btn', disabled: busy});
    codeInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); redeemBtn.click(); }
    });
    row.append(codeInput, redeemBtn);
    codeBox.append(row);

    const hints = element('div', null, 'm8-giftcode-hints');
    hints.append(element('span', 'Mã hiện có (bấm để điền nhanh):'));
    for (const c of ev.available_codes_hint || []) {
      const used = (ev.codes_redeemed || []).includes(c);
      const pill = actionButton(used ? `${c} ✔` : c, () => {
        codeInput.value = c;
        codeInput.focus();
      }, {className: 'm8-giftcode-pill', disabled: used});
      hints.append(pill);
    }
    codeBox.append(hints);
    body.append(codeBox);
  };

  const renderWheel = ev => {
    const wrap = element('div', null, 'm8-wheel-wrap');
    const stage = element('div', null, 'm8-wheel-stage');
    const pointer = element('div', null, 'm8-wheel-pointer');
    const disc = element('div', null, 'm8-wheel-disc');
    disc.style.transform = `rotate(${wheelRotation}deg)`;

    const slices = ev.wheel_slices || [];
    for (const s of slices) {
      const angle = s.index * 45 + 22.5;
      const lbl = element('div', s.label, 'm8-wheel-slice-label');
      lbl.style.transform = `rotate(${angle}deg) translateY(-88px)`;
      disc.append(lbl);
    }

    const spinBtn = actionButton(spinning ? 'Đang quay' : 'QUAY NGAY', async () => {
      if (busy || spinning || ev.spins_left <= 0) return;
      spinning = true;
      setNotice('Đang quay Vòng Quay Bí Ẩn…', false);
      render();
      try {
        const res = await ui.client.eventsCommand('spin');
        fetchedAt = Date.now();
        syncUiAfterAction(ui);
        if (!res?.ok || !res.spin_result) {
          spinning = false;
          render();
          return;
        }
        const winIdx = res.spin_result.index;
        const targetMod = (360 - (winIdx * 45 + 22.5) + 360) % 360;
        const currentMod = ((wheelRotation % 360) + 360) % 360;
        const delta = (targetMod - currentMod + 360) % 360;
        wheelRotation += 1440 + delta;
        const liveDisc = body.querySelector('.m8-wheel-disc');
        if (liveDisc) liveDisc.style.transform = `rotate(${wheelRotation}deg)`;
        setTimeout(() => {
          spinning = false;
          setNotice(res.notice || `Trúng: ${res.spin_result.label}`, false);
          render();
        }, 3250);
      } catch (err) {
        spinning = false;
        setNotice(err?.message || 'Quay thưởng thất bại.', true);
        render();
      }
    }, {className: 'm8-wheel-spin-btn', disabled: busy || spinning || ev.spins_left <= 0});

    stage.append(pointer, disc, spinBtn);

    const info = element('div', null, 'm8-wheel-info');
    info.append(
      element('h3', `Vòng Quay Bí Ẩn · Còn ${ev.spins_left} lượt`),
      element('p', 'Mỗi ngày tặng 3 lượt quay miễn phí. Điểm danh hàng ngày tặng thêm +1 lượt! Quà trúng cộng thẳng vào tài khoản.'),
    );
    const legend = element('div', null, 'm8-wheel-legend');
    for (const s of slices) {
      legend.append(element('div', `Ô ${s.index + 1}: ${s.label}`, 'm8-wheel-legend-item'));
    }
    info.append(legend);
    wrap.append(stage, info);
    body.append(wrap);
  };

  const renderQuests = ev => {
    const grid = element('div', null, 'm8-events-card-grid');
    for (const q of ev.quests || []) {
      const card = element('div', null, 'm8-events-card');
      const info = element('div', null, 'm8-events-card-info');
      info.append(
        element('strong', q.title),
        element('span', REWARDS_LINE(q.rewards)),
        element('small', `Tiến độ: ${q.progress}/${q.target}`),
      );
      const btn = actionButton(q.claimed ? 'Đã nhận' : q.done ? 'NHẬN THƯỞNG' : 'Chưa xong',
        () => runAction('quest_claim', {quest_id: q.id}), {
          className: 'm8-events-claim-btn',
          disabled: busy || q.claimed || !q.done,
        });
      card.append(info, btn);
      grid.append(card);
    }
    body.append(grid);
  };

  const render = () => {
    const ev = uiState(ui)?.events;
    tabsRow.replaceChildren();
    const tabMeta = [
      ['checkin', 'Báo Danh Ngày', ev && (!ev.checked_days.includes(ev.today_day) || ev.milestones?.some(m => m.ready && !m.claimed))],
      ['newbie', 'Quà Tân Thủ', ev && ev.newbie_days?.some(d => d.unlocked && !d.claimed)],
      ['daily', 'Quà & Giftcode', ev && ev.online_tiers?.some(t => t.ready && !t.claimed)],
      ['wheel', 'Vòng Quay', ev && ev.spins_left > 0],
      ['quests', 'Nhiệm Vụ Ngày', ev && ev.quests?.some(q => q.done && !q.claimed)],
    ];
    for (const [id, label, hasDot] of tabMeta) {
      const b = actionButton(label, () => { if (spinning) return; activeTab = id; render(); }, {
        className: `m8-events-tab${activeTab === id ? ' is-active' : ''}`,
      });
      if (hasDot) b.append(element('span', null, 'm8-events-tab-dot'));
      tabsRow.append(b);
    }

    body.replaceChildren();
    if (!ev) {
      body.append(element('p', 'Đang tải dữ liệu sự kiện từ máy chủ…'));
      return;
    }
    if (activeTab === 'checkin') renderCheckin(ev);
    else if (activeTab === 'newbie') renderNewbie(ev);
    else if (activeTab === 'daily') renderDaily(ev);
    else if (activeTab === 'wheel') renderWheel(ev);
    else if (activeTab === 'quests') renderQuests(ev);
  };

  shade.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
  });

  render();
  runAction('status');

  timer = setInterval(() => {
    if (!shade.isConnected) { clearInterval(timer); return; }
    if (activeTab === 'daily' && !spinning && uiState(ui)?.events) {
      const now = Math.floor(Date.now() / 1000);
      if (now !== lastOnlineRefresh) {
        lastOnlineRefresh = now;
        render();
      }
    }
  }, 1000);
}

export function openOnlineFriendsDialog(ui) {
  const host = uiHost(ui);
  const initState = uiState(ui);
  if (!host || !initState || initState.phase !== 'ready') return;
  if (ui.friendsShade) { ui.friendsShade.remove(); ui.friendsShade = null; }

  const shade = element('div', null, 'm8-events-shade');
  shade.setAttribute('role', 'dialog');
  shade.setAttribute('aria-modal', 'true');
  shade.setAttribute('aria-label', 'Bạn bè & Người chơi Online');
  ui.friendsShade = shade;
  for (const child of host.children) child.inert = true;

  const close = () => {
    shade.remove();
    if (ui.friendsShade === shade) ui.friendsShade = null;
    for (const child of host.children) child.inert = false;
  };

  const panel = createNativePanel({
    assets: {...ui.assets.ui.assets, ...ui.assets.panels.assets},
    width: 620,
    height: 460,
    kind: 'box1',
    state: 'CONFIRM',
    close: {asset: 'public.close', x: 574, y: 15, label: 'Đóng'},
    onClose: close,
  });
  panel.root.classList.add('m8-events-panel');

  const title = element('h2', 'BẠN BÈ & NGƯỜI CHƠI ONLINE', 'm8-events-title');
  const body = element('div', null, 'm8-events-body');
  body.style.top = '58px';
  body.style.bottom = '46px';
  const notice = element('div', 'Danh sách cập nhật trực tiếp từ máy chủ.', 'm8-events-notice');
  panel.content.append(title, body, notice);
  shade.append(panel.root);
  host.append(shade);

  const renderList = () => {
    body.replaceChildren();
    const state = uiState(ui);
    const list = state?.multiplayer?.online || [];
    const room = state?.multiplayer?.room;
    const canInvite = room && room.phase === 'waiting' && room.owner_id === state?.accountId && !room.ranked;
    if (!list.length) {
      body.append(element('p', 'Chưa có người chơi nào khác đang trực tuyến.'));
      return;
    }
    const wrap = element('div', null, 'm8-friends-list');
    for (const p of list) {
      const row = element('div', null, 'm8-friends-row');
      const meta = element('div', null, 'm8-friends-meta');
      const selfTag = p.account_id === state?.accountId ? ' (Bạn)' : '';
      meta.append(
        element('strong', `${p.name}${selfTag}`),
        element('span', `Lv.${p.level || 1} · ${ONLINE_STATUS_VI[p.status] || p.status || 'Online'}`),
      );
      const actions = element('div', null, 'm8-friends-actions');
      actions.append(actionButton('Hồ sơ', async () => {
        close();
        if (typeof ui.navigate === 'function') {
          await ui.navigate('profile');
          if (ui.controller?.section === 'profile') {
            ui.controller.profileIdentity = String(p.account_id);
            ui.controller.fields.profileIdentity = String(p.account_id);
            delete ui.controller.cache.profile;
            ui.controller.loadSection();
          }
        } else if (typeof ui.setSection === 'function') {
          ui.profileIdentity = String(p.account_id);
          ui.fields.profileIdentity = String(p.account_id);
          delete ui.cache?.profile;
          ui.setSection('profile');
        }
      }, {className: 'm8-giftcode-pill'}));
      if (canInvite && p.can_invite) {
        actions.append(actionButton('Mời đội', async () => {
          try {
            await ui.client.inviteRoomPlayer(p.account_id, 1);
            setText(notice, `Đã gửi lời mời tới ${p.name}!`);
          } catch (err) {
            notice.textContent = err.message;
            notice.classList.add('is-error');
          }
        }, {className: 'm8-events-claim-btn'}));
      }
      row.append(meta, actions);
      wrap.append(row);
    }
    body.append(wrap);
  };

  renderList();
  const runOnline = () => ui.client.roomCommand('online').then(() => { if (shade.isConnected) renderList(); });
  if (typeof ui.run === 'function') ui.run(runOnline);
  else runOnline();
  shade.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
}
