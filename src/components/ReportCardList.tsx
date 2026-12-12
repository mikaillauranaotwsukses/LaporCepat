import { Search, ThumbsUp, AlertTriangle, CheckCircle2, MapPin, SlidersHorizontal } from 'lucide-react';
import type { RoadReport, RoadSeverity, RoadStatus } from '../types/roadReport';
import { formatIndonesianTimestamp } from '../utils/reportHelpers';

interface ReportCardListProps {
  reports: RoadReport[];
  selectedReportId: string | null;
  statusFilter: 'Semua' | RoadStatus;
  severityFilter: 'Semua' | RoadSeverity;
  searchQuery: string;
  onStatusFilterChange: (value: 'Semua' | RoadStatus) => void;
  onSeverityFilterChange: (value: 'Semua' | RoadSeverity) => void;
  onSearchChange: (value: string) => void;
  onSelectCard: (report: RoadReport) => void;
  onOpenDetail: (report: RoadReport) => void;
  onUpvote: (report: RoadReport) => void;
  upvotedIds: Set<string>;
  upvotingId: string | null;
}

const STATUS_TABS: Array<'Semua' | RoadStatus> = [
  'Semua',
  'Dilaporkan',
  'Diverifikasi',
  'Sedang Diperbaiki',
  'Selesai',
];

const SEVERITY_OPTIONS: Array<'Semua' | RoadSeverity> = ['Semua', 'Darurat', 'Sedang', 'Ringan'];

export function ReportCardList({
  reports,
  selectedReportId,
  statusFilter,
  severityFilter,
  searchQuery,
  onStatusFilterChange,
  onSeverityFilterChange,
  onSearchChange,
  onSelectCard,
  onOpenDetail,
  onUpvote,
  upvotedIds,
  upvotingId,
}: ReportCardListProps) {
  return (
    <aside className="flex flex-col h-full bg-[#F7F8FA] border-t lg:border-t-0 lg:border-l border-slate-200">
      {/* Sticky Filter Bar */}
      <div className="p-4 bg-white border-b border-slate-200 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-bold text-slate-900 tracking-tight">
              Laporan Jalan Rusak
            </h1>
            <p className="text-xs text-slate-500">
              Klik titik di peta atau pilih laporan untuk melihat tindak lanjut
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums shrink-0">
            {reports.length} titik
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari nama jalan atau jenis kerusakan..."
              aria-label="Cari laporan jalan rusak"
              className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#0F4C81] transition-colors"
            />
          </div>
          <div className="relative shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={severityFilter}
              onChange={(e) => onSeverityFilterChange(e.target.value as 'Semua' | RoadSeverity)}
              aria-label="Filter tingkat kerusakan"
              className="min-h-[42px] pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#0F4C81] cursor-pointer"
            >
              {SEVERITY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === 'Semua' ? 'Semua Tingkat' : opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => onStatusFilterChange(tab)}
                className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Report List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {reports.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <MapPin className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800">Belum ada laporan yang cocok</p>
            <p className="text-xs text-slate-500 mt-1">
              Ubah filter pencarian atau tambahkan laporan jalan rusak baru.
            </p>
          </div>
        ) : (
          reports.map((report) => {
            const isSelected = report.id === selectedReportId;
            const hasUpvoted = upvotedIds.has(report.id);
            const isUpvoting = upvotingId === report.id;
            const isDone = report.status === 'Selesai';

            return (
              <article
                key={report.id}
                onClick={() => onSelectCard(report)}
                className={`group bg-white rounded-xl border transition-all cursor-pointer overflow-hidden ${
                  isSelected
                    ? 'border-[#0F4C81] ring-1 ring-[#0F4C81]/20 shadow-sm'
                    : 'border-slate-200/90 hover:border-slate-300'
                }`}
              >
                <div className="p-3.5 flex gap-3.5">
                  {/* Thumbnail */}
                  <div className="relative w-24 h-24 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                    <img
                      src={isDone && report.afterPhotoUrl ? report.afterPhotoUrl : report.photoUrl}
                      alt={report.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    {isDone && report.afterPhotoUrl && (
                      <span className="absolute bottom-1 left-1 right-1 text-center text-[10px] font-semibold bg-emerald-700/90 text-white py-0.5 rounded">
                        Sudah Diperbaiki
                      </span>
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-1">
                        <span
                          className={
                            isDone
                              ? 'text-emerald-700'
                              : report.severity === 'Darurat'
                                ? 'text-red-700'
                                : report.severity === 'Sedang'
                                  ? 'text-amber-700'
                                  : 'text-[#0F4C81]'
                          }
                        >
                          {report.severity}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span
                          className={
                            isDone
                              ? 'text-emerald-700 inline-flex items-center gap-1'
                              : report.status === 'Sedang Diperbaiki'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          {isDone && <CheckCircle2 className="w-3 h-3" />}
                          {report.status}
                        </span>
                        {report.isSafetyHazard && !isDone && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-red-700 inline-flex items-center gap-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              Bahaya
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#0F4C81] transition-colors">
                        {report.title}
                      </h2>

                      <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                        {report.locationName}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-slate-100">
                      <span className="text-[11px] font-mono text-slate-400 truncate">
                        {formatIndonesianTimestamp(report.createdAt).replace(' WIB', '')}
                      </span>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isDone && (
                          <button
                            type="button"
                            disabled={hasUpvoted || isUpvoting}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpvote(report);
                            }}
                            aria-label={`Dukung laporan ${report.title}`}
                            className={`min-h-[32px] px-2.5 rounded-md text-xs font-mono font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer disabled:cursor-default ${
                              hasUpvoted
                                ? 'bg-[#0F4C81]/10 border-[#0F4C81]/25 text-[#0F4C81]'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-[#0F4C81] hover:text-[#0F4C81]'
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span>{report.upvoteCount}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDetail(report);
                          }}
                          className="min-h-[32px] px-2.5 rounded-md text-xs font-semibold text-[#0F4C81] hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          Detail
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}
