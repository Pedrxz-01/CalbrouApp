import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  SEED_MODEL,
  ekey,
  gen6,
  genLicenseKey,
  isPlatformOwnerEmail,
  ymNow,
} from './constants';
import {
  CurrentUser,
  FirestoreErrorInfo,
  LicenseDoc,
  LicenseKeyDoc,
  LicensePlan,
  MachineModel,
  Membership,
  OperationType,
  RoomFileDoc,
  RoomInvite,
  RoomPrivateSettings,
  RoomReport,
  UserRole,
} from './types';

export const hasFirebaseConfig = Boolean(
  firebaseConfig &&
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !/COLE_AQUI|SEU-PROJETO/.test(JSON.stringify(firebaseConfig)),
);

const app = hasFirebaseConfig ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app
  ? firebaseConfig.firestoreDatabaseId
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app)
  : null;

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

/* ---------- Platform Owner & Licenses ---------- */

export async function checkIsPlatformOwner(email: string): Promise<boolean> {
  return isPlatformOwnerEmail(email);
}

export async function loadLicense(rid: string): Promise<LicenseDoc | null> {
  if (!db || !rid) return null;
  try {
    const snap = await getDoc(doc(db, 'licenses', rid));
    if (!snap.exists()) return null;
    return { rid: snap.id, ...(snap.data() as Omit<LicenseDoc, 'rid'>) };
  } catch (error) {
    logFirestoreError(error, OperationType.GET, `licenses/${rid}`);
    return null;
  }
}

export async function countRoomSeats(rid: string): Promise<number | null> {
  if (!db || !rid) return null;
  try {
    const snap = await getDocs(collection(db, 'licenses', rid, 'seats'));
    return snap.docs.length;
  } catch {
    return null;
  }
}

export async function getMonthlyUsage(rid: string, ym = ymNow()): Promise<number> {
  if (!db || !rid) return 0;
  try {
    const snap = await getDoc(doc(db, 'licenses', rid, 'usage', ym));
    if (!snap.exists()) return 0;
    const data = snap.data() as { relatorios?: number };
    return Number(data.relatorios || 0);
  } catch {
    return 0;
  }
}

export async function checkMonthlyQuotaOk(rid: string, lic: LicenseDoc | null): Promise<boolean> {
  if (!lic || lic.maxReportsMonth == null) return true;
  if (!db) return true;
  try {
    const used = await getMonthlyUsage(rid, ymNow());
    return used < lic.maxReportsMonth;
  } catch {
    return true;
  }
}

/* ---------- Memberships & Rooms ---------- */

export async function loadMemberships(uid: string): Promise<Membership[]> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const q = query(collection(db, 'memberships'), where('uid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Membership, 'id'>) }))
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'memberships');
    throw error;
  }
}

export async function createRoomWithKey(
  keyInput: string,
  companyName: string,
  user: CurrentUser,
  displayName: string,
): Promise<Membership> {
  if (!db) throw new Error('Firestore não inicializado.');
  const key = keyInput.trim().toUpperCase();
  const cleanName = companyName.trim();
  if (!cleanName) throw { code: 'x-room' };
  if (!key) throw { code: 'x-key' };

  const keySnap = await getDoc(doc(db, 'licenseKeys', key));
  if (!keySnap.exists()) throw { code: 'x-key' };

  const keyData = keySnap.data() as Omit<LicenseKeyDoc, 'id'>;
  if (keyData.usadaPorSala) throw { code: 'x-keyused' };

  const rid = doc(collection(db, 'rooms')).id;
  const email = user.email.trim().toLowerCase();
  const uid = user.id;
  const now = Date.now();
  const exp =
    keyData.dias != null
      ? now + keyData.dias * 86400000
      : keyData.expiraEm == null
        ? null
        : keyData.expiraEm;
  const authorName = displayName.trim() || user.name || email.split('@')[0];

  const membershipData: Omit<Membership, 'id'> = {
    uid,
    rid,
    email,
    name: authorName,
    role: 'admin',
    status: 'active',
    roomName: cleanName,
    seat: 1,
    ts: now,
  };

  let lastErr: unknown = null;
  for (let i = 0; i < 4; i++) {
    const code = gen6();
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'rooms', rid), {
        name: cleanName,
        ownerUid: uid,
        createdAt: now,
      });
      batch.set(doc(db, 'rooms', rid, 'private', 'settings'), {
        code,
      });
      batch.set(doc(db, 'roomCodes', code), {
        rid,
        name: cleanName,
      });
      batch.set(doc(db, 'licenses', rid), {
        plano: keyData.plano,
        status: 'ativa',
        expiraEm: exp,
        maxSeats: keyData.maxSeats,
        maxReportsMonth: keyData.maxReportsMonth == null ? null : keyData.maxReportsMonth,
        dias: keyData.dias == null ? null : keyData.dias,
        obs: keyData.obs || '',
        roomName: cleanName,
        key,
        criadoEm: now,
      });
      batch.update(doc(db, 'licenseKeys', key), {
        usadaPorSala: rid,
        usadaEm: now,
      });
      batch.set(doc(db, 'licenses', rid, 'seats', '1'), {
        uid,
      });
      batch.set(doc(db, 'memberships', `${uid}_${rid}`), membershipData);
      await batch.commit();

      await seedRoomDefaultModel(rid).catch(() => {});

      return { id: `${uid}_${rid}`, ...membershipData };
    } catch (e) {
      lastErr = e;
    }
  }

  logFirestoreError(lastErr, OperationType.WRITE, `rooms/${rid}`);
  throw lastErr;
}

export async function createOwnerRoomWithoutKey(
  companyName: string,
  user: CurrentUser,
  displayName: string,
): Promise<Membership> {
  if (!db) throw new Error('Firestore não inicializado.');
  if (!isPlatformOwnerEmail(user.email)) throw { code: 'x-owner' };
  const cleanName = companyName.trim() || 'CheckFlow';

  const rid = doc(collection(db, 'rooms')).id;
  const email = user.email.trim().toLowerCase();
  const uid = user.id;
  const now = Date.now();
  const authorName = displayName.trim() || user.name || email.split('@')[0];

  const membershipData: Omit<Membership, 'id'> = {
    uid,
    rid,
    email,
    name: authorName,
    role: 'admin',
    status: 'active',
    roomName: cleanName,
    seat: 1,
    ts: now,
  };

  let lastErr: unknown = null;
  for (let i = 0; i < 4; i++) {
    const code = gen6();
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'rooms', rid), {
        name: cleanName,
        ownerUid: uid,
        createdAt: now,
      });
      batch.set(doc(db, 'rooms', rid, 'private', 'settings'), {
        code,
      });
      batch.set(doc(db, 'roomCodes', code), {
        rid,
        name: cleanName,
      });
      batch.set(doc(db, 'licenses', rid), {
        plano: 'acessos',
        status: 'ativa',
        expiraEm: null,
        maxSeats: 99,
        maxReportsMonth: null,
        dias: null,
        obs: 'Acesso do proprietário',
        roomName: cleanName,
        key: 'PROPRIETARIO',
        criadoEm: now,
      });
      batch.set(doc(db, 'licenses', rid, 'seats', '1'), {
        uid,
      });
      batch.set(doc(db, 'memberships', `${uid}_${rid}`), membershipData);
      await batch.commit();

      await seedRoomDefaultModel(rid).catch(() => {});

      return { id: `${uid}_${rid}`, ...membershipData };
    } catch (e) {
      lastErr = e;
    }
  }

  logFirestoreError(lastErr, OperationType.WRITE, `rooms/${rid}`);
  throw lastErr;
}

export async function joinRoomByCode(
  codeInput: string,
  user: CurrentUser,
  displayName: string,
): Promise<Membership> {
  if (!db) throw new Error('Firestore não inicializado.');
  const code = codeInput.trim();
  if (!/^\d{6}$/.test(code)) throw { code: 'x-code' };

  const codeSnap = await getDoc(doc(db, 'roomCodes', code));
  if (!codeSnap.exists()) throw { code: 'x-code' };

  const { rid, name: roomName } = codeSnap.data() as { rid: string; name: string };
  const memId = `${user.id}_${rid}`;
  const existing = await getDoc(doc(db, 'memberships', memId));

  if (existing.exists()) {
    return { id: existing.id, ...(existing.data() as Omit<Membership, 'id'>) };
  }

  const email = user.email.trim().toLowerCase();
  const authorName = displayName.trim() || user.name || email.split('@')[0];

  let invite: RoomInvite | null = null;
  try {
    const invSnap = await getDoc(doc(db, 'rooms', rid, 'invites', ekey(email)));
    if (invSnap.exists()) {
      invite = invSnap.data() as RoomInvite;
    }
  } catch {
    invite = null;
  }

  const baseMembership: Omit<Membership, 'id'> = {
    uid: user.id,
    rid,
    email,
    name: authorName,
    role: invite ? (invite.role === 'admin' ? 'admin' : 'tech') : 'tech',
    status: invite ? 'active' : 'pending',
    roomName,
    ts: Date.now(),
  };

  if (!invite) {
    try {
      await setDoc(doc(db, 'memberships', memId), baseMembership);
      return { id: memId, ...baseMembership };
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, `memberships/${memId}`);
      throw error;
    }
  }

  let seatNumber = 1;
  for (; seatNumber <= 500; seatNumber++) {
    const seatSnap = await getDoc(doc(db, 'licenses', rid, 'seats', String(seatNumber)));
    if (!seatSnap.exists()) break;
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'licenses', rid, 'seats', String(seatNumber)), { uid: user.id });
    batch.set(doc(db, 'memberships', memId), {
      ...baseMembership,
      seat: seatNumber,
    });
    await batch.commit();
    return { id: memId, ...baseMembership, seat: seatNumber };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `memberships/${memId}`);
    throw { code: 'x-full' };
  }
}

export async function cancelOrLeaveMembership(membershipId: string): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    await deleteDoc(doc(db, 'memberships', membershipId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `memberships/${membershipId}`);
    throw error;
  }
}

/* ---------- Admin Team & Room Code ---------- */

export async function listRoomMemberships(rid: string): Promise<Membership[]> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const snap = await getDocs(query(collection(db, 'memberships'), where('rid', '==', rid)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Membership, 'id'>) }));
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'memberships');
    throw error;
  }
}

export function subscribePendingMemberships(
  rid: string,
  onPending: (pendingList: Membership[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  if (!db || !rid) return () => {};
  const q = query(collection(db, 'memberships'), where('rid', '==', rid));
  return onSnapshot(
    q,
    (snap) => {
      const pending = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Membership, 'id'>) }))
        .filter((m) => m.status === 'pending')
        .sort((a, b) => (b.ts || 0) - (a.ts || 0));
      onPending(pending);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'memberships');
      if (onError) onError(error);
    },
  );
}

export async function acceptMembership(
  rid: string,
  member: Membership,
  maxSeats: number,
): Promise<number> {
  if (!db) throw new Error('Firestore não inicializado.');
  const seatsSnap = await getDocs(collection(db, 'licenses', rid, 'seats'));
  const taken = new Set(seatsSnap.docs.map((d) => d.id));
  let seatNum = 0;
  for (let i = 1; i <= maxSeats; i++) {
    if (!taken.has(String(i))) {
      seatNum = i;
      break;
    }
  }
  if (!seatNum) {
    throw { code: 'x-full' };
  }

  const { id, ...rest } = member;
  const batch = writeBatch(db);
  batch.set(doc(db, 'licenses', rid, 'seats', String(seatNum)), { uid: member.uid });
  batch.set(doc(db, 'memberships', id), {
    ...rest,
    status: 'active',
    seat: seatNum,
  });
  await batch.commit();
  return seatNum;
}

export async function updateMembership(
  membershipId: string,
  patch: Partial<Pick<Membership, 'role' | 'status'>>,
): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    await updateDoc(doc(db, 'memberships', membershipId), patch);
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, `memberships/${membershipId}`);
    throw error;
  }
}

export async function removeMembership(rid: string, member: Membership): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'memberships', member.id));
    if (member.seat) {
      batch.delete(doc(db, 'licenses', rid, 'seats', String(member.seat)));
    }
    await batch.commit();
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `memberships/${member.id}`);
    throw error;
  }
}

export async function listRoomInvites(rid: string): Promise<RoomInvite[]> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const snap = await getDocs(collection(db, 'rooms', rid, 'invites'));
    return snap.docs.map((d) => d.data() as RoomInvite);
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, `rooms/${rid}/invites`);
    throw error;
  }
}

export async function saveRoomInvite(rid: string, email: string, role: UserRole): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  const normalized = email.trim().toLowerCase();
  const key = ekey(normalized);
  try {
    await setDoc(doc(db, 'rooms', rid, 'invites', key), {
      email: normalized,
      role,
    });
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `rooms/${rid}/invites/${key}`);
    throw error;
  }
}

export async function deleteRoomInvite(rid: string, email: string): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  const key = ekey(email);
  try {
    await deleteDoc(doc(db, 'rooms', rid, 'invites', key));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `rooms/${rid}/invites/${key}`);
    throw error;
  }
}

export async function getRoomCode(rid: string): Promise<string> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const snap = await getDoc(doc(db, 'rooms', rid, 'private', 'settings'));
    if (!snap.exists()) return '';
    return (snap.data() as RoomPrivateSettings).code || '';
  } catch {
    return '';
  }
}

export async function regenerateRoomCode(
  rid: string,
  roomName: string,
  oldCode: string,
): Promise<string> {
  if (!db) throw new Error('Firestore não inicializado.');
  let lastErr: unknown = null;
  for (let i = 0; i < 4; i++) {
    const code = gen6();
    try {
      await setDoc(doc(db, 'roomCodes', code), { rid, name: roomName });
      await setDoc(doc(db, 'rooms', rid, 'private', 'settings'), { code });
      if (oldCode && oldCode !== code) {
        await deleteDoc(doc(db, 'roomCodes', oldCode)).catch(() => {});
      }
      return code;
    } catch (e) {
      lastErr = e;
    }
  }
  logFirestoreError(lastErr, OperationType.WRITE, `rooms/${rid}/private/settings`);
  throw lastErr;
}

/* ---------- Models ---------- */

export function subscribeRoomModels(
  rid: string,
  onData: (models: Record<string, MachineModel>) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  if (!db || !rid) return () => {};
  return onSnapshot(
    collection(db, 'rooms', rid, 'models'),
    (snap) => {
      const next: Record<string, MachineModel> = {};
      snap.docs.forEach((d) => {
        next[d.id] = d.data() as MachineModel;
      });
      onData(next);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, `rooms/${rid}/models`);
      if (onError) onError(error);
    },
  );
}

export async function seedRoomDefaultModel(rid: string): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  const path = `rooms/${rid}/models/cc3348-titanium`;
  try {
    await setDoc(doc(db, 'rooms', rid, 'models', 'cc3348-titanium'), SEED_MODEL);
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function saveRoomModel(
  rid: string,
  modelId: string,
  data: MachineModel,
): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  const path = `rooms/${rid}/models/${modelId}`;
  try {
    await setDoc(doc(db, 'rooms', rid, 'models', modelId), data);
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteRoomModel(rid: string, modelId: string): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  const path = `rooms/${rid}/models/${modelId}`;
  try {
    await deleteDoc(doc(db, 'rooms', rid, 'models', modelId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

/* ---------- Reports & Files ---------- */

export async function listRoomReports(
  rid: string,
  userIdFilter?: string,
): Promise<RoomReport[]> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const snap = userIdFilter
      ? await getDocs(query(collection(db, 'rooms', rid, 'reports'), where('uid', '==', userIdFilter)))
      : await getDocs(collection(db, 'rooms', rid, 'reports'));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<RoomReport, 'id'>) }))
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, `rooms/${rid}/reports`);
    throw error;
  }
}

export async function saveRoomReportAndFile(params: {
  rid: string;
  lic: LicenseDoc | null;
  uid: string;
  name: string;
  email: string;
  serie: string;
  modelName: string;
  mid: string;
  fileJson: string;
  sig: string;
}): Promise<string> {
  if (!db) throw new Error('Firestore não inicializado.');
  const { rid, lic, uid, name, email, serie, modelName, mid, fileJson, sig } = params;
  const ts = Date.now();
  const id = `r${ts}_${uid.slice(0, 6)}`;
  const ym = ymNow();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', rid, 'files', id), {
      uid,
      json: fileJson,
      sig: sig || '',
    });
    batch.set(doc(db, 'rooms', rid, 'reports', id), {
      uid,
      name,
      email,
      serie,
      model: modelName,
      mid,
      ts,
      ym,
    });
    if (lic && lic.maxReportsMonth != null) {
      const prev = await getMonthlyUsage(rid, ym);
      batch.set(doc(db, 'licenses', rid, 'usage', ym), {
        relatorios: prev + 1,
      });
    }
    await batch.commit();
    return id;
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `rooms/${rid}/reports/${id}`);
    throw error;
  }
}

export async function getRoomFile(rid: string, fileId: string): Promise<RoomFileDoc | null> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const snap = await getDoc(doc(db, 'rooms', rid, 'files', fileId));
    if (!snap.exists()) return null;
    return snap.data() as RoomFileDoc;
  } catch (error) {
    logFirestoreError(error, OperationType.GET, `rooms/${rid}/files/${fileId}`);
    throw error;
  }
}

/* ---------- Platform Owner Console ---------- */

export async function listAllLicenses(): Promise<LicenseDoc[]> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const snap = await getDocs(collection(db, 'licenses'));
    return snap.docs.map((d) => ({ rid: d.id, ...(d.data() as Omit<LicenseDoc, 'rid'>) }));
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'licenses');
    throw error;
  }
}

export async function listLicenseKeys(): Promise<LicenseKeyDoc[]> {
  if (!db) throw new Error('Firestore não inicializado.');
  try {
    const snap = await getDocs(collection(db, 'licenseKeys'));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LicenseKeyDoc, 'id'>) }));
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'licenseKeys');
    throw error;
  }
}

export async function createLicenseKey(params: {
  plano: LicensePlan;
  maxSeats: number;
  maxReportsMonth: number | null;
  dias: number | null;
  obs: string;
}): Promise<string> {
  if (!db) throw new Error('Firestore não inicializado.');
  let k = '';
  for (let i = 0; i < 5; i++) {
    k = genLicenseKey();
    const existing = await getDoc(doc(db, 'licenseKeys', k));
    if (!existing.exists()) break;
  }
  await setDoc(doc(db, 'licenseKeys', k), {
    plano: params.plano,
    maxSeats: params.maxSeats,
    maxReportsMonth: params.maxReportsMonth,
    dias: params.dias,
    expiraEm: null,
    obs: params.obs.trim(),
    usadaPorSala: null,
    criadoEm: Date.now(),
  });
  return k;
}

export async function resetLicenseKey(keyId: string, usedByRoomId: string | null): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  if (usedByRoomId) {
    await updateDoc(doc(db, 'licenses', usedByRoomId), { status: 'suspensa' }).catch(() => {});
  }
  await updateDoc(doc(db, 'licenseKeys', keyId), {
    usadaPorSala: null,
    usadaEm: null,
  });
}

export async function deleteLicenseKey(keyId: string): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  await deleteDoc(doc(db, 'licenseKeys', keyId));
}

export async function updateLicenseDoc(
  rid: string,
  patch: Partial<Omit<LicenseDoc, 'rid'>>,
): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  await updateDoc(doc(db, 'licenses', rid), patch);
}

export async function resetLicenseWithUsage(lic: LicenseDoc): Promise<void> {
  if (!db || !lic.rid) throw new Error('Firestore não inicializado.');
  const { rid, ...rest } = lic;
  const exp = lic.dias != null ? Date.now() + lic.dias * 86400000 : lic.expiraEm;
  const ym = ymNow();
  const batch = writeBatch(db);
  batch.set(doc(db, 'licenses', rid), {
    ...rest,
    status: 'ativa',
    expiraEm: exp,
  });
  batch.set(doc(db, 'licenses', rid, 'usage', ym), {
    relatorios: 0,
  });
  await batch.commit();
}

/* ---------- User Private Items ---------- */

export async function getUserItem<T>(uid: string, item: string): Promise<T | null> {
  if (!db) throw new Error('Firestore não inicializado.');
  const path = `users/${uid}/items/${item}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'items', item));
    return snap.exists() ? (snap.data() as T) : null;
  } catch (error) {
    logFirestoreError(error, OperationType.GET, path);
    throw error;
  }
}

export async function setUserItem<T extends object>(
  uid: string,
  item: string,
  data: T,
): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  const path = `users/${uid}/items/${item}`;
  try {
    await setDoc(doc(db, 'users', uid, 'items', item), data);
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteUserItem(uid: string, item: string): Promise<void> {
  if (!db) throw new Error('Firestore não inicializado.');
  const path = `users/${uid}/items/${item}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'items', item));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}
