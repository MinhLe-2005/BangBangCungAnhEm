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
  // Left rail (matching cf4vn.bar/play/)
  quests: '/rez/zh_CN/gui_summer/controls/main/22749ae5357a0358209236ecf6341810.png',
  vip: '/rez/zh_CN/gui_summer/controls/main/ead9977ae206d679ebb02214d192f190.png',
  checkin: '/rez/zh_CN/gui_summer/controls/main/e352b3471ab4b9f11965c689504c8638.png',
  wheel: '/rez/zh_CN/gui_summer/controls/main/1fa91ac72e386b0952cfaa582d51d2d6.png',
  // Top-right 7 event buttons (matching cf4vn.bar/play/)
  growth: '/rez/zh_CN/gui_summer/controls/main/afda3f8a425a42c4dcee3a22585a8d75.png',
  daily: '/rez/zh_CN/gui_summer/controls/main/959bbb649aca016cbb221bbb1f7aa9d5.png',
  mystery: '/rez/zh_CN/gui_summer/controls/main/4d04fecb722a405aadcbd507777077e5.png',
  newbie: '/rez/zh_CN/gui_summer/controls/main/d1d08d321bda3abe1cea8d8b5f6cc5bd.png',
  bonus: '/rez/zh_CN/gui_summer/controls/main/7b1a3cfada648c3d54d707c4b5c14d0f.png',
  monthly: '/rez/zh_CN/gui_summer/controls/main/d686acb776454171c2de73c1592f265c.png',
  firstgift: '/rez/zh_CN/gui_summer/controls/main/15e9eb43dbbb135432fcbeb3ab49da7b.png',
  // Right rail (matching cf4vn.bar/play/)
  exchange: '/rez/zh_CN/gui_summer/controls/main/1d6898867b9d1fdf84dfd820b5bf3b89.png',
  joyexchange: '/rez/zh_CN/gui_summer/controls/main/32be3fdb4baa48a7fb2b22dbef74936b.png',
  guide: '/rez/zh_CN/gui_summer/controls/main/2007dbe4602502bbcb784accfc607b40.png',
};

export const LOBBY_EVENT_BUTTONS = Object.freeze([
  // Top-right bar (7 buttons)
  {tab: 'growth', placement: 'top', label: 'Quà Tr.Thành', icon: ICON_URLS.growth, labelImg: '/rez/zh_CN/gui_summer/controls/main/e6785f13188b876f8d35cc608e092cc7.png', fallback: '🎁'},
  {tab: 'daily', placement: 'top', label: 'Quà Mỗi Ngày', icon: ICON_URLS.daily, labelImg: '/rez/zh_CN/gui_summer/controls/main/9b5bc67e3e25c01a7793e72a6abf25d1.png', fallback: '🎉'},
  {tab: 'mystery', placement: 'top', label: 'Tiệm Thần Bí', icon: ICON_URLS.mystery, labelImg: '/rez/zh_CN/gui_summer/controls/main/5e28c43a73f3d9e6c23c8d5349b1c874.png', fallback: '🛍️'},
  {tab: 'newbie', placement: 'top', label: 'Quà Newbie', icon: ICON_URLS.newbie, labelImg: '/rez/zh_CN/gui_summer/controls/main/c6f5f7e16c1cde4c0b49db69303e9fab.png', fallback: '🎊'},
  {tab: 'bonus', placement: 'top', label: 'Nạp Tích Lũy', icon: ICON_URLS.bonus, labelImg: '/rez/zh_CN/gui_summer/controls/main/6defcf653bb47a594a0e9bd65b0c5751.png', fallback: '🐷'},
  {tab: 'monthly', placement: 'top', label: 'Phúc Lợi Thẻ Tháng', icon: ICON_URLS.monthly, labelImg: '/rez/zh_CN/gui_summer/controls/main/532be55ff7a744c605f74c549c45a9f7.png', fallback: '💳'},
  {tab: 'firstgift', placement: 'top', label: 'Quà Nạp Lần Đầu', icon: ICON_URLS.firstgift, labelImg: '/rez/zh_CN/gui_summer/controls/main/2a982b6ade763ec0a13e421efa88810a.png', fallback: '📦'},
  // Left rail (4 buttons)
  {tab: 'quests', placement: 'left', label: 'N.Vụ', icon: ICON_URLS.quests, labelImg: '/rez/zh_CN/gui_summer/controls/main/80601f5e73bbce8e5016414d4e828ddb.png', fallback: '📜'},
  {tab: 'vip', placement: 'left', label: 'VIP', icon: ICON_URLS.vip, labelImg: '/rez/zh_CN/gui_summer/controls/main/973754b7213b6e841f60659a1ab0054a.png', fallback: '💎'},
  {tab: 'checkin', placement: 'left', label: 'Đ.D Ngày', icon: ICON_URLS.checkin, labelImg: '/rez/zh_CN/gui_summer/controls/main/32d5b477d8841891ca1b7702cbdf94e5.png', fallback: '📅'},
  {tab: 'wheel', placement: 'left', label: 'Vòng Quay Bí Ẩn', icon: ICON_URLS.wheel, labelImg: '/rez/zh_CN/gui_summer/controls/main/5e7711f742e53ff2b29e88614120d03a.png', fallback: '🎡'},
  // Right rail (3 buttons)
  {tab: 'daily', placement: 'right', label: 'Đổi', icon: ICON_URLS.exchange, labelImg: '/rez/zh_CN/gui_summer/controls/main/422f1de284baa347997057a3fcaacc27.png', testId: 'm8-lobby-event-code', fallback: '🔄'},
  {tab: '', action: 'casual', placement: 'right', label: 'Vui Đổi Thưởng', icon: ICON_URLS.joyexchange, labelImg: '/rez/zh_CN/gui_summer/controls/main/5ac037a024c75246b837b119efff0241.png', testId: 'm8-lobby-event-joy', fallback: '🎯'},
  {tab: 'guide', placement: 'right', label: 'Sổ Tay Huấn Luyện', icon: ICON_URLS.guide, labelImg: '/rez/zh_CN/gui_summer/controls/main/2c480f83a6235cf0abb2c9c7eb177929.png', testId: 'm8-lobby-event-guide', fallback: '📘'},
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

  let selectedQuestId = null;
  let questGroup = 'main';
  const renderQuests = ev => {
    const quests = ev?.quests || [];
    const readyCount = quests.filter(q => q.done && !q.claimed).length;
    if (!selectedQuestId || !quests.some(q => q.id === selectedQuestId)) {
      selectedQuestId = (quests.find(q => q.done && !q.claimed) || quests[0])?.id || null;
    }
    const split = element('div', null, 'm8-quests-split');
    const navCol = element('div', null, 'm8-quests-nav');

    const accMain = actionButton(`Nhiệm vụ chính (Được nhận: ${readyCount})`, () => { questGroup = 'main'; render(); }, {
      className: `m8-quest-acc${questGroup === 'main' ? ' is-open' : ''}`,
    });
    navCol.append(accMain);

    const list = element('div', null, 'm8-quest-list');
    for (const q of quests) {
      const active = q.id === selectedQuestId;
      const rowBtn = actionButton('', () => { selectedQuestId = q.id; render(); }, {
        className: `m8-quest-item${active ? ' is-selected' : ''}`,
        testId: `quest-item-${q.id}`,
      });
      rowBtn.append(element('span', q.title, 'm8-quest-item-title'));
      if (q.done && !q.claimed) rowBtn.append(element('span', 'XONG', 'm8-quest-stamp is-done'));
      else if (q.claimed) rowBtn.append(element('span', 'ĐÃ NHẬN', 'm8-quest-stamp is-claimed'));
      list.append(rowBtn);
    }
    navCol.append(list);

    for (const [gid, glabel] of [['sub', 'Nhiệm vụ phụ'], ['daily', 'Nhiệm vụ hoạt động']]) {
      navCol.append(actionButton(glabel, () => { questGroup = gid; render(); }, {
        className: `m8-quest-acc${questGroup === gid ? ' is-open' : ''}`,
      }));
    }

    const detail = element('div', null, 'm8-quests-detail');
    const activeQuest = quests.find(q => q.id === selectedQuestId);
    if (activeQuest) {
      const head = element('div', null, 'm8-quest-detail-head');
      const titleBox = element('div', null, 'm8-quest-detail-title');
      titleBox.append(element('small', 'nhiệm vụ'), element('h3', activeQuest.title));
      const stars = activeQuest.target >= 5 ? '★★★' : activeQuest.target >= 2 ? '★★☆' : '★☆☆';
      head.append(titleBox, element('div', `ĐỘ KHÓ: ${stars}`, 'm8-quest-diff'));
      detail.append(head);

      detail.append(element('p', `Tham gia hoàn thành "${activeQuest.title}" (${activeQuest.progress}/${activeQuest.target}) để nhận phần thưởng hậu hĩnh.`, 'm8-quest-desc'));

      detail.append(element('div', 'Tiến độ nhiệm vụ', 'm8-quest-sec-label'));
      const progBox = element('div', null, `m8-quest-prog-box${activeQuest.done ? ' is-done' : ''}`);
      progBox.append(
        element('span', activeQuest.title),
        element('strong', `${activeQuest.progress}/${activeQuest.target}`),
        ...(activeQuest.done ? [element('span', '✔', 'm8-quest-prog-check')] : []),
      );
      detail.append(progBox);

      detail.append(element('div', 'Phần thưởng', 'm8-quest-sec-label'));
      const rewRow = element('div', null, 'm8-quest-rewards-grid');
      const currencyUrls = {
        cash: ['Xu', '/rez/zh_CN/gui_summer/controls/shop/ac251f4bf91a3bc08dd567fc74cc41d5.png'],
        gift: ['Xu Khóa', '/rez/zh_CN/gui_summer/controls/shop/74fdc4f6d3d963e488b8842499d66567.png'],
        silver: ['Xu Khóa', '/rez/zh_CN/gui_summer/controls/shop/74fdc4f6d3d963e488b8842499d66567.png'],
        golden: ['Bạc', '/rez/zh_CN/gui_summer/controls/shop/d4f4608852fb696c5adac867d2d568e4.png'],
        spins: ['Vòng Quay', '/rez/zh_CN/gui_summer/controls/main/1fa91ac72e386b0952cfaa582d51d2d6.png'],
      };
      const rawRewards = Array.isArray(activeQuest.rewards)
        ? activeQuest.rewards
        : Object.entries(activeQuest.rewards || {}).map(([id, quantity]) => ({kind: 'currency', id, quantity}));
      for (const rw of rawRewards) {
        let imgUrl = '';
        let labelText = rw.label || '';
        if (rw.kind === 'currency') {
          const meta = currencyUrls[rw.id];
          if (meta) {
            imgUrl = meta[1];
            if (!labelText) labelText = `${meta[0]} ×${numberText(rw.quantity)}`;
          }
        } else if (rw.kind === 'item') {
          const itemKey = ui.assets?.garage?.items?.[String(rw.id)]?.icon;
          const itemAsset = itemKey && (ui.assets?.resources?.get?.(itemKey) || ui.assets?.ui?.assets?.[itemKey] || ui.assets?.garage?.assets?.[itemKey] || ui.assets?.get?.(itemKey));
          imgUrl = itemAsset?.url || '/rez/zh_CN/gui_summer/controls/main/1fa91ac72e386b0952cfaa582d51d2d6.png';
          if (!labelText) labelText = `Vật phẩm ×${numberText(rw.quantity)}`;
        }
        const tile = element('div', null, 'm8-quest-reward-card');
        const box = element('div', null, 'm8-quest-reward-ico-box');
        if (imgUrl) {
          const img = element('img', null, '');
          img.alt = labelText || 'Phần thưởng'; img.draggable = false; img.src = imgUrl;
          box.append(img);
        } else {
          box.append(element('span', '🎁'));
        }
        tile.append(box, element('span', labelText || 'Phần thưởng'));
        rewRow.append(tile);
      }
      detail.append(rewRow);

      const foot = element('div', null, 'm8-quest-detail-foot');
      const claimBtn = actionButton(activeQuest.claimed ? 'ĐÃ NHẬN' : activeQuest.done ? 'NHẬN THƯỞNG' : 'CHƯA XONG',
        () => runAction('quest_claim', {quest_id: activeQuest.id}), {
          className: 'm8-quest-claim-btn',
          disabled: busy || activeQuest.claimed || !activeQuest.done,
          testId: `quest-claim-${activeQuest.id}`,
        });
      foot.append(claimBtn);
      detail.append(foot);
    } else {
      detail.append(element('p', 'Hiện chưa có nhiệm vụ nào khả dụng.', 'm8-quest-desc'));
    }

    split.append(navCol, detail);
    body.append(split);
  };

  const EXTENDED_META = {
    growth: 'Quà Tr.Thành',
    vip: 'Đặc Quyền VIP',
    mystery: 'Tiệm Thần Bí',
    bonus: 'Nạp Tích Lũy',
    monthly: 'Thẻ Tháng',
    firstgift: 'Quà Nạp Lần Đầu',
    guide: 'Sổ Tay Huấn Luyện',
  };

  const renderExtendedTab = (tabId, ev) => {
    const modalBody = tabsRow.parentElement?.querySelector('.m8-events-body');
    if (!modalBody) return;
    const state = uiState(ui) || {};
    const userLevel = Math.max(1, Number(state.user?.level || ev?.level || 1));
    const closeAndGo = (fn) => {
      const shade = tabsRow.closest('.m8-events-shade');
      if (shade) shade.remove();
      fn();
    };
    const mk = (tag, cls, text = '') => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text) node.textContent = text;
      return node;
    };
    const head = mk('div', 'm8-checkin-head');
    const headLeft = mk('div', '');
    const titleEl = mk('h3', '', EXTENDED_META[tabId] || 'Sự Kiện');
    const subEl = mk('div', 'm8-checkin-reward-preview');
    headLeft.append(titleEl, subEl);
    const ctaBtn = mk('button', 'm8-events-claim-btn');
    ctaBtn.type = 'button';
    head.append(headLeft, ctaBtn);
    const grid = mk('div', 'm8-events-card-grid');

    const addCard = (title, desc, btnText, onClick, disabled = false) => {
      const card = mk('div', 'm8-events-card');
      const info = mk('div', 'm8-events-card-info');
      info.append(mk('strong', '', title), mk('span', '', desc));
      const b = mk('button', 'm8-events-claim-btn', btnText);
      b.type = 'button';
      b.disabled = disabled;
      b.addEventListener('click', onClick);
      card.append(info, b);
      grid.append(card);
    };

    if (tabId === 'growth') {
      subEl.textContent = `Cấp độ hiện tại: LV.${userLevel} · Tăng cấp nhận Xu, Vàng và Đá Cường Hóa`;
      ctaBtn.textContent = 'Làm Nhiệm Vụ';
      ctaBtn.addEventListener('click', () => { activeTab = 'quests'; render(); });
      for (const [reqLv, reward] of [[3, '1.000 Bạc + 2 Đá CH Lv1'], [5, '200 Xu + 2.500 Bạc'], [10, '500 Xu + Mảnh Tank Hiếm'], [15, '1.000 Xu + Chip Siêu Dẫn'], [20, '2.000 Xu + Đá CH Lv3'], [25, '5.000 Xu + Trang Bị Cam']]) {
        const unlocked = userLevel >= reqLv;
        addCard(`Đạt Cấp LV.${reqLv}`, reward, unlocked ? 'Đã mở mốc' : `Thiếu ${reqLv - userLevel} cấp`, () => { activeTab = unlocked ? 'daily' : 'quests'; render(); }, false);
      }
    } else if (tabId === 'vip') {
      const vipLv = Number(state.user?.vip || state.user?.vipLevel || 0);
      subEl.textContent = `Cấp VIP hiện tại: VIP ${vipLv} · Ưu đãi báo danh x2, EXP chiến đấu & phòng thi đấu`;
      ctaBtn.textContent = 'Xem Hồ Sơ';
      ctaBtn.addEventListener('click', () => closeAndGo(() => ui.navigate('profile')));
      for (const [lv, title, perk] of [
        [1, 'VIP 1 · Tân Binh Hoàng Gia', '+10% EXP & Bạc sau mỗi trận'],
        [2, 'VIP 2 · Chiến Binh Tinh Anh', 'Mở khóa quà Báo Danh VIP & +1 lượt Vòng Quay'],
        [3, 'VIP 3 · Chỉ Huy Chiến Trường', '+15% sát thương PvE & Ưu tiên chọn đội'],
        [4, 'VIP 4 · Nguyên Soái Đảo Hè', 'Huy hiệu khung tên vàng & Quà tuần đặc biệt'],
      ]) {
        const active = vipLv >= lv;
        addCard(title, perk, active ? 'Đang kích hoạt' : 'Mở Quà & Code', () => { activeTab = 'daily'; render(); });
      }
    } else if (tabId === 'mystery') {
      subEl.textContent = 'Gói ưu đãi Tank hiếm, Đá cường hóa & Linh kiện đặc biệt hôm nay';
      ctaBtn.textContent = 'Vào Cửa Hàng';
      ctaBtn.addEventListener('click', () => closeAndGo(() => ui.navigate('shop')));
      for (const [name, deal] of [
        ['Gundam · Pháo Binh Hạng Nặng', 'Mở khóa vĩnh viễn tại Shop Chiến Tank'],
        ['Iron Man · Pháo Laser Xuyên Giáp', 'Ưu đãi gói Tank Công Nghệ Cao'],
        ['Spider-Man · Cơ Động & Khống Chế', 'Bộ kỹ năng dồn sát thương cực nhanh'],
        ['Kho Đá Cường Hóa & Mảnh Ghép', 'Nâng cấp sao & chỉ số Tank tại Gara'],
      ]) {
        addCard(name, deal, 'Mở Shop', () => closeAndGo(() => ui.navigate('shop')));
      }
    } else if (tabId === 'bonus') {
      subEl.textContent = 'Mốc tích lũy nhận Xu, Vàng và Code sự kiện cuối tuần';
      ctaBtn.textContent = 'Nhập Giftcode';
      ctaBtn.addEventListener('click', () => { activeTab = 'daily'; render(); });
      for (const [title, reward] of [
        ['Mốc 1 · Nhập Code BANGBANGAE', 'Nhận ngay 500 Xu + 5.000 Bạc miễn phí'],
        ['Mốc 2 · Nhập Code TANTHU', 'Nhận gói khởi đầu 300 Xu + Vàng + Đá CH'],
        ['Mốc 3 · Nhập Code CUOITUAN', 'Quà cuối tuần + Vé Vòng Quay Bí Ẩn'],
        ['Mốc 4 · Báo Danh Tích Lũy 21 Ngày', 'Nhận Rương Quà Hiếm ở tab Báo Danh'],
      ]) {
        addCard(title, reward, 'Nhận Ngay', () => { activeTab = 'daily'; render(); });
      }
    } else if (tabId === 'monthly') {
      subEl.textContent = 'Đặc quyền Thẻ Tháng: nhận thưởng mỗi ngày liên tục trong 30 ngày';
      ctaBtn.textContent = 'Nhận Quà Ngày';
      ctaBtn.addEventListener('click', () => { activeTab = 'checkin'; render(); });
      for (const [title, desc, target] of [
        ['Phúc lợi mỗi ngày', '+Xu & Bạc điểm danh hàng ngày tại Đ.D Ngày', 'checkin'],
        ['Thêm lượt Vòng Quay Bí Ẩn', 'Thử vận may quay Tank & Vật phẩm hiếm', 'wheel'],
        ['Quà Online theo mốc phút', 'Online càng lâu nhận thưởng càng lớn', 'daily'],
        ['Quà Tân Thủ 7 Ngày', 'Đăng nhập đủ 7 ngày nhận trọn bộ trang bị', 'newbie'],
      ]) {
        addCard(title, desc, 'Mở Mục Này', () => { activeTab = target; render(); });
      }
    } else if (tabId === 'firstgift') {
      subEl.textContent = 'Gói Quà Lần Đầu dành cho chỉ huy mới cập bến Đảo Hè Bang Bang';
      ctaBtn.textContent = 'Nhận Quà Tân Thủ';
      ctaBtn.addEventListener('click', () => { activeTab = 'newbie'; render(); });
      for (const [title, desc, target] of [
        ['Quà Tân Thủ 7 Ngày', 'Mở khóa quà đăng nhập ngày 1–7 miễn phí', 'newbie'],
        ['Code Khởi Nghiệp TANTHU', 'Vào mục Quà & Giftcode để đổi xu tân thủ', 'daily'],
        ['Chọn & Thử Tank tại Gara', 'Đổi Tank chủ lực & nâng cấp kỹ năng', 'garage'],
        ['Thử Sức Ngay Tại So Tài', 'Tìm trận nhanh ngẫu nhiên & luyện tay', 'casual'],
      ]) {
        addCard(title, desc, 'Thực Hiện', () => {
          if (target === 'garage') closeAndGo(() => ui.navigate('garage'));
          else if (target === 'casual') closeAndGo(() => { ui.hallKind = 'normal'; ui.navigate('hall'); });
          else { activeTab = target; render(); }
        });
      }
    } else {
      subEl.textContent = 'Hướng dẫn phím tắt chiến đấu, chế độ chơi & Boss Thế Giới';
      ctaBtn.textContent = 'Đánh Boss Ngay';
      ctaBtn.addEventListener('click', () => closeAndGo(() => ui.navigate('worldboss')));
      for (const [title, desc, action] of [
        ['Điều Khiển Tank (Phím Tắt)', 'WASD/Mũi tên: Di chuyển · Chuột trái: Bắn · R / E / Space / Q: Kỹ năng', null],
        ['So Tài & Xếp Hạng 5v5', 'Vào Đấu Trường -> Chọn So Tài (random) hoặc X.Hạng (Pick theo lượt)', () => closeAndGo(() => { ui.hallKind = 'normal'; ui.navigate('hall'); })],
        ['Phụ Bản PvE Tổ Đội', 'Vượt ải đánh Boss nhận linh kiện, nguyên liệu & đá cường hóa', () => closeAndGo(() => ui.navigate('pve'))],
        ['Boss Thế Giới', 'Săn Boss Thế Giới nhận phần thưởng xếp hạng sát thương', () => closeAndGo(() => ui.navigate('worldboss'))],
      ]) {
        addCard(title, desc, action ? 'Mở Ngay' : 'Đã Hiểu', action || (() => closeAndGo(() => {})));
      }
    }
    modalBody.append(head, grid);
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
    if (EXTENDED_META[activeTab]) tabMeta.push([activeTab, EXTENDED_META[activeTab], false]);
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
    else renderExtendedTab(activeTab, ev);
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
