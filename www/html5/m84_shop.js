import {element,nativeText,numberText,textInput,note} from './m8_ui_helpers.js';
import {createNativePanel} from './m81_native_panel.js';
import {at,panelArt,panelAsset,nativeLabel,nativeButton,createCharacterAppearance,characterAsset,decorationAsset,nativeCharacterBonus} from './m84_character.js';
import {normalShopType,renderNormalShopGoods,renderNormalShopRecovery,createShopCardShell,createShopPriceBar} from './m81345_shop_ui.js';
import {openEventsDialog} from './m8_events.js';

const P='zh_CN/gui_summer/controls/';
export const SHOP_NATIVE_GEOMETRY=Object.freeze({size:[1020,620],avatar:[16,49,210,302],inside:[225,85,776,446],
  cards:[235,136,758,396],wallet:[21,356,204,29],pager:[301,539,616,28]});
const comma=value=>Math.max(0,Number(value)||0).toLocaleString('en-US');
const SHOP_PAGE_SIZE=6;

export function renderNativeShop(ui,body,{purchaseState,previewAppearance,currencyName}) {
  body.classList.add('m84-shop');body.dataset.nativeFrame='ShopFrame';body.tabIndex=-1;
  const inside=createNativePanel({assets:ui.assets.panels.assets,kind:'box3',state:'DARK_BG',width:776,height:446});
  body.append(at(inside.root,225,85));
  const appearance=previewAppearance(ui.snapshot.meta?.character||{},ui.shopPreview);
  body.append(at(createCharacterAppearance(ui,appearance,{mode:'shop'}),16,49,210,302));
  const mainTabs=[
    ['normal:1','Đề cử','title/nav_recommend_t.png',15],['normal:2','Tank','title/nav_tank_t.png',113],
    ['normal:7','Skin','title/nav_tankskin_t.png',208],[4,'Thời trang','title/nav_clothe_t.png',303],
    [7,'Trang trí','title/nav_individual_t.png',396],['normal:4','Vật phẩm','title/nav_meterial_t.png',490],
    ['normal:5','Nguyên liệu','title/nav_item_t.png',581],['normal:6','Trợ thủ','shop/title_helper_t.png',672],
  ];
  for(const [id,label,word,x] of mainTabs){
    const selected=id===ui.shopType;
    const button=nativeButton(ui,{skin:P+'shop/shop_navItem'+(selected?'Selected':'')+'.png',icon:P+word,
      label,x:224+x,y:55,width:101,height:33,testId:id?`shop-type-${id}`:`shop-native-${x}`,
      disabled:id==null,title:id==null?`${label}: chưa có mặt hàng được mở trên máy chủ`:label,
      className:id==null?'m84-native-unavailable':'',module:'ShopModuleFactory',
      onClick:()=>{ui.shopType=id;ui.page=0;ui.query='';ui.shopSub='all';ui.shopSearchOpen=false;ui.render();ui.loadSection();}});
    button.setAttribute('aria-pressed',String(selected));body.append(button);
  }
  const sub=ui.shopSub||'all';
  for(const [key,label,x,shape,tip] of [
    ['all','Toàn bộ',0,'left','Hiển thị toàn bộ mặt hàng trong mục'],
    ['sale','SALE',88,'center','Gói ưu đãi, đa tiền tệ & vật phẩm giá tốt'],
    ['gift','Xu Khóa',176,'center','Lọc vật phẩm mua bằng Xu Khóa'],
  ]){
    const button=nativeButton(ui,{skin:P+`shop/shop_subnavItem${sub===key?'Selected':''}_${shape}.png`,text:label,
      label,x:240+x,y:101,width:90,height:28,title:tip,
      testId:`shop-filter-${key}`,module:'ShopModuleFactory',onClick:()=>{ui.shopSub=key;ui.page=0;ui.render();}});
    button.setAttribute('aria-pressed',String(key===sub));if(key==='all')button.setAttribute('aria-keyshortcuts','/');body.append(button);
  }
  const searchWrap = at(element('div', null, 'm84-shop-inline-search'), 516, 101, 352, 28);
  searchWrap.setAttribute('role', 'search');
  const searchInput = textInput(ui.query || '', {placeholder: 'Tìm tên vật phẩm… (phím /)', maxLength: 80});
  searchInput.dataset.accountField = 'shop-search';
  searchInput.setAttribute('aria-label', 'Tìm vật phẩm trong cửa hàng');
  searchInput.addEventListener('input', () => { ui.query = searchInput.value; ui.page = 0; ui.render(); });
  searchWrap.append(searchInput);
  if (ui.query) {
    searchWrap.append(ui.button('×', () => { ui.query = ''; ui.page = 0; ui.render(); searchInput.focus(); }, {
      testId: 'shop-search-close',
      title: 'Xóa tìm kiếm',
      className: 'm84-shop-search-clear',
    }));
  }
  body.append(searchWrap);

  const currency=ui.snapshot.meta?.character?.currency||{};
  for(const [index,[key,label,icon]] of [['cash','Xu','money'],['silver','Xu Khóa','coupon'],['golden','Xu Bạc','diamond']].entries()){
    const y=356+index*30;
    body.append(panelArt(ui,P+'public/label200x28.png',21,y),panelArt(ui,P+`shop/${icon}.png`,29,y+2),
      nativeLabel(label,54,y+4,60,24,{align:'center'}),nativeLabel(comma(currency[key]),95,y+4,120,24,{align:'right'}));
  }
  const eventsBtn = ui.button('🎁 QUÀ & SỰ KIỆN', () => openEventsDialog(ui, 'daily'), {
    testId: 'shop-events',
    className: 'm84-shop-events-cta',
    title: 'Mở Báo danh, Quà Tân Thủ, Vòng Quay & Đổi Giftcode',
  });
  at(eventsBtn, 26, 480, 194, 42);
  body.append(eventsBtn);
  body.append(panelArt(ui,P+'public/window_button_blue_bk.png',57,535),nativeButton(ui,{
    skin:P+'public/button_window_blue.png',icon:P+'shop/word_mypack_t.png',label:'Kho',x:61,y:539,
    testId:'shop-inventory',onClick:()=>ui.setSection('inventory')}));
  if(normalShopType(ui.shopType))renderNormalShopGoods(ui,body);
  else {
  const queryLower = (ui.query||'').trim().toLocaleLowerCase('vi');
  const rows=(ui.catalog.cosmetics||[]).filter(row=>{
    if(row.containerType!==ui.shopType)return false;
    if(queryLower&&!nativeText(row.name).toLocaleLowerCase('vi').includes(queryLower))return false;
    if(sub==='gift')return row.coinType===3;
    if(sub==='sale')return row.coinType===3||row.price<=500;
    return true;
  });
  const pages=Math.max(1,Math.ceil(rows.length/SHOP_PAGE_SIZE));ui.page=Math.max(0,Math.min(Number(ui.page)||0,pages-1));
  const cards=at(element('div',null,'m84-shop-cards m81345-shop-cards'),235,136,758,396);
  for(const [index,goods] of rows.slice(ui.page*SHOP_PAGE_SIZE,ui.page*SHOP_PAGE_SIZE+SHOP_PAGE_SIZE).entries()){
    const col=index%3,row=Math.floor(index/3);
    const state=purchaseState(ui.snapshot.meta,goods),name=nativeText(goods.name);
    const tryButton = ui.button('Thử', () => {
      ui.shopPreview={...ui.shopPreview,[goods.containerType===4?'avatarId':'decorateId']:goods.itemId};
      ui.render();
    }, {testId:'shop-try-'+goods.itemId, className:'m81345-shop-try-pill', title:'Mặc thử '+name});
    const card = createShopCardShell(name, {col, row, isNew: ui.page === 0 && index === 0, headerAction: tryButton});
    card.dataset.goodsId=String(goods.goodsId);card.dataset.itemId=String(goods.itemId);

    const cardBody = element('div', null, 'm81345-shop-card-body');
    const leftCol = element('div', null, 'm81345-shop-col-left');
    const asset=goods.containerType===4?characterAsset(ui,goods.itemId):decorationAsset(ui,goods.itemId,'icon');
    const previewCell = element('div', null, 'm81345-shop-item-cell-v2');
    previewCell.style.width = '78px'; previewCell.style.height = '86px';
    if (asset) {
      const aw = goods.containerType === 4 ? 62 : 70;
      const ah = goods.containerType === 4 ? 82 : 70;
      previewCell.append(panelArt(ui, asset, (78 - aw) / 2, (86 - ah) / 2, aw, ah));
    } else {
      previewCell.append(element('span', '✨', 'm81345-shop-icon-fallback'));
    }
    leftCol.append(previewCell);

    const rightCol = element('div', null, 'm81345-shop-col-right');
    const bonuses = nativeCharacterBonus(ui.assets.accountPresentation,{[goods.containerType===4?'avatarId':'decorateId']:goods.itemId},goods.containerType===4?'avatar':'decoration');
    const descText = bonuses || (goods.containerType === 4 ? 'Trang phục nhân vật vĩnh viễn.' : 'Khung nền trang trí hồ sơ.');
    rightCol.append(element('p', descText, 'm81345-shop-description-v2' + (bonuses ? ' is-bonus' : '')));

    const actions = element('div', null, 'm81345-shop-actions-v2');
    if (state.owned) {
      rightCol.append(element('div', 'Đã sở hữu vĩnh viễn', 'm81345-shop-price-pill-v2 m81345-shop-owned-pill'));
      actions.append(ui.button(state.equipped ? 'Đang dùng' : 'Trang bị', () => ui.perform(() => ui.client.useCosmetic(goods.containerType, state.item.slotNo), 'Đã thay đổi diện mạo.'), {
        disabled: state.equipped || !ui.canMutate(),
        testId: `shop-equip-${goods.itemId}`,
        className: 'm81345-shop-equip-btn',
        title: state.equipped ? 'Đang sử dụng' : 'Sử dụng ' + name,
      }));
    } else {
      rightCol.append(createShopPriceBar(goods.coinType, goods.price));
      const buyBtn = ui.button('', () => ui.confirm('Mua ' + name,
        `Sở hữu vĩnh viễn · ${numberText(goods.price)} ${currencyName(goods.coinType)}. Số dư hiện tại: ${numberText(state.balance)} ${currencyName(goods.coinType)}.`,
        () => ui.client.purchaseCosmetic({...goods, kind: 1, count: 1}),
        {kind: 'shop', goods, purchaseState: () => purchaseState(ui.snapshot.meta, goods), image: asset, button: 'Mua', success: 'Đã mua. Vật phẩm đã có trong kho.'}), {
        disabled: !state.affordable || !ui.canMutate(),
        testId: `shop-buy-${goods.itemId}`,
        className: 'm81345-shop-buy-btn',
        title: state.affordable ? 'Mua ' + name : 'Chưa đủ ' + currencyName(goods.coinType) + '.',
      });
      buyBtn.append(element('span', '🛒', 'm81345-shop-buy-ico'), element('span', 'MUA'));
      actions.append(buyBtn);
    }
    rightCol.append(actions);
    cardBody.append(leftCol, rightCol);
    card.append(cardBody);
    cards.append(card);
  }
  body.append(cards,ui.nativePager('shop',pages,body));
  if(!rows.length)body.append(at(note('Không tìm thấy vật phẩm phù hợp.'),250,174,700,28));
  renderNormalShopRecovery(ui,body,{shop:true});
  }
  body.addEventListener('keydown',event=>{if(event.key==='/'&&!['INPUT','TEXTAREA'].includes(event.target.tagName)){event.preventDefault();searchInput.focus();}});
  const searchButton=ui.button('Tìm tên vật phẩm',()=>searchInput.focus(),{testId:'shop-search-open',className:'m84-screen-reader-action'});
  searchButton.setAttribute('aria-keyshortcuts','/');body.append(searchButton);
}
