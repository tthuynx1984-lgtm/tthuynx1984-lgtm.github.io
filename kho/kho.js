/* KHO ỨNG DỤNG – mã hoá dùng chung cho trang mở ứng dụng, trang kho và service worker. © Nguyễn Xuân Thủy
   Cùng cách với tools/kho/kho_ma.py (bộ dựng kho) và caidat/KhoMa.cs (trình cập nhật Windows):
   - mã kích hoạt c → chỉ số tra = SHA-256("BTB-KHO-TRA|" + c) (16 byte đầu, hex) và khoá bọc KEK = HMAC-SHA256("BTB-KHO-KEK-1", c)
   - /khoa.json: { kv, ds: { tra: base64(iv + AES-CBC(HMAC(KEK,"enc"), K) + HMAC(HMAC(KEK,"mac"), iv + ct)) } } – khoá nhóm K bọc cho từng mã
   - tệp *.btbk: "BTBK1" + kv(4) + iv(16) + AES-256-CBC(HMAC(K,"file-enc")) + HMAC-SHA256(HMAC(K,"file-mac"), đầu + ct)
   Khoá nhóm lưu trên máy (IndexedDB "btb-kho") để mở được khi không có mạng.
   Từ 18/12/2026 (mỗi mã 1 điện thoại + 1 máy tính): khoa.json chỉ còn khoá tải về (gói, bộ cài Windows). Ứng dụng web mã hoá bằng khoá riêng
   – máy chủ kích hoạt (btbddc-baoloi.netlify.app/api/kichhoat) chỉ gửi khoá đó (bọc theo mã, cùng cách với khoa.json) cho máy đang giữ chỗ
   "điện thoại" (dt) của mã – mã máy ngẫu nhiên lưu ở IndexedDB. Mã dùng trên máy khác (người dùng chọn chuyển) thì máy cũ xoá khoá ở lần kiểm sau. */
(function (g) {
  'use strict';
  const S = g.crypto && g.crypto.subtle, TE = new TextEncoder();
  const KHOA_URL = '/khoa.json', DB = 'btb-kho', ST = 'k';
  // máy chủ kích hoạt (trang thử ở 127.0.0.1 / localhost: máy chủ thử cổng 8711 – tools/kho/may-chu-thu.mjs)
  const MAY_CHU = (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? 'http://' + location.hostname + ':8711' : 'https://btbddc-baoloi.netlify.app') + '/api/kichhoat';
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = u => Array.from(u, x => x.toString(16).padStart(2, '0')).join('');
  const noi = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a, 0); o.set(b, a.length); return o; };
  const sha = async u => new Uint8Array(await S.digest('SHA-256', u));
  async function hm(k, m) { const key = await S.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await S.sign('HMAC', key, m)); }
  function bang(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
  async function aesGiai(k, iv, ct) { const key = await S.importKey('raw', k, 'AES-CBC', false, ['decrypt']); return new Uint8Array(await S.decrypt({ name: 'AES-CBC', iv }, key, ct)); }
  const tra = async ma => hex(await sha(TE.encode('BTB-KHO-TRA|' + ma))).slice(0, 32);
  const kek = ma => hm(TE.encode('BTB-KHO-KEK-1'), TE.encode(ma));
  async function moBoc(muc, kk) {
    const b = b64(muc); if (b.length < 64) return null;
    const iv = b.subarray(0, 16), ct = b.subarray(16, b.length - 32), tag = b.subarray(b.length - 32);
    if (!bang(await hm(await hm(kk, TE.encode('mac')), noi(iv, ct)), tag)) return null;
    try { return await aesGiai(await hm(kk, TE.encode('enc')), iv, ct); } catch (e) { return null; }
  }
  const laTepKho = u => u && u.length >= 57 && u[0] === 66 && u[1] === 84 && u[2] === 66 && u[3] === 75 && u[4] === 49;
  const kvTep = u => ((u[5] << 24) | (u[6] << 16) | (u[7] << 8) | u[8]) >>> 0;
  async function giaiTep(K, u) {
    if (!laTepKho(u)) throw new Error('không phải tệp mã hoá của kho');
    const dau = u.subarray(0, 25), ct = u.subarray(25, u.length - 32), tag = u.subarray(u.length - 32);
    if (!bang(await hm(await hm(K, TE.encode('file-mac')), noi(dau, ct)), tag)) throw new Error('tệp hỏng hoặc sai khoá');
    return aesGiai(await hm(K, TE.encode('file-enc')), dau.slice(9, 25), ct);
  }
  // mã kích hoạt trong đoạn chữ dán vào (bỏ khoảng trắng, xuống dòng)
  const tach = t => { const m = String(t || '').replace(/\s+/g, '').match(/MAPDGN-[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{86}/); return m ? m[0] : ''; };
  // mã số (BTB-0001…) đọc từ mã
  const maSo = ma => { try { const p = ma.slice(7).split('.')[0].replace(/-/g, '+').replace(/_/g, '/'); return new TextDecoder().decode(b64(p + '==='.slice((p.length + 3) % 4))); } catch (e) { return ''; } };
  // IndexedDB "btb-kho": khoá "khoa" = { ma, kv, tai (kv khoá tải), ks: { kv: K }, web: [kv khoá web], kiem (lúc kiểm máy chủ) }; khoá "may" = mã máy
  const moDb = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function doc() { const d = await moDb(); return new Promise((ok, no) => { const q = d.transaction(ST, 'readonly').objectStore(ST).get('khoa'); q.onsuccess = () => ok(q.result || null); q.onerror = () => no(q.error); }); }
  async function ghi(v) { const d = await moDb(); return new Promise((ok, no) => { const t = d.transaction(ST, 'readwrite'), s = t.objectStore(ST); if (v == null) s.delete('khoa'); else s.put(v, 'khoa'); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); }
  async function docMuc(k) { const d = await moDb(); return new Promise(ok => { const q = d.transaction(ST, 'readonly').objectStore(ST).get(k); q.onsuccess = () => ok(q.result == null ? null : q.result); q.onerror = () => ok(null); }); }
  async function ghiMuc(k, v) { const d = await moDb(); return new Promise(ok => { const t = d.transaction(ST, 'readwrite'); t.objectStore(ST).put(v, k); t.oncomplete = () => ok(); t.onerror = () => ok(); }); }
  // mã máy: 32 ký tự hex ngẫu nhiên, tạo một lần trên máy (trình duyệt) – không chứa thông tin cá nhân
  const LS = (() => { try { return g.localStorage || null; } catch (e) { return null; } })();
  async function mayNay() {
    let m = null; try { m = await docMuc('may'); } catch (e) {}
    if (!(typeof m === 'string' && /^[0-9a-f]{32}$/.test(m))) { try { m = LS && LS.getItem('btb-may'); } catch (e) { m = null; } }
    if (!(typeof m === 'string' && /^[0-9a-f]{32}$/.test(m))) m = hex(g.crypto.getRandomValues(new Uint8Array(16)));
    try { await ghiMuc('may', m); } catch (e) {} try { if (LS) LS.setItem('btb-may', m); } catch (e) {}
    return m;
  }
  // tên máy cho người dùng nhận ra (hệ điều hành · trình duyệt)
  function tenMay() {
    const n = g.navigator || {}, u = n.userAgent || '';
    const h = /iPhone/.test(u) ? 'iPhone' : (/iPad/.test(u) || (/Macintosh/.test(u) && n.maxTouchPoints > 1)) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'Mac' : /Linux|CrOS/.test(u) ? 'Linux' : 'Thiết bị';
    const t = /Zalo/i.test(u) ? 'Zalo' : /coc_coc|CocCoc/i.test(u) ? 'Cốc Cốc' : /EdgA?\//.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /OPR\//.test(u) ? 'Opera' : /CriOS|Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'trình duyệt';
    return h + ' · ' + t;
  }
  // hỏi máy chủ kích hoạt: { kq: 'ok' | 'khac' (máy khác đang giữ mã) | 'sai' (mã không đúng / đã thu hồi) | 'mang' (chưa kết nối) | 'loi', … }
  async function hoi(d) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; const h = ctl ? setTimeout(() => ctl.abort(), 12000) : 0;
    try {
      const r = await fetch(MAY_CHU, { method: 'POST', body: JSON.stringify(d), headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      let j = null; try { j = await r.json(); } catch (e) {}
      if (j && j.kq && j.kq !== 'loi') return j;
      return { kq: r.status === 429 ? 'mang' : 'loi', loi: j && j.loi };
    } catch (e) { return { kq: 'mang' }; } finally { if (h) clearTimeout(h); }
  }
  // mở khoá ứng dụng web cho máy này: chuyen = true khi người dùng chọn dùng mã trên máy này (máy kia mất quyền)
  async function moWeb(ma, chuyen) {
    ma = tach(ma); if (!ma || !S) return { kq: 'sai' };
    const r = await hoi({ lenh: chuyen ? 'chuyen' : 'kiem', ma, loai: 'dt', may: await mayNay(), ten: tenMay() });
    if (r.kq !== 'ok') return r;
    let cu = null; try { cu = await doc(); } catch (e) {}
    const giu = cu && cu.ma === ma;
    const ks = Object.assign({}, giu && cu.ks ? cu.ks : {}), web = [];
    const kk = await kek(ma);
    for (const kv in (r.boc || {})) { const K = await moBoc(r.boc[kv], kk); if (K && K.length === 32) { ks[kv] = K; web.push(+kv); } }
    if (!web.length) return { kq: 'loi', loi: 'Máy chủ không gửi khoá.' };
    const luu = Object.assign({}, giu ? cu : {}, { ma, ks, web, kiem: Date.now() }); if (luu.kv == null) luu.kv = web[0];
    try { await ghi(luu); } catch (e) {}
    return { kq: 'ok', luu, maso: r.maso };
  }
  const coWeb = L => !!(L && L.web && L.ks && L.web.some(kv => L.ks[kv]));
  // máy khác đang giữ mã: bỏ khoá mở ứng dụng trên máy này (giữ mã và khoá tải về của trang kho)
  async function boKhoaWeb() {
    let cu = null; try { cu = await doc(); } catch (e) {} if (!cu) return;
    const ks = {}; if (cu.tai != null && cu.ks && cu.ks[cu.tai]) ks[cu.tai] = cu.ks[cu.tai];
    try { await ghi(Object.assign({}, cu, { ks, web: [], kiem: Date.now() })); } catch (e) {}
  }
  // mở khoá nhóm bằng mã kích hoạt: { kq: 'ok' | 'sai' (mã không đúng / đã thu hồi) | 'mang' (chưa kết nối), luu }
  async function layKhoa(ma) {
    ma = tach(ma); if (!ma || !S) return { kq: 'sai' };
    let j; try { const r = await fetch(KHOA_URL + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('' + r.status); j = await r.json(); } catch (e) { return { kq: 'mang' }; }
    const muc = j && j.ds && j.ds[await tra(ma)]; if (!muc) return { kq: 'sai' };
    const K = await moBoc(muc, await kek(ma)); if (!K || K.length !== 32) return { kq: 'sai' };
    let cu = null; try { cu = await doc(); } catch (e) {}
    const giu = cu && cu.ma === ma;
    const ks = Object.assign({}, giu && cu.ks ? cu.ks : {}); ks[j.kv] = K;
    const luu = Object.assign({}, giu ? cu : {}, { ma, kv: j.kv, tai: j.kv, ks }); try { await ghi(luu); } catch (e) {}
    return { kq: 'ok', luu };
  }
  g.Kho = { tach, maSo, tra, layKhoa, doc, ghi, giaiTep, laTepKho, kvTep, sha, hex, mayNay, tenMay, moWeb, coWeb, boKhoaWeb, MAY_CHU };
})(self);
