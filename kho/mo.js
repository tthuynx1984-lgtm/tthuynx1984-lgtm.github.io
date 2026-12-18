/* KHO ỨNG DỤNG – trang mở một ứng dụng trong kho: nhập mã kích hoạt một lần trên máy, đăng ký service worker (sw.js) để giải mã ứng dụng
   trên máy và mở được cả khi không có mạng. Trình duyệt không có service worker: giải mã trang chính và hiện ngay (ứng dụng một tệp). © Nguyễn Xuân Thủy
   Từ 18/12/2026: khoá mở ứng dụng do máy chủ kích hoạt cấp cho máy đang giữ mã (mỗi mã 1 điện thoại + 1 máy tính); máy khác đang giữ thì hỏi
   người dùng có chuyển mã sang máy này không. */
(async function () {
  'use strict';
  const $ = id => document.getElementById(id), tt = $('tt'), B = document.body.dataset;
  const bao = (s, loi) => { const p = $('bao'); p.textContent = s || ''; p.className = loi ? 'loi' : ''; };
  const coSW = 'serviceWorker' in navigator && window.isSecureContext;
  if (!(window.crypto && crypto.subtle)) { tt.textContent = 'Cần mở bằng địa chỉ https:// trên trình duyệt mới (Chrome, Safari, Edge).'; return; }
  // chống tải lại liên tục khi service worker chưa mở được ứng dụng
  const lan = +(sessionStorage.getItem('btb-kho-lan') || 0), luc = +(sessionStorage.getItem('btb-kho-luc') || 0);
  let reg = null;
  if (coSW) { try { reg = await navigator.serviceWorker.register('sw.js', { scope: './' }); } catch (e) { reg = null; } }
  async function moApp() {
    if (reg) {
      if (lan >= 2 && Date.now() - luc < 15000) { sessionStorage.setItem('btb-kho-lan', 0); tt.textContent = 'Chưa mở được ứng dụng – kiểm tra mạng (lần mở đầu tiên cần mạng) rồi bấm Mở lại.'; $('lai').hidden = false; return; }
      sessionStorage.setItem('btb-kho-lan', lan + 1); sessionStorage.setItem('btb-kho-luc', Date.now());
      tt.textContent = 'Đang mở ' + (B.ten || 'ứng dụng') + '…';
      if (!navigator.serviceWorker.controller) {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) await new Promise(ok => { navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 4000); });
      } else navigator.serviceWorker.controller.postMessage({ lenh: 'doi-khoa' });
      location.reload(); return;
    }
    if (B.mottep !== '1') { tt.textContent = 'Trình duyệt này chưa mở được ứng dụng (cần Chrome, Safari hoặc Edge bản mới).'; return; }
    try {
      const L = await Kho.doc(); const r = await fetch('index.html.btbk', { cache: 'no-cache' }); const b = new Uint8Array(await r.arrayBuffer());
      const d = await Kho.giaiTep(L.ks[Kho.kvTep(b)], b); try { localStorage.setItem('mapdgn_lic', L.ma); } catch (e) {}
      const s = new TextDecoder().decode(d); document.open(); document.write(s); document.close();
    } catch (e) { tt.textContent = 'Chưa mở được: ' + e.message; }
  }
  async function xong(m) {
    try { localStorage.setItem('mapdgn_lic', m); } catch (e) {}
    if (location.hash.indexOf('MAPDGN-') >= 0) history.replaceState(null, '', location.pathname + location.search);
    moApp();
  }
  $('lai').onclick = () => { sessionStorage.setItem('btb-kho-lan', 0); location.reload(); };
  let L = null; try { L = await Kho.doc(); } catch (e) {}
  const ngay = x => { try { const d = new Date(x); if (isNaN(d)) return ''; return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' ngày ' + d.toLocaleDateString('vi-VN'); } catch (e) { return ''; } };
  function hienNhap(loi) {
    tt.textContent = B.ten || 'Ứng dụng'; $('lai').hidden = true; if ($('chuyen')) $('chuyen').hidden = true;
    $('nhap').hidden = false; if (loi) bao(loi, true);
  }
  // máy khác đang giữ mã (mỗi mã 1 điện thoại): hỏi chuyển mã sang máy này
  function hoiChuyen(ma, r) {
    $('nhap').hidden = true; $('lai').hidden = true; tt.textContent = B.ten || 'Ứng dụng';
    let h = $('chuyen');
    if (!h) {
      h = document.createElement('div'); h.id = 'chuyen';
      h.innerHTML = '<p id="ttc" style="font-size:14px;line-height:1.45;color:#334155;margin:4px 0 8px"></p><button id="dung" type="button">Dùng mã trên máy này</button>' +
        '<button id="khong" type="button" style="background:#e2eef0;color:#0b4f57">Nhập mã khác</button><p id="baoc" style="font-size:13px;min-height:1.2em;margin:8px 0 0;color:#b42318"></p>';
      tt.parentNode.insertBefore(h, tt.nextSibling);
    }
    h.hidden = false; $('baoc').textContent = '';
    $('ttc').textContent = 'Mã số ' + (r.maso || Kho.maSo(ma)) + ' đang mở ứng dụng trên máy khác: ' + (r.ten || 'điện thoại khác') + (r.luc && ngay(r.luc) ? ' (từ ' + ngay(r.luc) + ')' : '') +
      '. Mỗi mã chỉ dùng trên 1 điện thoại (ứng dụng mở trên trình duyệt) và 1 máy tính. Dùng mã trên máy này thì máy kia không mở được ứng dụng nữa.';
    $('dung').onclick = async () => {
      $('dung').disabled = true; $('baoc').textContent = '';
      const x = await Kho.moWeb(ma, true); $('dung').disabled = false;
      if (x.kq === 'ok') return xong(ma);
      $('baoc').textContent = x.kq === 'mang' ? 'Chưa kết nối được – kiểm tra mạng rồi thử lại.' : x.kq === 'sai' ? 'Mã không đúng hoặc đã bị thu hồi.' : 'Chưa chuyển được mã – thử lại.';
    };
    $('khong').onclick = () => hienNhap('');
  }
  let maLk = '', maCu = '';
  try { maLk = Kho.tach(decodeURIComponent(location.hash)); } catch (e) {}
  try { maCu = Kho.tach(localStorage.getItem('mapdgn_lic')); } catch (e) {}
  const ma = maLk || (L && L.ma) || maCu;
  if (ma) {
    // khoá mở ứng dụng do máy chủ kích hoạt cấp cho máy đang giữ mã; mất mạng mà máy đã có khoá thì mở luôn
    const coSan = !!(L && L.ma === ma && Kho.coWeb(L));
    if (coSan && !navigator.onLine) return xong(ma);
    tt.textContent = 'Đang kiểm tra mã kích hoạt…';
    const r = await Kho.moWeb(ma, false);
    if (r.kq === 'ok') return xong(ma);
    if (r.kq === 'khac') return hoiChuyen(ma, r);
    if (r.kq === 'mang' || r.kq === 'loi') {
      if (coSan) return xong(ma);
      tt.textContent = 'Chưa kết nối được máy chủ kích hoạt. Máy này chưa có khoá mở ứng dụng (lần đầu dùng mã trên máy, hoặc mã đã chuyển sang máy khác) – cần mạng. Kiểm tra mạng rồi bấm Mở lại.'; $('lai').hidden = false; return;
    }
    if (L && L.ma === ma) { try { await Kho.ghi(null); } catch (e) {} L = null; }
    hienNhap(maLk && ma === maLk ? 'Mã trong liên kết không đúng hoặc đã bị thu hồi.' : 'Mã kích hoạt đang lưu trên máy không còn dùng được (đã thu hồi). Nhập mã mới.');
  } else hienNhap('');
  $('mo').onclick = async () => {
    const m = Kho.tach($('ma').value);
    if (!m) { bao('Chưa thấy mã hợp lệ (bắt đầu bằng MAPDGN-).', true); return; }
    $('mo').disabled = true; bao('Đang kiểm tra mã…');
    const r = await Kho.moWeb(m, false); $('mo').disabled = false;
    if (r.kq === 'ok') { bao('Mã đúng (mã số ' + Kho.maSo(m) + ').'); return xong(m); }
    if (r.kq === 'khac') { bao(''); return hoiChuyen(m, r); }
    bao(r.kq === 'mang' || r.kq === 'loi' ? 'Chưa kết nối được – kiểm tra mạng rồi thử lại.' : 'Mã không đúng hoặc đã bị thu hồi.', true);
  };
})();
