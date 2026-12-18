/* KHO ỨNG DỤNG – service worker của một ứng dụng trong kho (đặt cùng thư mục ứng dụng, tên sw.js). © Nguyễn Xuân Thủy
   Tệp của ứng dụng nằm trên mạng ở dạng mã hoá (*.btbk, danh sách trong kho-goi.json). Khi trang hỏi tệp, service worker lấy bản mã hoá
   (có mạng: bản mới nhất; không mạng: bản đã lưu trên máy), giải mã bằng khoá nhóm mở bằng mã kích hoạt (IndexedDB) rồi trả về như tệp thường
   – ứng dụng chạy như trước, cùng địa chỉ. Chưa có mã thì trả trang nhập mã (index.html trên mạng). Ứng dụng tự đăng ký 'sw.js' cũng là tệp này.
   Từ 18/12/2026 (mỗi mã 1 điện thoại + 1 máy tính): khoá ứng dụng do máy chủ kích hoạt cấp cho máy đang giữ mã; mỗi lần mở ứng dụng (có mạng,
   cách lần trước trên 1 giờ) kiểm lại ngầm – mã đã chuyển sang máy khác thì bỏ khoá trên máy này, báo một dòng trên trang, lần mở sau hỏi chuyển mã. */
importScripts('/kho/kho.js');
const GOC = new URL('./', self.location).pathname;          // vd /BienTapBDDC/dien-thoai/
const CACHE = 'btb-kho:' + GOC, CDN = 'btb-kho:cdn';
const CHUNG = ['/kho/kho.js', '/kho/mo.js'];
let GOI = null, LUU = null;
const KIEU = { html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg',
  jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', wasm: 'application/wasm', pdf: 'application/pdf', glb: 'model/gltf-binary', gltf: 'model/gltf+json',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', xml: 'application/xml', csv: 'text/csv; charset=utf-8' };
const kieu = t => KIEU[(t.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';

// lấy từ mạng (bản mới nhất, lưu lại) – không mạng hoặc mạng quá chậm thì dùng bản đã lưu
async function mang(url, cho) {
  const c = await caches.open(CACHE);
  try {
    const r = await Promise.race([fetch(url, { cache: 'no-cache' }), new Promise((_, no) => setTimeout(() => no(new Error('chậm')), cho || 8000))]);
    if (r.ok) { c.put(url, r.clone()).catch(() => {}); return r; }
    const l = await c.match(url); return l || r;
  } catch (e) { const l = await c.match(url); if (l) return l; throw e; }
}
async function goi(moi) {
  if (GOI && !moi) return GOI;
  try { const r = await mang(GOC + 'kho-goi.json', 5000); if (r.ok) GOI = await r.clone().json(); } catch (e) {}
  return GOI;
}
async function napTruoc() {
  const j = await goi(true); if (!j) return;
  const c = await caches.open(CACHE);
  const ds = [GOC + 'index.html', GOC + 'sw.js'].concat(Object.values(j.tep || {}).map(t => GOC + t.g), (j.cong || []).map(t => GOC + t));
  await Promise.all(ds.map(u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? c.put(u, r) : 0).catch(() => {})));
  const cc = await caches.open('btb-kho:chung'); await Promise.all(CHUNG.map(u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? cc.put(u, r) : 0).catch(() => {})));
}
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(napTruoc().catch(() => {})); });
// không xoá bộ nhớ đệm nào khác của trang (thư viện pháp luật đã tải 'btb-thuvien', dữ liệu của ứng dụng…)
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data && e.data.lenh === 'doi-khoa') LUU = null; });

// trang nhập mã (index.html trên mạng)
async function trangMo() { try { return await mang(GOC + 'index.html', 6000); } catch (e) { return new Response('Chưa mở được – cần mạng ở lần mở đầu tiên.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); } }
// mã kích hoạt có sẵn cho ứng dụng (ứng dụng tự kiểm bản quyền bằng mã này) – chèn đầu trang trước mọi đoạn mã của ứng dụng;
// kèm đoạn nhận tin "mã đã chuyển sang máy khác" từ service worker: hiện một dòng báo cuối trang, ứng dụng đang mở vẫn chạy tiếp
const BAO = '<script>try{navigator.serviceWorker.addEventListener("message",function(e){var d=e.data;if(!d||d.lenh!=="btb-kho-mat"||document.getElementById("btb-kho-bao"))return;' +
  'var b=document.createElement("div");b.id="btb-kho-bao";b.setAttribute("style","position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;background:#7c2d12;color:#fff;font:14px/1.4 system-ui,sans-serif;padding:10px 12px;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.3)");' +
  'b.textContent=d.chu;b.onclick=function(){b.remove()};(document.body||document.documentElement).appendChild(b)})}catch(e){}</script>';
function chenMa(d, ma) {
  let s = new TextDecoder().decode(d); const m = JSON.stringify(ma);
  const tag = '<script>try{if(localStorage.getItem("mapdgn_lic")!==' + m + ')localStorage.setItem("mapdgn_lic",' + m + ')}catch(e){}</script>' + BAO;
  const i = s.search(/<head[^>]*>/i);
  if (i >= 0) { const j = s.indexOf('>', i) + 1; s = s.slice(0, j) + tag + s.slice(j); } else s = tag + s;
  return new TextEncoder().encode(s);
}
async function moTep(q, rel, dieuHuong) {
  const j = await goi(dieuHuong); const t = j && j.tep && j.tep[rel];
  if (!t) return mang(q.url.split('#')[0].split('?')[0]).catch(() => new Response('', { status: 504 }));
  if (!LUU) { try { LUU = await Kho.doc(); } catch (e) { LUU = null; } }
  if (!LUU) return dieuHuong ? trangMo() : new Response('Cần mã kích hoạt', { status: 403 });
  let r; try { r = await mang(GOC + t.g, t.co > 3e6 ? 30000 : 10000); } catch (e) { r = null; }
  if (!r || !r.ok) return dieuHuong ? trangMo() : new Response('Chưa tải được ' + rel + ' – cần mạng ở lần mở đầu tiên.', { status: 503 });
  const b = new Uint8Array(await r.arrayBuffer());
  const kv = Kho.laTepKho(b) ? Kho.kvTep(b) : -1; let K = LUU.ks && LUU.ks[kv];
  if (!K && kv >= 0) {            // chưa có khoá ứng dụng (máy mới, khoá đã đổi) – hỏi máy chủ kích hoạt bằng mã đang lưu
    const x = await Kho.moWeb(LUU.ma, false);
    if (x.kq === 'ok') { LUU = x.luu; K = LUU.ks[kv]; }
    else if (x.kq === 'sai') { try { await Kho.ghi(null); } catch (e) {} LUU = null; return dieuHuong ? trangMo() : new Response('Mã kích hoạt đã bị thu hồi', { status: 403 }); }
    else if (x.kq === 'khac') { try { await Kho.boKhoaWeb(); } catch (e) {} LUU = null; return dieuHuong ? trangMo() : new Response('Mã kích hoạt đang dùng trên máy khác', { status: 403 }); }
  }
  if (!K) return dieuHuong ? trangMo() : new Response('Chưa có khoá mở tệp – kiểm tra mạng', { status: 503 });
  let d; try { d = await Kho.giaiTep(K, b); } catch (e) { return new Response('Tệp hỏng: ' + e.message, { status: 500 }); }
  if (/\.html?$/i.test(rel)) d = chenMa(d, LUU.ma);
  return new Response(d, { headers: { 'Content-Type': kieu(rel), 'Cache-Control': 'no-store' } });
}
// kiểm ngầm khi mở ứng dụng: máy này còn giữ mã không (có mạng, cách lần kiểm trước trên 1 giờ)
let dangKiem = false;
async function kiemNen() {
  if (dangKiem) return; dangKiem = true;
  try {
    let L = null; try { L = await Kho.doc(); } catch (e) {}
    if (!L || !L.ma || !Kho.coWeb(L) || Date.now() - (L.kiem || 0) < 36e5) return;
    if (self.navigator && navigator.onLine === false) return;
    const x = await Kho.moWeb(L.ma, false);
    if (x.kq === 'ok') { LUU = x.luu; return; }
    let chu = '';
    if (x.kq === 'khac') { await Kho.boKhoaWeb(); chu = 'Mã kích hoạt số ' + (x.maso || Kho.maSo(L.ma)) + ' đã chuyển sang máy khác (' + (x.ten || 'điện thoại khác') + '). Ứng dụng đang mở vẫn dùng được đến khi đóng; lần mở sau cần chọn dùng mã trên máy này.'; }
    else if (x.kq === 'sai') { await Kho.ghi(null); chu = 'Mã kích hoạt trên máy này đã bị thu hồi. Lần mở sau cần nhập mã mới.'; }
    else return;   // chưa kết nối được: kiểm lại lần mở sau
    LUU = null; await new Promise(ok => setTimeout(ok, 1500));   // đợi trang vừa mở gắn xong đoạn nhận tin
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) { try { c.postMessage({ lenh: 'btb-kho-mat', kq: x.kq, chu }); } catch (e) {} }
  } catch (e) {} finally { dangKiem = false; }
}
async function cdn(q) {
  const c = await caches.open(CDN); const l = await c.match(q.url);
  if (l) return l;
  const r = await fetch(q); if (r.ok) c.put(q.url, r.clone()).catch(() => {}); return r;
}
async function chung(q, p) {
  const c = await caches.open('btb-kho:chung');
  try { const r = await fetch(p, { cache: 'no-cache' }); if (r.ok) { c.put(p, r.clone()).catch(() => {}); return r; } } catch (e) {}
  return (await c.match(p)) || fetch(q);
}
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return;
  const u = new URL(q.url);
  if (u.origin !== location.origin) { if (/^(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com)$/.test(u.hostname)) e.respondWith(cdn(q)); return; }
  if (CHUNG.includes(u.pathname)) { e.respondWith(chung(q, u.pathname)); return; }
  if (!u.pathname.startsWith(GOC)) return;
  let rel; try { rel = decodeURIComponent(u.pathname.slice(GOC.length)); } catch (x) { rel = u.pathname.slice(GOC.length); }
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  if (rel === 'sw.js' || rel === 'kho-goi.json') return;
  e.respondWith(moTep(q, rel, q.mode === 'navigate'));
  if (q.mode === 'navigate') e.waitUntil(kiemNen());
});
