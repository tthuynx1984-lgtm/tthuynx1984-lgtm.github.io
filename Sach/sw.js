/* KHO ỨNG DỤNG – service worker của một ứng dụng trong kho (đặt cùng thư mục ứng dụng, tên sw.js). © Nguyễn Xuân Thủy
   Tệp của ứng dụng nằm trên mạng ở dạng mã hoá (*.btbk, danh sách trong kho-goi.json). Khi trang hỏi tệp, service worker lấy bản mã hoá
   (có mạng: bản mới nhất; không mạng: bản đã lưu trên máy), giải mã bằng khoá nhóm mở bằng mã kích hoạt (IndexedDB) rồi trả về như tệp thường
   – ứng dụng chạy như trước, cùng địa chỉ. Chưa có mã thì trả trang nhập mã (index.html trên mạng). Ứng dụng tự đăng ký 'sw.js' cũng là tệp này. */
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
// mã kích hoạt có sẵn cho ứng dụng (ứng dụng tự kiểm bản quyền bằng mã này) – chèn đầu trang trước mọi đoạn mã của ứng dụng
function chenMa(d, ma) {
  let s = new TextDecoder().decode(d); const m = JSON.stringify(ma);
  const tag = '<script>try{if(localStorage.getItem("mapdgn_lic")!==' + m + ')localStorage.setItem("mapdgn_lic",' + m + ')}catch(e){}</script>';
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
  if (!K && kv >= 0) {            // khoá nhóm đã đổi (thu hồi mã khác) – lấy lại bằng mã đang lưu
    const x = await Kho.layKhoa(LUU.ma);
    if (x.kq === 'ok') { LUU = x.luu; K = LUU.ks[kv]; }
    else if (x.kq === 'sai') { try { await Kho.ghi(null); } catch (e) {} LUU = null; return dieuHuong ? trangMo() : new Response('Mã kích hoạt đã bị thu hồi', { status: 403 }); }
  }
  if (!K) return dieuHuong ? trangMo() : new Response('Chưa có khoá mở tệp – kiểm tra mạng', { status: 503 });
  let d; try { d = await Kho.giaiTep(K, b); } catch (e) { return new Response('Tệp hỏng: ' + e.message, { status: 500 }); }
  if (/\.html?$/i.test(rel)) d = chenMa(d, LUU.ma);
  return new Response(d, { headers: { 'Content-Type': kieu(rel), 'Cache-Control': 'no-store' } });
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
});
