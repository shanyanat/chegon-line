// อัปไฟล์เข้า Google Drive ผ่าน resumable session URL ที่ GAS เปิดให้ (ไม่มี token ในหน้าเว็บ)
// ท่อนละ 8 MB · เน็ตหลุดจะถามเซิร์ฟเวอร์ว่าได้ถึงไหนแล้ว แล้วอัปต่อจากตรงนั้น
(function () {
  const CHUNK = 8 * 1024 * 1024;   // ต้องเป็นทวีคูณของ 256 KB
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function askOffset(url, size) {
    const r = await fetch(url, { method: 'PUT', headers: { 'Content-Range': 'bytes */' + size } });
    if (r.status === 308) {
      const rg = r.headers.get('Range');
      if (rg) return parseInt(rg.split('-')[1], 10) + 1;
      return r.headers.has('Range') ? 0 : null;   // null = เบราว์เซอร์อ่าน header ไม่ได้ ใช้ค่าที่จำไว้เอง
    }
    if (r.ok) return size;          // เสร็จไปแล้ว
    throw new Error('HTTP ' + r.status);
  }

  async function uploadFile(file, url, onProgress) {
    const size = file.size;
    if (size === 0) {
      const r = await fetch(url, { method: 'PUT', body: new Blob([]) });
      if (!r.ok) throw new Error('อัปไฟล์ว่างไม่สำเร็จ (' + r.status + ')');
      return;
    }
    let off = 0, fails = 0;
    while (off < size) {
      const end = Math.min(off + CHUNK, size);
      try {
        const r = await fetch(url, { method: 'PUT', headers: { 'Content-Range': 'bytes ' + off + '-' + (end - 1) + '/' + size }, body: file.slice(off, end) });
        if (r.status === 308) {
          const rg = r.headers.get('Range');
          if (window.Uploader.onRange) window.Uploader.onRange(rg);
          off = rg ? parseInt(rg.split('-')[1], 10) + 1 : end;
        } else if (r.ok) {
          off = size;
        } else if (r.status === 404 || r.status === 410) {
          throw Object.assign(new Error('ช่องอัปไฟล์หมดอายุ เริ่มส่งงานใหม่อีกครั้ง'), { fatal: true });
        } else {
          throw new Error('HTTP ' + r.status);
        }
        fails = 0;
        onProgress && onProgress(off, size);
      } catch (e) {
        if (e.fatal) throw e;
        fails++;
        if (fails > 10) throw new Error('อัปไม่สำเร็จ เน็ตไม่เสถียร ลองใหม่ด้วย Wi-Fi');
        onProgress && onProgress(off, size, 'เน็ตสะดุด กำลังลองใหม่…');
        await sleep(Math.min(15000, 1500 * fails));
        try { const o = await askOffset(url, size); if (o !== null) off = o; } catch (e2) { /* ลองรอบหน้า */ }
      }
    }
  }

  window.Uploader = { uploadFile };
})();
