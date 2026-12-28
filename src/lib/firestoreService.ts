import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { BackupLog, Device, RelayConfig, Role, SensorReading, UserAccount } from '../types';
import { BOOTSTRAPPED_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';
import { createDefaultRelays, createNewDevice } from './seed';
import { generateToken } from './helpers';

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  maxDevices: number;
}

export interface CloudDeviceRecord extends Omit<Device, 'history' | 'owner'> {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  latest: SensorReading;
}

export interface CloudSyncRecord {
  token: string;
  deviceId: string;
  ownerUid: string;
  name: string;
  relays: RelayConfig[];
  latest: SensorReading;
  rssi: number;
  online: boolean;
  lastSeen: number;
  cmdSyncCount: number;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  return cleaned || `id-${Date.now()}`;
}

export function normalizeRelayList(relays: RelayConfig[]): RelayConfig[] {
  const defaults = createDefaultRelays();
  const byCh = new Map(relays.map((r) => [r.ch, r]));
  return defaults.map((def) => {
    const existing = byCh.get(def.ch);
    if (!existing) return def;
    return {
      ch: def.ch,
      gpio: Number(existing.gpio ?? def.gpio),
      name: String(existing.name || def.name).slice(0, 80),
      kind: existing.kind ?? def.kind,
      mode: existing.mode === 'AUTO' ? 'AUTO' : 'MANUAL',
      manual: Boolean(existing.manual),
      timer: Boolean(existing.timer),
      sched: Array.isArray(existing.sched) ? existing.sched.slice(0, 16) : [],
      auto: {
        sensor: existing.auto?.sensor ?? def.auto.sensor,
        op: existing.auto?.op === '<' ? '<' : '>',
        onVal: Number(existing.auto?.onVal ?? def.auto.onVal),
        offVal: Number(existing.auto?.offVal ?? def.auto.offVal),
      },
    };
  });
}

function defaultLatest(now = Date.now()): SensorReading {
  return {
    ts: now,
    temp: 28.5,
    hum: 62.0,
    lux: 8500,
    rssi: -62,
    relay: '00000000',
  };
}

function clampLatest(latest: SensorReading): SensorReading {
  const relayStr = String(latest.relay ?? '00000000')
    .replace(/[^01]/g, '0')
    .padEnd(8, '0')
    .slice(0, 8);
  return {
    ts: Math.max(0, Math.round(Number(latest.ts) || Date.now())),
    temp: Number(Math.max(-40, Math.min(100, Number(latest.temp) || 0)).toFixed(1)),
    hum: Number(Math.max(0, Math.min(100, Number(latest.hum) || 0)).toFixed(1)),
    lux: Math.round(Math.max(0, Math.min(200000, Number(latest.lux) || 0))),
    rssi: Math.round(Math.max(-120, Math.min(0, Number(latest.rssi) || -65))),
    relay: relayStr,
  };
}

export function isBootstrappedAdmin(user: User): boolean {
  return Boolean(
    user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

const pendingUserProfiles = new Map<string, Promise<CloudUserProfile>>();

export function ensureUserProfile(user: User): Promise<CloudUserProfile> {
  const uid = user.uid;
  const inflight = pendingUserProfiles.get(uid);
  if (inflight) return inflight;

  const task = (async (): Promise<CloudUserProfile> => {
    const email = user.email ?? '';
    const displayName = (user.displayName || email.split('@')[0] || 'ผู้ใช้งาน').slice(0, 120);
    const path = `users/${uid}`;
    const ref = doc(db, 'users', uid);

    let snap;
    try {
      snap = await getDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (snap.exists()) {
      const data = snap.data() as CloudUserProfile;
      return {
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        role: isBootstrappedAdmin(user) ? 'admin' : data.role,
        maxDevices: Number(data.maxDevices) || 10,
      };
    }

    const admin = isBootstrappedAdmin(user);
    const profile: CloudUserProfile = {
      uid,
      email,
      displayName,
      role: admin ? 'admin' : 'user',
      maxDevices: admin ? 100 : 10,
    };
    try {
      await setDoc(ref, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return profile;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  })().finally(() => {
    pendingUserProfiles.delete(uid);
  });

  pendingUserProfiles.set(uid, task);
  return task;
}

export function subscribeDevices(
  uid: string,
  isAdmin: boolean,
  onData: (devices: CloudDeviceRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const colPath = 'devices';
  const q = isAdmin
    ? query(collection(db, colPath), limit(100))
    : query(collection(db, colPath), where('ownerUid', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: CloudDeviceRecord[] = snapshot.docs.map((d) => {
        const raw = d.data() as CloudDeviceRecord;
        return {
          ...raw,
          id: d.id,
          relays: normalizeRelayList(Array.isArray(raw.relays) ? raw.relays : []),
          latest: raw.latest ? clampLatest(raw.latest) : defaultLatest(raw.lastSeen || Date.now()),
        };
      });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export function subscribeDeviceSync(
  token: string,
  onData: (sync: CloudSyncRecord | null) => void
): Unsubscribe {
  const ref = doc(db, 'deviceSync', token);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data() as CloudSyncRecord;
      onData({
        ...raw,
        relays: normalizeRelayList(Array.isArray(raw.relays) ? raw.relays : []),
        latest: raw.latest ? clampLatest(raw.latest) : defaultLatest(raw.lastSeen || Date.now()),
      });
    },
    (error) => {
      console.warn('deviceSync listener error:', error);
    }
  );
}

export async function createCloudDevice(
  device: Device,
  owner: CloudUserProfile
): Promise<CloudDeviceRecord> {
  const id = sanitizeId(device.id);
  const token = /^[A-Z0-9-]{16,64}$/.test(device.token) ? device.token : generateToken('GP');
  const relays = normalizeRelayList(device.relays);
  const latest = clampLatest(device.history[device.history.length - 1] ?? defaultLatest());
  const now = Date.now();
  const payload = {
    id,
    name: device.name.slice(0, 120),
    crop: (device.crop || '').slice(0, 120),
    token,
    color: device.color || '#5b8a4e',
    ownerUid: owner.uid,
    ownerEmail: owner.email.slice(0, 200),
    ownerName: owner.displayName.slice(0, 120),
    online: Boolean(device.online),
    rssi: Math.round(Math.max(-120, Math.min(0, device.rssi || -62))),
    lastSeen: device.lastSeen || now,
    cmdSyncCount: Math.max(0, Math.round(device.cmdSyncCount || 0)),
    location: {
      place: (device.location.place || '').slice(0, 200),
      lat: Number(device.location.lat) || 13.7563,
      lng: Number(device.location.lng) || 100.5018,
      region: device.location.region,
      province: device.location.province,
    },
    relays,
    latest,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'devices', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'deviceSync', token), {
      token,
      deviceId: id,
      ownerUid: owner.uid,
      name: payload.name,
      relays,
      latest,
      rssi: payload.rssi,
      online: payload.online,
      lastSeen: payload.lastSeen,
      cmdSyncCount: payload.cmdSyncCount,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `devices/${id}`);
  }
}

export async function updateCloudDevice(
  current: CloudDeviceRecord,
  patch: Partial<CloudDeviceRecord>
): Promise<void> {
  const nextToken =
    patch.token && /^[A-Z0-9-]{16,64}$/.test(patch.token) ? patch.token : current.token;
  const nextName = (patch.name ?? current.name).slice(0, 120);
  const nextRelays = normalizeRelayList(patch.relays ?? current.relays);
  const nextLatest = clampLatest(patch.latest ?? current.latest);
  const nextOnline = patch.online ?? current.online;
  const nextRssi = Math.round(Math.max(-120, Math.min(0, patch.rssi ?? current.rssi)));
  const nextLastSeen = patch.lastSeen ?? current.lastSeen;
  const nextCmdSync = Math.max(0, Math.round(patch.cmdSyncCount ?? current.cmdSyncCount));

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'devices', current.id), {
      name: nextName,
      crop: (patch.crop ?? current.crop ?? '').slice(0, 120),
      token: nextToken,
      color: patch.color ?? current.color,
      ownerEmail: (patch.ownerEmail ?? current.ownerEmail ?? '').slice(0, 200),
      ownerName: (patch.ownerName ?? current.ownerName ?? '').slice(0, 120),
      location: patch.location ?? current.location,
      relays: nextRelays,
      latest: nextLatest,
      online: nextOnline,
      rssi: nextRssi,
      lastSeen: nextLastSeen,
      cmdSyncCount: nextCmdSync,
      updatedAt: serverTimestamp(),
    });

    if (nextToken !== current.token) {
      batch.delete(doc(db, 'deviceSync', current.token));
      batch.set(doc(db, 'deviceSync', nextToken), {
        token: nextToken,
        deviceId: current.id,
        ownerUid: current.ownerUid,
        name: nextName,
        relays: nextRelays,
        latest: nextLatest,
        rssi: nextRssi,
        online: nextOnline,
        lastSeen: nextLastSeen,
        cmdSyncCount: nextCmdSync,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'deviceSync', current.token), {
        name: nextName,
        relays: nextRelays,
        latest: nextLatest,
        rssi: nextRssi,
        online: nextOnline,
        lastSeen: nextLastSeen,
        cmdSyncCount: nextCmdSync,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `devices/${current.id}`);
  }
}

export async function deleteCloudDevice(device: CloudDeviceRecord): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'devices', device.id));
    batch.delete(doc(db, 'deviceSync', device.token));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `devices/${device.id}`);
  }
}

export async function appendCloudReading(
  device: CloudDeviceRecord,
  reading: SensorReading
): Promise<void> {
  const clean = clampLatest(reading);
  const readingId = `r-${clean.ts}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'devices', device.id, 'readings', readingId), {
      ...clean,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'devices', device.id), {
      latest: clean,
      rssi: clean.rssi,
      online: true,
      lastSeen: clean.ts,
      cmdSyncCount: device.cmdSyncCount + 1,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'deviceSync', device.token), {
      latest: clean,
      rssi: clean.rssi,
      online: true,
      lastSeen: clean.ts,
      cmdSyncCount: device.cmdSyncCount + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `devices/${device.id}/readings/${readingId}`);
  }
}

export async function loadCloudReadings(
  device: CloudDeviceRecord,
  maxRows = 60
): Promise<SensorReading[]> {
  try {
    const syncQ = query(
      collection(db, 'deviceSync', device.token, 'readings'),
      orderBy('ts', 'desc'),
      limit(maxRows)
    );
    const devQ = query(
      collection(db, 'devices', device.id, 'readings'),
      orderBy('ts', 'desc'),
      limit(maxRows)
    );
    const [syncSnap, devSnap] = await Promise.all([getDocs(syncQ), getDocs(devQ)]);
    const byTs = new Map<number, SensorReading>();
    for (const snap of [syncSnap, devSnap]) {
      for (const docSnap of snap.docs) {
        const r = clampLatest(docSnap.data() as SensorReading);
        byTs.set(r.ts, r);
      }
    }
    const merged = Array.from(byTs.values())
      .sort((a, b) => a.ts - b.ts)
      .slice(-maxRows);
    return merged.length > 0 ? merged : [device.latest];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `deviceSync/${device.token}/readings`);
  }
}

export async function clearCloudReadings(device: CloudDeviceRecord): Promise<void> {
  try {
    const syncSnap = await getDocs(
      query(collection(db, 'deviceSync', device.token, 'readings'), limit(200))
    );
    const devSnap = await getDocs(
      query(collection(db, 'devices', device.id, 'readings'), limit(200))
    );
    const batch = writeBatch(db);
    syncSnap.docs.forEach((d) => batch.delete(d.ref));
    devSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `devices/${device.id}/readings`);
  }
}

export function subscribeBackupLogs(
  uid: string,
  isAdmin: boolean,
  onData: (logs: BackupLog[]) => void
): Unsubscribe {
  const path = 'backupLogs';
  const q = isAdmin
    ? query(collection(db, path), orderBy('ts', 'desc'), limit(30))
    : query(collection(db, path), where('ownerUid', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const logs: BackupLog[] = snapshot.docs
        .map((d) => {
          const raw = d.data() as BackupLog;
          return {
            id: raw.id || d.id,
            ts: raw.ts,
            deviceName: raw.deviceName,
            action: raw.action,
            rows: raw.rows,
            by: raw.by,
          };
        })
        .sort((a, b) => b.ts - a.ts);
      onData(logs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addCloudBackupLog(
  ownerUid: string,
  entry: Omit<BackupLog, 'id' | 'ts'>
): Promise<void> {
  const id = `bk-${Date.now()}`;
  try {
    await setDoc(doc(db, 'backupLogs', id), {
      id,
      ownerUid,
      deviceName: entry.deviceName.slice(0, 120),
      action: entry.action,
      rows: Math.max(0, Math.round(entry.rows)),
      by: entry.by.slice(0, 120),
      ts: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `backupLogs/${id}`);
  }
}

export async function seedCloudSampleDevice(owner: CloudUserProfile): Promise<CloudDeviceRecord> {
  const sample = createNewDevice({
    name: 'โรงเรือนเมลอน 1 (ESP32)',
    crop: 'เมลอนญี่ปุ่น',
    color: '#5b8a4e',
    owner: owner.email,
    location: {
      place: 'อ.เมืองนครราชสีมา',
      region: 'ภาคตะวันออกเฉียงเหนือ',
      province: 'นครราชสีมา',
      lat: 14.9799,
      lng: 102.0978,
    },
  });
  sample.online = false;
  sample.token = generateToken('GP');
  sample.history = [defaultLatest()];
  return createCloudDevice(sample, owner);
}

export async function loadCloudUsersForAdmin(): Promise<UserAccount[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => {
      const raw = d.data() as CloudUserProfile & { createdAt?: { toMillis?: () => number } };
      return {
        username: raw.email,
        displayName: raw.displayName,
        password: '',
        role: raw.role,
        maxDevices: raw.maxDevices,
        deviceIds: [],
        createdAt: raw.createdAt?.toMillis?.() ?? Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateCloudUserDisplayName(uid: string, displayName: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: displayName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function deleteCloudBackupLog(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'backupLogs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `backupLogs/${id}`);
  }
}
