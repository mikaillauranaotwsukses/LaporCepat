export type IssueCategory =
  | 'Infrastruktur Jalan'
  | 'Listrik & Penerangan'
  | 'Kebersihan & Sampah'
  | 'Drainase & Air'
  | 'Fasilitas Umum'
  | 'Keamanan & Bahaya'
  | 'Lainnya';

export type UrgencyLevel = 'Rendah' | 'Sedang' | 'Darurat';

export type DraftChannel = 'whatsapp_rt' | 'formal_lapor' | 'social_media';

export type ReportStatus = 'Belum Dikirim' | 'Sudah Dilaporkan';

export interface RecommendedAuthority {
  agency_name: string;
  channel: string;
  reason: string;
}

export interface ReportDrafts {
  whatsapp_rt: string;
  formal_lapor: string;
  social_media: string;
}

export interface AnalysisResult {
  is_valid_issue: boolean;
  validation_message: string;
  issue_title: string;
  category: IssueCategory;
  urgency_level: UrgencyLevel;
  urgency_reason: string;
  is_safety_hazard: boolean;
  safety_warning: string;
  visual_summary: string;
  photo_quality_score: number;
  photo_feedback: string;
  recommended_authorities: RecommendedAuthority[];
  additional_checklist: string[];
  drafts: ReportDrafts;
}

export interface SavedReport {
  id: string;
  createdAt: string;
  locationText: string;
  mapsUrl: string;
  notes: string;
  thumbnailDataUrl: string;
  status: ReportStatus;
  analysis: AnalysisResult;
  editedDrafts: ReportDrafts;
  checkedItems: boolean[];
}

export interface DemoScenario {
  id: string;
  label: string;
  shortSubtitle: string;
  imageUrl: string;
  locationText: string;
  notes: string;
  expectedTag: string;
}
