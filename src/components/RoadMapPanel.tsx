import { useEffect } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, ArrowUpRight, ThumbsUp, MapPinOff } from 'lucide-react';
import type { RoadReport } from '../types/roadReport';
import { DEFAULT_MAP_CENTER } from '../data/seedRoadReports';
import { getPinPalette } from '../utils/roadHelpers';

interface RoadMapPanelProps {
  reports: RoadReport[];
  selectedReport: RoadReport | null;
  onSelectMarker: (report: RoadReport) => void;
  onCloseInfoWindow: () => void;
  onOpenDetail: (report: RoadReport) => void;
  metrics: {
    total: number;
    darurat: number;
    dalamPerbaikan: number;
    selesai: number;
  };
  mapsApiAvailable: boolean;
}

function MapViewportController({ target }: { target: RoadReport | null }) {
  const map = useMap('main-road-map');

  useEffect(() => {
    if (!map || !target) return;
    map.panTo({ lat: target.lat, lng: target.lng });
    const currentZoom = map.getZoom() ?? 13;
    if (currentZoom < 14) {
      map.setZoom(14);
    }
  }, [map, target]);

  return null;
}

export function RoadMapPanel({
  reports,
  selectedReport,
  onSelectMarker,
  onCloseInfoWindow,
  onOpenDetail,
  metrics,
  mapsApiAvailable,
}: RoadMapPanelProps) {
  return (
    <div className="relative w-full h-[calc(100vh-166px)] min-h-[420px] lg:h-full bg-slate-100 overflow-hidden">
      {mapsApiAvailable ? (
        <GoogleMap
          id="main-road-map"
          mapId="DEMO_MAP_ID"
          defaultCenter={DEFAULT_MAP_CENTER}
          defaultZoom={13}
          gestureHandling="greedy"
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={true}
          clickableIcons={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          className="w-full h-full"
        >
          <MapViewportController target={selectedReport} />

          {reports.map((report) => {
            const palette = getPinPalette(report);
            const isSelected = selectedReport?.id === report.id;
            return (
              <AdvancedMarker
                key={report.id}
                position={{ lat: report.lat, lng: report.lng }}
                title={`${report.title} (${report.severity} · ${report.status})`}
                zIndex={isSelected ? 30 : report.severity === 'Darurat' ? 20 : 10}
                onClick={() => onSelectMarker(report)}
              >
                <Pin
                  background={palette.background}
                  borderColor={palette.borderColor}
                  glyphColor={palette.glyphColor}
                  scale={isSelected ? 1.25 : 1}
                />
              </AdvancedMarker>
            );
          })}

          {selectedReport && (
            <InfoWindow
              position={{ lat: selectedReport.lat, lng: selectedReport.lng }}
              pixelOffset={[0, -40]}
              onCloseClick={onCloseInfoWindow}
              maxWidth={290}
            >
              <div className="w-[255px] font-sans text-slate-900">
                {selectedReport.photoUrl && (
                  <img
                    src={
                      selectedReport.status === 'Selesai' && selectedReport.afterPhotoUrl
                        ? selectedReport.afterPhotoUrl
                        : selectedReport.photoUrl
                    }
                    alt={selectedReport.title}
                    className="w-full h-28 object-cover rounded-md mb-2.5 bg-slate-100"
                  />
                )}
                <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-1">
                  <span
                    className={
                      selectedReport.status === 'Selesai'
                        ? 'text-emerald-700'
                        : selectedReport.severity === 'Darurat'
                          ? 'text-red-700'
                          : selectedReport.severity === 'Sedang'
                            ? 'text-amber-700'
                            : 'text-[#0F4C81]'
                    }
                  >
                    {selectedReport.severity}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-600">{selectedReport.status}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2 mb-1">
                  {selectedReport.title}
                </h3>
                <p className="text-xs text-slate-600 line-clamp-1 mb-2.5">
                  {selectedReport.locationName}
                </p>
                {selectedReport.isSafetyHazard && selectedReport.status !== 'Selesai' && (
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-700 bg-red-50 px-2 py-1 rounded mb-2.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Risiko keselamatan pengendara</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-600">
                    <ThumbsUp className="w-3.5 h-3.5" />
                    {selectedReport.upvoteCount} warga
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(selectedReport)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C81] hover:text-[#0B3A63] rounded px-1 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C81] cursor-pointer"
                  >
                    <span>Lihat Detail</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-600">
          <MapPinOff className="w-8 h-8 text-slate-400 mb-2" />
          <p className="text-sm font-semibold text-slate-800">Peta Google Maps belum tersedia</p>
          <p className="text-xs text-slate-500 mt-1 max-w-xs">
            Daftar laporan jalan rusak tetap dapat dijelajahi di panel samping.
          </p>
        </div>
      )}

      {/* Compact Floating Summary Strip (Top-Left) */}
      <div className="pointer-events-none absolute top-3 left-3 right-14 sm:right-auto z-10">
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-4 gap-y-1 bg-white/95 backdrop-blur-xs border border-slate-200/90 rounded-lg px-3.5 py-2 shadow-sm text-xs">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
              {metrics.total}
            </span>
            <span className="text-slate-500">Titik</span>
          </div>
          <span className="h-3.5 w-px bg-slate-200" />
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono font-bold text-red-700 text-sm tabular-nums">
              {metrics.darurat}
            </span>
            <span className="text-slate-500">Darurat</span>
          </div>
          <span className="h-3.5 w-px bg-slate-200" />
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono font-bold text-amber-700 text-sm tabular-nums">
              {metrics.dalamPerbaikan}
            </span>
            <span className="text-slate-500">Diperbaiki</span>
          </div>
          <span className="h-3.5 w-px bg-slate-200 hidden sm:block" />
          <div className="hidden sm:flex items-baseline gap-1.5">
            <span className="font-mono font-bold text-emerald-700 text-sm tabular-nums">
              {metrics.selesai}
            </span>
            <span className="text-slate-500">Selesai</span>
          </div>
        </div>
      </div>

      {/* Explicit Pin Color Legend (Bottom-Center, clear of Google logo & attribution) */}
      <div className="pointer-events-none absolute bottom-7 left-1/2 -translate-x-1/2 z-10">
        <div className="pointer-events-auto inline-flex items-center gap-3 bg-white/95 backdrop-blur-xs border border-slate-200/90 rounded-lg px-3 py-1.5 shadow-sm text-[11px] font-medium text-slate-700 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
            Darurat
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
            Sedang
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0F4C81]" />
            Ringan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" />
            Selesai
          </span>
        </div>
      </div>
    </div>
  );
}
