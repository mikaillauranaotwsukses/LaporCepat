import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_GOV_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type { RoadReport, RoadSeverity, RoadStatus } from '../types/roadReport';
import { sanitizeRoadReportPayload } from '../utils/roadHelpers';
import { SEED_ROAD_REPORTS } from '../data/seedRoadReports';

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

function docToRoadReport(id: string, data: DocumentData): RoadReport {
  return {
    id,
    title: String(data.title ?? 'Laporan Jalan Rusak'),
    description: String(data.description ?? ''),
    locationName: String(data.locationName ?? ''),
    lat: typeof data.lat === 'number' ? data.lat : -7.2756,
    lng: typeof data.lng === 'number' ? data.lng : 112.7521,
    photoUrl: String(data.photoUrl ?? ''),
    afterPhotoUrl: String(data.afterPhotoUrl ?? ''),
    severity: (data.severity as RoadSeverity) || 'Sedang',
    damageType: String(data.damageType ?? 'Jalan Berlubang'),
    isSafetyHazard: Boolean(data.isSafetyHazard),
    safetyWarning: String(data.safetyWarning ?? ''),
    photoQualityScore: typeof data.photoQualityScore === 'number' ? data.photoQualityScore : 80,
    photoFeedback: String(data.photoFeedback ?? ''),
    recommendedAgency: String(data.recommendedAgency ?? 'Dinas Pekerjaan Umum Bina Marga'),
    status: (data.status as RoadStatus) || 'Dilaporkan',
    govNote: String(data.govNote ?? ''),
    estimatedFix: String(data.estimatedFix ?? ''),
    upvoteCount: typeof data.upvoteCount === 'number' ? data.upvoteCount : 1,
    visibility: 'public',
    reporterUid: String(data.reporterUid ?? ''),
    reporterName: String(data.reporterName ?? 'Warga Pelapor'),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
    source: 'cloud',
  };
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email?: string | null,
): Promise<{ isGov: boolean; agencyName?: string }> {
  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    const safeName = (displayName || email?.split('@')[0] || 'Warga').trim().slice(0, 100);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: safeName,
        role: 'warga',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  return checkIsGovOfficer(uid, email);
}

export async function checkIsGovOfficer(
  uid: string,
  email?: string | null,
): Promise<{ isGov: boolean; agencyName?: string }> {
  if (email && email.toLowerCase() === BOOTSTRAPPED_GOV_EMAIL.toLowerCase()) {
    return { isGov: true, agencyName: 'Dinas Pekerjaan Umum Bina Marga' };
  }
  const govPath = `gov_officers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'gov_officers', uid));
    if (snap.exists()) {
      const data = snap.data();
      return {
        isGov: true,
        agencyName: String(data.agencyName ?? 'Dinas Pekerjaan Umum Bina Marga'),
      };
    }
    return { isGov: false };
  } catch (err) {
    // Non-gov users still have read access to their own gov_officers/{uid} doc;
    // return false gracefully if unreadable.
    console.warn('Gov check warning:', err);
    return { isGov: false };
  }
}

export function subscribePublicRoadReports(
  onData: (reports: RoadReport[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(
    collection(db, 'road_reports'),
    where('visibility', '==', 'public'),
    limit(50),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => docToRoadReport(d.id, d.data()));
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'road_reports');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function listUserUpvotedReportIds(uid: string, reportIds: string[]): Promise<Set<string>> {
  const voted = new Set<string>();
  const checks = reportIds.slice(0, 30).map(async (reportId) => {
    try {
      const snap = await getDoc(doc(db, 'road_reports', reportId, 'upvotes', uid));
      if (snap.exists()) voted.add(reportId);
    } catch {
      // Ignore missing or unauthorized individual upvote lookups
    }
  });
  await Promise.all(checks);
  return voted;
}

export async function createRoadReportInCloud(input: {
  title: string;
  description: string;
  locationName: string;
  lat: number;
  lng: number;
  photoUrl: string;
  severity: RoadSeverity;
  damageType: string;
  isSafetyHazard: boolean;
  safetyWarning: string;
  photoQualityScore: number;
  photoFeedback: string;
  recommendedAgency: string;
  reporterUid: string;
  reporterName: string;
}): Promise<string> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu untuk menyimpan ke cloud.');
  }
  const reportId = `rpt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `road_reports/${reportId}`;
  const clean = sanitizeRoadReportPayload({
    ...input,
    reporterUid: currentUid,
  });

  try {
    await setDoc(doc(db, 'road_reports', reportId), {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function upvoteRoadReportAtomic(reportId: string, currentUpvoteCount: number): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    throw new Error('Silakan masuk untuk memberikan dukungan.');
  }
  const path = `road_reports/${reportId}/upvotes/${currentUid}`;
  try {
    const batch = writeBatch(db);
    const upvoteRef = doc(db, 'road_reports', reportId, 'upvotes', currentUid);
    const reportRef = doc(db, 'road_reports', reportId);

    batch.set(upvoteRef, {
      voterUid: currentUid,
      reportId,
      createdAt: serverTimestamp(),
    });
    batch.update(reportRef, {
      upvoteCount: currentUpvoteCount + 1,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateRoadReportByGov(
  reportId: string,
  updates: {
    status: RoadStatus;
    govNote: string;
    estimatedFix: string;
    afterPhotoUrl: string;
  },
): Promise<void> {
  const path = `road_reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'road_reports', reportId), {
      status: updates.status,
      govNote: updates.govNote.trim().slice(0, 600),
      estimatedFix: updates.estimatedFix.trim().slice(0, 80),
      afterPhotoUrl: updates.afterPhotoUrl.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function seedSampleReportsToCloud(): Promise<number> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    throw new Error('Masuk sebagai akun Pemerintah terverifikasi untuk menyalin data contoh ke Firestore.');
  }
  const existingSnap = await getDocs(
    query(collection(db, 'road_reports'), where('visibility', '==', 'public'), limit(5)),
  );
  if (!existingSnap.empty) {
    return 0;
  }

  let created = 0;
  for (const item of SEED_ROAD_REPORTS.slice(0, 3)) {
    const clean = sanitizeRoadReportPayload({
      title: item.title,
      description: item.description,
      locationName: item.locationName,
      lat: item.lat,
      lng: item.lng,
      photoUrl: item.photoUrl,
      severity: item.severity,
      damageType: item.damageType,
      isSafetyHazard: item.isSafetyHazard,
      safetyWarning: item.safetyWarning,
      photoQualityScore: item.photoQualityScore,
      photoFeedback: item.photoFeedback,
      recommendedAgency: item.recommendedAgency,
      reporterUid: currentUid,
      reporterName: item.reporterName,
    });
    const reportId = `cloud-${item.id}`;
    try {
      await setDoc(doc(db, 'road_reports', reportId), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      created += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `road_reports/${reportId}`);
    }
  }
  return created;
}
