import { GPIO_MAP } from '../constants';

export function buildEsp32Sketch(params: {
  gasUrl: string;
  token: string;
  deviceName: string;
}): string {
  const { gasUrl, token, deviceName } = params;
  const targetUrl = (gasUrl || 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec').trim();

  return `/*
 * GreenPulse — Smart Farm IoT (ESP32 + Google Apps Script / Google Sheets)
 * โรงเรือน: ${deviceName}
 * Token:    ${token}
 *
 * ไลบรารีที่ต้องติดตั้งใน Arduino IDE (Library Manager):
 *   1. ArduinoJson (by Benoit Blanchon) v6 หรือ v7
 *   2. DHT sensor library (by Adafruit) + Adafruit Unified Sensor
 *   3. BH1750 (by Christopher Laws)
 *
 * การต่อสายเริ่มต้น:
 *   - DHT22 Data  -> GPIO 4 (พร้อมตัวต้านทาน Pull-up 10k ระหว่าง Data กับ 3.3V)
 *   - BH1750 I2C  -> SDA: GPIO 21, SCL: GPIO 22 (ไฟเลี้ยง 3.3V)
 *   - Relay 8 Ch  -> CH0=${GPIO_MAP[0]}, CH1=${GPIO_MAP[1]}, CH2=${GPIO_MAP[2]}, CH3=${GPIO_MAP[3]},
 *                    CH4=${GPIO_MAP[4]}, CH5=${GPIO_MAP[5]}, CH6=${GPIO_MAP[6]}, CH7=${GPIO_MAP[7]}
 *   - หมายเหตุ: ถ้ารีเลย์เป็น Active-LOW ให้ตั้ง RELAY_ACTIVE_LOW = true
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Wire.h>
#include <BH1750.h>
#include <DHT.h>
#include <time.h>

// ========== ตั้งค่า WiFi และ Google Apps Script URL ==========
const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

const char* GAS_WEBAPP_URL = "${targetUrl}";
const char* DEVICE_TOKEN   = "${token}";

// ช่วงเวลาส่งข้อมูลขึ้น Google Sheets (แนะนำ 15-30 วินาที เพื่อความเสถียร)
const unsigned long SYNC_INTERVAL_MS = 15000;

// ตั้งค่าขา Relay 8 ช่อง (CH0 - CH7)
const int RELAY_PINS[8] = { ${GPIO_MAP.join(', ')} };
const bool RELAY_ACTIVE_LOW = true; // บอร์ดรีเลย์ทั่วไปทำงานที่ LOW

// ตั้งค่าเซ็นเซอร์
#define DHT_PIN   4
#define DHT_TYPE  DHT22
DHT dht(DHT_PIN, DHT_TYPE);
BH1750 lightMeter;
bool hasLightMeter = false;

// เวลา NTP (ประเทศไทย UTC+7)
const char* NTP_SERVER = "pool.ntp.org";
const long GMT_OFFSET_SEC = 7 * 3600;
const int DAYLIGHT_OFFSET_SEC = 0;

bool relayState[8] = { false, false, false, false, false, false, false, false };
unsigned long lastSyncMs = 0;

void applyRelayPin(int ch, bool on) {
  if (ch < 0 || ch >= 8) return;
  relayState[ch] = on;
  digitalWrite(RELAY_PINS[ch], RELAY_ACTIVE_LOW ? (on ? LOW : HIGH) : (on ? HIGH : LOW));
}

String getRelayMask() {
  String mask = "";
  for (int i = 0; i < 8; i++) mask += relayState[i] ? '1' : '0';
  return mask;
}

bool isScheduleActive(JsonArray schedArr) {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) return false;
  int nowDay = timeinfo.tm_wday; // 0=Sun..6=Sat
  int nowSec = timeinfo.tm_hour * 3600 + timeinfo.tm_min * 60 + timeinfo.tm_sec;

  for (JsonObject rule : schedArr) {
    if (!rule["enabled"].as<bool>()) continue;
    bool dayMatch = false;
    for (JsonVariant d : rule["days"].as<JsonArray>()) {
      if (d.as<int>() == nowDay) {
        dayMatch = true;
        break;
      }
    }
    if (!dayMatch) continue;

    String start = rule["start"] | "06:00";
    int startSec = start.substring(0, 2).toInt() * 3600 + start.substring(3, 5).toInt() * 60;
    int dur = rule["dur"] | 10;
    String unit = rule["unit"] | "min";
    int durSec = (unit == "min") ? dur * 60 : dur;

    if (nowSec >= startSec && nowSec < startSec + durSec) return true;
  }
  return false;
}

void evaluateRelays(JsonArray relays, float temp, float hum, float lux) {
  for (JsonObject r : relays) {
    int ch = r["ch"] | -1;
    if (ch < 0 || ch >= 8) continue;

    String mode = r["mode"] | "MANUAL";
    bool nextOn = relayState[ch];

    if (mode == "MANUAL") {
      bool useTimer = r["timer"] | false;
      nextOn = useTimer ? isScheduleActive(r["sched"].as<JsonArray>()) : (r["manual"] | false);
    } else {
      JsonObject autoRule = r["auto"];
      String sensor = autoRule["sensor"] | "temp";
      String op = autoRule["op"] | ">";
      float onVal = autoRule["onVal"] | 32.0;
      float offVal = autoRule["offVal"] | 29.0;
      float val = (sensor == "hum") ? hum : (sensor == "lux") ? lux : temp;

      if (op == ">") {
        if (val >= onVal) nextOn = true;
        else if (val <= offVal) nextOn = false;
      } else {
        if (val <= onVal) nextOn = true;
        else if (val >= offVal) nextOn = false;
      }
    }
    applyRelayPin(ch, nextOn);
  }
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("Connecting WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 30) {
    delay(500);
    Serial.print(".");
    tries++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\\nWiFi Connected! IP: " + WiFi.localIP().toString());
    configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET_SEC, NTP_SERVER);
  } else {
    Serial.println("\\nWiFi Failed, will retry...");
  }
}

void syncWithGoogleSheets(float temp, float hum, float lux) {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  // สำคัญมากสำหรับ Google Apps Script: ต้องตาม 302 redirect ไปยัง script.googleusercontent.com
  http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  http.setTimeout(15000);

  if (!http.begin(client, GAS_WEBAPP_URL)) {
    Serial.println("HTTP begin failed");
    return;
  }
  http.addHeader("Content-Type", "application/json");

  JsonDocument reqDoc;
  reqDoc["action"] = "push";
  reqDoc["token"]  = DEVICE_TOKEN;
  reqDoc["temp"]   = round(temp * 10.0) / 10.0;
  reqDoc["hum"]    = round(hum * 10.0) / 10.0;
  reqDoc["lux"]    = (int)round(lux);
  reqDoc["rssi"]   = WiFi.RSSI();
  reqDoc["relay"]  = getRelayMask();

  String payload;
  serializeJson(reqDoc, payload);

  int code = http.POST(payload);
  Serial.printf("GAS POST %d | T=%.1f H=%.1f L=%.0f RSSI=%d Mask=%s\\n",
                code, temp, hum, lux, WiFi.RSSI(), getRelayMask().c_str());

  if (code == 200) {
    String body = http.getString();
    JsonDocument resDoc;
    DeserializationError err = deserializeJson(resDoc, body);
    if (!err && resDoc["ok"].as<bool>()) {
      JsonArray relays = resDoc["relays"].as<JsonArray>();
      if (!relays.isNull()) evaluateRelays(relays, temp, hum, lux);
    } else {
      Serial.println("JSON parse error: " + String(err.c_str()) + " | " + body.substring(0, 160));
    }
  } else {
    Serial.println("Response: " + http.getString().substring(0, 160));
  }

  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(200);

  for (int i = 0; i < 8; i++) {
    pinMode(RELAY_PINS[i], OUTPUT);
    applyRelayPin(i, false);
  }

  dht.begin();
  Wire.begin(21, 22);
  hasLightMeter = lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE);
  Serial.println(hasLightMeter ? "BH1750 ready" : "BH1750 not found (lux=0)");

  connectWiFi();
}

void loop() {
  connectWiFi();

  unsigned long now = millis();
  if (now - lastSyncMs >= SYNC_INTERVAL_MS || lastSyncMs == 0) {
    lastSyncMs = now;

    float temp = dht.readTemperature();
    float hum  = dht.readHumidity();
    if (isnan(temp)) temp = 0.0;
    if (isnan(hum))  hum  = 0.0;
    float lux = hasLightMeter ? max(0.0f, lightMeter.readLightLevel()) : 0.0f;

    syncWithGoogleSheets(temp, hum, lux);
  }

  delay(200);
}
`;
}
