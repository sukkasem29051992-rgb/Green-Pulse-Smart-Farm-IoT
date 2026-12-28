export function buildGasCode(defaultAdminKey = ''): string {
  const safeKey = defaultAdminKey.replace(/"/g, '');
  return `/**
 * GreenPulse — Smart Farm IoT (Google Apps Script Backend)
 * วิธีใช้งาน:
 *   1. สร้าง Google Sheet ใหม่ แล้วไปที่ ส่วนขยาย (Extensions) > Apps Script
 *   2. ลบโค้ดเดิมออกทั้งหมด แล้ววางโค้ดนี้ลงไป แล้วกดบันทึก (Ctrl+S)
 *   3. กด "ทำให้ใช้งานได้" (Deploy) > "การทำให้ใช้งานได้รายการใหม่" (New deployment)
 *      - เลือกประเภท: เว็บแอป (Web app)
 *      - ดำเนินการในฐานะ (Execute as): ฉัน (Me)
 *      - ผู้ที่มีสิทธิ์เข้าถึง (Who has access): ทุกคน (Anyone)
 *   4. กด Deploy > อนุญาตสิทธิ์ > คัดลอก URL ที่ลงท้ายด้วย /exec ไปวางในหน้า "สถานะการเชื่อมต่อ"
 */

var SHEET_DEVICES = 'Devices';
var SHEET_READINGS = 'Readings';
var SHEET_LOGS = 'Logs';
var MAX_READINGS_RETURN = 60;
var MAX_READINGS_KEEP = 5000;

// ตั้งค่ารหัสป้องกันเพิ่มเติม (ถ้าเว้นว่างไว้จะใช้งานได้ทันที; สามารถตั้งค่าใน Script Properties ชื่อ ADMIN_KEY ได้)
var DEFAULT_ADMIN_KEY = "${safeKey}";

function getAdminKey_() {
  var prop = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  return (prop || DEFAULT_ADMIN_KEY || '').trim();
}

function checkAdminKey_(supplied) {
  var required = getAdminKey_();
  if (!required) return true;
  return String(supplied || '').trim() === required;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureSheets_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var devSheet = ss.getSheetByName(SHEET_DEVICES);
  if (!devSheet) {
    devSheet = ss.insertSheet(SHEET_DEVICES);
    devSheet.appendRow([
      'id', 'name', 'crop', 'token', 'color', 'owner',
      'online', 'rssi', 'lastSeen', 'cmdSyncCount',
      'locationJson', 'relaysJson', 'latestJson', 'updatedAt'
    ]);
    devSheet.setFrozenRows(1);
  }

  var readSheet = ss.getSheetByName(SHEET_READINGS);
  if (!readSheet) {
    readSheet = ss.insertSheet(SHEET_READINGS);
    readSheet.appendRow([
      'ts', 'datetime', 'deviceId', 'deviceName', 'temp', 'hum', 'lux', 'rssi', 'relayMask'
    ]);
    readSheet.setFrozenRows(1);
  }

  var logSheet = ss.getSheetByName(SHEET_LOGS);
  if (!logSheet) {
    logSheet = ss.insertSheet(SHEET_LOGS);
    logSheet.appendRow([
      'id', 'ts', 'datetime', 'deviceName', 'action', 'rows', 'by'
    ]);
    logSheet.setFrozenRows(1);
  }

  return { ss: ss, devSheet: devSheet, readSheet: readSheet, logSheet: logSheet };
}

function parseJsonSafe_(val, fallback) {
  try {
    if (!val) return fallback;
    return JSON.parse(String(val));
  } catch (err) {
    return fallback;
  }
}

function compactRelaysForEsp32_(relays) {
  if (!Array.isArray(relays)) return [];
  return relays.map(function (r) {
    var auto = r.auto || {};
    var sched = Array.isArray(r.sched) ? r.sched : [];
    return {
      ch: Number(r.ch || 0),
      gpio: Number(r.gpio || 0),
      mode: r.mode === 'AUTO' ? 'AUTO' : 'MANUAL',
      manual: Boolean(r.manual),
      timer: Boolean(r.timer),
      sched: sched.filter(function (s) { return s.enabled !== false; }).slice(0, 8),
      auto: {
        sensor: (auto.sensor === 'hum' || auto.sensor === 'lux') ? auto.sensor : 'temp',
        op: auto.op === '<' ? '<' : '>',
        onVal: Number(auto.onVal != null ? auto.onVal : 32),
        offVal: Number(auto.offVal != null ? auto.offVal : 29)
      }
    };
  });
}

function readDevicesMap_(devSheet) {
  var rows = devSheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0]) continue;
    list.push({
      rowIndex: i + 1,
      id: String(r[0]),
      name: String(r[1] || ''),
      crop: String(r[2] || ''),
      token: String(r[3] || ''),
      color: String(r[4] || '#5b8a4e'),
      owner: String(r[5] || 'admin'),
      online: String(r[6]).toLowerCase() === 'true' || r[6] === true,
      rssi: Number(r[7] || -65),
      lastSeen: Number(r[8] || Date.now()),
      cmdSyncCount: Number(r[9] || 0),
      location: parseJsonSafe_(r[10], {
        place: '', lat: 13.7563, lng: 100.5018, region: 'ภาคกลาง', province: 'กรุงเทพมหานคร'
      }),
      relays: parseJsonSafe_(r[11], []),
      latest: parseJsonSafe_(r[12], null)
    });
  }
  return list;
}

function readRecentReadingsByDevice_(readSheet) {
  var lastRow = readSheet.getLastRow();
  var map = {};
  if (lastRow <= 1) return map;
  var startRow = Math.max(2, lastRow - 1200 + 1);
  var numRows = lastRow - startRow + 1;
  var rows = readSheet.getRange(startRow, 1, numRows, 9).getValues();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var devId = String(r[2] || '');
    if (!devId) continue;
    if (!map[devId]) map[devId] = [];
    map[devId].push({
      ts: Number(r[0] || 0),
      temp: Number(r[4] || 0),
      hum: Number(r[5] || 0),
      lux: Number(r[6] || 0),
      rssi: Number(r[7] || -65),
      relay: String(r[8] || '00000000').replace(/^'/, '')
    });
  }
  Object.keys(map).forEach(function (k) {
    map[k].sort(function (a, b) { return a.ts - b.ts; });
    if (map[k].length > MAX_READINGS_RETURN) {
      map[k] = map[k].slice(map[k].length - MAX_READINGS_RETURN);
    }
  });
  return map;
}

function readLogs_(logSheet) {
  var lastRow = logSheet.getLastRow();
  if (lastRow <= 1) return [];
  var startRow = Math.max(2, lastRow - 30 + 1);
  var rows = logSheet.getRange(startRow, 1, lastRow - startRow + 1, 7).getValues();
  var out = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    if (!r[0]) continue;
    out.push({
      id: String(r[0]),
      ts: Number(r[1] || 0),
      deviceName: String(r[3] || ''),
      action: String(r[4] || 'CSV'),
      rows: Number(r[5] || 0),
      by: String(r[6] || '')
    });
  }
  return out;
}

function findDeviceByIdOrToken_(list, id, token) {
  for (var i = 0; i < list.length; i++) {
    if (id && list[i].id === id) return list[i];
    if (token && list[i].token.toUpperCase() === token.toUpperCase()) return list[i];
  }
  return null;
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = String(params.action || 'health');
  var sheets = ensureSheets_();

  if (action === 'health') {
    var devs = readDevicesMap_(sheets.devSheet);
    return jsonOut_({
      ok: true,
      sheetName: sheets.ss.getName(),
      deviceCount: devs.length,
      readingCount: Math.max(0, sheets.readSheet.getLastRow() - 1),
      requiresKey: Boolean(getAdminKey_()),
      ts: Date.now()
    });
  }

  if (action === 'state') {
    var token = String(params.token || '').trim();
    if (!token) return jsonOut_({ ok: false, error: 'Missing token' });
    var found = findDeviceByIdOrToken_(readDevicesMap_(sheets.devSheet), '', token);
    if (!found) return jsonOut_({ ok: false, error: 'Device token not found' });
    return jsonOut_({
      ok: true,
      deviceId: found.id,
      name: found.name,
      online: found.online,
      rssi: found.rssi,
      lastSeen: found.lastSeen,
      cmdSyncCount: found.cmdSyncCount,
      latest: found.latest,
      relays: compactRelaysForEsp32_(found.relays)
    });
  }

  if (!checkAdminKey_(params.apiKey)) {
    return jsonOut_({ ok: false, error: 'Invalid API key' });
  }

  if (action === 'devices') {
    var allDevs = readDevicesMap_(sheets.devSheet);
    var histMap = readRecentReadingsByDevice_(sheets.readSheet);
    var devices = allDevs.map(function (d) {
      var hist = histMap[d.id] || (d.latest ? [d.latest] : []);
      return {
        id: d.id,
        name: d.name,
        crop: d.crop,
        token: d.token,
        color: d.color,
        owner: d.owner,
        online: d.online,
        rssi: d.rssi,
        lastSeen: d.lastSeen,
        cmdSyncCount: d.cmdSyncCount,
        location: d.location,
        relays: d.relays,
        history: hist
      };
    });
    return jsonOut_({
      ok: true,
      sheetName: sheets.ss.getName(),
      devices: devices,
      logs: readLogs_(sheets.logSheet),
      ts: Date.now()
    });
  }

  return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var action = String(body.action || (body.token && body.temp != null ? 'push' : ''));
    var sheets = ensureSheets_();
    var devs = readDevicesMap_(sheets.devSheet);
    var now = Date.now();
    var nowText = Utilities.formatDate(new Date(now), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');

    // ESP32 telemetry push (authenticated via per-device secret token)
    if (action === 'push') {
      var token = String(body.token || '').trim();
      if (!token) return jsonOut_({ ok: false, error: 'Missing device token' });
      var target = findDeviceByIdOrToken_(devs, '', token);
      if (!target) return jsonOut_({ ok: false, error: 'Device token not found' });

      var temp = Number(body.temp);
      var hum = Number(body.hum);
      var lux = Math.round(Number(body.lux));
      var rssi = Math.round(Number(body.rssi != null ? body.rssi : -65));
      var relayMask = String(body.relay || '00000000').replace(/[^01]/g, '0').slice(0, 8);
      while (relayMask.length < 8) relayMask += '0';

      if (isNaN(temp) || temp < -40 || temp > 100) return jsonOut_({ ok: false, error: 'Invalid temp' });
      if (isNaN(hum) || hum < 0 || hum > 100) return jsonOut_({ ok: false, error: 'Invalid hum' });
      if (isNaN(lux) || lux < 0 || lux > 200000) return jsonOut_({ ok: false, error: 'Invalid lux' });

      var latest = {
        ts: now,
        temp: Number(temp.toFixed(1)),
        hum: Number(hum.toFixed(1)),
        lux: lux,
        rssi: rssi,
        relay: relayMask
      };
      var nextCount = target.cmdSyncCount + 1;

      sheets.devSheet.getRange(target.rowIndex, 7, 1, 4).setValues([[true, rssi, now, nextCount]]);
      sheets.devSheet.getRange(target.rowIndex, 13, 1, 2).setValues([[JSON.stringify(latest), nowText]]);
      sheets.readSheet.appendRow([
        now, nowText, target.id, target.name, latest.temp, latest.hum, latest.lux, rssi, "'" + relayMask
      ]);

      // Trim oldest rows if sheet grows too large
      var totalRows = sheets.readSheet.getLastRow();
      if (totalRows > MAX_READINGS_KEEP + 1) {
        sheets.readSheet.deleteRows(2, totalRows - MAX_READINGS_KEEP - 1);
      }

      return jsonOut_({
        ok: true,
        ts: now,
        latest: latest,
        relays: compactRelaysForEsp32_(target.relays)
      });
    }

    // All management actions check optional ADMIN_KEY
    if (!checkAdminKey_(body.apiKey)) {
      return jsonOut_({ ok: false, error: 'Invalid API key' });
    }

    if (action === 'saveDevice') {
      var d = body.device;
      if (!d || !d.id || !d.name || !d.token) {
        return jsonOut_({ ok: false, error: 'Missing device fields' });
      }
      var existing = findDeviceByIdOrToken_(devs, String(d.id), '');
      var hist = Array.isArray(d.history) ? d.history : [];
      var latestObj = hist.length > 0 ? hist[hist.length - 1] : (existing ? existing.latest : null);
      var rowValues = [
        String(d.id),
        String(d.name),
        String(d.crop || ''),
        String(d.token),
        String(d.color || '#5b8a4e'),
        String(d.owner || 'admin'),
        Boolean(d.online),
        Number(d.rssi || -62),
        Number(d.lastSeen || now),
        Number(d.cmdSyncCount || 0),
        JSON.stringify(d.location || {}),
        JSON.stringify(d.relays || []),
        JSON.stringify(latestObj || null),
        nowText
      ];
      if (existing) {
        sheets.devSheet.getRange(existing.rowIndex, 1, 1, 14).setValues([rowValues]);
      } else {
        sheets.devSheet.appendRow(rowValues);
      }
      return jsonOut_({ ok: true, id: d.id });
    }

    if (action === 'deleteDevice') {
      var delDev = findDeviceByIdOrToken_(devs, String(body.deviceId || ''), '');
      if (delDev) {
        sheets.devSheet.deleteRow(delDev.rowIndex);
      }
      return jsonOut_({ ok: true });
    }

    if (action === 'saveRelays') {
      var rDev = findDeviceByIdOrToken_(devs, String(body.deviceId || ''), '');
      if (!rDev) return jsonOut_({ ok: false, error: 'Device not found' });
      var syncCount = rDev.cmdSyncCount + 1;
      sheets.devSheet.getRange(rDev.rowIndex, 10).setValue(syncCount);
      sheets.devSheet.getRange(rDev.rowIndex, 12).setValue(JSON.stringify(body.relays || []));
      sheets.devSheet.getRange(rDev.rowIndex, 14).setValue(nowText);
      return jsonOut_({ ok: true, cmdSyncCount: syncCount });
    }

    if (action === 'saveLocation') {
      var lDev = findDeviceByIdOrToken_(devs, String(body.deviceId || ''), '');
      if (!lDev) return jsonOut_({ ok: false, error: 'Device not found' });
      sheets.devSheet.getRange(lDev.rowIndex, 11).setValue(JSON.stringify(body.location || {}));
      sheets.devSheet.getRange(lDev.rowIndex, 14).setValue(nowText);
      return jsonOut_({ ok: true });
    }

    if (action === 'setOnline') {
      var oDev = findDeviceByIdOrToken_(devs, String(body.deviceId || ''), '');
      if (!oDev) return jsonOut_({ ok: false, error: 'Device not found' });
      var online = Boolean(body.online);
      sheets.devSheet.getRange(oDev.rowIndex, 7).setValue(online);
      if (online) {
        sheets.devSheet.getRange(oDev.rowIndex, 9).setValue(now);
      }
      sheets.devSheet.getRange(oDev.rowIndex, 14).setValue(nowText);
      return jsonOut_({ ok: true });
    }

    if (action === 'clearReadings') {
      var targetId = String(body.deviceId || '');
      var allRows = sheets.readSheet.getDataRange().getValues();
      for (var rIdx = allRows.length - 1; rIdx >= 1; rIdx--) {
        if (String(allRows[rIdx][2]) === targetId) {
          sheets.readSheet.deleteRow(rIdx + 1);
        }
      }
      return jsonOut_({ ok: true });
    }

    if (action === 'logBackup') {
      var log = body.entry || {};
      sheets.logSheet.appendRow([
        'bk-' + now,
        now,
        nowText,
        String(log.deviceName || ''),
        String(log.action || 'CSV'),
        Number(log.rows || 0),
        String(log.by || 'user')
      ]);
      return jsonOut_({ ok: true });
    }

    if (action === 'seed') {
      var items = Array.isArray(body.devices) ? body.devices : [];
      var added = 0;
      for (var idx = 0; idx < items.length; idx++) {
        var dev = items[idx];
        if (!dev || !dev.id || findDeviceByIdOrToken_(devs, String(dev.id), '')) continue;
        var h = Array.isArray(dev.history) ? dev.history : [];
        var last = h.length > 0 ? h[h.length - 1] : null;
        sheets.devSheet.appendRow([
          String(dev.id),
          String(dev.name),
          String(dev.crop || ''),
          String(dev.token),
          String(dev.color || '#5b8a4e'),
          String(dev.owner || 'admin'),
          Boolean(dev.online),
          Number(dev.rssi || -62),
          Number(dev.lastSeen || now),
          Number(dev.cmdSyncCount || 0),
          JSON.stringify(dev.location || {}),
          JSON.stringify(dev.relays || []),
          JSON.stringify(last),
          nowText
        ]);
        added++;
      }
      return jsonOut_({ ok: true, added: added });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
`;
}
