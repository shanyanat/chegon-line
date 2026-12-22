// ค่าสาธารณะ (ไม่ใช่ความลับ) · GAS ตรวจ LINE ID token ทุกคำขอ
window.CFG = {
  LIFF_ID: '2013283711-6SfGnTid',
  GAS_URL: 'https://script.google.com/macros/s/AKfycbx6_lOJjW2960ewiaFHxmXNE8YVcXBN3NhsKCxlQD8gmPWBFZFeboD3sf_CI9UlOYtucg/exec',
  // ราคาที่โชว์ระหว่างรอเซิร์ฟเวอร์ (ราคาจริงมาจาก Code.gs เสมอ) · เปลี่ยนราคาใน Code.gs แล้วแก้ที่นี่ด้วย
  PACKAGES: [
    { id: 'm1', name: 'แพ็กเกจรายเดือน 1 เดือน', months: 1, price: 3990 },
    { id: 'm3', name: 'แพ็กเกจ 3 เดือน', months: 3, price: 10770 }
  ],
  // คลิปผลงาน: ไฟล์อยู่บนเว็บ chegongroup.vercel.app (โฟลเดอร์ เว็บไซต์/assets/work) · เพิ่มคลิป = วาง .mp4 + .jpg ชื่อใหม่ แล้วเพิ่มแถว
  WORK: {
    base: 'https://chegongroup.vercel.app/assets/work/',
    items: [
      { f: 'v1-4', t: 'ชมบ้าน' }, { f: 'v1-3', t: 'รีวิวสินค้า' }, { f: 'v1-2', t: 'โปรสินค้า' },
      { f: 'v1-5', t: 'พูดหน้ากล้อง' }, { f: 'v1-1', t: 'ก่อน-หลังตัด 1' }, { f: 'v1-6', t: 'ก่อน-หลังตัด 2' }
    ]
  }
};
