# GreenPulse — Smart Farm IoT

ระบบติดตามและควบคุมโรงเรือนอัจฉริยะ (Smart Farm IoT) ภาษาไทย สำหรับดูค่าเซ็นเซอร์แบบเรียลไทม์ ควบคุมรีเลย์ 8 ช่อง ปักหมุดตำแหน่งโรงเรือนบนแผนที่ และเชื่อมต่อกับฮาร์ดแวร์ **ESP32** ผ่าน **Google Apps Script / Google Sheets**

---

## ฟีเจอร์หลัก

- **แดชบอร์ด (Dashboard)**: เกจวัดอุณหภูมิ ความชื้นสัมพัทธ์ และความเข้มแสงแบบกะทัดรัด พร้อมกราฟเส้นย้อนหลังที่คลิกลาก/เลื่อนซ้าย-ขวาได้ (ตรึงแกนตัวเลขด้านซ้ายและไม่ทับตัวเลขเวลา) รวมถึงสลับเปิด-ปิดและตั้งค่ารีเลย์ได้ทันที
- **ควบคุมรีเลย์ 8 ช่อง (Control)**: รองรับทั้งโหมดสั่งเอง (`MANUAL`) ตั้งเวลาตามวัน/ชั่วโมง (`Schedule`) และอัตโนมัติตามค่าเซ็นเซอร์ (`AUTO`) พร้อมรองรับชื่อและประเภทอุปกรณ์ปรับแต่งได้
- **ภาพรวมโรงเรือนและแผนที่ (Overview / Map)**: แสดงตำแหน่งโรงเรือนด้วย Leaflet ปักหมุดพิกัด GPS ค้นหาสถานที่ในประเทศไทย และสลับแผนที่ถนน/ดาวเทียม
- **เชื่อมต่อ ESP32 + Google Sheets (Connection)**:
  - ผู้ดูแลระบบ (`admin`) สามารถเชื่อมต่อ Google Apps Script Web App URL, ทดสอบอ่าน/ส่งข้อมูล, คัดลอก `Code.gs` และสร้างโค้ด `.ino` สำหรับอัปโหลดลงบอร์ด ESP32 ได้ในหน้าเดียว
  - ผู้ใช้งานทั่วไป (`user`) จะเห็นเฉพาะการ์ดสรุปสถานะและตารางอุปกรณ์ ESP32
- **จัดการอุปกรณ์ ผู้ใช้ และสำรองข้อมูล**: เพิ่ม/ลบโรงเรือน จัดการบัญชีผู้ใช้ภายในระบบ สำรอง/กู้คืนข้อมูล และปรับธีมสี/โหมดมืดได้

---

## เทคโนโลยีที่ใช้

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Leaflet, Lucide Icons
- **Backend / Proxy**: Express (`server.ts`) สำหรับรัน dev server และเป็น SSRF-safe proxy ส่งคำขอไปยัง Google Apps Script (`/api/gas/proxy`) โดยไม่ติดปัญหา CORS
- **ฐานข้อมูลและฮาร์ดแวร์**: Google Apps Script / Google Sheets (`Devices`, `Readings`, `Logs`) และ ESP32 (Arduino framework)

---

## การเริ่มต้นใช้งานในเครื่อง

```bash
# 1. ติดตั้ง dependencies
npm install

# 2. รันโหมดพัฒนา (พอร์ต 3000)
npm run dev

# 3. ตรวจสอบ TypeScript
npm run lint

# 4. Build และรันโหมด production
npm run build
npm start
```

> สามารถตั้งค่าตัวแปรแวดล้อมเพิ่มเติมได้โดยอ้างอิงจาก `.env.example` (ห้าม commit ข้อมูลลับขึ้น GitHub)

---

## บัญชีทดลองใช้งาน (Local Demo)

| บทบาท | ชื่อผู้ใช้ | รหัสผ่าน | สิทธิ์การใช้งาน |
| :--- | :--- | :--- | :--- |
| ผู้ดูแลระบบ | `admin` | `admin123` | เข้าถึงทุกหน้า รวมถึงตั้งค่า Google Apps Script และโค้ด ESP32 |
| ผู้ใช้งานทั่วไป | `user` | `user123` | ดูข้อมูลและควบคุมอุปกรณ์ (ซ่อนส่วนตั้งค่า API/สคริปต์) |

---

## การเชื่อมต่อ Google Apps Script / Google Sheets

1. สร้าง Google Sheet ใหม่ แล้วเปิด **Extensions → Apps Script**
2. คัดลอกโค้ด `Code.gs` จากหน้า **การเชื่อมต่อ (Connection)** (เข้าสู่ระบบด้วย `admin`) ไปวางแทนโค้ดเดิม
3. กด **Deploy → New deployment → Web app** ตั้งค่า:
   - **Execute as**: Me
   - **Who has access**: Anyone (ทุกคน)
4. นำ Web App URL ที่ลงท้ายด้วย `/exec` มาวางในหน้า **การเชื่อมต่อ** แล้วกดทดสอบการเชื่อมต่อ

### Endpoint ฝั่ง Express Server

- `GET /api/gas/health` — ตรวจสอบสถานะเซิร์ฟเวอร์ proxy
- `POST /api/gas/proxy` — ส่งคำขอ `GET`/`POST` ไปยัง URL ที่ขึ้นต้นด้วย `https://script.google.com/macros/s/` เท่านั้น

---

## การต่อสาย ESP32 เบื้องต้น

| อุปกรณ์ | ขา GPIO | หมายเหตุ |
| :--- | :--- | :--- |
| DHT22 (Temp / Humidity) | `GPIO 4` | ต่อตัวต้านทาน Pull-up 10k ระหว่าง Data กับ 3.3V |
| BH1750 (Light I2C) | `SDA: 21`, `SCL: 22` | ไฟเลี้ยง 3.3V |
| Relay CH0 – CH3 (หลัก) | `25, 26, 27, 14` | รองรับ Active-LOW (`RELAY_ACTIVE_LOW = true`) |
| Relay CH4 – CH7 (เสริม 1–4) | `12, 13, 32, 33` | รองรับ Active-LOW (`RELAY_ACTIVE_LOW = true`) |

**ไลบรารี Arduino IDE ที่ต้องติดตั้ง**:
1. `ArduinoJson` (v6 หรือ v7)
2. `DHT sensor library` (by Adafruit) + `Adafruit Unified Sensor`
3. `BH1750` (by Christopher Laws)

---

## โครงสร้างโปรเจกต์

```text
├── public/                 # ไฟล์ static และ favicon.ico
├── src/
│   ├── assets/             # รูปภาพประกอบ
│   ├── components/         # คอมโพเนนต์หน้าต่างๆ (Dashboard, Control, Map, Connection ฯลฯ)
│   ├── lib/
│   │   ├── esp32Sketch.ts  # ตัวสร้างโค้ด Arduino (.ino) สำหรับ ESP32
│   │   ├── gasScript.ts    # ตัวสร้างโค้ด Google Apps Script (Code.gs)
│   │   ├── gasService.ts   # ตัวจัดการเชื่อมต่อ Google Sheets ผ่าน /api/gas/proxy
│   │   ├── helpers.ts      # ฟังก์ชันช่วยคำนวณและฟอร์แมตข้อมูล
│   │   └── seed.ts         # ข้อมูลเริ่มต้นสำหรับโหมดทดลอง
│   ├── App.tsx             # คอมโพเนนต์หลักและตัวจัดการ state/sync
│   ├── constants.ts        # ธีมสี รายชื่อจังหวัด และ GPIO_MAP
│   └── types.ts            # TypeScript interfaces
├── server.ts               # Express server + Vite middleware + GAS proxy
├── metadata.json           # ข้อมูลแอปพลิเคชัน
└── package.json            # สคริปต์และ dependencies
```
