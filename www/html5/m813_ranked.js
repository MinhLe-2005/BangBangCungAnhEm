/* Authentic BangBang Flash Ranked (Ladder / X.Hạng) System - M8.13 */
import {element,actionButton} from './m8_ui_helpers.js';
import {battleMapName} from './m810_modes.js';
import {rankQueueSeconds} from './m81337_rooms_ui.js';

const MEDALS = {
  1: '/html5/assets_m86/room/section_bronze_f624a23eba7d.png',   // Đồng
  2: '/html5/assets_m86/room/section_silver_75f113021eaf.png',   // Bạc
  3: '/html5/assets_m86/room/section_golden_c0faf85e0db7.png',   // Vàng
  4: '/html5/assets_m86/room/section_platnum_810098fd34af.png',  // Bạch Kim
  5: '/html5/assets_m86/room/section_diamon_fe65dd5a9810.png',   // Kim Cương
  6: '/html5/assets_m86/room/section_epic_a4049c606700.png',     // Tổng Chỉ Huy
};

export function buildRankedPanel(ui,{button,art}){
  const root=element('section',null,'m813-rank-panel');root.dataset.testid='rank-panel';
  const generation=ui.client.generation,account=ui.state.accountId;
  const current=()=>root.isConnected&&generation===ui.client.generation&&account===ui.state.accountId;

  const season=element('p','Đang đọc mùa giải…','m813-season');

  // Left Banner Card (Gold framed banner)
  const card=element('div',null,'m813-rank-card');
  const badge=element('div',null,'m813-rank-badge');
  const badgeImg=element('img',null,'m813-rank-badge-img');
  badgeImg.src=MEDALS[1];
  badgeImg.alt='Huy chương rank';
  badge.append(badgeImg);

  const summary=element('div',null,'m813-rank-summary');
  const charName=element('h3',ui.state.meta?.character?.name||'Chiến binh','m813-rank-char-name');
  const tierName=element('p','Đồng I','m813-rank-tier-name');
  summary.append(charName,tierName);

  const viewBoardBtn=element('button',null,'m813-rank-open-leaderboard-btn');
  viewBoardBtn.title='Xem Bảng Xếp Hạng';
  viewBoardBtn.setAttribute('aria-label','Xem Bảng Xếp Hạng');
  viewBoardBtn.onclick=async()=>{
    await ui.navigate('leaderboard');
    if(ui.controller?.section==='leaderboard'){
      ui.controller.rankKind='ranked';
      ui.controller.rankPage=0;
      delete ui.controller.cache?.leaderboard;
      ui.controller.loadSection();
    }
  };

  card.append(badge,summary,viewBoardBtn);

  // Right Top Section (Grand medal + top notice)
  const topRight=element('div',null,'m813-rank-top-right');
  const helpBtn=element('button','? GIỚI THIỆU','m813-rank-help-btn');
  helpBtn.onclick=()=>{
    ui.confirm?.('Giới thiệu Đấu Xếp Hạng',
      'Đấu Xếp Hạng Người vs Người (không bot), mùa giải 14 ngày.\nGhép từ 2 người thật trở lên (1v1–5v5). Thắng +20 điểm, Bạc trở lên thua -10 điểm, Đồng thua không trừ điểm.\nTop 10 người chơi Kim Cương sẽ được phong Tổng Chỉ Huy!',
      null,{cancel:false});
  };

  const grandMedal=element('img',null,'m813-rank-grand-medal');
  grandMedal.src=MEDALS[6];
  grandMedal.alt='Tổng Chỉ Huy';

  const notice=element('p','TOP 10 NGƯỜI CHƠI QUA HUY CHƯƠNG KIM CƯƠNG ĐƯỢC LÊN TỔNG CHỈ HUY','m813-rank-top-notice');
  topRight.append(helpBtn,grandMedal,notice);

  // Middle Progress Area
  const progressArea=element('div',null,'m813-rank-progress-area');
  const pointsLabel=element('span','Điểm Chiến Đấu: 0/100','m813-rank-points-label');
  const barWrap=element('div',null,'m813-rank-bar-wrap');
  const barFill=element('div',null,'m813-rank-bar-fill');
  barWrap.append(barFill);

  const rewardBtn=element('button',null,'m813-rank-reward-btn');
  rewardBtn.title='Xem Phần Thưởng';
  rewardBtn.onclick=()=>{
    ui.confirm?.('Phần Thưởng Mùa Giải',
      'Phần thưởng tổng kết mùa (14 ngày):\n- Top 1-10: Huy hiệu Thách Đấu Tối Cao + 5.000 Xu Khóa\n- Kim Cương: Rương Tank Tự Chọn + 2.000 Xu Khóa\n- Bạch Kim / Vàng / Bạc / Đồng: Rương ngọc cấp cao & Xu Khóa theo bậc.',
      null,{cancel:false});
  };

  progressArea.append(pointsLabel,barWrap,rewardBtn);

  // History panel (overlay)
  const history=element('div',null,'m813-rank-history');history.hidden=true;

  root.append(season,card,topRight,progressArea,history);

  // Authentic "GIA NHẬP NHANH" Orange Pill Button (matching Sơ Tài & cf4vn X.Hạng)
  const quickPlayWrap=art(ui,'quickplay_bk_4',534,429);
  const join=button(ui,'button_red_m','Gia nhập nhanh Đấu Xếp Hạng',
    ()=>ui.run(()=>ui.state.multiplayer?.queue.active?ui.client.cancelRanked():ui.client.startRanked()),
    546,442,{testId:'rank-play'});
  join.append(art(ui,'word_quickplay_onlyfont_t',69,12));
  const quickPlayIcon=art(ui,'ico_pvp',581,451);

  ui.content.append(root,quickPlayWrap,join,quickPlayIcon);

  let data=null,receivedAt=0,loading=false,stale=false;

  function render(){
    if(!data||data.error)return;
    const name=ui.state.meta?.character?.name||data.char_name||'Chiến binh';
    charName.textContent=name;
    const isChallenger=data.challenger;
    tierName.textContent=isChallenger?'Thách Đấu':(data.section?.name||'Đồng I');
    const medalType=isChallenger?6:(data.section?.type||1);
    badgeImg.src=MEDALS[medalType]||MEDALS[1];

    // Points progress (0 to 100)
    const pointsInTier=Math.max(0,Math.min(100,(data.rating||100)%100));
    pointsLabel.textContent=`Điểm Chiến Đấu: ${pointsInTier}/100`;
    barFill.style.width=`${Math.max(5,pointsInTier)}%`;

    history.replaceChildren();
    if(!data.history?.length)history.append(element('p','Chưa có trận hoàn tất trong mùa này.','m813-history-empty'));
    for(const row of data.history||[]){
      const line=element('article',null,'m813-history-row');line.dataset.matchUuid=row.match_uuid;
      const outcome={win:'Thắng',loss:'Thua',draw:'Hòa'}[row.outcome]||row.outcome;
      const when=new Date(row.ended_at*1000).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false});
      const text=`${outcome}${row.forfeit?' (rời trận)':''} · ${row.ranked?'Rank':'So tài'} · ${battleMapName(row.map_id)}`;
      const points=row.ranked?(row.expired_season?'Mùa đã lưu trữ hết hạn':`${row.delta>=0?'+':''}${row.delta} điểm`):'';
      line.append(element('strong',text),element('span',`${when}${points?' · '+points:''}`));
      history.append(line);
    }
  }

  async function load(){
    if(loading)return;loading=true;
    try{
      const next=await ui.client.publicQuery('crankstatus.php',{char:ui.state.meta.character?.charUuid||String(account)});
      if(!current())return;data=next;receivedAt=Date.now();stale=false;
      if(data.error)throw new Error(data.error);render();tick();
    }catch(error){if(current())season.textContent=error.message;}finally{loading=false;}
  }

  function tick(){
    join.disabled=ui.state.phase!=='ready'||ui.state.play.phase!=='lobby'||!!ui.state.play.busy;
    const queue=ui.state.multiplayer?.queue;
    join.title=queue?.active?'Hủy tìm trận rank':'Gia nhập nhanh Đấu Xếp Hạng';
    if(!current()||!data?.season)return;
    const now=data.server_time+(Date.now()-receivedAt)/1000,seconds=Math.max(0,Math.ceil(data.season.ends_at-now));
    const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),minutes=Math.floor(seconds%3600/60);
    season.textContent=`Mùa ${data.season.id} · Còn ${days} ngày ${hours} giờ ${minutes} phút`;
    if(!seconds&&!stale){stale=true;load();}
  }

  queueMicrotask(load);
  return {root,tick,load,toggleHistory:()=>{history.hidden=!history.hidden;}};
}
