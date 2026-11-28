import {buildNativeHall,updateNativeHall,buildNativeRoom,updateNativeRoom} from './m84_flow.js';
import {createSelectionTankInfo} from './m81_selection_info.js';
import {createNativePanel} from './m81_native_panel.js';
import {selectionTanks,SELECTION_CATEGORIES} from './m81_flow_layout.js';
import {M86LoadingView,preloadLoadingRoster} from './m86_loading.js';
import {M8UIAssets} from './m8_assets.js';
import {element,actionButton,assetImage,field,selectInput,textInput,note,numberText,setText} from './m8_ui_helpers.js';
import {selectedPrimaryTank} from './m8_meta_state.js';
import {selectionSecondsLeft} from './m8_flow_state.js';
import {M81Settings} from './m81_settings.js';
import {createSettingsSurface} from './m85_settings_host.js';
import {M82MenuAudio} from './m82_menu_audio.js';
import {createSelectionExtras} from './m82_selection_extras.js';
import {flashOutsideLayout,outsideModalScreen} from './m83_flash_layout.js';
import {FLASH_CURRENCIES,createFlashCharacterChrome,createNativeCurrency,nativeMenuFilters} from './m83_chrome.js';
import {BATTLE_MAPS as PK_MAPS,isBattleMode as isPKMode,battleMapName as pkMapName} from './m810_modes.js';
import {M81314Pve} from './m81314_pve.js';
import {M81330WorldBoss} from './m81330_worldboss_ui.js';
import {isWorldBossScene} from './m81330_protocol.js';
import {createRoomInvitationBanner} from './m81337_rooms_ui.js';
import {createZingMatchmakingOverlay} from './m8_zing_matchmaking.js';
import {liveChat} from './m8_live_chat.js';
import {LOBBY_EVENT_BUTTONS,openEventsDialog,openOnlineFriendsDialog} from './m8_events.js';

const ZING_UI_REZ = Object.freeze({
  mailIcon: '/rez/zh_CN/gui_summer/controls/gameroom/bb4f45e0a7f5c0b639db615f81195cf4.png',
  mailTip: '/rez/zh_CN/gui_summer/controls/email/c67ba10f2b114e3e6ef79bd8f125c647.png',
  loginBg: '/rez/zh_CN/gui_summer/controls/main/c876236b7af3de7214c114ba461c9576.png',
  loginLogo: '/rez/zh_CN/gui_summer/controls/login/90fc008dc8684aadd6f2736ca5d650e8.png',
  loginBtnBk: '/rez/zh_CN/gui_summer/controls/login/b2e0ebcb3bf23da1697aa9902bf083aa.png',
  loginWord: '/rez/zh_CN/gui_summer/controls/login/81e607d8e89edbed3d635cd2e6d4d48f.png',
  regWord: '/rez/zh_CN/gui_summer/controls/login/d45679bdc5be58bb73f73979a2a6f5f3.png',
  sixcube: '/rez/zh_CN/gui_summer/controls/login/80d1cf65187600ca764fc0c4f003741d.png',
  wordCreateRoom: '/rez/zh_CN/gui_summer/controls/gameroom/5d111f1ba96c65214b3763afc466075f.png',
});
function zingImg(src, className = '') {
  const img = element('img', null, className);
  img.alt = ''; img.draggable = false; img.src = src;
  img.addEventListener('error', () => { img.hidden = true; }, {once: true});
  return img;
}

const mapName=pkMapName;
const busyPhases=new Set(['web','auth','gate','sync','reconnecting']);
const screenNames={lobby:'Sảnh',hall:'Đấu trường',garage:'Tank',crystals:'Ngọc',inventory:'Túi đồ',
  shop:'Cửa hàng',profile:'Hồ sơ',military:'Quân hàm',leaderboard:'Xếp hạng',guild:'Guild',companions:'Trợ thủ',mailbox:'Hòm thư',worldboss:'Boss Thế Giới',pve:'PvE đơn',room:'Phòng',selecting:'Chọn tank',loading:'Đang vào trận'};
export function outsideStageSize(screen){return screen==='loading'?{width:1000,height:618}:screen==='shop'?{width:1020,height:620}:['guild','hall','room'].includes(screen)?{width:1018,height:618}:{width:1000,height:600};}
function place(node,x,y,width,height) {
  Object.assign(node.style,{position:'absolute',left:`${x}px`,top:`${y}px`});
  if(width!=null)node.style.width=`${width}px`;if(height!=null)node.style.height=`${height}px`;return node;
}

export class M8UI {
  constructor({host,client,run,getBattleView=()=>null}) {
    Object.assign(this,{host,client,run,getBattleView});this.assets=new M8UIAssets();
    this.state=null;this.screen='boot';this.screenToken=0;this.controller=null;this.lastKey='';
    host.className='m8-shell';host.dataset.screen='boot';this.menuAudio=new M82MenuAudio({host});
    this.viewport=element('div',null,'m8-viewport');this.stage=element('main',null,'m8-stage');
    this.worldBackground=element('div',null,'m83-world-background');
    this.underlay=element('div',null,'m83-underlay');this.underlay.hidden=true;this.underlay.inert=true;
    this.modalShade=element('div',null,'m83-outside-shade');this.modalShade.hidden=true;
    this.content=element('div',null,'m8-content');this.header=element('header',null,'m8-header');
    this.footer=element('nav',null,'m8-footer');this.footer.setAttribute('aria-label','Menu sảnh');
    this.status=element('div',null,'m8-status');this.status.setAttribute('role','status');
    this.error=element('div',null,'m8-error');this.error.setAttribute('role','alert');this.error.hidden=true;
    this.back=actionButton('Về sảnh',()=>this.navigate('lobby'),{className:'m8-back',testId:'m8-back'});
    this.stage.append(nativeMenuFilters(),this.worldBackground,this.underlay,this.content,this.header,this.footer,this.modalShade,this.back,this.status,this.error);
    this.roomInvitations=createRoomInvitationBanner(this);
    this.matchmaking=createZingMatchmakingOverlay(this);
    this.stage.append(this.roomInvitations.root,this.matchmaking.root);
    liveChat.bindContext(()=>{
      const s=this.state;
      const roster=s?.flow?.roster||[];
      const selfBrief=roster.find(r=>r.accountId===s?.accountId);
      const roomId=s?.multiplayer?.room?.room_id||s?.play?.room?.roomId||s?.flow?.roomId||'';
      const sceneId=s?.play?.scene?.sceneId||s?.flow?.scene?.sceneId||'';
      return {
        ready:s?.phase==='ready',
        accountId:s?.accountId||0,
        name:s?.meta?.character?.name||s?.character?.name||'Người chơi',
        vipLevel:s?.meta?.character?.vipLevel||0,
        roomId:s?.play?.phase==='room'?roomId:'',
        sceneId:['loading','scene'].includes(s?.play?.phase)?sceneId:'',
        camp:selfBrief?.camp||1,
      };
    });
    this.viewport.append(this.stage);host.replaceChildren(this.viewport);
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.resize();
    this.content.append(element('h1','BANG BANG','m8-boot-title'),note('Đang tải giao diện…','m8-boot-note'));
    this.ready=this.assets.load().then(()=>{this.loaded=true;this.buildChrome();this.navigate(this.state?.phase==='ready'?'lobby':'login');this.update(this.state);})
      .catch(error=>{this.status.textContent=error.message;this.content.append(actionButton('Tải lại',()=>location.reload()));});
    this.clock=setInterval(()=>this.updateCountdown(),200);
  }
  resize() {
    const width=this.host.clientWidth||innerWidth,height=this.host.clientHeight||innerHeight;
    const native=this.dialogStage||outsideStageSize(this.screen),layout=flashOutsideLayout(width,height,native);
    this.layout=layout;this.stage.style.width=`${layout.width}px`;this.stage.style.height=`${layout.height}px`;
    this.viewport.style.width=`${width}px`;this.viewport.style.height=`${height}px`;
    this.stage.style.transform=`scale(${layout.scale})`;
    place(this.content,layout.panel.x,layout.panel.y,layout.panel.width,layout.panel.height);
    const under=this.underlayStage||{width:1000,height:600};
    place(this.underlay,(layout.width-under.width)/2,(layout.height-under.height)/2,under.width,under.height);
    const chromeScreen=outsideModalScreen(this.screen)?this.underlayScreen:this.screen;
    if(this.footer){
      if(['hall','room'].includes(chromeScreen))place(this.footer,(layout.width-1018)/2+251,(layout.height-618)/2+561,760,46);
      else place(this.footer,layout.menu.x,layout.menu.y,layout.menu.width,layout.menu.height);
    }
    if(this.lobbyDockExtras){
      const shopLeft=(this.footer?parseFloat(this.footer.style.left||layout.menu.x):layout.menu.x)-9;
      const roomForExtras=shopLeft>=306;
      this.lobbyDockExtras.hidden=!roomForExtras;
      if(this.lobbyDockInput){
        const maxInp=roomForExtras?130:Math.max(76,Math.floor(shopLeft-108));
        this.lobbyDockInput.style.width=`${maxInp}px`;
      }
    }
    if(this.bottomBar){
      this.bottomBar.style.width=`${layout.width}px`;
      this.bottomBarMiddle.style.width=`${Math.max(0,layout.width-77)}px`;
      this.bottomBarRight.style.left=`${layout.width-39}px`;
    }
    if(this.back){this.back.style.right=`${layout.panel.x+20}px`;this.back.style.top=`${Math.max(4,layout.panel.y+13)}px`;}
  }
  art(key,x,y,{width,height,className=''}={}) {
    const asset=this.assets.get(key)||this.assets.ui.assets[key];
    return place(this.assets.menuArt(asset,'',`m8-art ${className}`),x,y,width??asset?.width,height??asset?.height);
  }
  imageButton(key,label,callback,x,y,options={}) {
    const asset=this.assets.ui.assets[key]||this.assets.get(key);
    const button=actionButton('',callback,{className:'m8-image-button '+(options.className||''),title:label,testId:options.testId||''});
    button.setAttribute('aria-label',label);button.append(assetImage(asset,''));
    place(button,x,y,options.width??asset?.width,options.height??asset?.height);
    if(options.caption)button.append(element('span',label,'m8-image-caption'));
    return button;
  }
  buildChrome() {
    this.worldBackground.style.backgroundImage='url("./assets_m8/lobby_ocean_sky.jpg?v=m81357-ocean-island")';
    this.characterChrome=createFlashCharacterChrome(this.assets,()=>this.navigate('profile'));
    this.wallet=element('div',null,'m8-wallet');this.currencyViews=[];
    for(const row of FLASH_CURRENCIES) {
      this.wallet.append(this.art('currency.background',row.left,0),this.art(row.icon,row.left+4,3,{width:26,height:26}));
      const plus=this.imageButton('currency.plus',`Bổ sung ${row.label}: chưa mở`,null,row.plus,1,{className:'m83-native-unavailable'});plus.disabled=true;
      const view=createNativeCurrency(this.assets,row);this.currencyViews.push({key:row.key,...view});
      this.wallet.append(view.host,plus);
    }
    const payment=this.imageButton('currency.payment','Nạp tiền chưa mở',null,0,(31-this.assets.ui.assets['currency.payment'].height)/2,{className:'m83-native-unavailable'});payment.disabled=true;this.wallet.append(payment);
    this.settings=actionButton('Cài đặt',()=>this.showSettings(),{testId:'m8-settings'});
    this.exit=this.imageButton('public.returnSmall','Đăng xuất',()=>{
      if(this.pveRoomController?.interactionLocked)return;
      if(this.state?.play.phase==='room')return this.run(()=>this.client.leaveRoom());
      if(['hall','pve'].includes(this.screen))return this.navigate('lobby');
      return this.run(()=>this.client.logout());
    },719,7,{width:32,height:32,testId:'m8-logout'});
    this.exit.append(place(assetImage(this.assets.get('public.return'),''),-1,-1,34,34));
    this.headerTankCard=actionButton('',()=>this.navigate('garage'),{className:'m8-zing-header-tank',testId:'m83-lobby-avatar',title:'Đổi hoặc nâng cấp Tank'});
    this.headerTankCard.setAttribute('aria-label','Đổi tank');
    this.headerTankPortrait=element('div',null,'m8-zing-header-tank-portrait');
    this.headerTankLv=element('span','LV.1','m8-zing-header-tank-lv');
    this.headerTankCard.append(this.headerTankPortrait,this.headerTankLv);
    this.header.append(this.characterChrome.host,place(this.headerTankCard,238,0,62,62),this.wallet);
    this.mailboxButton=actionButton('',()=>this.navigate('mailbox'),{className:'m81329-mail-nav m8-zing-mail-btn',testId:'m29-nav-mailbox',title:'Mở hòm thư và nhận quà'});
    this.mailboxButton.setAttribute('aria-label','Hòm thư');
    const mailBgAsset=this.assets.get('chrome.settingBackground');
    if(mailBgAsset)this.mailboxButton.append(assetImage(mailBgAsset,'','m8-zing-mail-bg'));
    this.mailboxButton.append(zingImg(ZING_UI_REZ.mailIcon,'m8-zing-mail-ico'));
    this.mailboxBadge=element('span','','m8-zing-mail-badge');this.mailboxBadge.hidden=true;
    this.mailboxTip=zingImg(ZING_UI_REZ.mailTip,'m8-zing-mail-tip');this.mailboxTip.hidden=true;
    this.mailboxButton.append(this.mailboxBadge,this.mailboxTip);
    this.header.append(place(this.mailboxButton,306,8,34,34));
    this.footer.append(this.art('navigation.backgroundLarge',341,0),this.art('navigation.backgroundXL',-15,1),this.art('navigation.background',512,0));
    for(const x of [610,643,680])this.footer.append(this.art('chrome.settingBackground',x,3, {width:38,height:39}));
    this.footer.append(this.art('public.returnBackground',713,1));
    for(const [screen,label,key,icon,x,y,w,h] of [
      ['shop','Cửa hàng','navigation.shop','navigation.shopLabel',-9,3,96,40],
      ['military','Quân hàm','navigation.militaryRank',null,177,0,104,46],
      ['crystals','Tinh thể','navigation.crystal',null,281,5,90,38],
      ['garage','Tank','navigation.blue','navigation.tankLabel',347,6,91,34],
      ['inventory','Túi đồ','navigation.blue','navigation.bagLabel',518,6,91,34]]) {
      const button=this.imageButton(key,label,()=>this.navigate(screen),x,y,{width:w,height:h,testId:'m8-nav-'+screen});button.dataset.screen=screen;
      if(icon){const asset=this.assets.get(icon);button.append(place(assetImage(asset,''),(w-asset.width)/2,(h-asset.height)/2,asset.width,asset.height));}
      this.footer.append(button);
    }
    this.footer.append(this.imageButton('chrome.helper','Trợ thủ',()=>this.navigate('companions'),438,6,
      {width:76,height:34,testId:'m81314-nav-companions'}));
    const friendBtn=this.imageButton('chrome.friend','Bạn bè & Người chơi Online',()=>openOnlineFriendsDialog(this),87,4,{width:92,height:38,testId:'m8-nav-friends'});
    this.footer.append(friendBtn);
    for(const [key,label,x,tab,tid] of [
      ['chrome.socialIcon','Sự kiện & Giftcode',615,'daily','m8-nav-events'],
      ['chrome.questIcon','Nhiệm vụ ngày',649,'quests','m8-nav-quests']]) {
      const button=this.imageButton('public.settings',label,()=>openEventsDialog(this,tab),x,10,{width:26,height:26,testId:tid}),icon=this.assets.get(key);
      button.append(place(assetImage(icon,''),(26-icon.width)/2,(26-icon.height)/2,icon.width,icon.height));this.footer.append(button);
    }
    this.settings.textContent='';this.settings.className='m8-button m8-image-button';this.settings.setAttribute('aria-label','Cài đặt');
    this.settings.append(assetImage(this.assets.get('public.settings'),''),place(assetImage(this.assets.get('public.settingsIcon'),''),-2,-2,30,30));
    this.footer.append(place(this.settings,686,10,26,26),this.exit);
    this.bottomBar=element('div',null,'m81-bottom-bar');
    this.bottomBarMiddle=this.art('chrome.bar_02',38,0,{width:923,height:64});this.bottomBarRight=this.art('chrome.bar_03',961,0);
    this.bottomBar.append(this.art('chrome.bar_01',0,0),this.bottomBarMiddle,this.bottomBarRight);this.stage.insertBefore(this.bottomBar,this.footer);this.resize();
  }

  async navigate(screen) {
    if(!this.loaded)return;
    if(this.state?.play.phase==='room'&&this.pveRoomController?.interactionLocked
        &&screen!=='room'&&this.state?.phase==='ready')return;
    const rankedConfirmWaiting=this.state?.play.phase==='room'&&this.state?.multiplayer?.room?.ranked&&this.state?.multiplayer?.room?.phase==='waiting';
    if(screen==='lobby'&&outsideModalScreen(this.screen)&&['hall','pve'].includes(this.underlayScreen)&&this.state?.play.phase==='lobby')screen=this.underlayScreen;
    if(screen==='lobby'&&this.state?.play.phase==='room'&&!rankedConfirmWaiting)screen='room';
    if(this.state?.phase==='ready'&&['room','selecting','loading','scene'].includes(this.state.play.phase)
      &&!['room','selecting','loading'].includes(screen)) {
      if(this.state.play.phase==='room'&&['garage','crystals','inventory','shop','profile','military','leaderboard','guild','companions','pve','mailbox'].includes(screen)) {}
      else return;
    }
    if(this.screen===screen)return;
    const previousScreen=this.screen,modal=outsideModalScreen(screen);
    if(this.pveRoomController&&!modal&&screen!=='room'){
      this.pveRoomController.dispose();this.pveRoomController=null;
    }
    if(this.pvePageController&&!modal&&screen!=='pve'){
      this.pvePageController.dispose();this.pvePageController=null;
    }
    // Keep both display containers in place. Moving a live custom SWF element
    // invokes disconnectedCallback even during a synchronous DOM reparent.
    // Swapping the containers' roles preserves the movie and its playback.
    const restoreUnderlay=!modal&&this.underlayScreen===screen&&this.underlay.childNodes.length>0;
    // Preserve the live chapter controller together with its DOM. Rebuilding
    // it on every companion/shop close would lose the selected chapter and
    // leave stale buttons attached to an already-disposed controller.
    if(modal&&previousScreen==='pve'){
      this.pvePageController=this.controller;this.controller=null;
    }
    this.controller?.dispose();this.controller=null;this.loadingView?.dispose();this.loadingView=null;this.selectionInfo?.dispose();this.selectionInfo=null;this.selectionExtras?.dispose();this.selectionExtras=null;this.selectionTileCleanups=[];this.createShade=null;this.createConfirm=null;this.findShade=null;this.eventsShade=null;this.friendsShade=null;
    if(modal&&['lobby','hall','room','pve'].includes(previousScreen)){
      this.modalReturnFocus=document.activeElement;
      this.underlayStage=outsideStageSize(previousScreen);this.underlayScreen=previousScreen;
      [this.content,this.underlay]=[this.underlay,this.content];
    }else if(!modal){
      if(restoreUnderlay){
        this.content.replaceChildren();
        [this.content,this.underlay]=[this.underlay,this.content];
      }else this.underlay.replaceChildren();
      this.underlayStage=null;this.underlayScreen=null;
    }
    this.content.className='m8-content';this.content.hidden=false;this.content.inert=false;
    this.underlay.className='m83-underlay';this.underlay.inert=true;
    this.underlay.hidden=!modal||!this.underlayScreen;this.modalShade.hidden=!modal;
    this.host.dataset.modalOutside=String(modal);
    this.screen=screen;this.menuAudio.setScreen(screen,this.state?.play?.phase);this.dialogStage=null;this.resize();this.lastKey='';const token=++this.screenToken;
    this.host.dataset.screen=screen;if(!restoreUnderlay)this.content.replaceChildren();
    this.updateChrome(screen);
    if(screen==='login')this.buildLogin();
    if(screen==='lobby'&&!restoreUnderlay)this.buildLobby();
    if(screen==='hall'&&!restoreUnderlay)this.buildHall();
    if(screen==='room'&&!restoreUnderlay)this.buildRoom();
    if(screen==='selecting')this.buildSelection();
    if(screen==='loading')this.buildLoading();
    try {
      if(screen==='garage'||screen==='crystals') {
        const module=await import(screen==='garage'?'./m8_garage.js':'./m8_crystals.js');
        if(this.screenToken!==token)return;
        const Constructor=screen==='garage'?module.M8Garage:module.M8Crystals;
        this.controller=new Constructor({host:this.content,client:this.client,
          catalog:screen==='garage'?this.assets.garage:this.assets.crystals,assets:this.assets,run:this.run,onClose:()=>this.navigate('lobby'),onLevelUp:()=>this.menuAudio.effect('levelUp'),onStageSize:size=>{this.dialogStage=size;this.resize();}});
      } else if(screen==='companions'||screen==='pve'){
        const Constructor=screen==='pve'?M81314Pve:(await import('./m81314_companions.js')).M81314Companions;
        if(this.screenToken!==token)return;
        if(screen==='pve'&&restoreUnderlay&&this.pvePageController){
          this.controller=this.pvePageController;this.pvePageController=null;
        }else this.controller=new Constructor({host:this.content,client:this.client,assets:this.assets,
          catalog:this.assets.pve,run:this.run,onClose:()=>this.navigate('lobby')});
      } else if(screen==='mailbox'){
        const {M81329Mailbox}=await import('./m81329_mail_ui.js');if(this.screenToken!==token)return;
        this.controller=new M81329Mailbox({host:this.content,client:this.client,assets:this.assets,onClose:()=>this.navigate('lobby')});
      } else if(screen==='worldboss'){
        this.controller=new M81330WorldBoss({host:this.content,client:this.client,assets:this.assets,run:this.run,
          onClose:()=>this.navigate('lobby'),onInventory:()=>this.navigate('inventory')});
      } else if(['inventory','shop','profile','military','leaderboard','guild'].includes(screen)) {
        const {M8AccountUI}=await import('./m8_account_ui.js');if(this.screenToken!==token)return;
        const accountReturn=['worldboss','hall'].includes(previousScreen)?previousScreen:'lobby';
        this.controller=new M8AccountUI({host:this.content,client:this.client,catalog:this.assets.account,
          assets:this.assets,run:this.run,section:screen,onClose:()=>this.navigate(accountReturn),onSection:section=>{this.screen=section;this.menuAudio.setScreen(section,this.state?.play?.phase);this.host.dataset.screen=section;this.resize();this.updateChrome(section);}});
      }
    } catch(error){if(token===this.screenToken)this.content.append(note(error.message,'error'));}
    if(this.state)this.renderCurrent();
    if(restoreUnderlay&&this.modalReturnFocus?.isConnected)this.modalReturnFocus.focus();
    if(!modal)this.modalReturnFocus=null;
  }
  updateChrome(screen){
    const modal=outsideModalScreen(screen),chromeScreen=modal?this.underlayScreen:screen;
    this.header.hidden=chromeScreen!=='lobby';this.header.inert=modal;
    // RoomFrame.PVE uses the same native bottom toolbar coordinates as PK.
    // Only the chapter/lobby view retains the wide outside bottom dock.
    this.footer.hidden=!['lobby','hall','room','pve'].includes(chromeScreen);this.footer.inert=modal||!!this.pveRoomController?.interactionLocked;
    if(this.exit){const label=chromeScreen==='room'?'Rời phòng':['hall','pve'].includes(chromeScreen)?'Về sảnh':'Đăng xuất';this.exit.setAttribute('aria-label',label);this.exit.title=label;}
    if(this.bottomBar)this.bottomBar.hidden=this.footer.hidden||!['lobby','pve'].includes(chromeScreen);
    this.back.hidden=['hall','garage','inventory','military','crystals','guild','shop','profile','leaderboard'].includes(screen)||!['garage','crystals','inventory','shop','profile','military','leaderboard','guild','hall'].includes(screen);
    for(const node of this.footer.children)node.classList.toggle('selected',node.dataset.screen===screen);
  }
  update(state) {
    if(!state)return;const previous=this.state;this.state=state;
    if(this.settingsScope&&(this.settingsScope.generation!==this.client.generation
        ||this.settingsScope.accountId!==state.accountId||state.phase!=='ready'
        ||this.settingsScope.phase!==state.play.phase))this.closeSettings?.(false);
    this.settingsController?.update(state);
    this.roomInvitations.update();
    this.matchmaking?.update();
    if(!this.loaded)return;
    const phase=state.play.phase;
    const inBattle=phase==='scene'&&state.phase==='ready';
    this.host.hidden=inBattle;this.assets.setEnabled(!inBattle);this.menuAudio.setActive(!inBattle);
    document.body.dataset.m8Battle=inBattle?'true':'false';
    if(state.phase==='ready') {
      const rankedConfirmWaiting=phase==='room'&&state.multiplayer?.room?.ranked&&state.multiplayer?.room?.phase==='waiting';
      if(['room','selecting','loading'].includes(phase)&&phase!==previous?.play.phase&&!rankedConfirmWaiting)this.navigate(phase);
      else if(['login','boot'].includes(this.screen))this.navigate(rankedConfirmWaiting?'hall':(phase==='lobby'?'lobby':phase));
      else if(phase==='lobby'&&previous?.play.phase!=='lobby')this.navigate(isWorldBossScene(previous?.play.scene)?'worldboss':previous?.play.phase==='room'&&previous?.multiplayer?.room?.ranked?'hall':'lobby');
    } else if(['idle','error','disconnected'].includes(state.phase)&&!state.stages.web)this.navigate('login');
    const clock=this.client.lastClock,nativeSeconds=clock?clock.packet.serverTimeSeconds+Math.max(0,performance.now()-clock.receivedAt)/1000:null;
    this.characterChrome.update(state.meta.character,nativeSeconds);
    for(const view of this.currencyViews)view.update(state.meta.character.currency?.[view.key]||0);
    if(this.mailboxButton){
      const unread=Number(state.mailbox?.unread)||0;
      const labelText=unread?`Hòm thư (${unread>99?'99+':unread})`:'Hòm thư';
      this.mailboxButton.setAttribute('aria-label',labelText);
      this.mailboxButton.title=unread?`${labelText} · Bấm để nhận quà tiếp tế`:'Mở hòm thư và nhận quà';
      if(this.mailboxBadge){setText(this.mailboxBadge,unread>99?'99+':String(unread));this.mailboxBadge.hidden=!unread;}
      if(this.mailboxTip)this.mailboxTip.hidden=!unread;
      this.mailboxButton.disabled=state.phase!=='ready'||!!state.play.busy;
    }
    setText(this.status,state.phase==='ready'?(state.play.busy?'Đang chờ server…':''):(state.phase==='idle'?'':(state.message||'')));
    this.status.hidden=!this.status.textContent;
    setText(this.error,state.play.error||'');this.error.hidden=!this.error.textContent;
    this.exit.disabled=busyPhases.has(state.phase);
    this.renderCurrent();
  }
  renderCurrent() {
    const s=this.state;if(!s)return;
    this.controller?.update(s);
    if(this.underlayScreen==='pve')this.pvePageController?.update(s);
    if(this.underlayScreen==='lobby')this.updateLobby();
    if(this.underlayScreen==='room')this.updateRoom();
    if(this.screen==='login') {
      this.loginButton.disabled=busyPhases.has(s.phase);this.loginUser.disabled=this.loginButton.disabled;
      this.loginPassword.disabled=this.loginButton.disabled;return;
    }
    if(this.screen==='lobby')this.updateLobby();
    if(this.screen==='hall')this.updateHall();
    if(this.screen==='room')this.updateRoom();
    if(this.screen==='selecting')this.updateSelection();
    if(this.screen==='loading')this.updateLoading();
    this.syncPveRoomLock();
  }
  syncPveRoomLock(){
    const locked=!!this.pveRoomController?.interactionLocked;
    if(this.footer)this.footer.inert=outsideModalScreen(this.screen)||locked;
    if(this.exit)this.exit.disabled=busyPhases.has(this.state?.phase)||locked;
  }
  buildLogin() {
    const backdrop=element('div',null,'m8-ocean-backdrop');
    backdrop.append(element('div',null,'m8-ocean-glow'),element('div',null,'m8-ocean-grid'));
    this.content.append(backdrop);

    const shell=element('div',null,'m8-ocean-login-shell');

    const hero=element('aside',null,'m8-ocean-hero');
    const logo=zingImg(ZING_UI_REZ.loginLogo,'m8-ocean-logo');
    const islandWrap=element('div',null,'m8-ocean-island-wrap');
    const island=zingImg(ZING_UI_REZ.loginBg,'m8-ocean-island');
    islandWrap.append(island);
    const badge=element('div','BANG BANG HTML5 · ĐẤU TRƯỜNG XANH','m8-ocean-badge');
    const heroDesc=element('p','Lập đội cùng bạn bè, leo rank công bằng 100% người thật, mở khóa full tank & sự kiện hàng ngày.','m8-ocean-hero-desc');
    const chips=element('div',null,'m8-ocean-chips');
    for(const txt of ['PvP & Rank 0 Bot','Sự kiện & Vòng quay','Chat WebSocket Live']){
      chips.append(element('span',txt,'m8-ocean-chip'));
    }
    hero.append(logo,islandWrap,badge,heroDesc,chips);

    const card=element('form',null,'m8-login m8-ocean-card');
    let registerMode=false;
    const tabs=element('div',null,'m8-ocean-tabs');
    const tabLogin=actionButton('Đăng nhập',()=>{if(registerMode)setMode(false);},{className:'m8-ocean-tab is-active'});
    const tabReg=actionButton('Đăng ký mới',()=>{if(!registerMode)setMode(true);},{className:'m8-ocean-tab'});
    tabs.append(tabLogin,tabReg);

    const heading=element('h1','Chào mừng trở lại','m8-ocean-heading');
    const sub=element('p','Nhập tài khoản để kết nối ngay vào sảnh Bang Bang.','m8-ocean-sub');

    let savedUser='';
    try{savedUser=globalThis.localStorage?.getItem('bb_remember_username')||'';}catch{}
    this.loginUser=textInput(savedUser,{placeholder:'Tên tài khoản (3–32 ký tự)',maxLength:32});
    this.loginUser.autocomplete='username';this.loginUser.required=true;this.loginUser.dataset.testid='m8-username';

    const passWrap=element('div',null,'m8-ocean-pass-wrap');
    this.loginPassword=textInput('',{placeholder:'Nhập mật khẩu',type:'password'});
    this.loginPassword.autocomplete='current-password';this.loginPassword.required=true;this.loginPassword.dataset.testid='m8-password';
    const togglePass=actionButton('Hiện',()=>{
      const show=this.loginPassword.type==='password';
      this.loginPassword.type=show?'text':'password';
      togglePass.textContent=show?'Ẩn':'Hiện';
      togglePass.setAttribute('aria-label',show?'Ẩn mật khẩu':'Hiện mật khẩu');
    },{className:'m8-ocean-pass-toggle'});
    togglePass.setAttribute('aria-label','Hiện mật khẩu');
    passWrap.append(this.loginPassword,togglePass);

    const metaRow=element('div',null,'m8-ocean-meta');
    const rememberLabel=element('label',null,'m8-ocean-remember');
    const rememberBox=element('input');rememberBox.type='checkbox';rememberBox.checked=Boolean(savedUser);
    rememberLabel.append(rememberBox,element('span','Ghi nhớ tài khoản'));
    metaRow.append(rememberLabel,element('span','Máy chủ trực tiếp','m8-ocean-status-pill'));

    this.loginButton=actionButton('VÀO GAME NGAY',null,{className:'m8-ocean-submit',testId:'m8-login'});
    this.loginButton.type='submit';
    const footNote=element('p','Tài khoản chưa có sẽ tự động được khởi tạo khi đăng ký.','m8-ocean-footnote');

    const setMode=next=>{
      registerMode=next;
      tabLogin.classList.toggle('is-active',!registerMode);
      tabReg.classList.toggle('is-active',registerMode);
      heading.textContent=registerMode?'Tạo tài khoản mới':'Chào mừng trở lại';
      sub.textContent=registerMode?'Chọn tên nhân vật & mật khẩu để bắt đầu hành trình ngay.':'Nhập tài khoản để kết nối ngay vào sảnh Bang Bang.';
      this.loginButton.textContent=registerMode?'ĐĂNG KÝ & VÀO GAME':'VÀO GAME NGAY';
      this.loginPassword.autocomplete=registerMode?'new-password':'current-password';
      this.loginUser.focus();
    };

    card.append(tabs,heading,sub,field('Tài khoản',this.loginUser),field('Mật khẩu',passWrap),metaRow,this.loginButton,footNote);
    card.onsubmit=event=>{
      event.preventDefault();
      const username=this.loginUser.value.trim(),password=this.loginPassword.value;
      try{
        if(rememberBox.checked&&username)globalThis.localStorage?.setItem('bb_remember_username',username);
        else globalThis.localStorage?.removeItem('bb_remember_username');
      }catch{}
      this.loginPassword.value='';
      this.run(()=>this.client.login(username,password));
    };

    shell.append(hero,card);
    this.content.append(shell);
    this.loginUser.focus();
  }
  buildLobby() {
    this.lobbyKey='';
    this.lobbyEventDots={};

    const islandLayer=element('div',null,'m8-island-stage');
    const islandImg=zingImg('/rez/zh_CN/gui_summer/controls/main/c876236b7af3de7214c114ba461c9576.png','m8-island-map');
    islandLayer.append(islandImg);

    const makeLandmark=({label,normalSrc,hoverSrc,labelSrc,left,top,width,height,labelX=0,labelY=0,labelW=null,labelH=null,className='',testId='',badgeText='',onClick})=>{
      const btn=actionButton('',onClick,{className:`m8-island-landmark ${className}`.trim(),testId,title:label});
      Object.assign(btn.style,{left:`${left}px`,top:`${top}px`,width:`${width}px`,height:`${height}px`});
      if(normalSrc)btn.append(zingImg(normalSrc,'m8-island-art is-normal'));
      if(hoverSrc)btn.append(zingImg(hoverSrc,'m8-island-art is-hover'));
      if(labelSrc){
        const tag=zingImg(labelSrc,'m8-island-tag-img');
        Object.assign(tag.style,{left:`${labelX}px`,top:`${labelY}px`});
        if(labelW)tag.style.width=`${labelW}px`;
        if(labelH)tag.style.height=`${labelH}px`;
        btn.append(tag);
      }else if(badgeText){
        const badge=element('span',badgeText,'m8-island-tag-pill');
        Object.assign(badge.style,{left:`${labelX}px`,top:`${labelY}px`});
        btn.append(badge);
      }
      return btn;
    };

    const bossShip=makeLandmark({
      label:'Boss Thế Giới',left:286,top:48,width:152,height:92,
      testId:'m30-nav-worldboss',className:'is-ship-hotspot',onClick:()=>this.navigate('worldboss'),
    });

    islandLayer.append(
      makeLandmark({
        label:'Bảng Anh Hùng · Xếp hạng',left:156,top:62,width:124,height:126,
        labelSrc:'/rez/zh_CN/gui_summer/controls/main/7407d73f38c4847d0e844b93f506cce6.png',
        labelX:16,labelY:16,labelW:84,labelH:32,testId:'m81-leaderboard',
        onClick:()=>this.navigate('leaderboard'),
      }),
      bossShip,
      makeLandmark({
        label:'Đấu Trường (So Tài & Xếp Hạng)',left:446,top:118,width:200,height:180,
        normalSrc:'/rez/zh_CN/gui_summer/controls/main/fe8397bf3903820636e70863b5cd335a.png',
        hoverSrc:'/rez/zh_CN/gui_summer/controls/main/ca0ff60fdbadd0e2e806ff885561b6fa.png',
        labelSrc:'/rez/zh_CN/gui_summer/controls/main/757da950c74c65958bb15071aa25f724.png',
        labelX:-14,labelY:46,labelW:96,labelH:26,testId:'m8-pvp',
        onClick:()=>{this.hallKind='normal';return this.navigate('hall');},
      }),
      makeLandmark({
        label:'Trung Tâm Hoạt Động & Sự Kiện',left:690,top:92,width:250,height:200,
        normalSrc:'/rez/zh_CN/gui_summer/controls/main/3cbc660d83f5c2bffa916ece1a7f5b08.png',
        hoverSrc:'/rez/zh_CN/gui_summer/controls/main/a9f8831f50e9b89d50ce892ca29cf9d3.png',
        labelSrc:'/rez/zh_CN/gui_summer/controls/main/687d89ed69cdf1196ecdda5bfea42807.png',
        labelX:76,labelY:162,labelW:94,labelH:26,testId:'m8-island-events',
        onClick:()=>openEventsDialog(this,'daily'),
      }),
      makeLandmark({
        label:'Guild / Bang Hội',left:144,top:234,width:170,height:160,
        labelSrc:'/rez/zh_CN/gui_summer/controls/main/deba6e13544ef8ff727cb9b8d3b574c5.png',
        labelX:56,labelY:12,labelW:54,labelH:22,testId:'m8-nav-guild',
        onClick:()=>this.navigate('guild'),
      }),
      makeLandmark({
        label:'Cửa Hàng Bang Bang',left:490,top:340,width:150,height:150,
        normalSrc:'/rez/zh_CN/gui_summer/controls/main/e8e40d61a82c91cc4c62d892a1dd8b8a.png',
        hoverSrc:'/rez/zh_CN/gui_summer/controls/main/4750ccc4b5d2977b72806c376b4c8bbd.png',
        labelSrc:'/rez/zh_CN/gui_summer/controls/main/71d9e71c26a04a1644937f293b9d7c48.png',
        labelX:-12,labelY:22,labelW:54,labelH:22,testId:'m8-island-shop',
        onClick:()=>this.navigate('shop'),
      }),
      makeLandmark({
        label:'Phụ Bản (PvE)',left:694,top:314,width:220,height:200,
        normalSrc:'/rez/zh_CN/gui_summer/controls/main/abda600b612a30d92a3c16af00e91ad3.png',
        hoverSrc:'/rez/zh_CN/gui_summer/controls/main/f93b114eb3e966d9d548d173ac1f331a.png',
        labelSrc:'/rez/zh_CN/gui_summer/controls/main/dc0fc5655ad38d463e11d35b0b9e38bd.png',
        labelX:-8,labelY:86,labelW:68,labelH:22,testId:'m81314-nav-pve',
        onClick:()=>this.navigate('pve'),
      }),
    );

    // Clear previous stage-mounted Lobby HUD layer & dock chat bar before rebuilding
    this.lobbyHud?.remove();
    this.lobbyDockChat?.remove();

    const hudLayer=element('div',null,'m8-lobby-hud-layer');
    this.lobbyHud=hudLayer;

    const makeIconBtn=(item,baseCls)=>{
      const onClick=()=>{
        if(item.action==='friends')return openOnlineFriendsDialog(this);
        if(item.action==='worldboss')return this.navigate('worldboss');
        if(item.action==='casual'){this.hallKind='normal';return this.navigate('hall');}
        return openEventsDialog(this,item.tab);
      };
      const btn=actionButton('',onClick,{className:baseCls,testId:item.testId||(item.tab?`m8-lobby-event-${item.tab}`:''),title:item.label});
      const ico=zingImg(item.icon,`${baseCls}-ico`);
      ico.addEventListener('error',()=>{const s=element('span',item.fallback||'⭐');s.style.fontSize='20px';ico.replaceWith(s);},{once:true});
      btn.append(ico);
      if(item.labelImg)btn.append(zingImg(item.labelImg,`${baseCls}-lbl`));
      else btn.append(element('span',item.label,`${baseCls}-txt`));
      if(item.tab&&!this.lobbyEventDots[item.tab]){
        const dot=element('span',null,'m8-lobby-event-dot');dot.hidden=true;
        this.lobbyEventDots[item.tab]=dot;
        btn.append(dot);
      }
      return btn;
    };

    // Left vertical rail (N.VỤ, VIP, Đ.D NGÀY, VÒNG QUAY BÍ ẨN)
    const leftRail=element('nav',null,'m8-lobby-left-rail');
    leftRail.setAttribute('aria-label','Lối tắt nhanh');
    for(const item of LOBBY_EVENT_BUTTONS)if(item.placement==='left')leftRail.append(makeIconBtn(item,'m8-lobby-rail-btn'));

    // Top-right 7-item Event Bar directly under Wallet
    const eventBar=element('nav',null,'m8-lobby-event-bar');
    eventBar.setAttribute('aria-label','Sự kiện và phúc lợi');
    for(const item of LOBBY_EVENT_BUTTONS)if(item.placement==='top')eventBar.append(makeIconBtn(item,'m8-lobby-event-btn'));

    // Right vertical rail (ĐỔI, VUI ĐỔI THƯỞNG, SỔ TAY HUẤN LUYỆN)
    const rightRail=element('nav',null,'m8-lobby-right-rail');
    rightRail.setAttribute('aria-label','Tính năng mở rộng');
    for(const item of LOBBY_EVENT_BUTTONS)if(item.placement==='right')rightRail.append(makeIconBtn(item,'m8-lobby-rail-btn'));

    // Warning Strip + 5-Tab Translucent Chat + Bottom-Dock Chat Bar
    const {chatWrap,dockBar}=this.buildLobbyChatBox();
    this.lobbyDockChat=dockBar;

    hudLayer.append(leftRail,eventBar,rightRail,chatWrap);
    this.stage.insertBefore(hudLayer,this.header);
    this.stage.insertBefore(dockBar,this.footer);
    this.content.append(islandLayer);
    this.resize();
  }
  buildLobbyChatBox() {
    const chatWrap=element('section',null,'m8-lobby-chat-wrap');
    chatWrap.setAttribute('aria-label','Chat thế giới và thông báo');

    const banner=element('div',null,'m8-lobby-notice-bar');
    const warnIcon=element('span','!','m8-lobby-notice-ico');
    banner.append(
      warnIcon,
      element('span','CẢNH BÁO :','m8-lobby-notice-badge'),
      element('span','KHÔNG VÀO LINK LẠ NHẬN TANK/XU · CODE: BANGBANGAE · PVP & RANK 0 BOT','m8-lobby-notice-text'),
    );

    const box=element('div',null,'m8-lobby-chat-box');
    let scope='all';
    const tabsRow=element('div',null,'m8-lobby-chat-tabs');
    const bodyRow=element('div',null,'m8-lobby-chat-body');
    const toolsCol=element('div',null,'m8-lobby-chat-tools');
    const log=element('div',null,'m8-lobby-chat-log');
    log.setAttribute('role','log');

    const emptyCopy={
      all:'Kênh Thế Giới đã mở! Nhập tin nhắn bên dưới để trò chuyện.',
      room:'Vào Đấu Trường hoặc tạo phòng để chat kênh Phòng.',
      team:'Kênh Đội sẵn sàng!',
      guild:'Vào mục Guild trên đảo để xem & trò chuyện cùng Bang hội.',
      whisper:'Chọn người chơi từ Bạn Bè để nhắn tin riêng.',
    };
    const scopeLabels={all:'Thế Giới',room:'Phòng',team:'Đội',guild:'Bang hội',whisper:'Chat riêng'};

    const renderMessages=()=>{
      const channelQuery=scope==='team'?'team':'all';
      const rows=liveChat.messagesFor(channelQuery);
      if(['room','guild','whisper'].includes(scope)||!rows.length){
        log.replaceChildren(element('div',emptyCopy[scope]||emptyCopy.all,'m8-lobby-chat-empty'));
        return;
      }
      const stick=log.scrollHeight-log.scrollTop-log.clientHeight<28;
      const frag=document.createDocumentFragment();
      for(const msg of rows.slice(-40)){
        const row=element('div',null,'m84-chat-row');
        const isTm=String(msg.channel||'').includes('team:')||String(msg.channel||'').startsWith('battle:')||String(msg.channel||'').startsWith('team:');
        const tag=element('span',msg.system?'[Hệ thống]':isTm?'[Đội]':'[Tổng]',`m84-chat-tag${msg.system?' is-sys':isTm?' is-team':''}`);
        row.append(tag);
        if(!msg.system)row.append(element('span',`${msg.sender}:`, `m84-chat-sender${msg.vipLevel>0?' is-vip':''}`));
        row.append(document.createTextNode(msg.text));
        frag.append(row);
      }
      log.replaceChildren(frag);
      if(stick)log.scrollTop=log.scrollHeight;
    };

    const tabBtns=[];
    const channelLabel=element('span','Thế Giới');
    for(const [id,label] of [['all','Tổng'],['room','Phòng'],['team','Đội'],['guild','Bang hội'],['whisper','Chat riêng']]){
      const tb=actionButton(label,()=>{
        scope=id;
        for(const b of tabBtns)b.node.classList.toggle('is-active',b.id===scope);
        channelLabel.textContent=scopeLabels[scope]||'Thế Giới';
        renderMessages();
      },{className:`m8-lobby-chat-tab${scope===id?' is-active':''}`});
      tabBtns.push({id,node:tb});
      tabsRow.append(tb);
    }

    for(const [sym,tip,fn] of [
      ['▲','Cuộn lên',()=>{log.scrollTop=Math.max(0,log.scrollTop-48);}],
      ['▼','Cuộn xuống',()=>{log.scrollTop=Math.min(log.scrollHeight,log.scrollTop+48);}],
      ['⤓','Xuống cuối',()=>{log.scrollTop=log.scrollHeight;}],
      ['💬','Mở khung nhập chat',()=>{input.focus();}],
    ]){
      toolsCol.append(actionButton(sym,fn,{className:'m8-lobby-chat-tool',title:tip}));
    }
    bodyRow.append(toolsCol,log);
    box.append(tabsRow,bodyRow);
    chatWrap.append(banner,box);

    // Dock-integrated chat input bar aligned on bottom-left white dock bar
    const dockBar=element('div',null,'m8-lobby-dock-input');
    const scopeBtn=actionButton('',()=>{
      scope=scope==='team'?'all':'team';
      for(const b of tabBtns)b.node.classList.toggle('is-active',b.id===scope);
      channelLabel.textContent=scope==='team'?'Đội':'Thế Giới';
      renderMessages();
    },{className:'m8-lobby-dock-scope',title:'Đổi kênh chat Thế Giới / Đội'});
    scopeBtn.append(channelLabel,element('span','▲','m8-lobby-dock-caret'));

    const input=textInput('',{maxLength:120,placeholder:'Enter để chat…'});
    this.lobbyDockInput=input;
    input.className='m8-lobby-chat-input';
    input.setAttribute('aria-label','Chat thế giới');
    const send=()=>{
      const text=input.value.trim();
      if(!text)return;
      input.value='';
      liveChat.send(scope==='team'?'team':'world',text);
      input.blur();
    };
    input.addEventListener('keydown',e=>{
      if(e.key==='Enter'){e.preventDefault();e.stopPropagation();send();}
      else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();input.value='';input.blur();}
    });
    const sendBtn=actionButton('↵',send,{className:'m8-lobby-dock-send',title:'Gửi tin nhắn'});
    const extras=element('div',null,'m8-lobby-dock-extras');
    this.lobbyDockExtras=extras;
    for(const [sym,tip,fn] of [
      ['👥','Bạn bè & Online',()=>openOnlineFriendsDialog(this)],
      ['🎁','Nhận Giftcode & Quà',()=>openEventsDialog(this,'daily')],
      ['📜','Nhiệm Vụ Ngày',()=>openEventsDialog(this,'quests')],
      ['💬','Nhập tin nhắn',()=>input.focus()],
    ]){
      extras.append(actionButton(sym,fn,{className:'m8-lobby-dock-mini',title:tip}));
    }
    dockBar.append(scopeBtn,input,sendBtn,extras);

    const unsub=liveChat.subscribe(()=>{if(!box.isConnected){unsub();return;}renderMessages();});
    renderMessages();
    return {chatWrap,dockBar};
  }
  updateLobby() {
    const ev=this.state?.events;
    if(ev&&this.lobbyEventDots){
      if(this.lobbyEventDots.checkin)this.lobbyEventDots.checkin.hidden=!((!ev.checked_days?.includes(ev.today_day))||ev.milestones?.some(m=>m.ready&&!m.claimed));
      if(this.lobbyEventDots.newbie)this.lobbyEventDots.newbie.hidden=!ev.newbie_days?.some(d=>d.unlocked&&!d.claimed);
      if(this.lobbyEventDots.daily)this.lobbyEventDots.daily.hidden=!ev.online_tiers?.some(t=>t.ready&&!t.claimed);
      if(this.lobbyEventDots.wheel)this.lobbyEventDots.wheel.hidden=!(ev.spins_left>0);
      if(this.lobbyEventDots.quests)this.lobbyEventDots.quests.hidden=!ev.quests?.some(q=>q.done&&!q.claimed);
    }
    const tank=selectedPrimaryTank(this.state.meta),key=JSON.stringify(tank);
    if(this.lobbyKey===key)return;this.lobbyKey=key;
    if(this.headerTankPortrait)this.headerTankPortrait.replaceChildren(this.assets.portraitForTank(tank,{size:54,animate:true}));
    if(this.headerTankLv)setText(this.headerTankLv,`LV.${tank?.level||1}`);
  }
  buildHall() {return buildNativeHall(this);}
  showCreateRoom() {
    if(this.createShade||this.state?.play.busy||this.state?.multiplayer?.queue.active)return;
    const isRankedHall=this.hallKind==='ranked';
    const shade=place(element('div',null,'m81-create-shade'),0,0,1018,618);this.createShade=shade;
    for(const child of this.content.children)child.inert=true;
    const close=()=>{if(this.state?.play.busy)return;shade.remove();this.createShade=null;for(const child of this.content.children)child.inert=false;this.createButton.focus();};
    const panel=createNativePanel({assets:{...this.assets.ui.assets,...this.assets.panels.assets},width:516,height:420,kind:'box1',state:'CONFIRM',
      close:{asset:'public.close',x:462,y:15,label:'Đóng'},onClose:close});
    place(panel.root,251,90,516,420);shade.append(panel.root);shade.setAttribute('role','dialog');shade.setAttribute('aria-modal','true');shade.setAttribute('aria-label','Tạo đội');
    const title=this.assets.get('hall.title_createroom_t');panel.content.append(place(assetImage(title,''),(516-title.width)/2,18));
    const setup=this.state.play.setup;
    const defaultName=`Room của ${this.state.meta?.character?.name||'Chiến Binh'}`;
    this.roomNameInput=textInput(defaultName,{maxLength:32,placeholder:'Nhập tên phòng'});
    this.roomNameInput.dataset.testid='m8-create-room-name';
    this.roomPassCheck=element('input',null,'m8-bangbang-pass-check');this.roomPassCheck.type='checkbox';
    this.roomPassInput=textInput('',{maxLength:6,placeholder:'Mật mã (số)',type:'password'});
    this.roomPassInput.inputMode='numeric';this.roomPassInput.disabled=true;
    this.roomPassCheck.addEventListener('change',()=>{
      this.roomPassInput.disabled=!this.roomPassCheck.checked;
      if(this.roomPassCheck.checked)this.roomPassInput.focus();else this.roomPassInput.value='';
    });
    const passRow=element('div',null,'m8-bangbang-pass-row');
    const passLabel=element('label',null,'m8-bangbang-pass-toggle');
    passLabel.append(this.roomPassCheck,element('span','Cần mật mã'));
    passRow.append(passLabel,this.roomPassInput);

    let playMode=isRankedHall?'random':'free';
    const modeRow=element('div',null,'m8-bangbang-mode-row');
    const btnRandom=actionButton('NGẪU NHIÊN',()=>{playMode='random';syncPlayMode();},{className:'m8-bangbang-mode-pill'});
    const btnFree=actionButton('ĐẤU TỰ DO',()=>{playMode='free';syncPlayMode();},{className:'m8-bangbang-mode-pill'});
    if(isRankedHall)modeRow.append(btnRandom); else modeRow.append(btnRandom,btnFree);

    const mapOptions=(isRankedHall?PK_MAPS.filter(m=>m.mode!=='test_desert'):PK_MAPS).map(map=>({value:map.mode,label:`${map.group} · ${map.name}`}));
    const defaultMode=(isRankedHall&&setup?.mode==='test_desert')?'pk_robo':(isPKMode(setup?.mode)?setup.mode:'pk_robo');
    this.pkMapSelect=selectInput(mapOptions,defaultMode);
    this.pkMapSelect.dataset.testid='m89-pk-map';
    const form=place(element('div',null,'m81-create-form m811-create-form m81337-create-form'),32,62,452,290);
    const modeNote=note('');modeNote.setAttribute('role','status');
    let training=false;
    const syncPlayMode=()=>{
      btnRandom.classList.toggle('is-active',playMode==='random');
      btnFree.classList.toggle('is-active',playMode==='free');
      if(playMode==='random'){
        const candidates=PK_MAPS.filter(m=>m.mode!=='test_desert');
        if(candidates.length)this.pkMapSelect.value=candidates[Math.floor(Math.random()*candidates.length)].mode;
        this.pkMapSelect.dispatchEvent(new Event('change'));
      }
    };
    const syncMode=()=>{
      training=this.pkMapSelect.value==='test_desert';
      setText(modeNote,isRankedHall?'Tạo phòng đội Rank Người vs Người (1v1–5v5, không bot). Mời bạn bè hoặc dùng Tìm đội để vào phòng.'
        :training?'Chế độ tập luyện solo: 5 bia tank Lv6 đứng yên để thử kỹ năng. Không giới hạn thời gian.'
        :'Đấu Người vs Người (1v1–5v5, không bot). Tạo phòng xong có thể đổi phe, khóa mật mã hoặc mời bạn vào cùng.');
    };
    this.pkMapSelect.addEventListener('change',syncMode);syncPlayMode();syncMode();
    const topPair=element('div',null,'m81337-create-pair');
    topPair.append(field('TÊN ROOM',this.roomNameInput),field('MẬT MÃ',passRow));
    form.append(topPair,field('CHỌN CHẾ ĐỘ',modeRow),field('Chế độ và bản đồ',this.pkMapSelect),modeNote);
    this.createConfirm=this.imageButton('flow.button_window_green','Tạo Room',()=>this.run(async()=>{
      const generation=this.client.generation,accountId=this.state.accountId,token=this.screenToken;
      const saved=await this.client.saveBotSetup({mode:this.pkMapSelect.value,allies:[],
        enemies:training?[6,6,6,6,6]:[],quanvu_execute_hint:!!this.state.play.setup?.quanvu_execute_hint,
        bot_guild:false,bot_crystals:false,bot_military:false,bot_ai:'legacy',
        bot_ai_allies:'legacy',bot_ai_enemies:'legacy'});
      if(saved===null||generation!==this.client.generation||accountId!==this.state.accountId||token!==this.screenToken||this.createShade!==shade||this.state.phase!=='ready'||this.state.play.phase!=='lobby')return;
      const roomName=this.roomNameInput.value.trim()||defaultName;
      const password=this.roomPassCheck.checked?this.roomPassInput.value.replace(/\D/g,''):'';
      await this.client.createRoom({roomType:isRankedHall?9:1,name:roomName,password});
    }),185,362,{width:146,height:42,className:'m8-zing-create-confirm',testId:'m8-create-room'});
    this.createConfirm.append(zingImg(ZING_UI_REZ.wordCreateRoom,'m8-zing-create-word'));
    panel.content.append(form,this.createConfirm);
    shade.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();close();}});this.content.append(shade);this.roomNameInput.focus();
  }
  updateHall() {return updateNativeHall(this);}
  buildRoom() {
    if(this.state?.play.room?.roomType===4){
      this.pveRoomController?.dispose();
      this.pveRoomController=new M81314Pve({host:this.content,client:this.client,assets:this.assets,
        catalog:this.assets.pve,run:this.run,onCompanions:()=>this.navigate('companions'),
        onNavigate:screen=>this.navigate(screen),
        onInteractionLock:()=>this.syncPveRoomLock(),
        onClose:()=>this.run(()=>this.client.leaveRoom())});
      return;
    }
    return buildNativeRoom(this);
  }
  updateRoom() {return this.state?.play.room?.roomType===4?this.pveRoomController?.update(this.state):updateNativeRoom(this);}
  buildSelection() {
    this.content.append(this.art('selection.background',-8,-8));
    this.selectionLeft=place(element('div',null,'m8-selection-roster'),2,36,178,490);
    this.selectionRight=place(element('div',null,'m8-selection-roster'),820,36,178,490);
    this.selectionClock=place(element('strong','60','m8-selection-clock'),257,23,142,30);
    this.selectionEnemyClock=place(element('strong','60','m8-selection-clock'),604,22,142,30);
    this.selectionAllyArrow=this.art('selection.allyArrow',210,17);
    this.selectionEnemyArrow=this.art('selection.enemyArrow',738,17);
    this.content.append(this.selectionAllyArrow,this.selectionEnemyArrow,this.selectionEnemyClock,
      place(element('strong','Ta','m81-selection-team-label'),0,1,204,26),place(element('strong','Địch','m81-selection-team-label'),796,1,204,26));
    this.selectionCategory=4;this.selectionCategories=[];
    for(const [i,category] of SELECTION_CATEGORIES.entries()){
      const button=this.imageButton('selection.'+category.key+(category.id===4?'Active':''),category.label,()=>{this.selectionCategory=category.id;this.selectionGridKey='';this.selectionGrid.scrollTop=0;this.updateSelection();},234+i*93,59,{testId:'m81-selection-category-'+category.id});
      this.selectionCategories.push({button,category});this.content.append(button);
    }
    this.selectionSearch=place(textInput('',{placeholder:'Tìm tank…',maxLength:40}),610,61,154,27);
    this.selectionSearch.dataset.testid='m8-selection-search';this.selectionSearch.oninput=()=>{this.selectionGridKey='';this.updateSelection();};
    this.selectionGrid=place(element('div',null,'m8-selection-grid'),238,104,526,296);
    this.selectionWindow=element('div',null,'m8-selection-window');this.selectionGrid.append(this.selectionWindow);
    this.selectionGrid.onscroll=()=>this.renderSelectionTiles();
    this.selectionMap=place(assetImage(this.assets.m3.maps[String(this.state?.flow?.mapId)]?.preview,mapName(this.state?.flow?.mapId)),230,438,152,68);
    this.content.append(this.selectionMap,this.art('selection.mapCover',222,430),this.art('selection.battleAttributes',392,428));
    this.selectionDetail=element('div',null,'sr-only');
    this.confirm=this.imageButton('selection.confirm','Xuất chiến',()=>this.run(()=>this.client.confirmTank()),641,442,
      {testId:'m8-confirm'});
    this.confirmLabel=place(assetImage(this.assets.ui.assets['selection.confirmed'],''),15,8,106,36);this.confirm.append(this.confirmLabel);
    this.cancel=place(actionButton('Về sảnh',()=>this.run(()=>this.client.leaveRoom()),{testId:'m8-cancel-selection'}),640,516,136,32);
    this.content.append(this.selectionLeft,this.selectionRight,this.selectionClock,this.selectionSearch,this.selectionGrid,this.selectionDetail,this.confirm,this.cancel,
      place(note('Lựa chọn chỉ dùng cho trận này.'),240,530,350,26));
    this.selectionInfo=createSelectionTankInfo({host:this.content,assets:this.assets});this.selectionTileCleanups=[];
    this.selectionExtras=createSelectionExtras({host:this.content,client:this.client,assets:this.assets,run:this.run});
    this.selectionGridKey='';
  }
  updateSelection() {
    const s=this.state,selection=s.play.selection;if(!selection)return;
    const preview=this.assets.m3.maps[String(s.flow.mapId)]?.preview;
    if(preview&&this.selectionMap.getAttribute('src')!==preview.url)this.selectionMap.src=preview.url;
    this.selectionMap.alt=mapName(s.flow.mapId);
    const loadingRosterKey=JSON.stringify(s.flow.roster);
    if(this.loadingPreloadKey!==loadingRosterKey){this.loadingPreloadKey=loadingRosterKey;preloadLoadingRoster(this.assets,s);}
    this.selectionExtras?.update(s);
    const locked=s.flow.lockedAccountIds.includes(s.accountId),disabled=!!s.play.busy||locked;
    const query=this.selectionSearch.value.toLocaleLowerCase('vi');
    const gridKey=JSON.stringify([s.meta.tanks,selection.selectedTankId,disabled,query,this.selectionCategory]);
    if(gridKey!==this.selectionGridKey) {
      this.selectionGridKey=gridKey;
      this.selectionItems=selectionTanks(s.meta.tanks,this.assets.garage,this.selectionCategory,query);
      this.selectionWindow.style.height=`${Math.ceil(this.selectionItems.length/5)*102}px`;
      if(this.selectionQuery!==query){this.selectionQuery=query;this.selectionGrid.scrollTop=0;}
      this.selectionTileKey='';this.renderSelectionTiles();
      const selected=s.meta.tanks.find(t=>t.tankId===selection.selectedTankId);
      this.selectionDetail.replaceChildren(element('div',`${this.assets.tankName(selection.selectedTankId)}\nLv.${selected?.level||1}${locked?' · Đã chốt':''}`));
    }
    const rosterKey=JSON.stringify([s.flow.roster,s.flow.lockedAccountIds]);
    if(rosterKey!==this.lastKey) {
      this.lastKey=rosterKey;
      const ownCamp=s.flow.roster.find(c=>c.accountId===s.accountId)?.camp||1;
      for(const [camp,host] of [[ownCamp,this.selectionLeft],[3-ownCamp,this.selectionRight]]) {
        host.replaceChildren(...s.flow.roster.filter(c=>c.camp===camp).map(c=>{
          const card=element('article',null,'m8-selection-player');
          card.style.backgroundImage=`url("${this.assets.ui.assets[c.accountId===s.accountId?'selection.selfPlayer':camp===1?'selection.bluePlayer':'selection.redPlayer'].url}")`;
          const head=this.assets.selectionHeadForTank(c,{animate:true});
          if(head){head.classList.add('m81-selection-head');card.append(place(head,0,0));}
          else {card.dataset.headFallback='native-swf-or-missing';card.append(place(this.assets.portraitForTank(c,{size:98}),40,0,98,98));}
          card.append(place(element('strong',c.name),2,74,174,22));
          if(s.flow.lockedAccountIds.includes(c.accountId)){const cover=this.art('selection.gridCover',0,0);card.append(cover,place(element('span','✓ Đã chốt','m81-selection-locked'),12,33,154,25));}
          return card;
        }));
      }
    }
    for(const {button,category} of this.selectionCategories){button.firstChild.src=this.assets.ui.assets['selection.'+category.key+(category.id===this.selectionCategory?'Active':'')].url;button.setAttribute('aria-pressed',String(category.id===this.selectionCategory));}
    const confirmAsset=this.assets.ui.assets[locked?'selection.alreadyOn':'selection.confirmed'];this.confirmLabel.src=confirmAsset.url;Object.assign(this.confirmLabel.style,{left:(136-confirmAsset.width)/2+'px',top:(58-confirmAsset.height)/2-3+'px',width:confirmAsset.width+'px',height:confirmAsset.height+'px'});
    this.confirm.disabled=disabled;this.cancel.disabled=!!s.play.busy;this.updateCountdown();
  }
  renderSelectionTiles() {
    if(this.screen!=='selecting'||!this.selectionItems)return;
    const s=this.state,selectedId=s.play.selection?.selectedTankId;
    const disabled=!!s.play.busy||s.flow.lockedAccountIds.includes(s.accountId);
    const firstRow=Math.max(0,Math.floor(this.selectionGrid.scrollTop/102)-1);
    const start=firstRow*5,end=Math.min(this.selectionItems.length,(firstRow+5)*5);
    const key=`${this.selectionGridKey}|${start}:${end}`;if(key===this.selectionTileKey)return;this.selectionTileKey=key;
    for(const cleanup of this.selectionTileCleanups||[])cleanup();this.selectionTileCleanups=[];
    this.selectionWindow.replaceChildren(...this.selectionItems.slice(start,end).map((tank,offset)=>{
      const index=start+offset,selected=tank.tankId===selectedId;
      const button=actionButton('',()=>this.run(()=>this.client.selectTank(tank.tankId)),
        {disabled,className:'m8-select-tank'+(selected?' selected':''),title:this.assets.tankName(tank.tankId),testId:'m8-select-'+tank.tankId});
      button.dataset.tankId=String(tank.tankId);button.setAttribute('aria-pressed',String(selected));
      place(button,index%5*102,Math.floor(index/5)*102,96,96);
      button.style.backgroundImage=`url("${this.assets.ui.assets[selected?'selection.tileSelected':'selection.tileUnselected'].url}")`;
      const level=Math.max(1,Math.min(11,Math.trunc(Number(tank.level)||1)));
      button.setAttribute('aria-label',`${this.assets.tankName(tank.tankId)} · Lv.${level}`);
      button.append(this.assets.portraitForTank(tank,{size:96}));
      // TileTankRenderer: TkLvSimImg, horizontalCenter=0, y=2, above AvatarView.
      const levelArt=this.assets.get(`chrome.tankLevel${level}`);
      if(levelArt)button.append(place(assetImage(levelArt,`Lv.${level}`,'m8135-selection-level'),(96-levelArt.width)/2,2,levelArt.width,levelArt.height));
      this.selectionTileCleanups.push(this.selectionInfo.bind(button,{...tank,externalId:this.assets.tankExternal(tank)}));return button;
    }));
  }
  updateCountdown() {
    this.roomInvitations?.update();
    this.matchmaking?.update();
    if(this.screen==='hall'&&this.hallKind==='ranked')this.rankedView?.tick();
    if(this.screen==='selecting'&&this.state&&this.selectionClock)
      {const remaining=selectionSecondsLeft(this.state.flow,Date.now())??'—';setText(this.selectionClock,remaining);if(this.selectionEnemyClock)setText(this.selectionEnemyClock,remaining);}
  }
  buildLoading() {this.loadingView=new M86LoadingView(this);}
  updateLoading() {this.loadingView?.update(this.state);}
  showSettings() {
    if(this.settingsDialog||!this.loaded||this.state?.phase!=='ready'||this.pveRoomController?.interactionLocked)return;
    const view=this.getBattleView(),inBattle=this.state.play.phase==='scene',focus=document.activeElement;
    if(inBattle)view?.input.releaseAll('settings');
    const surface=createSettingsSurface();
    this.settingsDialog=surface.root;
    this.settingsScope={generation:this.client.generation,accountId:this.state.accountId,phase:this.state.play.phase};
    const close=(restoreFocus=true)=>{
      const current=this.settingsScope;this.settingsScope=null;
      this.settingsController?.dispose();this.settingsController=null;
      surface.dispose();this.settingsDialog=null;this.closeSettings=null;
      if(restoreFocus&&current?.generation===this.client.generation&&this.state?.phase==='ready'){
        if(inBattle&&this.state.play.phase==='scene')view?.input.activate();
        else if(focus?.isConnected)focus.focus({preventScroll:true});
      }
    };
    this.closeSettings=close;
    try{
      this.settingsController=new M81Settings({host:surface.stage,client:this.client,assets:{...this.assets.panels.assets,...this.assets.ui.assets},run:this.run,getBattleView:this.getBattleView,menuAudio:this.menuAudio,onClose:close,onFullscreen:()=>view?.toggleFullscreen()});
      this.settingsController.update(this.state);surface.resize();
      surface.stage.querySelector('button:not(:disabled),input:not(:disabled)')?.focus({preventScroll:true});
    }catch(error){close(false);throw error;}
  }
  snapshot(){return {screen:this.screen,loaded:!!this.loaded,portraitAnimations:this.assets.animations.size,audio:this.menuAudio.snapshot()};}
  dispose(){this.closeSettings?.(false);this.menuAudio.dispose();this.selectionExtras?.dispose();this.selectionInfo?.dispose();clearInterval(this.clock);this.resizeObserver.disconnect();this.controller?.dispose();this.pvePageController?.dispose();this.pveRoomController?.dispose();this.loadingView?.dispose();this.assets.dispose();}
}
