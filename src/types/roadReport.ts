export type RoadSeverity = 'Ringan' | 'Sedang' | 'Darurat';

export type RoadStatus =
  | 'Dilaporkan'
  | 'Diverifikasi'
  | 'Sedang Diperbaiki'
  | 'Selesai';

export type RoadDamageType =
  | 'Jalan Berlubang'
  | 'Aspal Retak & Bergelombang'
  | 'Bahu Jalan Ambles'
  | 'Genangan & Drainase Jalan'
  | 'Marka / Rambu Rusak'
  | 'Kerusakan Jalan Lainnya';

export type UserRole = 'guest' | 'warga' | 'pemerintah';

export interface ActiveSession {
  mode: 'guest' | 'demo' | 'firebase';
  role: UserRole;
  uid: string;
  displayName: string;
  email?: string;
  agencyName?: string;
  canWriteCloud: boolean;
}

export interface RoadReport {
  id: string;
  title: string;
  description: string;
  locationName: string;
  lat: number;
  lng: number;
  photoUrl: string;
  afterPhotoUrl: string;
  severity: RoadSeverity;
  damageType: RoadDamageType | string;
  isSafetyHazard: boolean;
  safetyWarning: string;
  photoQualityScore: number;
  photoFeedback: string;
  recommendedAgency: string;
  status: RoadStatus;
  govNote: string;
  estimatedFix: string;
  upvoteCount: number;
  visibility: 'public';
  reporterUid: string;
  reporterName: string;
  createdAt: string;
  updatedAt: string;
  source?: 'cloud' | 'seed' | 'demo';
}

export interface RoadAiAnalysis {
  is_valid_issue: boolean;
  validation_message: string;
  title: string;
  description: string;
  damageType: RoadDamageType;
  severity: RoadSeverity;
  isSafetyHazard: boolean;
  safetyWarning: string;
  photoQualityScore: number;
  photoFeedback: string;
  recommendedAgency: string;
  whatsappDraft: string;
}

export interface GovPriorityItem {
  locationTitle: string;
  actionRecommendation: string;
  urgencyNote: string;
}

export interface GovExecutiveBrief {
  executiveSummary: string;
  topPriorities: GovPriorityItem[];
  crewDispatchTip: string;
}

export interface SampleRoadPreset {
  id: string;
  label: string;
  locationName: string;
  lat: number;
  lng: number;
  imageUrl: string;
  notes: string;
}
