import { useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged } from 'firebase/auth';
import { Map as MapIcon, List } from 'lucide-react';
import { auth, signInWithGoogle, signOutFirebase } from './lib/firebase';
import {
  createRoadReportInCloud,
  ensureUserProfile,
  listUserUpvotedReportIds,
  seedSampleReportsToCloud,
  subscribePublicRoadReports,
  updateRoadReportByGov,
  upvoteRoadReportAtomic,
} from './lib/roadReportService';
import type {
  ActiveSession,
  RoadAiAnalysis,
  RoadReport,
  RoadSeverity,
  RoadStatus,
} from './types/roadReport';
import { SEED_ROAD_REPORTS } from './data/seedRoadReports';
import {
  filterRoadReports,
  sanitizeRoadReportPayload,
  summarizeRoadMetrics,
} from './utils/roadHelpers';
import { Header, type ActiveTab } from './components/Header';
import { RoadMapPanel } from './components/RoadMapPanel';
import { ReportCardList } from './components/ReportCardList';
import { ReportDetailDrawer } from './components/ReportDetailDrawer';
import { ReportComposerModal } from './components/ReportComposerModal';
import { GovDashboard } from './components/GovDashboard';
import { AuthRoleModal } from './components/AuthRoleModal';

const GUEST_SESSION: ActiveSession = {
  mode: 'guest',
  role: 'guest',
  uid: 'guest',
  displayName: 'Tamu',
  canWriteCloud: false,
};

const DEMO_WARGA_SESSION: ActiveSession = {
  mode: 'demo',
  role: 'warga',
  uid: 'demo-warga-01',
  displayName: 'Budi Santoso',
  canWriteCloud: false,
};

const DEMO_GOV_SESSION: ActiveSession = {
  mode: 'demo',
  role: 'pemerintah',
  uid: 'demo-dinas-pu-01',
  displayName: 'Petugas Bina Marga',
  agencyName: 'Dinas Pekerjaan Umum Bina Marga',
  canWriteCloud: false,
};

export default function App() {
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const mapsApiAvailable = Boolean(mapsApiKey && mapsApiKey !== 'MY_GOOGLE_MAPS_API_KEY');

  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('peta');
  const [mobilePane, setMobilePane] = useState<'peta' | 'daftar'>('peta');

  const [session, setSession] = useState<ActiveSession>(GUEST_SESSION);
  const [authReady, setAuthReady] = useState(false);

  const [cloudReports, setCloudReports] = useState<RoadReport[]>([]);
  const [demoCreatedReports, setDemoCreatedReports] = useState<RoadReport[]>([]);
  const [demoOverrides, setDemoOverrides] = useState<Record<string, Partial<RoadReport>>>({});
  const [upvotedIds, setUpvotedIds] = useState<Set<string>>(() => new Set());
  const [upvotingId, setUpvotingId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'Semua' | RoadStatus>('Semua');
  const [severityFilter, setSeverityFilter] = useState<'Semua' | RoadSeverity>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedMapReportId, setSelectedMapReportId] = useState<string | null>(null);
  const [detailReportId, setDetailReportId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Listen for Google Maps Platform Demo Key Quota events
  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Auto-dismiss transient toast
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const govInfo = await ensureUserProfile(
            user.uid,
            user.displayName || user.email?.split('@')[0] || 'Warga',
            user.email,
          );
          setSession({
            mode: 'firebase',
            role: govInfo.isGov ? 'pemerintah' : 'warga',
            uid: user.uid,
            displayName: user.displayName || user.email?.split('@')[0] || 'Warga',
            email: user.email || undefined,
            agencyName: govInfo.agencyName,
            canWriteCloud: true,
          });
        } catch (err) {
          console.error('Failed to sync user profile:', err);
          setSession({
            mode: 'firebase',
            role: 'warga',
            uid: user.uid,
            displayName: user.displayName || 'Warga',
            email: user.email || undefined,
            canWriteCloud: true,
          });
        }
      } else {
        setSession((prev) => (prev.mode === 'demo' ? prev : GUEST_SESSION));
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Subscribe to public Firestore road reports once auth initializes
  useEffect(() => {
    if (!authReady) return;
    const unsub = subscribePublicRoadReports(
      (items) => {
        setCloudReports(items);
      },
      (err) => {
        console.warn('Firestore subscription notice:', err.message);
      },
    );
    return () => unsub();
  }, [authReady]);

  // Load user's existing upvotes for cloud reports
  useEffect(() => {
    if (session.mode !== 'firebase' || cloudReports.length === 0) return;
    let active = true;
    void listUserUpvotedReportIds(
      session.uid,
      cloudReports.map((r) => r.id),
    ).then((voted) => {
      if (!active) return;
      setUpvotedIds((prev) => new Set([...prev, ...voted]));
    });
    return () => {
      active = false;
    };
  }, [session.mode, session.uid, cloudReports]);

  // Merge cloud reports + demo reports + seeded road catalog seamlessly
  const allReports = useMemo(() => {
    const map = new Map<string, RoadReport>();

    for (const seed of SEED_ROAD_REPORTS) {
      map.set(seed.id, seed);
    }
    for (const cloud of cloudReports) {
      map.set(cloud.id, cloud);
    }
    for (const created of demoCreatedReports) {
      map.set(created.id, created);
    }

    const merged = Array.from(map.values()).map((item) => {
      const override = demoOverrides[item.id];
      return override ? { ...item, ...override } : item;
    });

    merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return merged;
  }, [cloudReports, demoCreatedReports, demoOverrides]);

  const filteredReports = useMemo(
    () =>
      filterRoadReports(allReports, {
        status: statusFilter,
        severity: severityFilter,
        query: searchQuery,
      }),
    [allReports, statusFilter, severityFilter, searchQuery],
  );

  const metrics = useMemo(() => summarizeRoadMetrics(allReports), [allReports]);

  const selectedMapReport = useMemo(
    () => filteredReports.find((r) => r.id === selectedMapReportId) ?? null,
    [filteredReports, selectedMapReportId],
  );

  const detailReport = useMemo(
    () => allReports.find((r) => r.id === detailReportId) ?? null,
    [allReports, detailReportId],
  );

  async function handleGoogleLogin() {
    await signInWithGoogle();
    setToast('Berhasil masuk dengan akun Google.');
  }

  function handleSelectDemoWarga() {
    setSession(DEMO_WARGA_SESSION);
    setToast('Mode Demo Warga aktif. Anda dapat melapor dan memberi dukungan.');
  }

  function handleSelectDemoGov() {
    setSession(DEMO_GOV_SESSION);
    setToast('Mode Demo Pemerintah (Dinas PU) aktif.');
  }

  async function handleSignOut() {
    if (session.mode === 'firebase') {
      await signOutFirebase();
    }
    setSession(GUEST_SESSION);
    setToast('Anda telah keluar dari sesi akun.');
  }

  async function handlePublishReport(payload: {
    title: string;
    description: string;
    locationName: string;
    lat: number;
    lng: number;
    photoUrl: string;
    analysis: RoadAiAnalysis;
  }) {
    const activeReporterName =
      session.role === 'guest' ? 'Warga Demo' : session.displayName;
    const activeReporterUid =
      session.role === 'guest' ? DEMO_WARGA_SESSION.uid : session.uid;

    if (session.canWriteCloud) {
      const newId = await createRoadReportInCloud({
        title: payload.title,
        description: payload.description,
        locationName: payload.locationName,
        lat: payload.lat,
        lng: payload.lng,
        photoUrl: payload.photoUrl,
        severity: payload.analysis.severity,
        damageType: payload.analysis.damageType,
        isSafetyHazard: payload.analysis.isSafetyHazard,
        safetyWarning: payload.analysis.safetyWarning,
        photoQualityScore: payload.analysis.photoQualityScore,
        photoFeedback: payload.analysis.photoFeedback,
        recommendedAgency: payload.analysis.recommendedAgency,
        reporterUid: activeReporterUid,
        reporterName: activeReporterName,
      });
      setActiveTab('peta');
      setSelectedMapReportId(newId);
      setToast('Laporan jalan rusak tersimpan ke Cloud & tampil di peta.');
      return;
    }

    // Demo/Guest publish into active session state so judges can verify end-to-end instantly
    if (session.role === 'guest') {
      setSession(DEMO_WARGA_SESSION);
    }
    const clean = sanitizeRoadReportPayload({
      title: payload.title,
      description: payload.description,
      locationName: payload.locationName,
      lat: payload.lat,
      lng: payload.lng,
      photoUrl: payload.photoUrl,
      severity: payload.analysis.severity,
      damageType: payload.analysis.damageType,
      isSafetyHazard: payload.analysis.isSafetyHazard,
      safetyWarning: payload.analysis.safetyWarning,
      photoQualityScore: payload.analysis.photoQualityScore,
      photoFeedback: payload.analysis.photoFeedback,
      recommendedAgency: payload.analysis.recommendedAgency,
      reporterUid: activeReporterUid,
      reporterName: activeReporterName,
    });
    const nowIso = new Date().toISOString();
    const demoReport: RoadReport = {
      id: `demo-${Date.now()}`,
      ...clean,
      createdAt: nowIso,
      updatedAt: nowIso,
      source: 'demo',
    };
    setDemoCreatedReports((prev) => [demoReport, ...prev]);
    setActiveTab('peta');
    setMobilePane('peta');
    setSelectedMapReportId(demoReport.id);
    setToast('Pin laporan baru berhasil ditambahkan ke peta!');
  }

  async function handleUpvote(report: RoadReport) {
    if (report.status === 'Selesai' || upvotedIds.has(report.id)) return;
    setUpvotingId(report.id);
    try {
      if (report.source === 'cloud' && session.canWriteCloud) {
        await upvoteRoadReportAtomic(report.id, report.upvoteCount);
      } else {
        setDemoOverrides((prev) => ({
          ...prev,
          [report.id]: {
            ...(prev[report.id] ?? {}),
            upvoteCount: report.upvoteCount + 1,
          },
        }));
      }
      setUpvotedIds((prev) => new Set(prev).add(report.id));
      setToast('Dukungan warga tercatat (+1).');
    } catch (err) {
      console.error('Upvote error:', err);
      setToast('Gagal mencatat dukungan. Silakan coba lagi.');
    } finally {
      setUpvotingId(null);
    }
  }

  async function handleGovUpdate(
    report: RoadReport,
    updates: {
      status: RoadStatus;
      govNote: string;
      estimatedFix: string;
      afterPhotoUrl: string;
    },
  ) {
    if (report.source === 'cloud' && session.canWriteCloud && session.role === 'pemerintah') {
      await updateRoadReportByGov(report.id, updates);
      setToast(`Status laporan diperbarui ke "${updates.status}" di Cloud.`);
      return;
    }

    setDemoOverrides((prev) => ({
      ...prev,
      [report.id]: {
        ...(prev[report.id] ?? {}),
        status: updates.status,
        govNote: updates.govNote.trim(),
        estimatedFix: updates.estimatedFix.trim(),
        afterPhotoUrl: updates.afterPhotoUrl.trim(),
        updatedAt: new Date().toISOString(),
      },
    }));
    setToast(`Status laporan diperbarui ke "${updates.status}".`);
  }

  const content = (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-slate-900">
      {/* Required Google Maps Platform Demo Key Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        session={session}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onOpenComposer={() => setComposerOpen(true)}
        urgentCount={metrics.darurat}
      />

      {activeTab === 'peta' ? (
        <div className="flex-1 flex flex-col lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(360px,460px)] lg:h-[calc(100vh-64px)] lg:overflow-hidden">
          {/* Mobile Map/List Toggle */}
          <div className="lg:hidden flex items-center gap-2 px-4 py-2.5 bg-white border-b border-slate-200">
            <button
              type="button"
              onClick={() => setMobilePane('peta')}
              className={`flex-1 min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                mobilePane === 'peta'
                  ? 'bg-[#0F4C81] text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              <span>Peta ({filteredReports.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('daftar')}
              className={`flex-1 min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                mobilePane === 'daftar'
                  ? 'bg-[#0F4C81] text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <List className="w-4 h-4" />
              <span>Daftar Laporan</span>
            </button>
          </div>

          <section className={`${mobilePane === 'peta' ? 'block' : 'hidden'} lg:block lg:h-full`}>
            <RoadMapPanel
              reports={filteredReports}
              selectedReport={selectedMapReport}
              onSelectMarker={(r) => setSelectedMapReportId(r.id)}
              onCloseInfoWindow={() => setSelectedMapReportId(null)}
              onOpenDetail={(r) => setDetailReportId(r.id)}
              metrics={metrics}
              mapsApiAvailable={mapsApiAvailable}
            />
          </section>

          <section
            className={`${mobilePane === 'daftar' ? 'block' : 'hidden'} lg:block lg:h-full lg:overflow-hidden`}
          >
            <ReportCardList
              reports={filteredReports}
              selectedReportId={selectedMapReportId}
              statusFilter={statusFilter}
              severityFilter={severityFilter}
              searchQuery={searchQuery}
              onStatusFilterChange={setStatusFilter}
              onSeverityFilterChange={setSeverityFilter}
              onSearchChange={setSearchQuery}
              onSelectCard={(r) => {
                setSelectedMapReportId(r.id);
                setMobilePane('peta');
              }}
              onOpenDetail={(r) => {
                setSelectedMapReportId(r.id);
                setDetailReportId(r.id);
              }}
              onUpvote={handleUpvote}
              upvotedIds={upvotedIds}
              upvotingId={upvotingId}
            />
          </section>
        </div>
      ) : (
        <div className="flex-1">
          <GovDashboard
            reports={allReports}
            session={session}
            metrics={metrics}
            onOpenDetail={(r) => setDetailReportId(r.id)}
            onSwitchToDemoGov={handleSelectDemoGov}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onSeedCloudSamples={seedSampleReportsToCloud}
          />
        </div>
      )}

      {/* Detail Slide-Over Drawer */}
      <ReportDetailDrawer
        report={detailReport}
        session={session}
        onClose={() => setDetailReportId(null)}
        onUpvote={handleUpvote}
        hasUpvoted={detailReport ? upvotedIds.has(detailReport.id) : false}
        isUpvoting={detailReport ? upvotingId === detailReport.id : false}
        onGovUpdate={handleGovUpdate}
        onSwitchToDemoGov={handleSelectDemoGov}
      />

      {/* Citizen Road Report Composer Modal */}
      <ReportComposerModal
        open={composerOpen}
        session={session}
        mapsApiAvailable={mapsApiAvailable}
        onClose={() => setComposerOpen(false)}
        onPublish={handlePublishReport}
      />

      {/* Dual-Role Auth / Demo Switcher Modal */}
      <AuthRoleModal
        open={authModalOpen}
        session={session}
        onClose={() => setAuthModalOpen(false)}
        onGoogleLogin={handleGoogleLogin}
        onSelectDemoWarga={handleSelectDemoWarga}
        onSelectDemoGov={handleSelectDemoGov}
        onSignOut={handleSignOut}
      />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-xl shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );

  if (!mapsApiAvailable) {
    return content;
  }

  return (
    <APIProvider
      apiKey={mapsApiKey}
      language="id"
      region="ID"
      libraries={['marker']}
    >
      {content}
    </APIProvider>
  );
}
