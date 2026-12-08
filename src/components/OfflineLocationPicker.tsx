import { useState, useEffect, useRef } from 'react';
import { ExternalLink, MapPin, Navigation } from 'lucide-react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { FASILKOM_CAMPUS_SPOTS } from '../data/courses';
import {
  resolveSpotCoordinates,
  buildOfflineSessionMapsUrl,
} from '../utils/studyLogic';

const MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

export interface OfflineLocationValue {
  lokasi: string;
  lat: number;
  lng: number;
  mapsUrl: string;
}

interface OfflineLocationPickerProps {
  value: OfflineLocationValue;
  onChange: (next: OfflineLocationValue) => void;
}

interface PlacePredictionHandle {
  toPlace: () => {
    fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
    displayName?: string | null;
    formattedAddress?: string | null;
    googleMapsURI?: string | null;
    location?: {
      lat: (() => number) | number;
      lng: (() => number) | number;
    } | null;
  };
}

interface PlaceSuggestionItem {
  placeId: string;
  mainText: string;
  secondaryText: string;
  rawPrediction: PlacePredictionHandle;
}

function PlacesSearchBox({
  onSelectPlace,
}: {
  onSelectPlace: (place: {
    name: string;
    address: string;
    lat: number;
    lng: number;
    googleMapsURI?: string;
  }) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const sessionTokenRef = useRef<unknown>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const onSelectPlaceRef = useRef(onSelectPlace);
  onSelectPlaceRef.current = onSelectPlace;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 320);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!placesLib || debouncedQuery.length < 3) {
      setSuggestions([]);
      return;
    }

    const requestKey = debouncedQuery.toLowerCase();
    if (lastFetchedKeyRef.current === requestKey) {
      return;
    }

    let cancelled = false;
    setIsSearching(true);

    if (!sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
      sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
    }

    const runAutocomplete = async () => {
      try {
        if (!placesLib.AutocompleteSuggestion) {
          setIsSearching(false);
          return;
        }
        const response =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: debouncedQuery,
            sessionToken: sessionTokenRef.current || undefined,
            locationBias: {
              center: { lat: -6.36715, lng: 106.82452 },
              radius: 5000,
            },
          });

        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;

        const items: PlaceSuggestionItem[] = [];
        for (const s of response.suggestions || []) {
          const pred = s.placePrediction;
          if (!pred) continue;
          items.push({
            placeId: pred.placeId,
            mainText: pred.mainText?.text || pred.text?.text || 'Lokasi',
            secondaryText: pred.secondaryText?.text || '',
            rawPrediction: pred,
          });
        }
        setSuggestions(items.slice(0, 5));
      } catch (err: unknown) {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('Quota')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    };

    runAutocomplete();

    return () => {
      cancelled = true;
    };
  }, [placesLib, debouncedQuery]);

  const handlePickSuggestion = async (item: PlaceSuggestionItem) => {
    try {
      const place = item.rawPrediction.toPlace();
      await place.fetchFields({
        fields: [
          'displayName',
          'formattedAddress',
          'location',
          'googleMapsURI',
        ],
      });

      const loc = place.location;
      if (loc) {
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        onSelectPlaceRef.current({
          name: place.displayName || item.mainText,
          address: place.formattedAddress || item.secondaryText,
          lat,
          lng,
          googleMapsURI: place.googleMapsURI || undefined,
        });
      }
      setQuery('');
      setSuggestions([]);
      if (placesLib?.AutocompleteSessionToken) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('OVER_QUERY_LIMIT') ||
        msg.includes('Quota')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  };

  return (
    <div className="relative mb-3">
      <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
        Cari Gedung Kampus / Kafe / Titik Lokasi di Google Maps
      </label>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ketik nama tempat (mis. Perpustakaan UI, Fasilkom UI, Margonda)..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
        />
        {isSearching && (
          <span className="absolute right-3 top-2.5 font-mono text-[11px] text-light-on-surface-variant">
            Mencari...
          </span>
        )}
      </div>

      {suggestions.length > 0 && (
        <div className="absolute left-0 right-0 mt-1 bg-light-surface-lowest border border-light-outline-variant rounded-xl shadow-lg z-30 divide-y divide-light-surface-high overflow-hidden">
          {suggestions.map((item) => (
            <button
              key={item.placeId}
              type="button"
              onClick={() => handlePickSuggestion(item)}
              className="w-full text-left px-3.5 py-2.5 hover:bg-light-primary-container/40 transition-colors cursor-pointer flex items-start justify-between gap-2"
            >
              <div>
                <p className="font-headline font-bold text-xs text-light-on-surface">
                  {item.mainText}
                </p>
                {item.secondaryText && (
                  <p className="text-[11px] text-light-on-surface-variant">
                    {item.secondaryText}
                  </p>
                )}
              </div>
              <span className="font-mono text-[10px] text-light-primary font-semibold shrink-0">
                Pilih Titik
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function OfflineLocationPicker({
  value,
  onChange,
}: OfflineLocationPickerProps) {
  const [infoOpen, setInfoOpen] = useState(true);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const handleSelectPresetSpot = (spotName: string) => {
    const coords = resolveSpotCoordinates(spotName);
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
    onChange({
      lokasi: spotName,
      lat: coords.lat,
      lng: coords.lng,
      mapsUrl,
    });
    setInfoOpen(true);
  };

  const handleMapClick = (lat: number, lng: number) => {
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
    const nextLabel =
      value.lokasi.trim() && !value.lokasi.startsWith('Titik Peta (')
        ? value.lokasi
        : `Titik Peta (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
    onChange({
      lokasi: nextLabel,
      lat,
      lng,
      mapsUrl,
    });
    setInfoOpen(true);
  };

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Browser tidak mendukung geolokasi GPS.');
      return;
    }
    setGpsStatus('Mengambil titik GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
        onChange({
          lokasi:
            value.lokasi.trim() ||
            `Lokasi Saya (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
          lat,
          lng,
          mapsUrl,
        });
        setGpsStatus('Titik GPS berhasil terhubung!');
        setInfoOpen(true);
      },
      () => {
        setGpsStatus('Izin lokasi ditolak atau GPS tidak tersedia.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const computedMapsUrl = buildOfflineSessionMapsUrl({
    lokasi: value.lokasi,
    lokasiLat: value.lat,
    lokasiLng: value.lng,
    lokasiMapsUrl: value.mapsUrl,
  });

  return (
    <div className="space-y-4">
      {/* Preset Campus Spots */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <label className="block font-label font-semibold text-xs text-light-on-surface">
            Pilih Spot Kampus Fasilkom UI atau Klik Titik di Peta
          </label>
          <button
            type="button"
            onClick={handleUseMyGps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-pale-shell/60 text-navy font-label text-xs font-semibold hover:bg-navy hover:text-ivory transition-colors cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Gunakan Titik GPS Saya</span>
          </button>
        </div>

        {gpsStatus && (
          <p className="font-mono text-[11px] text-light-primary mb-2">
            {gpsStatus}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {FASILKOM_CAMPUS_SPOTS.map((spot) => {
            const isSelected =
              value.lokasi.toLowerCase().includes(spot.nama.toLowerCase()) ||
              (Math.abs(value.lat - spot.lat) < 0.0001 &&
                Math.abs(value.lng - spot.lng) < 0.0001);
            return (
              <button
                key={spot.id}
                type="button"
                onClick={() => handleSelectPresetSpot(spot.nama)}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all cursor-pointer text-left ${
                  isSelected
                    ? 'bg-navy text-ivory border-navy shadow-2xs'
                    : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:border-navy'
                }`}
              >
                <span className="block truncate">{spot.nama}</span>
                <span
                  className={`font-mono text-[10px] block mt-0.5 tabular-nums ${
                    isSelected
                      ? 'text-pale-shell'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  {spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Google Map Pin Picker + Places Search */}
      <div className="rounded-2xl border border-light-outline-variant bg-light-surface p-3.5 space-y-3">
        {MAPS_API_KEY ? (
          <APIProvider apiKey={MAPS_API_KEY}>
            <PlacesSearchBox
              onSelectPlace={(place) => {
                const mapsUrl =
                  place.googleMapsURI ||
                  `https://www.google.com/maps/search/?api=1&query=${place.lat.toFixed(6)},${place.lng.toFixed(6)}`;
                onChange({
                  lokasi: place.name,
                  lat: place.lat,
                  lng: place.lng,
                  mapsUrl,
                });
                setInfoOpen(true);
              }}
            />

            <div className="h-[260px] w-full rounded-xl overflow-hidden border border-light-outline-variant relative bg-pale-shell/40">
              <GoogleMap
                center={{ lat: value.lat, lng: value.lng }}
                defaultZoom={17}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                disableDefaultUI={false}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
                onClick={(ev) => {
                  const ll = ev.detail?.latLng;
                  if (ll) {
                    handleMapClick(ll.lat, ll.lng);
                  }
                }}
              >
                {FASILKOM_CAMPUS_SPOTS.map((spot) => (
                  <AdvancedMarker
                    key={spot.id}
                    position={{ lat: spot.lat, lng: spot.lng }}
                    onClick={() => handleSelectPresetSpot(spot.nama)}
                  >
                    <Pin
                      background="#3F49A5"
                      glyphColor="#FFFBF0"
                      borderColor="#1F2557"
                    />
                  </AdvancedMarker>
                ))}

                {/* Connected Session Point Marker */}
                <AdvancedMarker
                  position={{ lat: value.lat, lng: value.lng }}
                  onClick={() => setInfoOpen(true)}
                >
                  <Pin
                    background="#AB3730"
                    glyphColor="#FFFBF0"
                    borderColor="#691C18"
                    scale={1.2}
                  />
                </AdvancedMarker>

                {infoOpen && (
                  <InfoWindow
                    position={{ lat: value.lat, lng: value.lng }}
                    onCloseClick={() => setInfoOpen(false)}
                  >
                    <div className="p-1 max-w-[220px] text-slate-900">
                      <p className="font-bold text-xs">
                        {value.lokasi || 'Titik Lokasi Sesi'}
                      </p>
                      <p className="font-mono text-[10px] text-slate-600 mt-0.5">
                        {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
                      </p>
                      <a
                        href={computedMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block mt-1.5 text-[11px] font-semibold text-[#3F49A5] underline"
                      >
                        Buka di Google Maps ↗
                      </a>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </div>
          </APIProvider>
        ) : (
          <div className="p-4 rounded-xl bg-light-primary-container/40 border border-light-primary/20 text-xs text-light-on-surface">
            Pilih spot kampus di atas atau masukkan tautan titik Google Maps di bawah.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="font-mono text-[11px] text-light-on-surface-variant">
            Koordinat Terhubung:{' '}
            <span className="font-bold text-light-primary tabular-nums">
              {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
            </span>{' '}
            <span className="text-[10px]">(Klik peta untuk geser pin)</span>
          </div>

          <a
            href={computedMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 transition-opacity"
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Buka Titik di Google Maps</span>
            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Location Name & Optional Custom Google Maps Link */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
            Nama Lokasi &amp; Detail Meja / Ruangan
          </label>
          <input
            type="text"
            value={value.lokasi}
            onChange={(e) =>
              onChange({
                ...value,
                lokasi: e.target.value,
              })
            }
            placeholder="Contoh: Gedung Baru Fasilkom UI Lt. 2 Meja Kaca"
            className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
          />
        </div>

        <div>
          <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
            Tautan Titik Google Maps (Otomatis / Tempel Link)
          </label>
          <input
            type="url"
            value={value.mapsUrl}
            onChange={(e) =>
              onChange({
                ...value,
                mapsUrl: e.target.value,
              })
            }
            placeholder="https://www.google.com/maps/search/?api=1&query=..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface border border-light-outline-variant font-mono text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive Map Preview Card for Offline Sessions (used in Session Room /sesi/:id and Map Modal)
 */
export function OfflineSessionMiniMap({
  lokasi,
  lokasiLat,
  lokasiLng,
  lokasiMapsUrl,
}: {
  lokasi: string;
  lokasiLat?: number;
  lokasiLng?: number;
  lokasiMapsUrl?: string;
}) {
  const fallbackCoords = resolveSpotCoordinates(lokasi);
  const lat =
    typeof lokasiLat === 'number' && !Number.isNaN(lokasiLat)
      ? lokasiLat
      : fallbackCoords.lat;
  const lng =
    typeof lokasiLng === 'number' && !Number.isNaN(lokasiLng)
      ? lokasiLng
      : fallbackCoords.lng;

  const mapsUrl = buildOfflineSessionMapsUrl({
    lokasi,
    lokasiLat: lat,
    lokasiLng: lng,
    lokasiMapsUrl,
  });

  return (
    <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xs">
      <div className="px-4 py-2.5 bg-ivory border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-strawberry shrink-0" aria-hidden="true" />
          <span className="font-headline font-bold text-xs text-navy truncate">
            Titik Lokasi Offline: {lokasi}
          </span>
          <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
            ({lat.toFixed(5)}, {lng.toFixed(5)})
          </span>
        </div>

        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-navy text-ivory font-label text-xs font-semibold hover:opacity-95 transition-opacity"
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Buka di Google Maps</span>
          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
        </a>
      </div>

      {MAPS_API_KEY && (
        <div className="h-[210px] w-full relative bg-pale-shell/40">
          <APIProvider apiKey={MAPS_API_KEY}>
            <GoogleMap
              center={{ lat, lng }}
              defaultZoom={17}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              disableDefaultUI={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
            >
              <AdvancedMarker position={{ lat, lng }}>
                <Pin
                  background="#AB3730"
                  glyphColor="#FFFBF0"
                  borderColor="#691C18"
                />
              </AdvancedMarker>
            </GoogleMap>
          </APIProvider>
        </div>
      )}
    </div>
  );
}
