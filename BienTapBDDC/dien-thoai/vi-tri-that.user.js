// ==UserScript==
// @name         Biên Tập BĐĐC – vị trí thật của ảnh đường phố
// @namespace    https://tthuynx1984-lgtm.github.io/
// @version      1.0
// @description  Báo cho ứng dụng Biên Tập BĐĐC biết ảnh đường phố đang xem ở đâu, nhìn hướng nào, để chấm xanh trên bản đồ đứng đúng chỗ.
// @author       Nguyễn Xuân Thủy
// @match        https://www.google.com/maps/embed*
// @grant        none
// @run-at       document-end
// @updateURL    https://tthuynx1984-lgtm.github.io/BienTapBDDC/dien-thoai/vi-tri-that.user.js
// @downloadURL  https://tthuynx1984-lgtm.github.io/BienTapBDDC/dien-thoai/vi-tri-that.user.js
// ==/UserScript==
// Chỉ đọc liên kết "Xem trên Google Maps" hiện sẵn trong khung ảnh (toạ độ, hướng nhìn). Chỉ gửi cho trang ứng dụng của tác giả, không gửi đi đâu khác, không lưu gì.
(() => {
  const UNG_DUNG = 'https://tthuynx1984-lgtm.github.io';
  if (window.top === window) return;
  let cu = null, luc = 0;
  const doc = () => {
    let v = null;
    for (const a of document.querySelectorAll('a[href*="/maps/@"]')) {
      const m = a.href.match(/\/maps\/@(-?[\d.]+),(-?[\d.]+),[\d.]+a,([^/]*)\/data=/); if (!m) continue;
      const h = m[3].match(/(-?[\d.]+)h/); v = { la: +m[1], lo: +m[2], h: h ? +h[1] : 0 }; break;
    }
    const k = JSON.stringify(v), t = Date.now(); if (k === cu && t - luc < 1000) return; cu = k; luc = t;
    window.parent.postMessage({ btbViTri: 1, v }, UNG_DUNG);
  };
  setInterval(doc, 60); doc();
})();
