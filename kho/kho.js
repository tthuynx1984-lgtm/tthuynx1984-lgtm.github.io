/* KHO ỨNG DỤNG – mã hoá dùng chung cho trang mở ứng dụng, trang kho và service worker. © Nguyễn Xuân Thủy
   Cùng cách với tools/kho/kho_ma.py (bộ dựng kho) và caidat/KhoMa.cs (trình cập nhật Windows):
   - mã kích hoạt c → chỉ số tra = SHA-256("BTB-KHO-TRA|" + c) (16 byte đầu, hex) và khoá bọc KEK = HMAC-SHA256("BTB-KHO-KEK-1", c)
   - /khoa.json: { kv, ds: { tra: base64(iv + AES-CBC(HMAC(KEK,"enc"), K) + HMAC(HMAC(KEK,"mac"), iv + ct)) } } – khoá nhóm K bọc cho từng mã
   - tệp *.btbk: "BTBK1" + kv(4) + iv(16) + AES-256-CBC(HMAC(K,"file-enc")) + HMAC-SHA256(HMAC(K,"file-mac"), đầu + ct)
   Khoá nhóm lưu trên máy (IndexedDB "btb-kho") để mở được khi không có mạng. */
(function (g) {
  'use strict';
  const S = g.crypto && g.crypto.subtle, TE = new TextEncoder();
  const KHOA_URL = '/khoa.json', DB = 'btb-kho', ST = 'k';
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
  // IndexedDB "btb-kho": khoá "khoa" = { ma, kv, ks: { kv: K } }
  const moDb = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function doc() { const d = await moDb(); return new Promise((ok, no) => { const q = d.transaction(ST, 'readonly').objectStore(ST).get('khoa'); q.onsuccess = () => ok(q.result || null); q.onerror = () => no(q.error); }); }
  async function ghi(v) { const d = await moDb(); return new Promise((ok, no) => { const t = d.transaction(ST, 'readwrite'), s = t.objectStore(ST); if (v == null) s.delete('khoa'); else s.put(v, 'khoa'); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); }
  // mở khoá nhóm bằng mã kích hoạt: { kq: 'ok' | 'sai' (mã không đúng / đã thu hồi) | 'mang' (chưa kết nối), luu }
  async function layKhoa(ma) {
    ma = tach(ma); if (!ma || !S) return { kq: 'sai' };
    let j; try { const r = await fetch(KHOA_URL + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('' + r.status); j = await r.json(); } catch (e) { return { kq: 'mang' }; }
    const muc = j && j.ds && j.ds[await tra(ma)]; if (!muc) return { kq: 'sai' };
    const K = await moBoc(muc, await kek(ma)); if (!K || K.length !== 32) return { kq: 'sai' };
    let cu = null; try { cu = await doc(); } catch (e) {}
    const ks = Object.assign({}, cu && cu.ma === ma && cu.ks ? cu.ks : {}); ks[j.kv] = K;
    const luu = { ma, kv: j.kv, ks }; try { await ghi(luu); } catch (e) {}
    return { kq: 'ok', luu };
  }
  g.Kho = { tach, maSo, tra, layKhoa, doc, ghi, giaiTep, laTepKho, kvTep, sha, hex };
})(self);
