import {element,assetImage,nativeText,numberText,note} from './m8_ui_helpers.js';
import {at,panelArt,panelAsset,nativeButton,nativeLabel} from './m84_character.js';
import {createNativePanel} from './m81_native_panel.js';
import {canonicalShopIntent,shopItemReference} from './m81345_shop_protocol.js';
import {garageSkillDisplay} from './m8_garage.js';

const P='zh_CN/gui_summer/controls/';
const SHOP_REZ = Object.freeze({
  goodsCell: '/rez/zh_CN/gui_summer/controls/shop/512251da11c06aaa0080f0b3b04dabc3.png',
  priceBg: '/rez/zh_CN/gui_summer/controls/shop/a86bd4246d88da4968b701b627e6bcdb.png',
  achieved: '/rez/zh_CN/gui_summer/controls/shop/6d17ebf58f4295a0b8d12cbf6c296af2.png',
  money: '/rez/zh_CN/gui_summer/controls/shop/ac251f4bf91a3bc08dd567fc74cc41d5.png',
  diamond: '/rez/zh_CN/gui_summer/controls/shop/d4f4608852fb696c5adac867d2d568e4.png',
  coupon: '/rez/zh_CN/gui_summer/controls/shop/74fdc4f6d3d963e488b8842499d66567.png',
  multiTitle: '/rez/zh_CN/gui_summer/controls/multi_buy/46b509b4954597878c4f3fc02786db47.png',
  multiItemBg: '/rez/zh_CN/gui_summer/controls/multi_buy/7fa561d41f309f1c4fe0a355c0b70dab.png',
  multiIconBg: '/rez/zh_CN/gui_summer/controls/multi_buy/9aa793d134fc7e72cb7fab64cc3a4855.png',
  multiCountBg: '/rez/zh_CN/gui_summer/controls/multi_buy/054b3bfce95be3eeb8e61f36f97fb1ce.png',
  multiPriceBg: '/rez/zh_CN/gui_summer/controls/multi_buy/d37f9d0f6c0ea54638bfd0d5e48e681e.png',
  multiCurrencyBg: '/rez/zh_CN/gui_summer/controls/multi_buy/8bac1f2917a197810360a2943195ec08.png',
  multiConfirm: '/rez/zh_CN/gui_summer/controls/multi_buy/66451a626b2b9766418438aac4407e42.png',
  wordMyCurrency: '/rez/zh_CN/gui_summer/controls/multi_buy/d92b2475812db0fa4c3cc6180d7d0c5b.png',
  wordTotal: '/rez/zh_CN/gui_summer/controls/multi_buy/6e5c23faeeb209aa2ff6a819937c5710.png',
});
export const SHOP_COIN_ICON_URL = type => ({1: SHOP_REZ.money, 2: SHOP_REZ.diamond, 3: SHOP_REZ.coupon})[type] || SHOP_REZ.money;
const COIN_ICON_URL = SHOP_COIN_ICON_URL;
const SHOP_PAGE_SIZE = 6;

export const NORMAL_SHOP_TABS=Object.freeze([1,2,4,5,6,7]);
export const normalShopType=value=>typeof value==='string'&&/^normal:(1|2|4|5|6|7)$/.test(value);
export const shopCurrencyName=type=>({1:'Xu',2:'Xu Bạc',3:'Xu Khóa'})[type]||'Tiền';
const currencyField=type=>({1:'cash',2:'golden',3:'silver'})[type];
const whole=(value,min=0,max=0x7fffffff)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const label=value=>typeof value==='string'&&value.length<=10000;

function rezImg(url, className = '') {
  const img = element('img', null, 'm84-native-art ' + className);
  img.alt = ''; img.draggable = false; img.src = url;
  img.addEventListener('error', () => { img.hidden = true; }, {once: true});
  return img;
}

export function validShopIcon(value){
  if(!object(value)||typeof value.url!=='string'||!/^\/(?:html5|rez)\/[A-Za-z0-9_./-]+\.(?:png|webp|jpg|jpeg|gif)$/.test(value.url)
    ||value.url.includes('..')||!whole(value.width,1,16384)||!whole(value.height,1,16384)
    ||typeof value.sha256!=='string'||!(/^[a-f0-9]{64}$/).test(value.sha256))return false;
  const f=value.frame;
  return f===undefined||object(f)&&whole(f.x)&&whole(f.y)&&whole(f.w,1)&&whole(f.h,1)&&f.x+f.w<=value.width&&f.y+f.h<=value.height;
}
export function validateNormalShopCatalog(value){
  if(!object(value)||value.v!==1||!(/^[a-f0-9]{64}$/).test(value.revision)||!Array.isArray(value.tabs)
    ||!Array.isArray(value.offers)||value.offers.length>1000||!object(value.boxes))throw new Error('Danh mục cửa hàng chưa hợp lệ. Hãy làm mới danh mục.');
  const seen=new Set();
  for(const offer of value.offers){
    if(!object(offer)||!whole(offer.goodsId,1,0xffffffff)||seen.has(offer.goodsId)||!whole(offer.itemId,1,0xffffffff)
      ||!NORMAL_SHOP_TABS.includes(offer.tab)||offer.available!==true||!label(offer.name)||!label(offer.description||'')
      ||!validShopIcon(offer.icon)||!Array.isArray(offer.payments)||!offer.payments.length||offer.payments.length>2
      ||offer.payments.some(p=>!object(p)||!['primary','alternate'].includes(p.key)||![1,2,3].includes(p.coinType)
        ||!whole(p.price)||!whole(p.quantity,1))||new Set(offer.payments.map(p=>p.key)).size!==offer.payments.length)
      throw new Error('Có mặt hàng chưa đủ dữ liệu hoặc hình ảnh. Chưa mở giao dịch; hãy làm mới danh mục.');
    seen.add(offer.goodsId);
  }
  for(const [key,box] of Object.entries(value.boxes)){
    if(!object(box)||String(box.itemId)!==key||!label(box.name)||!['random','fixed'].includes(box.mode)
      ||box.mode==='random'&&(box.main_percent!==10||box.material_percent!==90||!Array.isArray(box.main_rewards)||!box.main_rewards.length
        ||!Array.isArray(box.material_rewards)||!box.material_rewards.length)
      ||box.mode==='fixed'&&(!Array.isArray(box.fixed_rewards)||!box.fixed_rewards.length))
      throw new Error('Thông tin hộp quà chưa đầy đủ. Hãy làm mới danh mục.');
  }
  return value;
}
export function normalShopBox(ui,itemId){return ui.cache?.normalShop?.boxes?.[String(itemId)]||null;}
export function normalShopOffer(ui,itemId){return ui.cache?.normalShop?.offers?.find(offer=>offer.itemId===itemId)||null;}
export function canUseNormalShop(ui){
  return !ui.disposed&&!ui.pending&&!ui.snapshot?.normalShop?.pending&&!ui.snapshot?.economy?.pending
    &&ui.snapshot?.phase==='ready'&&ui.snapshot?.play?.phase==='lobby'&&!ui.snapshot?.play?.busy;
}
function canRecover(ui){return !ui.disposed&&!ui.pending&&ui.snapshot?.phase==='ready'&&!ui.snapshot?.play?.busy;}
function blocker(ui){
  if(ui.snapshot?.normalShop?.pending)return 'Giao dịch trước đang chờ kiểm tra kết quả.';
  if(ui.snapshot?.economy?.pending)return 'Kiểm tra giao dịch kho đang chờ trước.';
  return ui.snapshot?.play?.phase!=='lobby'?'Về sảnh để mua hoặc mở vật phẩm.':'Đang chờ máy chủ xác nhận.';
}
export function normalShopIcon(icon,name='',className='',width=160,height=140){
  if(!validShopIcon(icon))return null;
  const box=element('span',null,'m81345-shop-icon '+className),image=assetImage(icon,name);
  Object.assign(box.style,{display:'inline-block',position:'relative',overflow:'hidden',width:`${width}px`,height:`${height}px`,flexShrink:'0'});
  if(icon.frame){
    const f=icon.frame,scale=Math.min(width/f.w,height/f.h);
    Object.assign(image.style,{position:'absolute',maxWidth:'none',maxHeight:'none',width:`${icon.width*scale}px`,height:`${icon.height*scale}px`,
      left:`${(width-f.w*scale)/2-f.x*scale}px`,top:`${(height-f.h*scale)/2-f.y*scale}px`});
    box.dataset.nativeFrame=[f.x,f.y,f.w,f.h].join(',');
  }else{
    const maxW = icon.width <= 36 ? icon.width * 2 : Math.min(width, Math.max(icon.width, 64));
    const maxH = icon.height <= 36 ? icon.height * 2 : Math.min(height, Math.max(icon.height, 64));
    Object.assign(image.style,{position:'absolute',left:'50%',top:'50%',transform:'translate(-50%,-50%)',
      width:`${maxW}px`,height:`${maxH}px`,objectFit:'contain'});
  }
  image.addEventListener('error', () => {
    image.hidden = true;
    const fb = element('span', '📦', 'm81345-shop-icon-fallback');
    fb.setAttribute('aria-hidden', 'true');
    box.append(fb);
  }, {once: true});
  box.append(image);return box;
}

/** Shared compact 6-card shell (246x190px) matching classic Bang Bang ZingMe shop. */
export function createShopCardShell(name, {col = 0, row = 0, isNew = false, badgeText = '', headerAction = null} = {}) {
  const card = at(element('article', null, 'm84-shop-card m81345-shop-card-v2'), col * 253, row * 199, 246, 190);
  const head = element('header', null, 'm81345-shop-card-head');
  const title = element('h3', name, 'm84-shop-card-name m81345-shop-card-title');
  title.title = name;
  head.append(title);
  if (headerAction) head.append(headerAction);
  card.append(head);
  if (isNew) card.append(element('span', 'NEW', 'm81345-shop-new-tag'));
  else if (badgeText) card.append(element('span', badgeText, 'm81345-shop-hot-tag'));
  return card;
}

/** Shared pink price pill with currency icon & secondary currency tooltip. */
export function createShopPriceBar(coinType, price, altText = '') {
  const pill = element('div', null, 'm81345-shop-price-pill-v2');
  const icon = rezImg(COIN_ICON_URL(coinType), 'm81345-shop-coin-icon');
  const val = element('strong', numberText(price), 'm81345-shop-price-val-v2');
  pill.append(icon, val);
  if (altText) pill.title = altText;
  return pill;
}

/** Render compact 2-column artwork box with fallback crate icon. */
function renderOfferArtwork(ui, offer, size = 76) {
  if (!offer) return null;
  if (offer.grantKind === 'tank' && ui.assets?.portraitForTank) {
    const wrap = element('div', null, 'm81345-shop-portrait-wrap m81345-shop-art-frame');
    wrap.style.width = `${size}px`; wrap.style.height = `${size}px`;
    wrap.append(ui.assets.portraitForTank({tankId: Number(offer.itemId), level: 1}, {size: size - 4, animate: true}));
    return wrap;
  }
  if (offer.grantKind === 'skin' && ui.assets?.portraitForTank) {
    const skinDef = (ui.assets?.garage?.skins || []).find(s => Number(s.itemId) === Number(offer.itemId));
    if (skinDef?.tankId && skinDef?.externalId) {
      const wrap = element('div', null, 'm81345-shop-portrait-wrap m81345-shop-art-frame');
      wrap.style.width = `${size}px`; wrap.style.height = `${size}px`;
      wrap.append(ui.assets.portraitForTank({
        tankId: Number(skinDef.tankId),
        externalId: Number(skinDef.externalId),
        level: 5,
      }, {size: size - 4, animate: true}));
      return wrap;
    }
  }
  const cell = element('div', null, 'm81345-shop-item-cell-v2');
  cell.style.width = `${size}px`; cell.style.height = `${size}px`;
  const icon = normalShopIcon(offer.icon, nativeText(offer.name), '', size - 10, size - 10);
  if (icon) cell.append(icon);
  else cell.append(element('span', '📦', 'm81345-shop-icon-fallback'));
  return cell;
}

function createTankSkillsStrip(ui, tankId, hostCard) {
  if (!ui.assets?.garage) return null;
  const skills = garageSkillDisplay(ui.assets.garage, {tankId: Number(tankId), level: 1}).filter(Boolean);
  if (!skills.length) return null;
  const row = element('div', null, 'm81345-shop-skills');
  for (const skill of skills) {
    const iconAsset = ui.assets?.get?.(skill.icon);
    const tile = element('button', null, 'm81345-shop-skill-tile');
    tile.type = 'button';
    const desc = nativeText(skill.description || '').replace(/@[^@]+@/g, '...');
    const tipText = desc ? `${nativeText(skill.name)}: ${desc}` : nativeText(skill.name);
    tile.title = tipText;
    tile.setAttribute('aria-label', tipText);
    if (iconAsset?.url) {
      const img = assetImage(iconAsset, nativeText(skill.name));
      row.append(tile);
      tile.append(img);
    } else {
      tile.textContent = '★';
      row.append(tile);
    }
    const showTip = () => {
      hostCard.querySelectorAll('.m81345-shop-skill-tip').forEach(n => n.remove());
      const tip = element('div', null, 'm81345-shop-skill-tip');
      tip.append(element('strong', nativeText(skill.name)));
      if (desc) tip.append(element('p', desc));
      hostCard.append(tip);
    };
    const hideTip = () => hostCard.querySelectorAll('.m81345-shop-skill-tip').forEach(n => n.remove());
    tile.addEventListener('pointerenter', showTip);
    tile.addEventListener('focus', showTip);
    tile.addEventListener('pointerleave', hideTip);
    tile.addEventListener('blur', hideTip);
  }
  return row;
}

function isUniqueOfferOwned(ui, offer) {
  if (!offer) return false;
  const meta = ui.snapshot?.meta;
  if (offer.grantKind === 'tank') {
    return Boolean((meta?.tanks || []).some(t => Number(t.tankId) === Number(offer.itemId) && Number(t.containerType) === 0));
  }
  if (offer.grantKind === 'skin') {
    return Boolean((meta?.containers?.['6']?.items || []).some(
      i => Number(i.templateId) === Number(offer.itemId) && i.count > 0 && i.lifeTime === 0
    ));
  }
  return false;
}

const rewardText=reward=>`${nativeText(reward.name)} ×${numberText(reward.quantity)}`;
export function shopReceiptText(receipt){
  if(!receipt)return 'Đã đồng bộ giao dịch theo máy chủ.';
  const prefix=receipt.outcome==='purchase'?'Đã mua':receipt.outcome==='main'?'Đã mở, nhận phần thưởng chính':receipt.outcome==='material'?'Đã mở, nhận nguyên liệu':'Đã nhận quà';
  return `${prefix}: ${(receipt.rewards||[]).map(rewardText).join(', ')}.`;
}
function rulesText(box){return box?.mode==='random'?'Mở ngẫu nhiên: 10% thưởng chính · 90% nguyên liệu.':'Gói quà cố định.';}
function maxQuantity(offer){return whole(offer?.maxCount,1,99)?offer.maxCount:1;}
function openDialog(ui,values){
  if(ui.disposed)return;
  ui.confirmation={kind:'normal-shop',epoch:ui.epoch,generation:ui.client.generation,identity:ui.identity,
    stage:'choose',busy:false,notice:'',preview:null,returnFocus:document.activeElement?.dataset?.testid,...values};ui.render();
}
export function openNormalShopPurchase(ui,offer){
  if(!canUseNormalShop(ui)||!offer?.available)return;
  openDialog(ui,{mode:'buy',goods:structuredClone(offer),payment:offer.payments[0].key,quantity:1});
}
export function openNormalShopBox(ui,item,container,{targetBatch=null}={}){
  if(!canUseNormalShop(ui)||!normalShopBox(ui,item.templateId))return;
  const maxOpen=Math.max(1,Math.min(99,Number(item?.count)||1));
  const initialQty=targetBatch&&Number.isInteger(targetBatch)?Math.max(1,Math.min(maxOpen,targetBatch)):maxOpen;
  openDialog(ui,{mode:'open_box',item:structuredClone(item),container,quantity:initialQty});
}
export function openNormalShopRecovery(ui){
  if(!canRecover(ui))return;
  ui.client.restoreShopPending?.();ui.snapshot=ui.client.snapshot?.()||ui.snapshot;
  openDialog(ui,{mode:'recover'});
}
export function renderNormalShopRecovery(ui,parent,{shop=false}={}){
  if(!ui.snapshot?.normalShop?.pending)return;
  const row=element('div',null,'m81345-shop-recovery');
  row.append(element('span','Giao dịch cửa hàng chưa rõ kết quả.'),ui.button('Kiểm tra kết quả',()=>openNormalShopRecovery(ui),
    {testId:'shop-reconcile-open',disabled:!canRecover(ui)}));
  if(shop)at(row,239,571,746,34);parent.append(row);
}

function offerMatchesFilter(ui, offer, tab, queryLower) {
  if (offer.tab !== tab) return false;
  if (queryLower) {
    const nameMatch = nativeText(offer.name).toLocaleLowerCase('vi').includes(queryLower);
    const descMatch = nativeText(offer.description || '').toLocaleLowerCase('vi').includes(queryLower);
    if (!nameMatch && !descMatch) return false;
  }
  if (ui.shopSub === 'gift') return offer.payments.some(p => p.coinType === 3);
  if (ui.shopSub === 'sale') {
    const box = normalShopBox(ui, offer.boxId || offer.itemId);
    return offer.tab === 1 || offer.payments.length > 1 || !!box || (offer.payments[0]?.price || 999999) <= 200;
  }
  return true;
}

export function renderNormalShopGoods(ui,body){
  const catalog=ui.cache.normalShop,tab=Number(ui.shopType.split(':')[1]);
  const queryLower=(ui.query||'').trim().toLocaleLowerCase('vi');
  const rows=(catalog?.offers||[]).filter(offer=>offerMatchesFilter(ui,offer,tab,queryLower));
  const pages=Math.max(1,Math.ceil(rows.length/SHOP_PAGE_SIZE));
  ui.page=Math.max(0,Math.min(Number(ui.page)||0,pages-1));
  const cards=at(element('div',null,'m84-shop-cards m81345-shop-cards'),235,136,758,396);
  for(const [index,offer] of rows.slice(ui.page*SHOP_PAGE_SIZE,ui.page*SHOP_PAGE_SIZE+SHOP_PAGE_SIZE).entries()){
    const col=index%3,row=Math.floor(index/3),name=nativeText(offer.name);
    const chosenPayment = ui.shopSub === 'gift'
      ? (offer.payments.find(p => p.coinType === 3) || offer.payments[0])
      : offer.payments[0];
    const box=normalShopBox(ui,offer.boxId||offer.itemId);
    const ownedUnique = isUniqueOfferOwned(ui, offer);
    const isNew = ui.page === 0 && (index === 0 || (tab === 1 && index < 2));
    const badgeText = offer.payments.length > 1 ? 'ĐA TIỀN TỆ' : (box ? 'QUÀ TẶNG' : '');
    const card = createShopCardShell(name, {col, row, isNew, badgeText});
    card.dataset.goodsId=String(offer.goodsId);card.dataset.itemId=String(offer.itemId);

    const cardBody = element('div', null, 'm81345-shop-card-body');
    const leftCol = element('div', null, 'm81345-shop-col-left');
    const artNode = renderOfferArtwork(ui, offer, offer.grantKind === 'tank' ? 72 : 78);
    if (artNode) leftCol.append(artNode);
    if (chosenPayment.quantity > 1) {
      leftCol.append(element('span', `×${numberText(chosenPayment.quantity)}`, 'm81345-shop-qty-tag'));
    }

    const rightCol = element('div', null, 'm81345-shop-col-right');
    const descText = nativeText(offer.description || '') || (box ? rulesText(box) : `Nhận ${numberText(chosenPayment.quantity)} vật phẩm.`);
    const description = element('p', descText, 'm81345-shop-description-v2');
    description.title = descText;
    rightCol.append(description);

    if (offer.grantKind === 'tank') {
      const skills = createTankSkillsStrip(ui, offer.itemId, card);
      if (skills) rightCol.append(skills);
    }

    const alt = offer.payments.find(p => p !== chosenPayment);
    const altText = alt ? `Hoặc ${numberText(alt.price)} ${shopCurrencyName(alt.coinType)}` : '';
    rightCol.append(createShopPriceBar(chosenPayment.coinType, chosenPayment.price, altText));

    const actions = element('div', null, 'm81345-shop-actions-v2');
    if (ownedUnique) {
      const ownedBadge = element('span', 'Đã có', 'm81345-shop-owned-pill');
      ownedBadge.title = 'Đã sở hữu vĩnh viễn';
      actions.append(ownedBadge);
    } else {
      const affordable = offer.payments.some(p => Number(ui.snapshot.meta?.character?.currency?.[currencyField(p.coinType)] || 0) >= p.price);
      const buyBtn = ui.button('', () => openNormalShopPurchase(ui, offer), {
        testId: 'normal-shop-buy-' + offer.goodsId,
        disabled: !canUseNormalShop(ui) || !affordable,
        className: 'm81345-shop-buy-btn',
        title: !canUseNormalShop(ui) ? blocker(ui) : affordable ? `Mua ${name}` : 'Chưa đủ tiền.',
      });
      buyBtn.append(element('span', '🛒', 'm81345-shop-buy-ico'), element('span', 'MUA'));
      actions.append(buyBtn);
      if (alt) {
        const altBadge = element('span', `+${shopCurrencyName(alt.coinType)}`, 'm81345-shop-alt-pill');
        altBadge.title = altText;
        actions.append(altBadge);
      }
    }
    rightCol.append(actions);
    cardBody.append(leftCol, rightCol);
    card.append(cardBody);
    cards.append(card);
  }
  body.append(cards,ui.nativePager('shop',pages,body));
  if(!rows.length){
    const status=catalog?.queryError|| (ui.loading.has('normalShop')?'Đang tải danh mục cửa hàng…':'Không tìm thấy vật phẩm phù hợp trong mục này.');
    body.append(at(note(status,catalog?.queryError?'error':''),255,174,700,70));
  }
  body.append(nativeButton(ui,{skin:P+'public/button_window_blue.png',text:'Làm mới',label:'Làm mới cửa hàng',x:878,y:101,width:100,height:28,
    testId:'normal-shop-refresh',disabled:ui.loading.has('normalShop'),onClick:()=>ui.queryServer('normalShop','capi/normalshopquery.php',{},true)}));
  if(ui.snapshot.play?.phase!=='lobby'&&!ui.snapshot.normalShop?.pending)body.append(at(note('Về sảnh để mua hoặc mở vật phẩm.'),240,575,740,26));
  renderNormalShopRecovery(ui,body,{shop:true});
}
export function appendNormalShopBoxAction(ui,detail,item,container){
  const box=normalShopBox(ui,item.templateId);if(!box)return;
  detail.append(note(rulesText(box)));
  const protectedItem=item.lifeTime!==0||!Number.isInteger(item.extFlag)||(item.extFlag&~17)!==0;
  detail.append(ui.button('Mở 1 '+(box.mode==='random'?'hộp':'gói quà'),()=>openNormalShopBox(ui,item,container),{
    testId:'inventory-open-box',disabled:!canUseNormalShop(ui)||protectedItem,
    title:protectedItem?'Vật phẩm đang khóa, có thời hạn hoặc đang sử dụng.':canUseNormalShop(ui)?'Xem phần thưởng và mở hộp.':blocker(ui)}));
  if(item.count>1){
    const multi=Math.min(10,item.count);
    detail.append(ui.button(`Mở liên tục ${multi} `+(box.mode==='random'?'hộp':'gói quà'),()=>openNormalShopBox(ui,item,container,{targetBatch:multi}),{
      testId:'inventory-open-box-multi',disabled:!canUseNormalShop(ui)||protectedItem,
      title:`Tự động mở ${multi} hộp liên tiếp và tổng hợp phần thưởng.`}));
  }
}
function dialogIntent(value){
  return canonicalShopIntent(value.mode==='buy'?{kind:'buy',goods_id:value.goods.goodsId,payment:value.payment,quantity:value.quantity}
    :{kind:'open_box',item:shopItemReference(value.item,value.container)});
}
function currentDialog(ui,value){return !ui.disposed&&ui.confirmation===value&&ui.epoch===value.epoch&&ui.identity===value.identity&&ui.client.generation===value.generation;}

async function runOneStepOrAction(ui, value, action) {
  if (!currentDialog(ui, value) || value.busy || !(action === 'status' ? canRecover(ui) : canUseNormalShop(ui))) return;
  if (action !== 'status' && value.mode === 'buy' && (!whole(value.quantity, 1, maxQuantity(value.goods)) || !value.goods.payments.some(p => p.key === value.payment))) {
    value.notice = 'Nhập số lượt mua nguyên từ 1 đến ' + numberText(maxQuantity(value.goods)) + '.';
    ui.render();
    return;
  }
  value.busy = true;
  value.notice = action === 'status' ? 'Đang kiểm tra biên nhận đã lưu…' : 'Đang xác nhận giao dịch với máy chủ…';
  ui.render();
  try {
    let result;
    if (action === 'status') {
      result = await ui.client.reconcileShop();
    } else if (action === 'preview') {
      result = await ui.client.prepareShop(dialogIntent(value));
      if (!currentDialog(ui, value)) return;
      if (result && result.status !== 'committed') {
        value.preview = result;
        value.stage = 'confirm';
        value.notice = '';
        return;
      }
    } else {
      // Seamless 1-click ZingMe purchase: prepare proof if not already prepared, then commit!
      let preview = value.preview;
      if (!preview) {
        const prepared = await ui.client.prepareShop(dialogIntent(value));
        if (!currentDialog(ui, value)) return;
        if (!prepared) throw new Error('Phiên giao dịch đã thay đổi. Hãy mở lại cửa hàng.');
        if (prepared.status === 'committed') {
          result = prepared;
        } else {
          preview = prepared;
        }
      }
      if (!result && preview) {
        result = await ui.client.applyShop(preview);
      }
    }
    if (!currentDialog(ui, value)) return;
    if (!result) throw new Error('Phiên giao dịch đã thay đổi. Hãy mở lại cửa hàng.');
    ui.snapshot = ui.client.snapshot?.() || ui.snapshot;
    value.preview = null;
    value.stage = 'done';
    value.notice = result.status === 'committed' ? shopReceiptText(result.receipt)
      : result.status === 'none' ? 'Không có giao dịch đang chờ.'
        : 'Máy chủ xác nhận giao dịch trước chưa thực hiện. Bạn có thể đóng và chọn lại.';
    if (result.pendingClearFailed) value.notice += ' Chưa xóa được mã chờ trên trình duyệt; hãy kiểm tra kết quả trước khi mua tiếp.';
    ui.message = value.notice;
    ui.messageError = false;
  } catch (error) {
    if (currentDialog(ui, value)) {
      value.preview = null;
      value.stage = 'choose';
      value.notice = error?.message || 'Chưa xác nhận được giao dịch.';
    }
  } finally {
    if (currentDialog(ui, value)) {
      value.busy = false;
      ui.snapshot = ui.client.snapshot?.() || ui.snapshot;
      ui.render();
    }
  }
}

function rewardList(rewards,title){
  const section=element('section',null,'m81345-shop-rewards');if(title)section.append(element('strong',title));
  const list=element('ul');for(const reward of rewards||[])list.append(element('li',rewardText(reward)));section.append(list);return section;
}
function boxDetails(parent,box){
  if(!box)return;
  parent.append(note(rulesText(box)));
  if(box.mode==='random'){
    parent.append(rewardList(box.main_rewards,'Phần thưởng chính · 10%'),rewardList(box.material_rewards,'Nguyên liệu ngẫu nhiên · 90%'));
  }else parent.append(rewardList(box.fixed_rewards,'Nội dung gói quà'));
}

function findRemainingBox(ui, value) {
  if (value.mode !== 'open_box' || !value.item) return null;
  const containerId = String(value.container || 2);
  const items = ui.snapshot?.meta?.containers?.[containerId]?.items || [];
  return items.find(i => Number(i.templateId) === Number(value.item.templateId) && i.count > 0 && i.lifeTime === 0 && (!Number.isInteger(i.extFlag) || (i.extFlag & ~17) === 0)) || null;
}

async function openNextOne(ui, value) {
  const currentItem = findRemainingBox(ui, value);
  if (!currentItem) return;
  value.item = structuredClone(currentItem);
  value.preview = null;
  value.stage = 'choose';
  value.notice = '';
  await runOneStepOrAction(ui, value, 'apply');
}

async function openBatchBoxes(ui, value, totalCount) {
  if (!currentDialog(ui, value) || value.busy) return;
  const allRewards = [];
  value.busy = true;
  ui.render();
  try {
    for (let step = 1; step <= totalCount; step++) {
      const currentItem = findRemainingBox(ui, value);
      if (!currentItem || currentItem.count <= 0) break;
      value.item = structuredClone(currentItem);
      value.preview = null;
      value.notice = `Đang mở liên tục (${step}/${totalCount})…`;
      ui.render();
      const prepared = await ui.client.prepareShop(dialogIntent(value));
      if (!currentDialog(ui, value)) return;
      if (!prepared) break;
      const res = prepared.status === 'committed' ? prepared : await ui.client.applyShop(prepared);
      if (!currentDialog(ui, value)) return;
      if (res?.receipt?.rewards) {
        allRewards.push(...res.receipt.rewards);
      }
      ui.snapshot = ui.client.snapshot?.() || ui.snapshot;
    }
    if (!currentDialog(ui, value)) return;
    value.stage = 'done';
    value.preview = null;
    const summaryText = allRewards.length 
      ? `Đã mở hoàn tất ${totalCount} hộp! Nhận được: ${allRewards.map(rewardText).join(', ')}.`
      : 'Đã mở hộp thành công.';
    value.notice = summaryText;
    ui.message = summaryText;
  } catch (err) {
    if (currentDialog(ui, value)) {
      value.notice = err?.message || 'Có lỗi trong quá trình mở hộp.';
    }
  } finally {
    if (currentDialog(ui, value)) {
      value.busy = false;
      ui.snapshot = ui.client.snapshot?.() || ui.snapshot;
      ui.render();
    }
  }
}

function renderBoxUseDialog(ui, value) {
  const overlay = element('div', null, 'm8-account-modal m81345-shop-overlay m8-bb-use-overlay');
  overlay.dataset.testid = 'normal-shop-dialog';
  const current = () => currentDialog(ui, value);
  const cancel = () => { if (!current() || value.busy) return; ui.confirmation = null; ui.render(); };
  const closeAsset = ui.assets?.panels?.assets?.['public.close'] || ui.assets?.ui?.assets?.['public.close'];
  const {root, content} = createNativePanel({
    assets: {...ui.assets.panels.assets, ...ui.assets.ui.assets},
    width: 344, height: 224, kind: 'box1', state: 'CONFIRM',
    ...(closeAsset ? {close: {asset: 'public.close', x: 306, y: 12, label: 'Đóng'}, onClose: cancel} : {}),
  });
  root.classList.add('m8-bb-use-panel');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Dùng vật phẩm');

  content.append(at(element('div', 'DÙNG', 'm8-bb-use-title'), 0, 12, 344, 24));
  const body = at(element('div', null, 'm8-bb-use-body'), 18, 46, 308, 122);
  const footer = at(element('div', null, 'm8-bb-use-footer'), 18, 174, 308, 38);

  const maxCount = Math.max(1, Math.min(99, Number(value.item?.count) || 1));
  const qtyNow = Math.max(1, Math.min(maxCount, Math.trunc(Number(value.quantity) || 1)));
  value.quantity = qtyNow;
  const remainingBox = findRemainingBox(ui, value);

  let primary = null;
  if (value.stage !== 'done') {
    body.append(element('div', 'Chọn số lượng dùng', 'm8-bb-use-subtitle'));
    const mid = element('div', null, 'm8-bb-use-mid');
    const itemCol = element('div', null, 'm8-bb-use-item-col');
    const offerForArt = normalShopOffer(ui, value.item.templateId);
    const art = offerForArt ? renderOfferArtwork(ui, offerForArt, 48) : null;
    if (art) itemCol.append(art);
    const boxName = nativeText(normalShopBox(ui, value.item.templateId)?.name || 'Hộp quà');
    itemCol.title = boxName;
    itemCol.append(element('span', `Có: ${numberText(value.item.count)}`, 'm8-bb-use-have'));

    const stepper = element('div', null, 'm8-bb-use-stepper');
    const setQty = next => {
      if (!current() || value.busy) return;
      value.quantity = Math.max(1, Math.min(maxCount, Math.trunc(Number(next) || 1)));
      value.preview = null;
      ui.render();
    };
    const minus = element('button', '−', 'm8-bb-step-circle is-minus');
    minus.type = 'button'; minus.disabled = value.busy || qtyNow <= 1;
    minus.addEventListener('click', () => setQty(qtyNow - 1));

    const input = element('input', null, 'm8-bb-use-input');
    input.type = 'number'; input.min = '1'; input.max = String(maxCount); input.value = String(qtyNow);
    input.dataset.accountField = 'normal-shop-quantity';
    input.dataset.testid = 'normal-shop-quantity';
    input.disabled = value.busy;
    input.addEventListener('change', () => setQty(input.value));
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && primary && !primary.disabled) { e.preventDefault(); primary.click(); } });

    const plus = element('button', '+', 'm8-bb-step-circle is-plus');
    plus.type = 'button'; plus.disabled = value.busy || qtyNow >= maxCount;
    plus.addEventListener('click', () => setQty(qtyNow + 1));

    const maxBtn = element('button', 'TỐI ĐA', 'm8-bb-use-max');
    maxBtn.type = 'button'; maxBtn.disabled = value.busy;
    maxBtn.addEventListener('click', () => setQty(maxCount));

    stepper.append(minus, input, plus, maxBtn);
    mid.append(itemCol, stepper);
    body.append(mid);

    primary = element('button', value.busy ? 'ĐANG MỞ…' : 'OK', 'm8-bb-use-ok-btn');
    primary.type = 'button';
    primary.dataset.testid = 'normal-shop-confirm';
    primary.disabled = value.busy || !canUseNormalShop(ui);
    primary.addEventListener('click', () => {
      if (!current() || value.busy || !canUseNormalShop(ui)) return;
      if (value.quantity <= 1) runOneStepOrAction(ui, value, 'apply');
      else openBatchBoxes(ui, value, value.quantity);
    });
    if (!canUseNormalShop(ui) && !value.busy) body.append(note(blocker(ui), 'error'));
  } else {
    const doneWrap = element('div', null, 'm8-bb-use-done');
    doneWrap.append(element('strong', 'Mở vật phẩm thành công!'));
    body.append(doneWrap);
    primary = element('button', 'OK', 'm8-bb-use-ok-btn');
    primary.type = 'button';
    primary.dataset.testid = 'normal-shop-cancel';
    primary.addEventListener('click', cancel);
    if (remainingBox && remainingBox.count > 0) {
      const nextBtn = element('button', `Mở tiếp (${remainingBox.count})`, 'm8-bb-use-max');
      nextBtn.type = 'button';
      nextBtn.addEventListener('click', () => openNormalShopBox(ui, remainingBox, value.container));
      footer.append(nextBtn);
    }
  }
  if (value.notice) {
    const status = note(value.notice);
    status.setAttribute('role', 'status');
    status.classList.add('m8-bb-use-notice');
    body.append(status);
  }
  if (primary) footer.prepend(primary);
  content.append(body, footer);
  overlay.append(root);
  overlay.initialFocus = body.querySelector('.m8-bb-use-input') || primary;
  overlay.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); cancel(); }
  });
  return overlay;
}

export function renderNormalShopConfirmation(ui,value){
  if (value.mode === 'open_box' && !ui.snapshot.normalShop?.pending) return renderBoxUseDialog(ui, value);
  const overlay=element('div',null,'m8-account-modal m81345-shop-overlay');overlay.dataset.testid='normal-shop-dialog';
  const current=()=>currentDialog(ui,value),cancel=()=>{if(!current()||value.busy)return;ui.confirmation=null;ui.render();};
  const closeAsset = ui.assets?.panels?.assets?.['public.close'] || ui.assets?.ui?.assets?.['public.close'];
  const {root,content}=createNativePanel({
    assets:{...ui.assets.panels.assets,...ui.assets.ui.assets},
    width:560, height:476, kind:'box1', state:'CONFIRM',
    ...(closeAsset ? {close:{asset:'public.close',x:521,y:15,label:'Đóng'}, onClose:cancel} : {}),
  });
  root.classList.add('m81345-shop-confirm');root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Mua vật phẩm');

  const titleArt = at(rezImg(SHOP_REZ.multiTitle), 243, 18);
  content.append(titleArt);

  const body=at(element('div',null,'m81345-shop-dialog-body'),28,54,504,352),pending=ui.snapshot.normalShop?.pending;
  const footer=at(element('div',null,'m81345-shop-dialog-footer'),28,418,504,42);
  const button=(text,handler,id,disabled=false,skin=P+'public/button_window_blue.png')=>nativeButton(ui,{skin,text,label:text,width:146,height:36,
    onClick:()=>{if(current()&&!value.busy)return handler();},testId:id,disabled:disabled||value.busy});

  let primary=null;
  if(pending){
    body.append(element('h2','Đối soát giao dịch'),note('Giao dịch trước đang chờ đồng bộ kết quả từ máy chủ.'));
    if(pending.invalid)body.append(note('Không đọc được bản ghi cục bộ. Giữ nguyên dữ liệu trình duyệt để kiểm tra.','error'));
    primary=button('Kiểm tra kết quả',()=>runOneStepOrAction(ui,value,'status'),'normal-shop-reconcile',!!pending.invalid||!canRecover(ui));
  }else if(value.stage!=='done'&&value.mode!=='recover'){
    const hero=element('div',null,'m81345-shop-hero-zing');
    const offerForArt = value.mode === 'buy' ? value.goods : normalShopOffer(ui, value.item.templateId);
    const showcase = offerForArt ? renderOfferArtwork(ui, offerForArt, 92) : null;
    if (showcase) hero.append(showcase);
    const info=element('div', null, 'm81345-shop-hero-info');
    const itemTitle = value.mode === 'buy'
      ? nativeText(value.goods.name)
      : nativeText(normalShopBox(ui, value.item.templateId)?.name || 'Hộp quà');
    info.append(element('h2', itemTitle));
    if(value.mode==='buy') info.append(element('p', nativeText(value.goods.description||''), 'm81345-shop-hero-desc'));
    else info.append(element('p', `Mở 1 hộp quà · Đang có trong túi: ${numberText(value.item.count)}`, 'm81345-shop-hero-desc'));
    hero.append(info);
    body.append(hero);

    if(value.mode==='buy'){
      const payment=value.goods.payments.find(p=>p.key===value.payment)||value.goods.payments[0];
      const maxQ = maxQuantity(value.goods);

      // Native ZingMe coin selector pills
      const payRow = element('div', null, 'm81345-zing-row');
      payRow.append(element('span', 'Thanh toán:', 'm81345-zing-label'));
      const coinGroup = element('div', null, 'm81345-zing-coins');
      for (const p of value.goods.payments) {
        const active = p.key === payment.key;
        const pill = element('button', null, `m81345-zing-coin-btn${active ? ' is-active' : ''}`);
        pill.type = 'button';
        pill.dataset.testid = p.key === 'primary' ? 'normal-shop-payment' : `normal-shop-payment-${p.key}`;
        pill.disabled = value.busy;
        pill.append(rezImg(COIN_ICON_URL(p.coinType)), element('span', `${numberText(p.price)} ${shopCurrencyName(p.coinType)}`));
        pill.addEventListener('click', () => {
          if (!current() || value.busy) return;
          value.payment = p.key; value.preview = null; ui.render();
        });
        coinGroup.append(pill);
      }
      payRow.append(coinGroup);
      body.append(payRow);

      // Quantity stepper (only if maxQ > 1)
      if (maxQ > 1) {
        const qtyRow = element('div', null, 'm81345-zing-row');
        qtyRow.append(element('span', 'Số lượng mua:', 'm81345-zing-label'));
        const stepper = element('div', null, 'm81345-zing-stepper');
        const minus = element('button', '−', 'm81345-step-btn'); minus.type = 'button'; minus.disabled = value.busy || value.quantity <= 1;
        const quantity = element('input', null, 'm81345-step-input');
        quantity.type = 'number'; quantity.min = '1'; quantity.max = String(maxQ); quantity.value = String(value.quantity);
        quantity.dataset.accountField = 'normal-shop-quantity'; quantity.dataset.testid = 'normal-shop-quantity';
        quantity.disabled = value.busy;
        const plus = element('button', '+', 'm81345-step-btn'); plus.type = 'button'; plus.disabled = value.busy || value.quantity >= maxQ;
        const maxBtn = element('button', 'Tối đa', 'm81345-step-max'); maxBtn.type = 'button'; maxBtn.disabled = value.busy;
        const setQty = next => {
          if (!current() || value.busy) return;
          value.quantity = Math.max(1, Math.min(maxQ, Math.trunc(Number(next) || 1)));
          value.preview = null; ui.render();
        };
        minus.addEventListener('click', () => setQty(value.quantity - 1));
        plus.addEventListener('click', () => setQty(value.quantity + 1));
        const balanceNow = Number(ui.snapshot.meta?.character?.currency?.[currencyField(payment.coinType)] || 0);
        maxBtn.addEventListener('click', () => setQty(Math.max(1, Math.min(maxQ, Math.floor(balanceNow / Math.max(1, payment.price))))));
        quantity.addEventListener('input', () => {
          if (!current() || value.busy) return;
          value.quantity = Number(quantity.value); value.preview = null; ui.render();
        });
        stepper.append(minus, quantity, plus, maxBtn);
        qtyRow.append(stepper);
        body.append(qtyRow);
      }

      const balance=Number(ui.snapshot.meta?.character?.currency?.[currencyField(payment.coinType)]||0);
      const quantityValid=whole(value.quantity,1,maxQ);
      const totalCost = quantityValid ? payment.price * value.quantity : 0;
      const summary = element('div', null, 'm81345-zing-summary');
      const totalLine = element('div', null, 'm81345-zing-sum-item');
      totalLine.append(element('span', 'Tổng chi phí:'), rezImg(COIN_ICON_URL(payment.coinType)),
        element('strong', quantityValid ? `${numberText(totalCost)} ${shopCurrencyName(payment.coinType)}` : '—'));
      const balLine = element('div', null, `m81345-zing-sum-item${balance < totalCost ? ' is-short' : ''}`);
      balLine.append(element('span', 'Số dư hiện có:'), rezImg(COIN_ICON_URL(payment.coinType)),
        element('strong', `${numberText(balance)} ${shopCurrencyName(payment.coinType)}`));
      summary.append(totalLine, balLine);
      body.append(summary);
    }

    if (value.mode === 'open_box' && value.item.count > 1) {
      const multiRow = element('div', null, 'm81345-zing-row');
      multiRow.append(element('span', 'Mở nhiều lần:', 'm81345-zing-label'));
      const multiGroup = element('div', null, 'm81345-zing-coins');
      const opts = [1];
      if (value.item.count >= 5) opts.push(5);
      if (value.item.count >= 10) opts.push(10);
      if (!opts.includes(value.item.count) && value.item.count <= 50) opts.push(value.item.count);
      for (const n of opts) {
        const pill = element('button', `Mở ${n} hộp`, 'm81345-zing-coin-btn');
        pill.type = 'button';
        pill.disabled = value.busy;
        pill.addEventListener('click', () => {
          if (!current() || value.busy) return;
          if (n === 1) runOneStepOrAction(ui, value, 'apply');
          else openBatchBoxes(ui, value, n);
        });
        multiGroup.append(pill);
      }
      multiRow.append(multiGroup);
      body.append(multiRow);
    }

    const box = normalShopBox(ui, value.mode==='buy'?value.goods.boxId||value.goods.itemId:value.item.templateId);
    if (box) {
      const details=element('div',null,'m81345-shop-dialog-details');
      boxDetails(details, box);
      body.append(details);
    }

    const payment = value.mode === 'buy' ? (value.goods.payments.find(p=>p.key===value.payment)||value.goods.payments[0]) : null;
    const cantAfford = value.mode === 'buy' && whole(value.quantity, 1, maxQuantity(value.goods))
      && Number(ui.snapshot.meta?.character?.currency?.[currencyField(payment.coinType)] || 0) < payment.price * value.quantity;

    primary = button(
      value.mode === 'buy' ? 'Mua ngay' : 'Mở 1 hộp',
      () => runOneStepOrAction(ui, value, 'apply'),
      'normal-shop-confirm',
      !canUseNormalShop(ui) || cantAfford,
      P + 'public/button_window_green.png',
    );
    if(!canUseNormalShop(ui)&&!value.busy)body.append(note(blocker(ui),'error'));
  }else if(value.mode==='recover'&&value.stage!=='done')body.append(note('Không có giao dịch đang chờ.'));
  else if(value.stage==='done') {
    const doneBox = element('div', null, 'm81345-zing-done');
    doneBox.append(element('h2', value.mode === 'open_box' ? 'Mở hộp thành công!' : 'Giao dịch thành công!'));
    body.append(doneBox);
  }
  if(value.notice){const status=note(value.notice);status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.classList.add('m81345-shop-dialog-status');body.append(status);}
  const close=button(value.stage==='done'?'Đóng':'Hủy bỏ',cancel,'normal-shop-cancel');
  if(primary)footer.append(primary);
  const remainingBox = findRemainingBox(ui, value);
  if (value.stage === 'done' && value.mode === 'open_box' && remainingBox && remainingBox.count > 0) {
    const nextBtn = button(`Mở tiếp (còn ${remainingBox.count})`, () => openNextOne(ui, value), 'normal-shop-open-next', false, P + 'public/button_window_green.png');
    footer.append(nextBtn);
    if (remainingBox.count >= 2) {
      const nextBatchCount = Math.min(10, remainingBox.count);
      const batchBtn = button(`Mở tiếp ${nextBatchCount} hộp`, () => openBatchBoxes(ui, value, nextBatchCount), 'normal-shop-open-batch', false, P + 'public/button_window_green.png');
      footer.append(batchBtn);
    }
  }
  footer.append(close);
  content.append(body,footer);overlay.append(root);overlay.initialFocus=primary && !primary.disabled ? primary : close;
  overlay.addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();cancel();}
    if(event.key==='Tab'){const nodes=[...overlay.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')];
      if(!nodes.length)return;event.preventDefault();const index=nodes.indexOf(document.activeElement);nodes[(index+(event.shiftKey?-1:1)+nodes.length)%nodes.length].focus();}});
  return overlay;
}
