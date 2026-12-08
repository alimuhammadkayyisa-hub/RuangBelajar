import { useEffect, useState } from 'react';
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

const FASILKOM_DEPOK_CENTER = { lat: -6.36715, lng: 106.82452 };
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

export function FasilkomCampusMap({
  spotStatuses,
  selectedSpotId,
  onSelectSpot,
}: FasilkomCampusMapProps) {
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(
    selectedSpotId || 'gedung-baru-fasilkom'
  );

  useEffect(() => {
    if (selectedSpotId) {
      setActiveMarkerId(selectedSpotId);
    }
  }, [selectedSpotId]);

  const getSpotMeta = (spotId: string): CampusSpotLocation =>
    FASILKOM_CAMPUS_SPOTS.find((s) => s.id === spotId) || FASILKOM_CAMPUS_SPOTS[0];

  const activeSpotStatus =
    spotStatuses.find((s) => s.spotId === activeMarkerId) || spotStatuses[0];
  const activeMeta = getSpotMeta(activeSpotStatus?.spotId || 'gedung-baru-fasilkom');

  const getPinColors = (statusLabel: 'Lega' | 'Tenang' | 'Ramai') => {
    if (statusLabel === 'Ramai') {
      return { background: '#AB3730', glyphColor: '#FFFBF0', borderColor: '#691C18' };
    }
    if (statusLabel === 'Tenang') {
      return { background: '#3F49A5', glyphColor: '#FFFBF0', borderColor: '#1F2557' };
    }
    return { background: '#15803D', glyphColor: '#FFFBF0', borderColor: '#14532D' };
  };

  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden shadow-xs">
      <div className="p-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-label text-label-md text-navy block">
            Peta Lokasi Belajar UI Depok &amp; Sekitarnya
          </span>
          <h3 className="font-headline font-bold text-base text-navy">
            Lokasi Spot Belajar &amp; Kepadatan Real-Time
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs font-label">
          <span className="inline-flex items-center gap-1.5 text-semantic-on-success-container font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-semantic-success inline-block" aria-hidden="true" />
            Lega
          </span>
          <span className="inline-flex items-center gap-1.5 text-light-on-primary-container font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-navy inline-block" aria-hidden="true" />
            Tenang
          </span>
          <span className="inline-flex items-center gap-1.5 text-semantic-on-warning-container font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-strawberry inline-block" aria-hidden="true" />
            Ramai
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Map Canvas Column */}
        <div
          className={`lg:col-span-7 relative bg-pale-shell/40 overflow-hidden ${
            MAPS_API_KEY ? 'h-[320px]' : 'min-h-[300px]'
          }`}
        >
          {MAPS_API_KEY ? (
            <APIProvider apiKey={MAPS_API_KEY}>
              <Map
                defaultCenter={FASILKOM_DEPOK_CENTER}
                defaultZoom={15}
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
            <div className="w-full h-full relative select-none bg-gradient-to-br from-ivory via-pale-shell/25 to-pale-shell/55 p-4 flex flex-col justify-between gap-3">
              {/* Area Connector SVG */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none opacity-55"
                viewBox="0 0 600 320"
                fill="none"
                aria-hidden="true"
              >
                <path d="M90 85 L510 85" stroke="#B6C8DF" strokeWidth="2.5" strokeDasharray="6 4" />
                <path d="M90 165 L510 165" stroke="#B6C8DF" strokeWidth="2.5" strokeDasharray="6 4" />
                <path d="M180 55 L180 265" stroke="#3F49A5" strokeWidth="2.5" strokeDasharray="5 5" />
                <path d="M420 55 L420 265" stroke="#5D6994" strokeWidth="2" strokeDasharray="4 4" />
              </svg>

              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-md bg-ivory/95 border border-light-outline-variant font-mono text-[11px] font-semibold text-navy">
                  Area UI Depok &amp; Sekitarnya (5 Spot)
                </span>
                <span className="px-2.5 py-1 rounded-md bg-navy text-ivory font-label text-[11px] font-semibold">
                  Klik Spot untuk Filter
                </span>
              </div>

              {/* Interactive Location Pins */}
              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2.5 my-auto">
                {spotStatuses.map((spot) => {
                  const isSelected = activeMarkerId === spot.spotId;
                  const badgeColors =
                    spot.statusLabel === 'Ramai'
                      ? 'bg-light-warning-container text-light-on-warning-container border-light-warning/30'
                      : spot.statusLabel === 'Tenang'
                      ? 'bg-pale-shell/60 text-navy border-navy/25'
                      : 'bg-light-success-container text-light-on-success-container border-light-success/30';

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
                          ? 'bg-light-surface-container-lowest border-2 border-navy shadow-md scale-[1.01]'
                          : 'bg-light-surface-container-lowest/90 hover:bg-light-surface-container-lowest border-light-outline-variant'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-headline font-bold text-xs text-navy truncate">
                          {spot.nama}
                        </p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                          {spot.activeSessionCount} sesi · {spot.activeStudentCount} mhs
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
                <span>Fasilkom UI · Perpustakaan UI · Kylau · Pndar</span>
              </div>
            </div>
          )}
        </div>

        {/* Selected Spot Details Column */}
        <div className="lg:col-span-5 p-4 bg-ivory flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-light-outline-variant">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="font-label text-label-md font-semibold text-navy">
                Detail Spot Terpilih
              </span>
              {activeSpotStatus && (
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                    activeSpotStatus.statusLabel === 'Ramai'
                      ? 'bg-light-warning-container text-light-on-warning-container'
                      : activeSpotStatus.statusLabel === 'Tenang'
                      ? 'bg-pale-shell/60 text-navy'
                      : 'bg-light-success-container text-light-on-success-container'
                  }`}
                >
                  {activeSpotStatus.statusLabel} ({activeSpotStatus.activeSessionCount} Sesi)
                </span>
              )}
            </div>
            <h4 className="font-headline font-bold text-lg text-navy">
              {activeMeta.nama} · {activeMeta.gedung}
            </h4>
            <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
              Koordinat: {activeMeta.lat.toFixed(6)}, {activeMeta.lng.toFixed(6)}
            </p>
            <p className="text-xs text-light-on-surface-variant mt-1.5 leading-relaxed">
              {activeMeta.deskripsi}
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {activeMeta.fasilitas.map((fas) => (
                <span
                  key={fas}
                  className="px-2 py-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-[11px] font-medium text-light-on-surface"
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
              className="text-xs font-semibold text-navy hover:underline inline-flex items-center gap-1"
            >
              Buka di Google Maps ↗
            </a>
            <button
              type="button"
              onClick={() => onSelectSpot(activeMeta.nama, activeMeta.id)}
              className="px-3 py-1.5 rounded-md bg-navy text-ivory text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
            >
              Filter Sesi di Spot Ini
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
