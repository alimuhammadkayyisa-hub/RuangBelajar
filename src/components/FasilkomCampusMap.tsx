import { useState } from 'react';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  InfoWindow,
} from '@vis.gl/react-google-maps';
import { FASILKOM_CAMPUS_SPOTS, type CampusSpotLocation } from '../data/courses';
import type { SpotDensityInfo } from '../utils/studyLogic';

interface FasilkomCampusMapProps {
  spotStatuses: SpotDensityInfo[];
  selectedSpotId: string | null;
  onSelectSpot: (spotName: string, spotId: string) => void;
}

const FASILKOM_DEPOK_CENTER = { lat: -6.36475, lng: 106.82878 };
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

export function FasilkomCampusMap({
  spotStatuses,
  selectedSpotId,
  onSelectSpot,
}: FasilkomCampusMapProps) {
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(selectedSpotId || 'gedbar');

  const getSpotMeta = (spotId: string): CampusSpotLocation =>
    FASILKOM_CAMPUS_SPOTS.find((s) => s.id === spotId) || FASILKOM_CAMPUS_SPOTS[0];

  const activeSpotStatus =
    spotStatuses.find((s) => s.spotId === activeMarkerId) || spotStatuses[0];
  const activeMeta = getSpotMeta(activeSpotStatus?.spotId || 'gedbar');

  const getPinColors = (statusLabel: 'Lega' | 'Tenang' | 'Ramai') => {
    if (statusLabel === 'Ramai') {
      return { background: '#C8001A', glyphColor: '#FFFFFF', borderColor: '#5C000A' };
    }
    if (statusLabel === 'Tenang') {
      return { background: '#001F7A', glyphColor: '#FFFFFF', borderColor: '#001454' };
    }
    return { background: '#15803D', glyphColor: '#FFFFFF', borderColor: '#14532D' };
  };

  return (
    <div className="bg-light-surface-lowest border border-light-outline-variant rounded-xl overflow-hidden shadow-xs">
      <div className="p-4 border-b border-light-surface-high flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-light-primary block">
            PETA KAMPUS FASILKOM UI DEPOK
          </span>
          <h3 className="font-headline font-bold text-base text-light-on-surface">
            Lokasi Spot Belajar & Kepadatan Real-Time
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs font-label">
          <span className="inline-flex items-center gap-1.5 text-semantic-on-success-container font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-semantic-success inline-block"></span>
            Lega
          </span>
          <span className="inline-flex items-center gap-1.5 text-light-on-primary-container font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-light-primary inline-block"></span>
            Tenang
          </span>
          <span className="inline-flex items-center gap-1.5 text-semantic-on-warning-container font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-light-secondary inline-block"></span>
            Ramai
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Map Canvas Column */}
        <div className="lg:col-span-7 h-[280px] relative bg-[#E8EEF7] overflow-hidden">
          {MAPS_API_KEY ? (
            <APIProvider apiKey={MAPS_API_KEY}>
              <Map
                defaultCenter={FASILKOM_DEPOK_CENTER}
                defaultZoom={18}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                disableDefaultUI={false}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                {spotStatuses.map((spot) => {
                  const colors = getPinColors(spot.statusLabel);
                  return (
                    <AdvancedMarker
                      key={spot.spotId}
                      position={{ lat: spot.lat, lng: spot.lng }}
                      onClick={() => {
                        setActiveMarkerId(spot.spotId);
                        onSelectSpot(spot.nama, spot.spotId);
                      }}
                    >
                      <Pin
                        background={colors.background}
                        glyphColor={colors.glyphColor}
                        borderColor={colors.borderColor}
                      />
                    </AdvancedMarker>
                  );
                })}

                {activeSpotStatus && (
                  <InfoWindow
                    position={{ lat: activeSpotStatus.lat, lng: activeSpotStatus.lng }}
                    onCloseClick={() => setActiveMarkerId(null)}
                  >
                    <div className="p-1 max-w-[210px] text-slate-900">
                      <p className="font-bold text-xs">{activeSpotStatus.nama}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {activeSpotStatus.activeSessionCount} sesi aktif ({activeSpotStatus.statusLabel})
                      </p>
                    </div>
                  </InfoWindow>
                )}
              </Map>
            </APIProvider>
          ) : (
            /* Interactive Campus Schematic Map when browser key is not configured */
            <div className="w-full h-full relative select-none bg-gradient-to-br from-[#E5ECF6] via-[#EEF3FA] to-[#DCE5F2] p-4 flex flex-col justify-between">
              {/* Campus Roads & Paths SVG */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
                viewBox="0 0 600 280"
                fill="none"
              >
                <rect x="30" y="25" width="210" height="95" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
                <rect x="320" y="20" width="240" height="100" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
                <rect x="45" y="155" width="200" height="95" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
                <rect x="330" y="155" width="215" height="95" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
                <path d="M240 72 L320 72" stroke="#001F7A" strokeWidth="4" strokeDasharray="6 4" />
                <path d="M145 120 L145 155" stroke="#64748B" strokeWidth="3" strokeDasharray="4 4" />
                <path d="M435 120 L435 155" stroke="#64748B" strokeWidth="3" strokeDasharray="4 4" />
              </svg>

              <div className="relative z-10 flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-md bg-white/90 backdrop-blur-xs border border-light-outline-variant font-mono text-[11px] font-semibold text-light-on-surface">
                  Kampus UI Depok • Kompleks Fasilkom (-6.3647, 106.8288)
                </span>
                <span className="px-2.5 py-1 rounded-md bg-light-primary text-white font-mono text-[11px] font-semibold">
                  Klik Pin Gedung untuk Filter
                </span>
              </div>

              {/* Interactive Building Pins */}
              <div className="relative z-10 grid grid-cols-2 gap-3 my-auto">
                {spotStatuses.map((spot) => {
                  const isSelected = activeMarkerId === spot.spotId;
                  const badgeColors =
                    spot.statusLabel === 'Ramai'
                      ? 'bg-semantic-warning-container text-semantic-on-warning-container border-amber-300'
                      : spot.statusLabel === 'Tenang'
                      ? 'bg-light-primary-container text-light-on-primary-container border-blue-300'
                      : 'bg-semantic-success-container text-semantic-on-success-container border-emerald-300';

                  return (
                    <button
                      key={spot.spotId}
                      type="button"
                      onClick={() => {
                        setActiveMarkerId(spot.spotId);
                        onSelectSpot(spot.nama, spot.spotId);
                      }}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-white border-2 border-light-primary shadow-md scale-[1.01]'
                          : 'bg-white/90 hover:bg-white border-light-outline-variant'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-headline font-bold text-xs text-light-on-surface truncate">
                          {spot.nama}
                        </p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant">
                          {spot.activeSessionCount} sesi • {spot.activeStudentCount} mhs
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border shrink-0 ${badgeColors}`}
                      >
                        {spot.statusLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative z-10 flex items-center justify-between text-[11px] text-light-on-surface-variant font-mono">
                <span>Jembatan Penghubung Gedbar ↔ Gedbarbar</span>
                <span>Google Maps Platform Ready</span>
              </div>
            </div>
          )}
        </div>

        {/* Selected Spot Details Column */}
        <div className="lg:col-span-5 p-4 bg-light-surface flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-light-surface-high">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="font-mono text-[11px] font-semibold text-light-primary uppercase">
                DETAIL SPOT TERPILIH
              </span>
              {activeSpotStatus && (
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                    activeSpotStatus.statusLabel === 'Ramai'
                      ? 'bg-semantic-warning-container text-semantic-on-warning-container'
                      : activeSpotStatus.statusLabel === 'Tenang'
                      ? 'bg-light-primary-container text-light-on-primary-container'
                      : 'bg-semantic-success-container text-semantic-on-success-container'
                  }`}
                >
                  Status: {activeSpotStatus.statusLabel} ({activeSpotStatus.activeSessionCount} Sesi)
                </span>
              )}
            </div>
            <h4 className="font-headline font-bold text-lg text-light-on-surface">
              {activeMeta.nama} · {activeMeta.gedung}
            </h4>
            <p className="text-xs text-light-on-surface-variant mt-1 leading-relaxed">
              {activeMeta.deskripsi}
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {activeMeta.fasilitas.map((fas) => (
                <span
                  key={fas}
                  className="px-2 py-1 rounded-md bg-white border border-light-outline-variant text-[11px] font-medium text-light-on-surface"
                >
                  {fas}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-light-outline-variant flex items-center justify-between gap-2">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${activeMeta.lat},${activeMeta.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-light-primary hover:underline inline-flex items-center gap-1"
            >
              Buka Koordinat di Google Maps ↗
            </a>
            <button
              type="button"
              onClick={() => onSelectSpot(activeMeta.nama, activeMeta.id)}
              className="px-3 py-1.5 rounded-lg bg-light-primary text-white text-xs font-semibold hover:bg-light-on-primary-container transition-colors cursor-pointer"
            >
              Filter Sesi di Spot Ini
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
