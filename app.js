// Chegon LINE · หน้าเว็บใน LINE (LIFF) หน้าเดียว เปลี่ยนหน้าตาม ?p=
(function () {
  const $app = document.getElementById('app');
  // ลิงก์ liff.line.me/<id>?p=...  ครั้งแรกค่ามาในรูป ?liff.state=%3Fp%3D... จึงอ่านหลัง liff.init() และแกะ liff.state เผื่อไว้
  let Q = new URLSearchParams(location.search);
  function readQuery() {
    Q = new URLSearchParams(location.search);
    const st = Q.get('liff.state');
    if (st && !Q.get('p')) {
      const inner = new URLSearchParams(st.replace(/^[^?]*\?/, ''));
      inner.forEach((v, k) => Q.set(k, v));
    }
    // ลิงก์ชวนเพื่อน ?ref=รหัส: จำไว้ใส่ให้เองตอนขอใบเสนอราคา
    const ref = (Q.get('ref') || '').trim().toUpperCase();
    if (/^[A-Z0-9]{4,8}$/.test(ref)) { try { localStorage.setItem('cg_ref', ref); } catch (e) {} }
  }
  const savedRef = () => { try { return localStorage.getItem('cg_ref') || ''; } catch (e) { return ''; } };
  let ID_TOKEN = '';
  let ME = null;

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // keep = อัปเดตหน้าเดิมหลังข้อมูลใหม่มา ไม่เลื่อนจอ
  let KEEP = false;
  const h = (html) => { $app.innerHTML = html; if (!KEEP) window.scrollTo(0, 0); };
  const money = (n) => Number(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  const fmtBytes = (b) => b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(1) + ' MB';
  const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

  // ---------- เรียกเซิร์ฟเวอร์ ----------
  // READY = ไลน์พร้อม + มี token แล้ว (วาดหน้าก่อนได้ แต่เรียกข้อมูลต้องรอ)
  const READS = ['me', 'packages', 'mySale', 'status', 'review', 'adminHome'];
  let READY = null, NAV = 0, UPLOADING = false;
  async function call(action, data) {
    await READY;
    const body = Object.assign({ action, idToken: ID_TOKEN }, data || {});
    if (ME && ME.admin && Q.get('as')) body.asCode = Q.get('as');
    const r = await fetch(CFG.GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!j.ok) throw Object.assign(new Error(j.error || 'ไม่สำเร็จ'), { closed: j.closed });
    if (READS.indexOf(action) === -1) MEMO = {};   // มีการเปลี่ยนข้อมูล: ที่จำไว้ใช้ไม่ได้แล้ว
    return j;
  }
  // ผู้ใช้เปลี่ยนหน้าไปแล้วระหว่างรอ: ทิ้งผลของหน้าเก่า ไม่ให้มาทับหน้าใหม่
  async function forPage(promise) {
    const nav = NAV;
    try { const r = await promise; return nav === NAV ? r : new Promise(() => {}); }
    catch (e) { if (nav !== NAV) return new Promise(() => {}); throw e; }
  }
  const api = (action, data) => forPage(call(action, data));
  // จำผลไว้ 45 วิ (โหลดล่วงหน้า / กดกลับ ไม่ต้องรอซ้ำ)
  let MEMO = {};
  function memo(action, data) {
    const k = action + JSON.stringify(data || {}) + (Q.get('as') || '');
    const m = MEMO[k];
    if (m && Date.now() - m.t < 45000) return m.p;
    const p = call(action, data);
    MEMO[k] = { t: Date.now(), p };
    p.catch(() => { if (MEMO[k] && MEMO[k].p === p) delete MEMO[k]; });
    return p;
  }
  const read = (action, data) => forPage(memo(action, data));
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function fail(e) {
    h(`<div class="card"><h2>เกิดข้อผิดพลาด</h2><p>${esc(e.message || e)}</p>
      <button class="btn ghost" onclick="location.reload()">ลองใหม่</button></div>`);
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.t = btn.textContent; btn.textContent = label || 'กำลังส่ง…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.t || btn.textContent; btn.disabled = false; }
  }
  // เปลี่ยนหน้าในที่เดิม ไม่โหลดเว็บใหม่
  let HERE = null;
  function go(p, extra) {
    if (UPLOADING) return;
    const q = new URLSearchParams(Object.assign({ p }, extra || {}));
    if (Q.get('as')) q.set('as', Q.get('as'));
    Q = q;
    const url = '?' + q.toString();
    READY.then(() => { history.pushState(null, '', url); HERE = location.search; });   // ห้ามแตะ URL ก่อน liff.init เสร็จ
    render();
  }
  window.go = go;
  window.again = () => render();
  window.addEventListener('popstate', () => {
    if (HERE === null || location.search === HERE) return;   // ลิงก์ #หัวข้อ ในหน้าเดิม
    if (UPLOADING) { history.pushState(null, '', HERE); alert('กำลังอัปไฟล์อยู่ รอให้ขึ้นว่า "รับงานแล้ว" ก่อนนะครับ'); return; }
    HERE = location.search; readQuery(); render();
  });
  function closeOrBack() { if (liff.isInClient()) liff.closeWindow(); else go('home'); }
  const openOut = (url) => { try { liff.openWindow({ url, external: true }); } catch (e) { window.open(url, '_blank'); } };
  window.openOut = openOut;

  // ---------- start ----------
  const ME_KEEP = ['name', 'code', 'brand', 'expiry', 'daysLeft', 'admin', 'group', 'refCode', 'credits', 'referOff', 'referReward'];
  let LIVE = false, MEP = null;   // LIVE = ME มาจากเซิร์ฟเวอร์แล้ว (ไม่ใช่ที่จำไว้ในเครื่อง)
  function loadMe() {
    MEP = call('me').then((m) => {
      ME = m; LIVE = true;
      const c = {}; ME_KEEP.forEach((k) => { c[k] = m[k]; });
      store.set('cg_me', c);
      if (m.promo) promoBar(m.promo);
      return m;
    });
    MEP.catch(() => {});
    return MEP;
  }
  // หน้าที่วาดได้ทันทีจากข้อมูลที่จำไว้ + ส่วนของ ME ที่ถ้าเปลี่ยนต้องวาดใหม่
  const sig = (p) => {
    if (!ME) return '';
    if (p === 'home') return JSON.stringify([ME.name, ME.code, ME.brand, ME.expiry, ME.daysLeft, ME.admin, ME.refCode, ME.credits, ME.referOff, ME.referReward]);
    return String(ME.code || '');
  };
  function canEarly(p) {
    if (Q.get('as')) return false;
    if (p === 'price' || p === 'guide') return true;
    return !!ME && (p === 'home' || (!!ME.code && (p === 'order' || p === 'style')));
  }
  const skeleton = () => h('<div class="card sk"><i></i><i></i><i></i></div><div class="card sk"><i></i><i></i></div>');
  const PAGES = { home, price, quote, order, status, review, style, bind, admin, guide };
  async function render() {
    const nav = ++NAV;
    const p = PAGES[Q.get('p')] ? Q.get('p') : 'home';
    try {
      if (!LIVE) {
        const early = canEarly(p), was = sig(p);
        if (early) {
          const guest = !ME; if (guest) ME = {};
          PAGES[p]().catch(() => {});
          if (guest && !LIVE) ME = null;
        } else {
          skeleton();
          // ขอข้อมูลของหน้าไปพร้อมกัน ไม่ต้องรอทีละอย่าง
          if (!Q.get('as')) {
            if (p === 'quote') memo('mySale');
            if (p === 'status' && ME && ME.code) memo('status');
          }
        }
        try { await MEP; } catch (e) {
          if (nav !== NAV) return;
          if (early && !e.closed && (p === 'price' || p === 'guide')) return;   // หน้าอ่านอย่างเดียว เน็ตหลุดก็ยังอ่านได้
          throw e;
        }
        if (nav !== NAV) return;
        if (early && sig(p) === was) { ahead(p); return; }
        KEEP = early;
      } else if (['quote', 'status', 'review', 'bind', 'admin'].indexOf(p) !== -1) skeleton();
      const run = PAGES[p]();
      ahead(p);
      await run;
    } catch (e) {
      if (nav !== NAV) return;
      if (e.closed) h(`<div class="card center"><h2>ยังไม่เปิดให้บริการ</h2><p>ระบบกำลังทดสอบ ทักทีมงานในแชตได้เลยครับ</p></div>`);
      else fail(e);
    } finally { KEEP = false; }
  }
  // โหลดหน้าที่น่าจะกดต่อไว้ล่วงหน้า
  function ahead(p) {
    if (Q.get('as')) return;
    if (!ME.code && (p === 'price' || p === 'home')) memo('mySale');
    if (ME.code && p === 'home') memo('status');
  }
  // sdk ของไลน์โหลดทีหลังหน้า จึงรอให้มาก่อน
  const sdk = () => window.liff ? Promise.resolve() : new Promise((ok, no) => {
    const el = document.getElementById('liffsdk');
    if (window.liffFail) return no(new Error('โหลดระบบไลน์ไม่สำเร็จ เช็กเน็ตแล้วลองใหม่'));
    el.addEventListener('load', ok); el.addEventListener('error', () => no(new Error('โหลดระบบไลน์ไม่สำเร็จ เช็กเน็ตแล้วลองใหม่')));
  });
  function start() {
    readQuery();
    ME = store.get('cg_me');
    READY = (async () => {
      await sdk();
      await liff.init({ liffId: CFG.LIFF_ID });
      if (!liff.isLoggedIn()) { liff.login({ redirectUri: location.href }); return new Promise(() => {}); }
      ID_TOKEN = liff.getIDToken();
      HERE = location.search;
    })();
    READY.catch(() => {});
    loadMe();
    render();
  }

  // ---------- หน้าแรก ----------
  async function home() {
    if (ME.code) {
      h(`<div class="card"><h2>${esc(ME.brand)}</h2>
        <p class="muted">รหัส ${esc(ME.code)}${ME.daysLeft != null ? ` · แพ็กเกจเหลือ <b>${ME.daysLeft}</b> วัน (ถึง ${esc(ME.expiry)})` : ''}</p>
        <button class="btn" onclick="go('order')">สั่งงาน</button>
        <button class="btn ghost" onclick="go('status')">งานของฉัน</button>
        <button class="btn ghost" onclick="go('style')">ตั้งค่าสไตล์คลิป</button>
        <button class="btn ghost" onclick="go('guide')">📖 วิธีใช้ + คลิปสอน</button></div>
        ${referCard()}
        ${ME.admin ? '<div class="card"><button class="btn ghost" onclick="go(\'admin\')">หน้าแอดมิน</button></div>' : ''}`);
      bindRefer();
    } else {
      h(`<div class="card"><h2>สวัสดีครับ ${esc(ME.name)}</h2>
        <p>Chegon Group รับตัดคลิปสั้นแนวตั้ง ส่งฟุตเทจมา เราตัดให้</p>
        <button class="btn" onclick="go('price')">ดูราคา + ขอใบเสนอราคา</button>
        <button class="btn ghost" onclick="go('guide')">📖 ใช้งานยังไง (ดูก่อนสมัครได้)</button></div>
        ${ME.admin ? '<div class="card"><button class="btn ghost" onclick="go(\'admin\')">หน้าแอดมิน</button></div>' : ''}`);
    }
  }

  // ---------- แนะนำเพื่อน ----------
  // ลูกค้าที่ใช้บริการอยู่ได้รหัสของตัวเอง · เพื่อนใหม่ใส่รหัส ลดเดือนแรก · ผู้แนะนำได้ส่วนลดตอนต่ออายุ
  function referCard() {
    if (!ME.refCode || !(ME.daysLeft >= 0)) return '';
    return `<div class="card refer"><h3>🎁 ชวนเพื่อนมาใช้ Chegon</h3>
      <p class="small">เพื่อนได้ลด <b>${money(ME.referOff)}</b> บาทเดือนแรก · คุณได้ส่วนลด <b>${money(ME.referReward)}</b> บาทตอนต่ออายุ เมื่อเพื่อนสมัครแล้ว</p>
      <div class="refcode"><span class="small muted">รหัสของคุณ</span><b>${esc(ME.refCode)}</b></div>
      ${ME.credits > 0 ? `<p class="small ok">มีส่วนลดรอใช้ <b>${ME.credits}</b> สิทธิ์ (ใช้ได้ครั้งละ 1 สิทธิ์ต่อการต่ออายุ 1 ครั้ง)</p>` : ''}
      <button class="btn" id="shareRef">ส่งรหัสให้เพื่อนในไลน์</button>
      <p class="small muted">ใช้ได้กับเพื่อนที่เป็นแบรนด์ใหม่ ยังไม่เคยใช้บริการ · ส่วนลดเดือนแรกใช้ได้ครั้งเดียวต่อแบรนด์ ไม่รวมกับโปรอื่น</p></div>`;
  }
  function bindRefer() {
    const b = document.getElementById('shareRef');
    if (!b) return;
    b.onclick = async () => {
      const url = `https://liff.line.me/${CFG.LIFF_ID}?p=price&ref=${ME.refCode}`;
      const msg = `ลองใช้ Chegon Group ดูสิ รับตัดคลิปสั้นแนวตั้งรายเดือน ส่งฟุตเทจในไลน์ ได้คลิปพร้อมลง\nใส่รหัส ${ME.refCode} ตอนขอใบเสนอราคา ลด ${money(ME.referOff)} บาทเดือนแรก 👇\n${url}`;
      try {
        if (liff.isApiAvailable && liff.isApiAvailable('shareTargetPicker')) {
          const r = await liff.shareTargetPicker([{ type: 'text', text: msg }]);
          if (r) alert('ส่งแล้ว ขอบคุณที่บอกต่อครับ 🙏');
          return;
        }
      } catch (e) { /* ไปใช้ทางสำรอง */ }
      liff.openWindow({ url: 'https://line.me/R/share?text=' + encodeURIComponent(msg), external: false });
    };
  }

  // ---------- ราคา ----------
  const PORTFOLIO_LIST = 'PLbRkFjOvUvPY';   // เพลย์ลิสต์ยูทูป "ตัวอย่างคลิปจริงลูกค้า" (ช่องของเรา) ใช้กับปุ่มเปิดในยูทูป
  // คลิปผลงานเล่นจากไฟล์บนเว็บของเราเอง (ฝังยูทูปในไลน์บางเครื่องขึ้นว่าดูไม่ได้) · รายชื่ออยู่ใน config.js
  function workHtml() {
    const W = CFG.WORK;
    return `<div class="card"><h3>🎬 ตัวอย่างคลิปจริงลูกค้า</h3><p class="small muted">แตะรูปเล็กเพื่อเลือกคลิป แล้วกดเล่น</p>
      <video id="wv" class="gvid" controls playsinline preload="none" poster="${W.base + W.items[0].f}.jpg" src="${W.base + W.items[0].f}.mp4"></video>
      <div class="wthumbs">${W.items.map((x, i) => `<button class="${i ? '' : 'on'}" data-w="${i}"><img src="${W.base + x.f}.jpg" alt="" loading="lazy"><span>${esc(x.t)}</span></button>`).join('')}</div>
      <button class="btn ghost" onclick="openOut('https://www.youtube.com/playlist?list=${PORTFOLIO_LIST}')">ดูเพิ่มในยูทูป</button></div>`;
  }
  function bindWork() {
    const v = document.getElementById('wv'), W = CFG.WORK;
    document.querySelectorAll('[data-w]').forEach((b) => b.onclick = () => {
      document.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('on', x === b));
      const x = W.items[+b.dataset.w];
      v.poster = W.base + x.f + '.jpg'; v.src = W.base + x.f + '.mp4';
      const pr = v.play(); if (pr) pr.catch(() => {});
    });
  }
  async function price() {
    const ref = ME.code ? '' : savedRef();
    // วาดทันทีจากราคาที่จำไว้ แล้วอัปเดตเฉพาะช่องราคาเมื่อข้อมูลจริงมา
    const list = (all) => (all || CFG.PACKAGES).filter((p) => !p.existingOnly || (ME && ME.code));
    const fill = (all, promo) => {
      const el = document.getElementById('pkgs'); if (!el) return;
      const l = list(all); el.innerHTML = l.map((p) => pkgHtml(p, l, promo)).join(''); tick();
    };
    h(`${ref ? `<div class="card refer"><b>🎁 เพื่อนแนะนำมา</b><p class="small">รหัส <b>${esc(ref)}</b> ใส่ให้แล้วในใบเสนอราคา ลด ${money(400)} บาทเดือนแรก</p></div>` : ''}
      <div class="card"><h2>แพ็กเกจ</h2><div id="pkgs"></div>
      <p class="muted small">ไม่มี VAT · 1 แพ็กเกจ = 1 แบรนด์</p></div>
      ${workHtml()}
      <div class="card"><h3>ได้อะไรบ้าง</h3><ul class="list">
        <li>ตัดคลิปสั้นแนวตั้ง คลิปละไม่เกิน 1–1.5 นาที (พูดหน้ากล้อง / พูด + แทรกฟุตเทจ / เสียงบรรยาย + ฟุตเทจ)</li>
        <li>ส่งงานสัปดาห์ละ 2 รอบ สูงสุดรอบละ 5 คลิป</li>
        <li>สั่งงานและรับคลิปในไลน์นี้ ไม่ต้องใช้แอปอื่น</li>
        <li>ตรวจคลิปภายใน 24 ชม. ไม่แจ้ง = อนุมัติ · จุดที่ทีมทำผิดแก้ให้ 1 รอบ · ปรับสไตล์ใช้ตั้งแต่คลิปถัดไป</li>
      </ul><p class="muted small">ไม่รวม: โมชันกราฟิกหนัก เกรดสี งานด่วน คิดคอนเทนต์ เขียนสคริปต์</p>
      <button class="btn" onclick="go('quote')">ขอใบเสนอราคา</button>
      <a class="btn ghost" href="https://chegongroup.vercel.app/#work" target="_blank">ดูเว็บไซต์ของเรา</a></div>`);
    bindWork();
    fill(store.get('cg_pk'), PROMO_ME());
    const r = await read('packages');
    store.set('cg_pk', r.packages);
    if (!LIVE) await forPage(MEP);
    fill(r.packages, PROMO_ME() || r.promo);
  }

  // ---------- ป้ายแพ็กเกจ + ราคาพิเศษ ----------
  // ป้าย: 3 เดือน = คุ้มสุด (เฉลี่ยต่อเดือน) · 1 เดือน = 🔥 · ราคาพิเศษขีดฆ่าราคาปกติ (ราคาจริงคิดที่เซิร์ฟเวอร์)
  function pkgInfo(p, all, promo) {
    const base = all.filter((x) => x.months === 1 && !x.existingOnly)[0];
    const promoOn = promo && promo.pkg === p.id;
    let tag = '', sub = '';
    if (p.months > 1 && base) {
      const per = Math.round(p.price / p.months), save = base.price * p.months - p.price;
      tag = '<span class="tag t-gold">👑 คุ้มสุด</span>';
      sub = `เฉลี่ยเดือนละ ${money(per)} บาท${save > 0 ? ` · ประหยัด ${money(save)} บาท` : ''}`;
    } else if (p.existingOnly) {
      sub = 'สำหรับลูกค้าเดิม เพิ่มอีก 1 แบรนด์';
    } else {
      tag = '<span class="tag t-hot">🔥 ยอดนิยม</span>';
      sub = promoOn ? `${esc(promo.label)} · หมดใน <b data-cd>--:--:--</b>` : 'เริ่มได้ทันที ไม่ผูกมัด';
    }
    const priceHtml = promoOn ? `<s class="muted small">${money(p.price)}</s> ${money(promo.price)}` : money(p.price);
    return { tag, sub, priceHtml };
  }
  function pkgHtml(p, all, promo) {
    const i = pkgInfo(p, all, promo);
    return `<div class="pkg"><div class="row"><span>${esc(p.name)} ${i.tag}</span><b>${i.priceHtml} บาท</b></div>
      ${i.sub ? `<div class="small muted pkgsub">${i.sub}</div>` : ''}</div>`;
  }
  function pkgOpt(p, all, promo, checked) {
    const i = pkgInfo(p, all, promo);
    return `<label class="opt"><input type="radio" name="pkg" value="${p.id}" ${checked ? 'checked' : ''}><span>${esc(p.name)} ${i.tag}
      ${i.sub ? `<small class="pkgsub">${i.sub}</small>` : ''}</span><b>${i.priceHtml}</b></label>`;
  }
  // นับถอยหลังแบบเรียลไทม์ อิงเวลาของเซิร์ฟเวอร์ (นาฬิกามือถือผิดก็ไม่เพี้ยน)
  let PROMO = null, TICK = 0;
  const PROMO_ME = () => (PROMO && PROMO.pkg ? PROMO : null);   // ราคาพิเศษที่ยังไม่หมดเวลา
  function promoBar(pr) {
    clearInterval(TICK);
    const old = document.querySelector('.promobar'); if (old) old.remove();
    PROMO = Object.assign({ off: pr.now - Date.now() }, pr);
    const bar = document.createElement('div');
    bar.className = 'promobar';
    bar.innerHTML = `<div>🎁 <b>${esc(pr.label)}</b> 1 เดือน <s>${money(pr.normal)}</s> <b>${money(pr.price)}</b> บาท</div>
      <div class="cdwrap">หมดใน <b data-cd>--:--:--</b></div>`;
    bar.onclick = () => { if ((Q.get('p') || 'home') !== 'quote') go('quote'); };
    document.body.appendChild(bar);
    document.body.classList.add('has-promo');
    tick();
    TICK = setInterval(tick, 1000);
  }
  function tick() {
    if (!PROMO) return;
    const left = Math.max(0, PROMO.deadline - (Date.now() + PROMO.off));
    const t = Math.floor(left / 1000);
    const txt = String(Math.floor(t / 3600)).padStart(2, '0') + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    document.querySelectorAll('[data-cd]').forEach((el) => { el.textContent = txt; });
    if (left <= 0) {
      clearInterval(TICK); PROMO = null;
      const bar = document.querySelector('.promobar'); if (bar) bar.remove();
      document.body.classList.remove('has-promo');
      MEMO = {}; if (['price', 'quote'].indexOf(Q.get('p')) !== -1) render();
    }
  }

  // ---------- ใบเสนอราคา + QR ----------
  async function quote() {
    const r = await read('mySale');
    if (r.sale) return showSale(r.sale);
    quoteForm(r, false);
  }
  // ฟอร์มขอใบเสนอราคา (ใช้ทั้งครั้งแรกและขอใบใหม่) · ลูกค้าเดิม: 1/3 เดือน = ต่ออายุ, แบรนด์ที่ 2 = ใส่ชื่อแบรนด์ใหม่
  function quoteForm(r, again) {
    const cust = !!ME.code;
    if (!r.promo) r = Object.assign({}, r, { promo: PROMO_ME() });
    h(`<div class="card"><h2>${again ? 'ขอใบเสนอราคาใหม่' : cust ? 'ต่ออายุ / เพิ่มแบรนด์' : 'ขอใบเสนอราคา'}</h2>
      ${cust ? `<p id="renewInfo">แบรนด์ <b>${esc(ME.brand)}</b></p>` : ''}
      <label id="brandBox" ${cust ? 'hidden' : ''}>${cust ? 'ชื่อแบรนด์ใหม่' : 'ชื่อแบรนด์'} (สะกดแบบที่อยากให้ขึ้นในคลิป)<input id="brand" maxlength="80"></label>
      <label>ชื่อสำหรับออกบิล (ไม่บังคับ)<input id="billTo" maxlength="120" placeholder="เว้นว่าง = ใช้ชื่อแบรนด์"></label>
      <div class="lbl">เลือกแพ็กเกจ</div>
      ${r.packages.map((p, i) => pkgOpt(p, r.packages, r.promo, i === 0)).join('')}
      <label id="refBox" ${cust ? 'hidden' : ''}>รหัสเพื่อนแนะนำ (ถ้ามี)<input id="ref" maxlength="10" value="${esc(cust ? '' : savedRef())}" placeholder="เช่น C7KQ2M" autocapitalize="characters">
        <small class="muted">ลด ${money(ME.referOff || 400)} บาทเดือนแรก · ไม่รวมกับโปรอื่น ระบบเลือกราคาที่ถูกที่สุดให้</small></label>
      ${cust && ME.credits > 0 ? `<p class="small ok" id="creditInfo">✨ ใช้ส่วนลดแนะนำเพื่อน ${money(ME.referReward)} บาทกับการต่ออายุครั้งนี้ (เหลือ ${ME.credits} สิทธิ์)</p>` : ''}
      <label class="opt"><input type="checkbox" id="wht"><span>ออกในนามนิติบุคคล หัก ณ ที่จ่าย 3%</span></label>
      <button class="btn" id="go">ขอใบเสนอราคา</button></div>`);
    tick();
    const pick = () => (document.querySelector('input[name=pkg]:checked') || {}).value;
    const isNewBrand = () => !cust || (r.packages.filter((p) => p.id === pick())[0] || {}).existingOnly;
    const sync = () => {
      document.getElementById('brandBox').hidden = !isNewBrand();
      const ri = document.getElementById('renewInfo'); if (ri) ri.hidden = isNewBrand();
      const ci = document.getElementById('creditInfo'); if (ci) ci.hidden = isNewBrand();
    };
    document.querySelectorAll('input[name=pkg]').forEach((x) => x.onchange = sync);
    document.getElementById('go').onclick = async (ev) => {
      const btn = ev.target; busy(btn, true, 'กำลังสร้างใบเสนอราคา…');
      try {
        const nb = isNewBrand();
        const s = await api('quote', {
          brand: nb ? document.getElementById('brand').value : '', renew: !nb,
          billTo: document.getElementById('billTo').value, pkg: pick(), wht: document.getElementById('wht').checked,
          ref: cust ? '' : document.getElementById('ref').value.trim().toUpperCase()
        });
        showSale(s.sale);
      } catch (e) { busy(btn, false); alert(e.message); }
    };
  }
  function showSale(s) {
    const paid = s.status === 'ชำระแล้ว';
    h(`<div class="card"><h2>${esc(s.brand)}</h2>
      <div class="row"><span>${esc(s.pkg)}</span><b>${s.normal > s.full ? `<s class="muted small">${money(s.normal)}</s> ` : ''}${money(s.full)}</b></div>
      ${s.normal > s.full && s.discLabel ? `<div class="row small"><span class="ok">${esc(s.discLabel)}</span><span class="ok">-${money(s.normal - s.full)}</span></div>` : ''}
      ${s.promo && !s.expired && s.status !== 'ชำระแล้ว' && s.status !== 'รอตรวจสลิป' ? `<p class="small warn">ราคาพิเศษ ต้องชำระภายใน <b data-cd>--:--:--</b></p>` : ''}
      ${Number(s.wht) > 0 ? `<div class="row"><span>หัก ณ ที่จ่าย 3%</span><b>-${money(s.wht)}</b></div>` : ''}
      <div class="row big"><span>ยอดโอน</span><b>${money(s.pay)} บาท</b></div>
      <a class="btn ghost" href="${esc(s.quoteUrl)}" target="_blank">เปิดใบเสนอราคา (PDF)</a></div>
      ${s.expired ? `<div class="card center"><h3>⏰ หมดเวลาราคาพิเศษแล้ว</h3><p class="small muted">ใบนี้ใช้ชำระไม่ได้แล้ว ขอใบเสนอราคาใหม่ได้เลย</p>
        <button class="btn" id="newq2">ขอใบเสนอราคาใหม่</button></div>` : ''}
      ${s.status === 'รอตรวจสลิป' ? `<div class="card center"><h3>ได้รับสลิปแล้ว</h3><p>ทีมกำลังตรวจยอด ยืนยันแล้วจะแจ้งในแชต</p></div>` : ''}
      ${s.qr ? `<div class="card center"><h3>สแกนจ่ายพร้อมเพย์</h3><div id="qr" class="qr"></div>
        <p class="small muted">ยอด ${money(s.pay)} บาท ใส่ไว้ใน QR แล้ว</p>
        ${s.status === 'สลิปไม่ผ่าน' ? '<p class="warn">สลิปก่อนหน้าตรวจไม่ผ่าน รบกวนส่งใหม่</p>' : ''}
        <ol class="list"><li>บันทึกรูป QR หรือสแกนจากแอปธนาคาร</li><li>โอนแล้ว <b>ส่งรูปสลิปในแชตนี้</b></li><li>ทีมยืนยันแล้ว ระบบพาเริ่มใช้งานเอง</li></ol>
        <button class="btn" id="tochat">ไปส่งสลิปในแชต</button>
        <button class="btn ghost small" id="newq">ขอใบเสนอราคาใหม่</button></div>` : ''}
      ${paid ? `<div class="card center"><h3>ชำระแล้ว ✅</h3><a class="btn" href="${esc(s.receiptUrl)}" target="_blank">ใบเสร็จ</a></div>` : ''}`);
    if (s.qr) {
      const q = qrcode(0, 'M'); q.addData(s.qr); q.make();
      document.getElementById('qr').innerHTML = q.createImgTag(6, 12);
      document.getElementById('tochat').onclick = closeOrBack;
      const n = document.getElementById('newq');
      if (n) n.onclick = () => { if (confirm('ยกเลิกใบนี้แล้วขอใบใหม่?')) renderQuoteForm(); };
    }
    const n2 = document.getElementById('newq2');
    if (n2) n2.onclick = renderQuoteForm;
    // ใบราคาพิเศษ: นับถอยหลังของใบนี้ (ใช้แถบเดิมถ้ามี ไม่งั้นนับเฉพาะในหน้า)
    if (s.promo && !PROMO && !s.expired) { PROMO = { deadline: s.promo.deadline, off: s.promo.now - Date.now() }; TICK = setInterval(tick, 1000); }
    tick();
  }
  async function renderQuoteForm() {
    // เซิร์ฟเวอร์ยกเลิกใบเก่าให้ตอนขอใบใหม่
    const r = await read('packages');
    quoteForm(r, true);
  }

  // ---------- สั่งงาน ----------
  const MODES = ['พูดหน้ากล้อง', 'พูด + แทรกฟุตเทจ', 'เสียงบรรยาย + ฟุตเทจ'];
  async function order() {
    if (!ME.code) return notCustomer();
    h(`<div class="card"><h2>สั่งงาน 1 คลิป</h2>
      <label>ชื่อคลิป (ไม่บังคับ)<input id="clip" maxlength="80" placeholder="เว้นว่าง = ตั้งชื่อตามวันที่ให้"></label>
      <div class="lbl">แนวคลิป (ไม่บังคับ ไม่เลือก = ทีมดูจากไฟล์)</div>
      <div class="chips" id="modes">${MODES.map((m, i) => `<button class="chip" data-i="${i}">${m}</button>`).join('')}</div>
      <label>หมายเหตุ (ไม่บังคับ)<textarea id="note" rows="2" placeholder="เช่น แม่แบบ 2 · ราคาโปร 199 · ช็อตที่ต้องใช้"></textarea></label>
      <div class="lbl">ไฟล์ของคลิปนี้ (คลิปหน้ากล้อง เสียง ฟุตเทจ รูป)</div>
      <label class="drop"><input type="file" id="files" multiple hidden><span id="pick">แตะเพื่อเลือกไฟล์</span></label>
      <div id="flist" class="small muted"></div>
      <p class="small muted">ไฟล์ใหญ่ใช้ Wi-Fi จะเร็วกว่า · ระหว่างอัป เปิดหน้านี้ค้างไว้ อย่าสลับแอปหรือปิดจอ</p>
      <button class="btn" id="send" disabled>ส่งงาน</button></div>`);
    let mode = -1, files = [];
    document.querySelectorAll('#modes .chip').forEach((b) => b.onclick = () => {
      const on = !b.classList.contains('on');
      document.querySelectorAll('#modes .chip').forEach((x) => x.classList.remove('on'));
      if (on) { b.classList.add('on'); mode = +b.dataset.i; } else mode = -1;
    });
    document.getElementById('files').onchange = (e) => {
      files = Array.from(e.target.files || []);
      const total = files.reduce((a, f) => a + f.size, 0);
      document.getElementById('pick').textContent = files.length ? `เลือกแล้ว ${files.length} ไฟล์ (${fmtBytes(total)}) · แตะเพื่อเปลี่ยน` : 'แตะเพื่อเลือกไฟล์';
      document.getElementById('flist').innerHTML = files.map((f) => esc(f.name) + ' · ' + fmtBytes(f.size)).join('<br>');
      document.getElementById('send').disabled = !files.length;
    };
    document.getElementById('send').onclick = () => sendOrder(files, mode);
  }

  async function sendOrder(files, mode) {
    const clipIn = document.getElementById('clip').value;
    const note = document.getElementById('note').value;
    const total = files.reduce((a, f) => a + f.size, 0);
    h(`<div class="card"><h2>กำลังส่งงาน</h2><p id="stage">เตรียมช่องอัปไฟล์…</p>
      <div class="bar"><div id="bar"></div></div><p id="pct" class="small muted"></p>
      <p class="warn small">เปิดหน้านี้ค้างไว้จนขึ้นว่า "รับงานแล้ว"</p></div>`);
    let lock = null;
    try { if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); } catch (e) {}
    const leave = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', leave);
    UPLOADING = true;
    try {
      const init = await api('uploadInit', { clip: clipIn, origin: location.origin, files: files.map((f) => ({ name: f.name, size: f.size, type: f.type })) });
      let doneBytes = 0;
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        document.getElementById('stage').textContent = `อัปไฟล์ ${i + 1}/${files.length}: ${f.name}`;
        await Uploader.uploadFile(f, init.sessions[i].url, (off, size, msg) => {
          const pct = total ? Math.floor(((doneBytes + off) / total) * 100) : 100;
          document.getElementById('bar').style.width = pct + '%';
          document.getElementById('pct').textContent = msg || `${pct}% · ${fmtBytes(doneBytes + off)} / ${fmtBytes(total)}`;
        });
        doneBytes += f.size;
      }
      document.getElementById('stage').textContent = 'อัปครบแล้ว กำลังส่งงานเข้าคิว…';
      const r = await api('orderSubmit', { folderId: init.folderId, mode, note });
      window.removeEventListener('beforeunload', leave); UPLOADING = false;
      h(`<div class="card center"><h2>รับงานแล้ว ✅</h2><p><b>${esc(r.clip)}</b> · ${r.files} ไฟล์</p>
        <p class="big">${r.round ? 'ได้คลิป: ' + esc(r.round) : esc(r.status)}</p>
        <button class="btn" onclick="go('order')">สั่งคลิปถัดไป</button>
        <button class="btn ghost" onclick="go('status')">งานของฉัน</button></div>`);
      try { if (liff.isInClient()) await liff.sendMessages([{ type: 'text', text: 'ส่งงานแล้ว: ' + r.clip }]); } catch (e) {}
    } catch (e) {
      window.removeEventListener('beforeunload', leave); UPLOADING = false;
      fail(e);
    } finally { try { lock && lock.release(); } catch (e) {} }
  }

  // ---------- งานของฉัน ----------
  async function status() {
    if (!ME.code && !(ME.admin && Q.get('as'))) return notCustomer();
    const r = await read('status');
    const warn = r.daysLeft != null && r.daysLeft <= 7;
    h(`<div class="card"><h2>${esc(r.brand)}</h2>
      <div class="row"><span>แพ็กเกจเหลือ</span><b class="${warn ? 'warn' : ''}">${r.daysLeft != null ? r.daysLeft + ' วัน' : '-'}</b></div>
      <div class="row"><span>หมดอายุ</span><b>${esc(r.expiry || '-')}</b></div>
      <div class="row"><span>วันส่งงาน</span><b>${esc(r.rounds)}</b></div>
      ${warn ? `<button class="btn" onclick="go('quote')">ต่ออายุแพ็กเกจ</button>` : ''}</div>
      <div class="card"><h3>งานล่าสุด</h3>
      ${r.jobs.length ? r.jobs.map((j) => `<div class="job"><div><b>${esc(j.clip)}</b><div class="small muted">สั่ง ${esc(j.ordered)}${j.round ? ' · ได้คลิป ' + esc(j.round) : ''}</div></div>
        <div class="right"><span class="tag ${tagClass(j.status)}">${esc(j.status)}</span>
        ${j.canReview ? `<button class="btn small" onclick="go('review',{k:'${j.key}'})">ตรวจ</button>` : ''}</div></div>`).join('') : '<p class="muted">ยังไม่มีงาน</p>'}
      </div><div class="card"><button class="btn" onclick="go('order')">สั่งงาน</button>
      <button class="btn ghost" onclick="go('guide')">📖 วิธีใช้ + คลิปสอน</button></div>
      ${Q.get('as') ? '' : referCard()}`);
    bindRefer();
  }
  function tagClass(s) {
    if (/รอคุณตรวจ/.test(s)) return 't-red';
    if (/อนุมัติ|ส่งแล้ว/.test(s)) return 't-green';
    if (/แก้/.test(s)) return 't-orange';
    if (/กำลังตัด/.test(s)) return 't-blue';
    return '';
  }

  // ---------- ตรวจคลิป ----------
  async function review() {
    if (!ME.code && !(ME.admin && Q.get('as'))) return notCustomer();
    const r = await read('review', { k: Q.get('k') });
    const open = r.state === 'รอตรวจ';
    h(`<div class="card"><h2>${esc(r.clip)}</h2>
      ${r.times > 1 ? '<p class="tag t-orange">คลิปที่แก้แล้ว</p>' : ''}
      ${r.embed ? `<div class="video"><iframe src="${esc(r.embed)}" allow="autoplay" allowfullscreen></iframe></div>` : ''}
      <a class="small" href="${esc(r.link)}" target="_blank">เปิดคลิปใน Google Drive / ดาวน์โหลด</a>
      ${open ? `<p class="muted small">ปิดงานอัตโนมัติ ${esc(r.deadline)} (ไม่กดอะไร = อนุมัติ)</p>` : `<p class="tag ${r.state === 'อนุมัติแล้ว' ? 't-green' : 't-orange'}">${esc(r.state)}${r.approvedBy ? ' · ' + esc(r.approvedBy) : ''}</p>`}
      </div>
      ${open ? `<div class="card">
        <button class="btn green" id="ok">✅ อนุมัติ</button>
        ${r.times > 1 ? '<p class="small muted">✅ แก้ไขเรียบร้อยแล้ว</p>' : '<button class="btn ghost" id="fix">🔧 มีจุดผิด</button>'}
        <button class="btn ghost" id="tip">💡 คำแนะนำสำหรับคลิปถัดไป (ไม่บังคับ)</button></div>`
      : `<div class="card"><button class="btn ghost" id="tip">💡 คำแนะนำสำหรับคลิปถัดไป (ไม่บังคับ)</button></div>`}`);
    const ok = document.getElementById('ok');
    if (ok) ok.onclick = async () => { busy(ok, true); try { await api('approve', { k: r.key }); celebrate(); } catch (e) { busy(ok, false); alert(e.message); } };
    const fx = document.getElementById('fix');
    if (fx) fx.onclick = () => fixForm(r);
    document.getElementById('tip').onclick = () => tipForm(r);
  }

  function fixForm(r) {
    const pts = [];
    const draw = () => {
      h(`<div class="card"><h2>🔧 จุดที่ผิด</h2><p class="small muted">${esc(r.clip)} · ส่งรวมครั้งเดียวทุกจุด (แก้ให้ 1 รอบ)</p>
        ${r.embed ? `<div class="video"><iframe src="${esc(r.embed)}" allowfullscreen></iframe></div>` : ''}
        <div id="pts">${pts.map((p, i) => `<div class="pt"><b>${mmss(p.sec)}</b> · ${esc(p.cat)}${p.text ? ' · ' + esc(p.text) : ''} <a href="#" data-del="${i}">ลบ</a></div>`).join('') || '<p class="muted small">ยังไม่มีจุด</p>'}</div></div>
        <div class="card"><h3>เพิ่มจุด</h3>
        <div class="lbl">นาทีที่ผิด (ดูเวลาในคลิปด้านบน)</div>
        <div class="time"><button data-d="-10">-10</button><button data-d="-1">-1</button><span id="t">0:00</span><button data-d="1">+1</button><button data-d="10">+10</button></div>
        <div class="lbl">ผิดเรื่องอะไร</div>
        <div class="chips" id="cats">${r.fixCats.map((c) => `<button class="chip">${esc(c)}</button>`).join('')}</div>
        <label>อธิบายเพิ่ม (ไม่บังคับ)<input id="ptxt" maxlength="300" placeholder="เช่น ราคาที่ถูกคือ 199"></label>
        <button class="btn ghost" id="add">+ เพิ่มจุดนี้</button></div>
        <div class="card"><button class="btn" id="sendfix" ${pts.length ? '' : 'disabled'}>ส่งจุดแก้ (${pts.length} จุด)</button>
        <button class="btn ghost" onclick="again()">ยกเลิก</button></div>`);
      let sec = 0, cat = '';
      document.querySelectorAll('.time button').forEach((b) => b.onclick = () => { sec = Math.max(0, sec + +b.dataset.d); document.getElementById('t').textContent = mmss(sec); });
      document.querySelectorAll('#cats .chip').forEach((b) => b.onclick = () => { document.querySelectorAll('#cats .chip').forEach((x) => x.classList.remove('on')); b.classList.add('on'); cat = b.textContent; });
      document.querySelectorAll('[data-del]').forEach((a) => a.onclick = (e) => { e.preventDefault(); pts.splice(+a.dataset.del, 1); draw(); });
      document.getElementById('add').onclick = () => {
        if (!cat) return alert('เลือกว่าผิดเรื่องอะไร');
        pts.push({ sec, cat, text: document.getElementById('ptxt').value.trim() }); draw();
      };
      document.getElementById('sendfix').onclick = async (e) => {
        if (!confirm('ส่ง ' + pts.length + ' จุดให้ทีมแก้? (ส่งได้ครั้งเดียว)')) return;
        busy(e.target, true);
        try { await api('fix', { k: r.key, points: pts }); done('ส่งจุดแก้แล้ว ทีมแก้เสร็จจะส่งให้ตรวจอีกครั้งในแชต'); }
        catch (err) { busy(e.target, false); alert(err.message); }
      };
    };
    draw();
  }

  function tipForm(r) {
    const groups = {};
    r.suggestOptions.forEach((s) => { (groups[s.group] = groups[s.group] || []).push(s); });
    h(`<div class="card"><h2>💡 คำแนะนำสำหรับคลิปถัดไป</h2>
      <p class="small muted">ไม่บังคับ · เลือกเฉพาะที่อยากให้ต่าง ไม่เลือก = ทำแบบเดิม · ใช้ตั้งแต่คลิปถัดไป</p>
      ${Object.keys(groups).map((g) => `<div class="lbl">${esc(g)}</div>${groups[g].map((s) => `
        <label class="opt tip"><input type="checkbox" value="${s.id}" data-not="${s.not || ''}"><span><b>${esc(s.label)}</b><br><small>${esc(s.means)}</small></span></label>`).join('')}`).join('')}
      <label>อื่นๆ พิมพ์บอกได้ (ไม่บังคับ)<textarea id="tiptxt" rows="3" maxlength="500"></textarea></label>
      <p class="small muted">ข้อที่พิมพ์เอง ทีมจะอ่านแล้วคุยกับคุณในแชตว่าปรับได้แค่ไหน</p>
      <button class="btn" id="sendtip">ส่งคำแนะนำ</button>
      <button class="btn ghost" onclick="again()">กลับ</button></div>`);
    document.querySelectorAll('.tip input').forEach((c) => c.onchange = () => {
      if (c.checked && c.dataset.not) { const o = document.querySelector('.tip input[value="' + c.dataset.not + '"]'); if (o) o.checked = false; }
    });
    document.getElementById('sendtip').onclick = async (e) => {
      const picks = Array.from(document.querySelectorAll('.tip input:checked')).map((c) => c.value);
      const text = document.getElementById('tiptxt').value;
      if (!picks.length && !text.trim()) return alert('เลือกอย่างน้อย 1 ข้อ หรือพิมพ์คำแนะนำ');
      busy(e.target, true);
      try { await api('suggest', { k: r.key, picks, text }); done('บันทึกแล้ว ทีมจะใช้ตั้งแต่คลิปถัดไป'); }
      catch (err) { busy(e.target, false); alert(err.message); }
    };
  }

  // อนุมัติแล้ว: ตราประทับ COMPLETED + พลุกระดาษสั้นๆ 2.5 วิ (CSS/วาดเอง ไม่โหลดไลบรารี ไม่มีรูป)
  function celebrate() {
    h(`<div class="card center party"><div class="big">🎉</div><h2>เรียบร้อย สุดยอด!</h2>
      <p class="muted">อนุมัติคลิปแล้ว ขอบคุณที่ไว้ใจ Chegon ครับ 🙏</p>
      <button class="btn" onclick="go('status')">งานของฉัน</button>
      ${liff.isInClient() ? '<button class="btn ghost" onclick="liff.closeWindow()">ปิด</button>' : ''}</div>`);
    try { navigator.vibrate && navigator.vibrate([40, 60, 40]); } catch (e) {}
    const st = document.createElement('div');
    st.className = 'stamp';
    st.textContent = 'COMPLETED';
    document.body.appendChild(st);
    setTimeout(function () { st.remove(); }, 2300);
    const cv = document.createElement('canvas');
    cv.className = 'confetti';
    document.body.appendChild(cv);
    const dpr = window.devicePixelRatio || 1;
    const W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
    const g = cv.getContext('2d');
    const cols = ['#0fa3d1', '#06c755', '#ffd23f', '#ff5c8a', '#0b3d2e', '#ffffff'];
    const bits = [];
    [[0.15, -0.9], [0.85, -2.25]].forEach(function (s) {
      for (let i = 0; i < 70; i++) {
        const a = s[1] + (Math.random() - 0.5) * 1.1, v = (9 + Math.random() * 9) * dpr;
        bits.push({ x: W * s[0], y: H * 0.85, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          w: (6 + Math.random() * 6) * dpr, h: (3 + Math.random() * 4) * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
          c: cols[i % cols.length] });
      }
    });
    const t0 = performance.now();
    (function frame(t) {
      const k = (t - t0) / 2500;
      g.clearRect(0, 0, W, H);
      g.globalAlpha = Math.max(0, Math.min(1, (1 - k) * 3));
      bits.forEach(function (b) {
        b.vy += 0.35 * dpr; b.vx *= 0.99; b.vy *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.restore();
      });
      if (k < 1) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }

  function done(msg) {
    h(`<div class="card center"><h2>${esc(msg)}</h2><button class="btn" onclick="go('status')">งานของฉัน</button>
      ${liff.isInClient() ? '<button class="btn ghost" onclick="liff.closeWindow()">ปิด</button>' : ''}</div>`);
  }

  // ---------- ตั้งค่าสไตล์ ----------
  async function style() {
    if (!ME.code) return notCustomer();
    const SUBS = [
      { id: 'A · ทีละ 1–2 คำ ตัวใหญ่ คำเน้นสีเหลือง', cls: 's1', demo: 'ส่งปุ๊บ <i>ตัดปั๊บ</i>' },
      { id: 'B · ทั้งประโยค ตัวขาวขอบดำ อ่านง่าย', cls: 's2', demo: 'ส่งฟุตเทจมา เราตัดให้' },
      { id: 'C · ทั้งประโยค แถบพื้นหลังสี แบรนด์จัด', cls: 's3', demo: 'ส่งฟุตเทจมา เราตัดให้' }
    ];
    const pick = (name, opts) => `<div class="chips" data-name="${name}">${opts.map((o) => `<button class="chip">${esc(o)}</button>`).join('')}</div>`;
    h(`<div class="card"><h2>ตั้งค่าสไตล์คลิป</h2><p class="small muted">แตะเลือก ข้อไหนไม่แน่ใจข้ามได้ ทีมเลือกให้</p>
      <div class="lbl">1. แบบซับ</div>
      ${SUBS.map((s) => `<label class="sub"><input type="radio" name="sub" value="${esc(s.id)}"><div class="demo ${s.cls}"><span>${s.demo}</span></div><small>${esc(s.id)}</small></label>`).join('')}
      <div class="lbl">2. จังหวะตัด</div>${pick('pace', ['เร็ว กระชับ (ตัดช่วงเงียบเกือบหมด)', 'สบายๆ (เว้นจังหวะหายใจ)'])}
      <div class="lbl">3. เพลงประกอบ</div>${pick('music', ['ใส่เพลงเบาๆ', 'ไม่ใส่เพลง'])}
      <div class="lbl">4. เสียงเอฟเฟกต์</div>${pick('sfx', ['ใส่ตามจังหวะ', 'ใส่น้อยๆ', 'ไม่ใส่'])}
      <label>5. ข้อความชวนท้ายคลิป (ไม่บังคับ)<input id="cta" maxlength="200" placeholder="เช่น กดตะกร้าได้เลย / ทักแชท"></label>
      <label>6. คำที่ต้องสะกดแบบเฉพาะ / คำต้องห้าม (ไม่บังคับ)<input id="words" maxlength="300"></label>
      <label>7. ลิงก์คลิปตัวอย่างที่ชอบ (ไม่บังคับ)<input id="ref" maxlength="300" placeholder="ลิงก์ TikTok / Reels"></label>
      <div class="lbl">8. โลโก้ (ไม่บังคับ)</div><label class="drop"><input type="file" id="logo" accept="image/*" hidden><span id="lname">แตะเพื่อเลือกรูปโลโก้</span></label>
      <button class="btn" id="save">บันทึก</button></div>`);
    const val = {};
    document.querySelectorAll('.chips[data-name]').forEach((g) => g.querySelectorAll('.chip').forEach((b) => b.onclick = () => {
      g.querySelectorAll('.chip').forEach((x) => x.classList.remove('on')); b.classList.add('on'); val[g.dataset.name] = b.textContent;
    }));
    let logo = null;
    document.getElementById('logo').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 8 * 1024 * 1024) return alert('ไฟล์ใหญ่เกิน 8 MB');
      const rd = new FileReader(); rd.onload = () => { logo = { name: f.name, type: f.type, data: rd.result }; document.getElementById('lname').textContent = f.name; }; rd.readAsDataURL(f);
    };
    document.getElementById('save').onclick = async (e) => {
      const sub = document.querySelector('input[name=sub]:checked');
      const picks = Object.assign({}, val, { sub: sub ? sub.value : '', cta: document.getElementById('cta').value, words: document.getElementById('words').value, ref: document.getElementById('ref').value });
      busy(e.target, true);
      try { await api('style', { picks, logo }); done('บันทึกสไตล์แล้ว กด "สั่งงาน" ในเมนูได้เลย'); }
      catch (err) { busy(e.target, false); alert(err.message); }
    };
  }

  // ---------- ผูกบัญชี (ลิงก์จากทีม) ----------
  async function bind() {
    try {
      const r = await api('bind', { t: Q.get('t') });
      await forPage(loadMe());   // รหัสลูกค้าเพิ่งเปลี่ยน
      h(`<div class="card center"><h2>ผูกบัญชีแล้ว ✅</h2><p>แบรนด์ <b>${esc(r.brand)}</b></p>
        <p class="small muted">ต่อไปกดเมนูด้านล่างของแชตเพื่อสั่งงานและดูงาน</p>
        <button class="btn" onclick="go('style')">ตั้งค่าสไตล์คลิป</button><button class="btn ghost" onclick="go('order')">สั่งงาน</button></div>`);
    } catch (e) { fail(e); }
  }

  // ---------- แอดมิน ----------
  async function admin() {
    if (!ME.admin) return fail(new Error('ไม่มีสิทธิ์'));
    const r = await api('adminHome');
    const focus = Q.get('sale');
    h(`<div class="card"><h2>แอดมิน</h2>
      <p>โหมด: <b class="${r.testMode ? 'warn' : ''}">${r.testMode ? 'ทดสอบ (ลูกค้ายังไม่เห็น)' : 'ใช้งานจริง'}</b></p>
      ${r.promptPayReady ? '' : '<p class="warn small">ยังไม่ได้ใส่ PROMPTPAY_ID ใน Script Properties</p>'}
      <div class="lbl">สลับเมนูของฉัน (ทดสอบ)</div>
      <button class="btn ghost small" data-menu="customer">เมนูลูกค้า</button><button class="btn ghost small" data-menu="prospect">เมนูคนทั่วไป</button>
      <div class="lbl">ราคาพิเศษลูกค้าใหม่ (ทดสอบ)</div>
      <button class="btn ghost small" id="promoReset">เริ่มนับถอยหลังของฉันใหม่</button>
      <p class="small muted">นับเฉพาะบัญชีที่ยังไม่ได้ผูกกับแบรนด์</p>
      <div class="lbl">ปุ่มชวนเพื่อน (ทดสอบ)</div>
      <button class="btn ghost small" id="testShare">ลองส่งข้อความชวนเพื่อน</button>
      <p class="small muted">ส่งข้อความทดสอบ ไม่มีรหัสจริง · ลองส่งหาตัวเองหรือคนในทีม</p></div>
      <div class="card"><h3>รอยืนยันการชำระ</h3>
      ${r.pending.length ? r.pending.map((s) => `<div class="job ${s.id === focus ? 'focus' : ''}"><div><b>${esc(s.brand)}</b>${s.renew ? ' (ต่ออายุ)' : ''}<div class="small muted">${esc(s.pkg)} · ${money(s.pay)} บาท · ${esc(s.lineName)} · ${esc(s.status)}</div>
        ${s.disc ? `<div class="small ok">${esc(s.disc)}</div>` : ''}
        ${s.refBy ? `<div class="small warn">แนะนำโดย ${esc(s.refBy)} · เช็กชื่อคนโอนว่าไม่ใช่ผู้แนะนำ</div>` : ''}
        ${s.slipUrl ? `<a class="small" href="${esc(s.slipUrl)}" target="_blank">ดูสลิป</a>` : ''}</div>
        <div class="right"><button class="btn small green" data-ok="${s.id}">ยืนยันยอด</button><button class="btn small ghost" data-no="${s.id}">ไม่ผ่าน</button></div></div>`).join('') : '<p class="muted">ไม่มี</p>'}
      </div>
      <div class="card"><h3>ลูกค้า · ลิงก์ผูกบัญชี LINE</h3>
      ${r.customers.map((c) => `<div class="job"><div><b>${esc(c.code)}</b> ${esc(c.brand)}<div class="small muted">หมดอายุ ${esc(c.expiry || '-')} · ผูก LINE ${c.lineUsers} คน · รหัสแนะนำ ${esc(c.refCode)}${c.active ? '' : ' (ใช้ได้เมื่อต่ออายุ)'}</div></div>
        <div class="right"><button class="btn small ghost" data-inv="${c.code}">ลิงก์ผูกบัญชี</button><button class="btn small ghost" data-as="${c.code}">ดูแบบลูกค้า</button></div></div>`).join('')}
      </div><div id="out"></div>`);
    document.getElementById('promoReset').onclick = async (ev) => { busy(ev.target, true, '…'); try { await api('adminPromoReset'); alert('ล้างแล้ว เปิดหน้าใหม่ = เริ่มนับ 12 ชม. ใหม่'); location.reload(); } catch (e) { busy(ev.target, false); alert(e.message); } };
    document.querySelectorAll('[data-menu]').forEach((b) => b.onclick = async () => { busy(b, true, '…'); try { await api('adminMenu', { kind: b.dataset.menu }); busy(b, false); alert('เปลี่ยนเมนูแล้ว กลับไปดูในแชต'); } catch (e) { busy(b, false); alert(e.message); } });
    document.querySelectorAll('[data-ok]').forEach((b) => b.onclick = async () => {
      if (!confirm('ยืนยันว่าเงินเข้าแล้ว? ระบบจะสร้างลูกค้า/ต่ออายุ ส่งใบเสร็จ และแจ้งลูกค้าทันที')) return;
      busy(b, true); try { const x = await api('adminConfirmSale', { id: b.dataset.ok }); alert('เรียบร้อย รหัสลูกค้า ' + x.code); location.reload(); } catch (e) { busy(b, false); alert(e.message); }
    });
    document.querySelectorAll('[data-no]').forEach((b) => b.onclick = async () => {
      const reason = prompt('เหตุผล (ลูกค้าจะเห็น) เช่น ยอดไม่ตรง', 'ยอดไม่ตรง'); if (reason === null) return;
      busy(b, true); try { await api('adminRejectSale', { id: b.dataset.no, reason }); location.reload(); } catch (e) { busy(b, false); alert(e.message); }
    });
    document.querySelectorAll('[data-inv]').forEach((b) => b.onclick = async () => {
      busy(b, true, '…');
      try {
        const x = await api('adminInvite', { code: b.dataset.inv }); busy(b, false);
        document.getElementById('out').innerHTML = `<div class="card"><h3>ลิงก์ผูกบัญชี: ${esc(x.brand)}</h3><p class="small muted">ส่งให้ลูกค้ากดในไลน์ ใช้ได้ 14 วัน</p>
          <textarea rows="3" onclick="this.select()">${esc(x.url)}</textarea></div>`;
        document.getElementById('out').scrollIntoView();
      } catch (e) { busy(b, false); alert(e.message); }
    });
    document.getElementById('testShare').onclick = async () => {
      const ok = !!(liff.isApiAvailable && liff.isApiAvailable('shareTargetPicker'));
      if (!ok) return alert('ใช้ปุ่มเลือกเพื่อนไม่ได้ในเครื่องนี้ (ต้องเปิดในแอปไลน์) ลูกค้าจะได้หน้าแชร์ปกติของไลน์แทน');
      try {
        const r = await liff.shareTargetPicker([{ type: 'text', text: '🧪 ทดสอบปุ่มชวนเพื่อน Chegon Group (ข้อความทดสอบ ไม่ต้องสนใจ)' }]);
        alert(r ? 'ส่งสำเร็จ ปุ่มชวนเพื่อนใช้ได้แล้ว ✅' : 'ปิดหน้าเลือกเพื่อนโดยไม่ได้ส่ง (แต่ปุ่มทำงานแล้ว ✅)');
      } catch (e) { alert('ไม่สำเร็จ: ' + (e.message || e)); }
    };
    document.querySelectorAll('[data-as]').forEach((b) => b.onclick = () => { location.search = '?p=status&as=' + b.dataset.as; });
  }

  // ---------- คู่มือลูกค้า (แทนข้อความปักหมุดแบบเดิม) ----------
  // คลิปสอนอยู่ใน guide/ บน Pages · ใส่ชื่อไฟล์ใน GUIDE_VIDS เมื่อมีไฟล์จริงแล้ว (ไม่มี = ไม่แสดงช่องวิดีโอ)
  const GUIDE_VIDS = { join: 'ep1', order: 'ep2', review: 'ep3' };
  function gvid(k) {
    const v = GUIDE_VIDS[k];
    return v ? `<video class="gvid" controls playsinline preload="none" poster="guide/${v}.jpg?v=2" src="guide/${v}.mp4?v=2"></video>` : '';
  }
  function gsteps(items) {
    return `<ol class="gsteps">${items.map((t, i) => `<li><span class="gn">${i + 1}</span><div>${t}</div></li>`).join('')}</ol>`;
  }
  async function guide() {
    const cust = !!ME.code;
    const join = `<div class="card" id="g-join"><h3>🧾 สมัครใช้บริการ</h3>${gvid('join')}
      ${gsteps([
        'กด <b>ขอใบเสนอราคา</b> ในเมนูล่าง ใส่ชื่อแบรนด์ เลือกแพ็กเกจ',
        'ได้ใบเสนอราคา + <b>QR พร้อมเพย์</b> (ยอดอยู่ใน QR แล้ว) สแกนจ่ายได้เลย',
        'ส่ง <b>รูปสลิป</b> ในแชตนี้ ทีมตรวจแล้วยืนยันให้',
        'ได้ใบเสร็จ เมนูล่างเปลี่ยนเป็น <b>สั่งงาน · งานของฉัน</b> แล้วกด <b>เลือกสไตล์คลิป</b> (1 นาที)'
      ])}
      ${cust ? '' : '<button class="btn" onclick="go(\'price\')">ดูราคา + ขอใบเสนอราคา</button>'}</div>`;
    h(`<div class="card"><h2>📖 วิธีใช้ Chegon</h2>
      <p class="small muted">ทุกอย่างอยู่ในไลน์นี้ที่เดียว ไม่ต้องเปิดเว็บหรือแอปอื่น</p>
      <div class="gnav">${cust ? '' : '<a href="#g-join">สมัคร</a>'}<a href="#g-order">สั่งงาน</a><a href="#g-review">รับคลิป + ตรวจ</a><a href="#g-renew">ต่ออายุ</a><a href="#g-rules">กติกา</a><a href="#g-faq">ถามบ่อย</a>${cust ? '<a href="#g-join">สมัคร</a>' : ''}</div></div>
      ${cust ? '' : join}
      <div class="card" id="g-order"><h3>📤 สั่งงาน 1 คลิป</h3>${gvid('order')}
      ${gsteps([
        'กด <b>สั่งงาน</b> ในเมนูล่าง',
        'ตั้งชื่อคลิป · เลือกแนวคลิป · เขียนหมายเหตุ (ไม่บังคับทั้งหมด)',
        'แตะ <b>เลือกไฟล์</b> คลิปหน้ากล้อง เสียง ฟุตเทจ รูป ของคลิปนี้ (เลือกจากมือถือได้)',
        'กด <b>ส่งงาน</b> แล้ว<b>เปิดหน้าค้างไว้</b>จนขึ้น "ได้รับงานแล้ว" พร้อมวันที่จะได้คลิป'
      ])}
      <p class="tip">💡 1 ครั้ง = 1 คลิป · ไฟล์ใหญ่ใช้ Wi-Fi และอย่าสลับแอประหว่างอัป</p></div>
      <div class="card" id="g-review"><h3>🎬 รับคลิป + ตรวจ</h3>${gvid('review')}
      ${gsteps([
        'วันส่งงาน การ์ด <b>คลิปเสร็จแล้ว</b> เด้งในแชตนี้ กด <b>ดูคลิปและตรวจ</b>',
        'ดูคลิป แล้วเลือก: <b>✅ อนุมัติ</b> · <b>🔧 มีจุดผิด</b> · <b>💡 คำแนะนำคลิปถัดไป</b>',
        'มีจุดผิด: แตะวินาทีที่ผิด เลือกประเภท พิมพ์สั้นๆ แล้วส่ง<b>รวมครั้งเดียว</b> ทีมแก้ให้ 1 รอบ',
        'ตรวจภายใน <b>24 ชม.</b> ไม่กดอะไร = อนุมัติอัตโนมัติ (ชั่วโมงที่ 20 มีเตือน)'
      ])}
      <p class="tip">💡 อยากเปลี่ยนสไตล์ (ซับ เพลง จังหวะ) กด 💡 คำแนะนำ ทีมใช้ตั้งแต่คลิปถัดไป · ดาวน์โหลดคลิปเก็บไว้ ไฟล์ถูกลบหลัง 30 วัน</p></div>
      <div class="card" id="g-renew"><h3>🔁 ต่ออายุ + ชวนเพื่อน</h3>
      ${gsteps([
        'ก่อนหมด 5 วัน และ 1 วัน มีการ์ดเตือนในแชต กด <b>ต่ออายุแพ็กเกจ</b>',
        'จ่ายตาม QR แล้วส่งสลิป ทีมยืนยัน = วันหมดอายุเลื่อนต่อให้เอง',
        'ชวนเพื่อน: <b>งานของฉัน › ส่งรหัสให้เพื่อน</b> เพื่อนลด 400 บาท คุณได้ส่วนลด 400 บาทตอนต่ออายุ'
      ])}</div>
      <div class="card" id="g-rules"><h3>📋 กติกาสั้นๆ</h3><ul class="list">
        <li>ส่งงานสัปดาห์ละ 2 รอบ (กลุ่ม A จันทร์ + พฤหัส · กลุ่ม B อังคาร + ศุกร์) ดูวันของคุณที่ <b>งานของฉัน</b></li>
        <li>สั่งงานก่อน 18:00 ของ 2 วันทำการก่อนวันส่ง · หลังจากนั้นไปรอบถัดไป</li>
        <li>สูงสุดรอบละ 5 คลิป · คลิปละไม่เกิน 1–1.5 นาที · ฟุตเทจดิบไม่เกินราว 10 นาทีต่อคลิป</li>
        <li>1 แพ็กเกจ = 1 แบรนด์ · หยุดเสาร์ อาทิตย์ นักขัตฤกษ์</li>
        <li>ไม่รวม: โมชันกราฟิกหนัก เกรดสี งานด่วน คิดคอนเทนต์ เขียนสคริปต์</li></ul></div>
      <div class="card" id="g-faq"><h3>❓ ถามบ่อย</h3>
        <details><summary>ถ่ายแบบไหนตัดง่าย</summary><p class="small">ถือแนวตั้ง แสงหันเข้าหน้า เสียงชัด (ไมค์หนีบดีที่สุด) พูดผิดพูดใหม่ได้เลย ทีมตัดให้ · ถ่ายภาพสินค้า/หน้าร้านเพิ่ม 3–5 ช็อตช่วยให้คลิปน่าดูขึ้น</p></details>
        <details><summary>ใช้แม่แบบอื่นได้ไหม</summary><p class="small">เขียน "แม่แบบ 2" ในหมายเหตุตอนสั่งงาน · แม่แบบเพิ่มแบบละ 500 บาท จ่ายครั้งเดียว · เปลี่ยนแบบหลักฟรีเดือนละครั้ง ตั้งแต่เดือนที่ 2</p></details>
        <details><summary>เลยวันตรวจไปแล้ว แต่เจอจุดผิด</summary><p class="small">พิมพ์ "คุยกับทีม" แล้วบอกชื่อคลิป + วินาที ทีมดูให้</p></details>
        <details><summary>อยากคุยกับคน</summary><p class="small">กด <b>คุยกับทีม</b> ในเมนูล่าง แล้วพิมพ์ได้เลย</p></details>
      </div>
      ${cust ? join : ''}`);
  }

  function notCustomer() {
    h(`<div class="card center"><h2>บัญชีนี้ยังไม่ได้ผูกกับแบรนด์</h2>
      <p>ลูกค้าเดิม: ขอลิงก์ผูกบัญชีจากทีมงานในแชต<br>ลูกค้าใหม่: ดูราคาและขอใบเสนอราคาได้เลย</p>
      <button class="btn" onclick="go('price')">ดูราคา</button></div>`);
  }

  start();
})();
