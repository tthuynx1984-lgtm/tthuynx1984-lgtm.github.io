/* KHO ỨNG DỤNG – trang mở một ứng dụng trong kho: nhập mã kích hoạt một lần trên máy, đăng ký service worker (sw.js) để giải mã ứng dụng
   trên máy và mở được cả khi không có mạng. Trình duyệt không có service worker: giải mã trang chính và hiện ngay (ứng dụng một tệp). © Nguyễn Xuân Thủy */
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
  if (L) {
    // đã có khoá trên máy: thử lại mã đang lưu khi có mạng (mã bị thu hồi thì hỏi mã mới), mất mạng thì mở luôn
    const r = navigator.onLine ? await Kho.layKhoa(L.ma) : { kq: 'mang' };
    if (r.kq !== 'sai') return xong(L.ma);
    try { await Kho.ghi(null); } catch (e) {}
  }
  let ma = ''; try { ma = Kho.tach(decodeURIComponent(location.hash)) || Kho.tach(localStorage.getItem('mapdgn_lic')); } catch (e) {}
  if (ma && (!L || ma !== L.ma)) {
    const r = await Kho.layKhoa(ma);
    if (r.kq === 'ok') return xong(ma);
    if (r.kq === 'mang') { tt.textContent = 'Chưa kết nối được – lần mở đầu tiên cần mạng. Kiểm tra mạng rồi bấm Mở lại.'; $('lai').hidden = false; return; }
  }
  tt.textContent = B.ten || 'Ứng dụng';
  $('nhap').hidden = false;
  if (ma || L) bao('Mã kích hoạt đang lưu trên máy không còn dùng được (đã thu hồi). Nhập mã mới.', true);
  $('mo').onclick = async () => {
    const m = Kho.tach($('ma').value);
    if (!m) { bao('Chưa thấy mã hợp lệ (bắt đầu bằng MAPDGN-).', true); return; }
    $('mo').disabled = true; bao('Đang kiểm tra mã…');
    const r = await Kho.layKhoa(m); $('mo').disabled = false;
    if (r.kq === 'ok') { bao('Mã đúng (mã số ' + Kho.maSo(m) + ').'); return xong(m); }
    bao(r.kq === 'mang' ? 'Chưa kết nối được – kiểm tra mạng rồi thử lại.' : 'Mã không đúng hoặc đã bị thu hồi.', true);
  };
})();
