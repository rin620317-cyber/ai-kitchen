// アプリの状態管理と端末内保存(localStorage)。
// v1は端末内のみ。将来ここをFirestore等に差し替えれば「常に連動」に拡張できる。
import { dateFromNow, uid } from './util.js';

const KEY = 'futari.kitchen.state.v2';

function seed() {
  return {
    version: 1,
    apiKey: '',
    model: 'flash-lite',
    currentHouseholdId: 'hh-hayashi',
    households: [
      {
        id: 'hh-hayashi', name: '林家', tag: '自宅', mode: 'growing', guests: 0,
        policy: { timeSaver: true, nutrition: true, toddlerSplit: true },
        members: [
          { id: uid(), name: '夫', initial: '夫', tone: 'green', birth: '1985-03-12', role: 'しっかり量', toddler: false, dislikes: [] },
          { id: uid(), name: '妻', initial: '妻', tone: 'rose', birth: '1988-07-20', role: '野菜多め希望', toddler: false, dislikes: [] },
          { id: uid(), name: '長男', initial: '長', tone: 'amber', birth: '2014-05-08', role: '食べ盛り・多め', toddler: false, dislikes: [] },
          { id: uid(), name: '長女', initial: '長', tone: 'amber', birth: '2016-09-15', role: '', toddler: false, dislikes: ['ピーマン'] },
          { id: uid(), name: '次男', initial: '次', tone: 'rose', birth: '2024-01-22', role: '取り分け・薄味', toddler: true, dislikes: [] }
        ],
        fridge: [
          { id: uid(), name: '鶏もも肉', qty: '2枚', expiry: dateFromNow(2), section: 'fridge' },
          { id: uid(), name: '豚こま肉', qty: '300g', expiry: dateFromNow(1), section: 'fridge' },
          { id: uid(), name: '卵', qty: '6個', expiry: dateFromNow(9), section: 'fridge' },
          { id: uid(), name: '牛乳', qty: '残りわずか', expiry: dateFromNow(3), section: 'fridge' },
          { id: uid(), name: 'ほうれん草', qty: '1束', expiry: dateFromNow(2), section: 'fridge' },
          { id: uid(), name: 'キャベツ', qty: '1/2個', expiry: dateFromNow(5), section: 'fridge' },
          { id: uid(), name: '冷凍うどん', qty: '3玉', expiry: dateFromNow(42), section: 'freezer' },
          { id: uid(), name: '鮭（冷凍）', qty: '4切れ', expiry: dateFromNow(30), section: 'freezer' },
          { id: uid(), name: 'ミニトマト', qty: 'ひとパック', expiry: dateFromNow(4), section: 'garden', harvest: dateFromNow(0) },
          { id: uid(), name: 'なす', qty: '3本', expiry: dateFromNow(5), section: 'garden', harvest: dateFromNow(-1) }
        ],
        pantry: [
          { id: uid(), name: '米', ok: true }, { id: uid(), name: '醤油', ok: true },
          { id: uid(), name: '味噌', ok: true }, { id: uid(), name: 'みりん・酒', ok: true },
          { id: uid(), name: '砂糖', ok: true }, { id: uid(), name: 'サラダ油', ok: false },
          { id: uid(), name: '玉ねぎ', ok: true }, { id: uid(), name: 'じゃがいも', ok: true }
        ],
        shopping: [
          { id: uid(), name: '牛乳 2本', who: '妻', tone: 'rose', done: false, group: 'スーパー' },
          { id: uid(), name: 'サラダ油', who: '常備品', tone: 'green', done: false, group: 'スーパー' },
          { id: uid(), name: 'おむつ Lサイズ', who: '妻', tone: 'rose', done: false, group: 'ドラッグストア' }
        ],
        savedRecipes: []
      },
      {
        id: 'hh-jikka', name: '実家', tag: '祖父母', mode: 'senior', guests: 0,
        policy: { timeSaver: false, nutrition: true, toddlerSplit: true },
        members: [
          { id: uid(), name: '祖父', initial: '祖', tone: 'green', birth: '1952-04-10', role: '薄味・やわらかめ', toddler: false, dislikes: [] },
          { id: uid(), name: '祖母', initial: '祖', tone: 'rose', birth: '1955-08-03', role: '少なめでOK', toddler: false, dislikes: [] }
        ],
        fridge: [
          { id: uid(), name: '鶏もも肉', qty: '1枚', expiry: dateFromNow(2), section: 'fridge' },
          { id: uid(), name: '豆腐', qty: '1丁', expiry: dateFromNow(2), section: 'fridge' },
          { id: uid(), name: '大根', qty: '1/2本', expiry: dateFromNow(6), section: 'fridge' }
        ],
        pantry: [
          { id: uid(), name: '米', ok: true }, { id: uid(), name: '醤油', ok: true },
          { id: uid(), name: '味噌', ok: true }, { id: uid(), name: 'だしパック', ok: false }
        ],
        shopping: [
          { id: uid(), name: '豆腐 2丁', who: '祖母', tone: 'rose', done: false, group: 'スーパー' }
        ],
        savedRecipes: []
      }
    ]
  };
}

let state = null;

// 同期用フック。保存のたびに呼ばれる（sync.js が購読）。suppress中（リモート反映中）は呼ばない。
let onSave = null;
let suppress = false;
export function setOnSave(fn) { onSave = fn; }

// 端末ごとに固有で、家族間で共有しない項目（同期から除外し、リモート反映時も自分の値を保つ）。
const LOCAL_TOP = ['apiKey', 'model', 'currentHouseholdId'];
const LOCAL_HH = ['bgPhoto', 'bgStrength', 'headerPhoto', 'headerStrength'];

// 同期に載せるデータ（端末固有の項目を除いたもの）。
export function syncPayload() {
  const clone = JSON.parse(JSON.stringify(state));
  LOCAL_TOP.forEach(k => delete clone[k]);
  (clone.households || []).forEach(h => LOCAL_HH.forEach(k => delete h[k]));
  return clone;
}

// リモートから受け取ったデータを反映（端末固有の項目は自分の値を維持）。成功でtrue。
export function applySync(remote) {
  if (!remote || !Array.isArray(remote.households) || !remote.households.length) return false;
  suppress = true;
  try {
    const keepTop = {}; LOCAL_TOP.forEach(k => keepTop[k] = state[k]);
    const keepHH = {}; state.households.forEach(h => { keepHH[h.id] = {}; LOCAL_HH.forEach(k => keepHH[h.id][k] = h[k]); });
    const next = JSON.parse(JSON.stringify(remote));
    LOCAL_TOP.forEach(k => { if (keepTop[k] !== undefined) next[k] = keepTop[k]; });
    (next.households || []).forEach(h => { const kh = keepHH[h.id]; if (kh) LOCAL_HH.forEach(k => { if (kh[k] !== undefined) h[k] = kh[k]; }); });
    if (!next.households.some(h => h.id === next.currentHouseholdId)) next.currentHouseholdId = next.households[0].id;
    state = next;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 容量超過等は無視 */ }
  } finally { suppress = false; }
  return true;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { state = JSON.parse(raw); }
  } catch (e) { /* 壊れていたら作り直す */ }
  if (!state || !state.households) state = seed();
  return state;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 容量超過等は無視 */ }
  if (onSave && !suppress) { try { onSave(); } catch (e) { /* 同期側の失敗は無視 */ } }
}

export function getState() { return state; }

// バックアップ：現在のデータをJSON文字列で書き出す。
export function exportData() { return JSON.stringify(state); }

// 復元：JSON文字列を検証して全データを置き換える。成功でtrue。
export function importData(str) {
  let parsed;
  try { parsed = JSON.parse(str); } catch (e) { return false; }
  if (!parsed || !Array.isArray(parsed.households) || !parsed.households.length) return false;
  state = parsed;
  if (!state.households.some(h => h.id === state.currentHouseholdId)) {
    state.currentHouseholdId = state.households[0].id;
  }
  save();
  return true;
}

export function hh() {
  return state.households.find(h => h.id === state.currentHouseholdId) || state.households[0];
}

export function switchHousehold(id) {
  state.currentHouseholdId = id;
  save();
}

export function updateHousehold(patch) { Object.assign(hh(), patch); save(); }

export function setApiKey(k) { state.apiKey = (k || '').trim(); save(); }
export function apiKey() { return state.apiKey; }

// AIキーの家族共有：sharedApiKey は同期データに載る（端末固有ではない）ので、
// 親機で1つ入れて共有すれば、他の端末はキー未設定でもAIが動く。
// 実際にAIに使うキーは「自分のキー優先、無ければ家族の共有キー」。
export function sharedApiKey() { return (state.sharedApiKey || '').trim(); }
export function effectiveApiKey() { return (state.apiKey || '').trim() || sharedApiKey(); }
export function keyIsShared() { return !!sharedApiKey(); }
export function usingSharedKey() { return !((state.apiKey || '').trim()) && keyIsShared(); }
export function setShareKey(on) {
  state.sharedApiKey = on ? (state.apiKey || '').trim() : '';
  save();
}

export function model() { const m = state.model; return (m === 'flash' || m === 'flash-lite') ? m : 'flash-lite'; }
export function setModel(m) { state.model = m; save(); }

// 世帯ごとの背景写真（データURL）と、白オーバーレイの強さ(0-100=写真の見え方)。
export function bgPhoto() { return hh().bgPhoto || ''; }
export function bgStrength() { const h = hh(); return (h.bgStrength == null ? 35 : h.bgStrength); }
export function setBgPhoto(dataUrl) { hh().bgPhoto = dataUrl || ''; save(); }
export function setBgStrength(v) { hh().bgStrength = Math.max(0, Math.min(100, v)); save(); }

// ヘッダー右上の家族写真（丸アイコン）と、その不透明度(30-100)。端末ごとに保持。
export function headerPhoto() { return hh().headerPhoto || ''; }
export function headerStrength() { const h = hh(); return (h.headerStrength == null ? 85 : h.headerStrength); }
export function setHeaderPhoto(dataUrl) { hh().headerPhoto = dataUrl || ''; save(); }
export function setHeaderStrength(v) { hh().headerStrength = Math.max(30, Math.min(100, v)); save(); }

export function setMode(mode) { hh().mode = mode; save(); }
export function setGuests(delta) {
  const h = hh();
  h.guests = Math.max(0, Math.min(6, (h.guests || 0) + delta));
  save();
}
export function togglePolicy(k) { const h = hh(); h.policy[k] = !h.policy[k]; save(); }

// 来客名簿：登録しておき、来る日だけ active=true にする（毎回入力しなくてよい）。
export function activeGuests(h) { h = h || hh(); return (h.guestRoster || []).filter(g => g.active); }
export function addGuest(g) {
  const h = hh(); h.guestRoster = h.guestRoster || [];
  h.guestRoster.push(Object.assign({ id: uid(), name: '来客', birth: '', toddler: false, dislikes: [], active: true }, g));
  save();
}
export function updateGuest(id, patch) { const g = (hh().guestRoster || []).find(x => x.id === id); if (g) { Object.assign(g, patch); save(); } }
export function removeGuest(id) { const h = hh(); h.guestRoster = (h.guestRoster || []).filter(x => x.id !== id); save(); }
export function toggleGuest(id) { const g = (hh().guestRoster || []).find(x => x.id === id); if (g) { g.active = !g.active; save(); } }

export function servingCount(h) { h = h || hh(); return h.members.length + activeGuests(h).length + (h.guests || 0); }

export function toddlerPresent(h) {
  h = h || hh();
  if (h.members.some(m => m.toddler)) return true;
  if (activeGuests(h).some(g => g.toddler)) return true;
  // 実家に孫（乳幼児含む）が泊まる想定（名前なしの追加人数のとき）
  return h.id === 'hh-jikka' && (h.guests || 0) > 0;
}

export function dislikes(h) {
  h = h || hh();
  const set = new Set();
  h.members.forEach(m => (m.dislikes || []).forEach(d => set.add(d)));
  activeGuests(h).forEach(g => (g.dislikes || []).forEach(d => set.add(d)));
  return Array.from(set);
}

// 在庫・買い物の編集
export function addStock(name, qty, expiry, section, harvest) {
  const it = { id: uid(), name: name.trim(), qty: (qty || '').trim(), expiry: expiry || null, section: section || 'fridge', addedAt: Date.now() };
  if (section === 'garden') it.harvest = harvest || null;
  hh().fridge.push(it);
  save();
}
export function updateStock(id, patch) {
  const it = hh().fridge.find(x => x.id === id);
  if (it) { Object.assign(it, patch); save(); }
}
export function removeStock(id) {
  const h = hh(); h.fridge = h.fridge.filter(x => x.id !== id); save();
}

// 畑（自家菜園）で採れたもの。献立では最優先で使う。
export function gardenItems(h) { h = h || hh(); return (h.fridge || []).filter(f => f.section === 'garden'); }

// 在庫検索：名前で冷蔵・冷凍・畑・常備品すべてを横断して探す。
export function searchInventory(query) {
  const h = hh();
  const n = (query || '').trim().toLowerCase();
  if (!n) return { fridge: [], pantry: [] };
  const hit = s => String(s || '').toLowerCase().indexOf(n) >= 0;
  return {
    fridge: (h.fridge || []).filter(f => hit(f.name)),
    pantry: (h.pantry || []).filter(p => hit(p.name))
  };
}

// 音声操作用：名前から冷蔵庫の在庫を1件さがす（「なし」は除く）。完全一致→部分一致の順。
export function findFridgeByName(name) {
  const h = hh();
  const n = (name || '').trim();
  if (!n) return null;
  const list = (h.fridge || []).filter(f => f.qty !== 'なし');
  return list.find(f => f.name === n) ||
    list.find(f => f.name.indexOf(n) >= 0 || n.indexOf(f.name) >= 0) || null;
}

// 最近（既定36時間以内に）入った食材。「買った物から献立」用。畑は別扱い。
export function recentStock(h, hours) {
  h = h || hh();
  const since = Date.now() - (hours || 36) * 3600000;
  return (h.fridge || []).filter(f => f.section !== 'garden' && f.addedAt && f.addedAt >= since && f.qty !== 'なし');
}

// 在庫カードのワンタップ操作。
// 使い切った：畑のものは一覧から消す。それ以外は「なし」にして買い物リストへ自動追加。
export function useUpStock(id) {
  const h = hh(); const f = h.fridge.find(x => x.id === id); if (!f) return false;
  const toShop = f.section !== 'garden';
  if (toShop) { f.qty = 'なし'; f._updated = true; pushShoppingAuto(f.name, 'スーパー'); }
  else { h.fridge = h.fridge.filter(x => x.id !== id); }
  save();
  return toShop;
}
// 少なくなった：在庫は残したまま、買い物リストへ自動追加。
export function lowStock(id) {
  const h = hh(); const f = h.fridge.find(x => x.id === id); if (!f) return;
  pushShoppingAuto(f.name, 'スーパー'); save();
}

export function addPantry(name) { hh().pantry.push({ id: uid(), name: name.trim(), ok: true }); save(); }
export function togglePantry(id) { const p = hh().pantry.find(x => x.id === id); if (p) { p.ok = !p.ok; save(); } }
export function removePantry(id) { const h = hh(); h.pantry = h.pantry.filter(x => x.id !== id); save(); }

export function addShopping(name, group) {
  hh().shopping.push({ id: uid(), name: name.trim(), who: '追加', tone: 'green', done: false, group: group || 'スーパー' });
  save();
}
export function pushShoppingAuto(name, group) {
  const list = hh().shopping;
  if (list.some(x => x.name.indexOf(name) === 0 && !x.done)) return;
  list.push({ id: uid(), name: name, who: '自動', tone: 'green', done: false, group: group || 'スーパー' });
}
export function toggleShopping(id) { const s = hh().shopping.find(x => x.id === id); if (s) { s.done = !s.done; save(); } }
export function clearDoneShopping() { const h = hh(); h.shopping = h.shopping.filter(x => !x.done); save(); }

// 家族の編集
export function addMember(m) {
  hh().members.push(Object.assign({ id: uid(), initial: (m.name || '＋').slice(0, 1), tone: 'green', dislikes: [] }, m));
  save();
}
export function updateMember(id, patch) {
  const m = hh().members.find(x => x.id === id);
  if (m) { Object.assign(m, patch); save(); }
}
export function removeMember(id) {
  const h = hh(); h.members = h.members.filter(x => x.id !== id); save();
}

export function saveRecipes(list) { hh().savedRecipes = list; save(); }
