import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Fuel,
  Layers,
  MapPin,
  Maximize2,
  Navigation,
  Route,
  UtensilsCrossed,
  Warehouse,
  X,
} from 'lucide-react';
import { RIAU_ROUTE_LIST, queryOsrmNearestRoad } from '../game/osrm';
import type { GpsMapData, LocationKind, MissionMode } from '../game/types';

interface GpsMapModalProps {
  data: GpsMapData;
  onSelectPoi: (index: number) => void;
  onSwitchMission: (mode: MissionMode) => void;
  onSwitchRoute: (routeId: string) => void;
  onClose: () => void;
}

const KIND_STYLE: Record<
  LocationKind,
  { label: string; fill: string; textClass: string; badgeClass: string; icon: typeof MapPin }
> = {
  pool: {
    label: 'Pool Depo',
    fill: '#0ea5e9',
    textClass: 'text-sky-300',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
    icon: Warehouse,
  },
  stop: {
    label: 'Halte / Terminal',
    fill: '#f59e0b',
    textClass: 'text-amber-300',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
    icon: MapPin,
  },
  rm: {
    label: 'Rumah Makan',
    fill: '#f97316',
    textClass: 'text-orange-300',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-400/30',
    icon: UtensilsCrossed,
  },
  spbu: {
    label: 'SPBU & Bengkel',
    fill: '#16a34a',
    textClass: 'text-emerald-300',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
    icon: Fuel,
  },
};

interface PickedSpot {
  lat: number;
  lon: number;
  name: string;
  loading: boolean;
  nearestPoiIdx: number;
  nearestPoiName: string;
}

function findNearestPoiIndex(data: GpsMapData, lat: number, lon: number): number {
  let bestIdx = 0;
  let bestD = Infinity;
  for (const poi of data.pois) {
    const dx = poi.lon - lon;
    const dy = poi.lat - lat;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      bestIdx = poi.index;
    }
  }
  return bestIdx;
}

export function GpsMapModal({ data, onSelectPoi, onSwitchMission, onSwitchRoute, onClose }: GpsMapModalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const poiLayerRef = useRef<L.LayerGroup | null>(null);
  const busMarkerRef = useRef<L.Marker | null>(null);
  const guideLineRef = useRef<L.Polyline | null>(null);
  const pickMarkerRef = useRef<L.CircleMarker | null>(null);
  const lastFitKeyRef = useRef<string>('');
  const latestDataRef = useRef<GpsMapData>(data);
  latestDataRef.current = data;

  const [mapStyle, setMapStyle] = useState<'osm' | 'dark'>('osm');
  const [picked, setPicked] = useState<PickedSpot | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [data.playerLat || 0.5175, data.playerLon || 101.447],
      zoom: 13,
      minZoom: 9,
      maxZoom: 19,
      zoomControl: true,
    });

    const tile = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap Riau · OSRM',
    }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    poiLayerRef.current = L.layerGroup().addTo(map);
    tileRef.current = tile;
    mapRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const snapData = latestDataRef.current;
      const nearestIdx = findNearestPoiIndex(snapData, lat, lng);
      const nearestName = snapData.pois[nearestIdx]?.name ?? 'Halte terdekat';

      if (pickMarkerRef.current) pickMarkerRef.current.remove();
      pickMarkerRef.current = L.circleMarker([lat, lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: '#e11d48',
        fillOpacity: 0.95,
      }).addTo(map);

      setPicked({
        lat,
        lon: lng,
        name: 'Mencari nama jalan / gang di OSRM...',
        loading: true,
        nearestPoiIdx: nearestIdx,
        nearestPoiName: nearestName,
      });

      queryOsrmNearestRoad(lat, lng).then((info) => {
        if (!mapRef.current) return;
        const freshData = latestDataRef.current;
        const nIdx = findNearestPoiIndex(freshData, info.lat, info.lon);
        const nName = freshData.pois[nIdx]?.name ?? 'Halte terdekat';
        pickMarkerRef.current?.setLatLng([info.lat, info.lon]);
        setPicked({
          lat: info.lat,
          lon: info.lon,
          name: info.name,
          loading: false,
          nearestPoiIdx: nIdx,
          nearestPoiName: nName,
        });
      });
    });

    const invalidateId = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(invalidateId);
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      routeLayerRef.current = null;
      poiLayerRef.current = null;
      busMarkerRef.current = null;
      guideLineRef.current = null;
      pickMarkerRef.current = null;
      lastFitKeyRef.current = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between OpenStreetMap (streets & gangs) and Dark navigation tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) tileRef.current.remove();
    const url =
      mapStyle === 'osm'
        ? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
        : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
    tileRef.current = L.tileLayer(url, {
      maxZoom: 19,
      attribution: mapStyle === 'osm' ? '&copy; OpenStreetMap Riau · OSRM' : '&copy; OSM &copy; CARTO · OSRM',
    }).addTo(map);
  }, [mapStyle]);

  // Draw real OSRM route geometry and auto-fit only when route changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const latLngs: L.LatLngExpression[] = data.geoCoords.map(([lon, lat]) => [lat, lon]);
    if (latLngs.length < 2) return;

    const closed = [...latLngs, latLngs[0]];
    L.polyline(closed, {
      color: '#0b1118',
      weight: 9,
      opacity: 0.78,
      lineJoin: 'round',
      lineCap: 'round',
    }).addTo(layer);

    L.polyline(closed, {
      color: data.missionMode === 'akap' ? '#f59e0b' : '#0284c7',
      weight: 5,
      opacity: 0.95,
      lineJoin: 'round',
      lineCap: 'round',
    }).addTo(layer);

    const fitKey = `${data.routeId}-${data.routeSource}-${data.geoCoords.length}`;
    if (lastFitKeyRef.current !== fitKey) {
      lastFitKeyRef.current = fitKey;
      const bounds = L.latLngBounds(latLngs);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
      }
      setPicked(null);
      if (pickMarkerRef.current) {
        pickMarkerRef.current.remove();
        pickMarkerRef.current = null;
      }
    }
  }, [data.geoCoords, data.routeId, data.routeSource]);

  // Draw clickable POI pins
  useEffect(() => {
    const layer = poiLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const poi of data.pois) {
      const isActive = poi.index === data.activePoiIndex;
      const style = KIND_STYLE[poi.kind];
      const sz = isActive ? 24 : 18;
      const icon = L.divIcon({
        className: 'riau-poi-icon',
        html: `<div style="
          width:${sz}px;height:${sz}px;border-radius:9999px;
          background:${style.fill};
          border:${isActive ? '3px solid #ffffff' : '2px solid #0b1118'};
          box-shadow:0 2px 8px rgba(0,0,0,0.55)${isActive ? ', 0 0 0 4px rgba(251,191,36,0.6)' : ''};
          display:flex;align-items:center;justify-content:center;
          color:#ffffff;font-size:${isActive ? 10 : 8}px;font-weight:800;
        ">${poi.kind === 'pool' ? 'P' : poi.kind === 'rm' ? 'RM' : poi.kind === 'spbu' ? 'S' : poi.index}</div>`,
        iconSize: [sz, sz],
        iconAnchor: [sz / 2, sz / 2],
      });

      const marker = L.marker([poi.lat, poi.lon], { icon }).addTo(layer);
      marker.bindTooltip(`${poi.name} · ${poi.streetName}`, { direction: 'top', offset: [0, -10] });
      marker.on('click', () => {
        onSelectPoi(poi.index);
      });
    }
  }, [data.pois, data.activePoiIndex, onSelectPoi]);

  // Update live rotating player bus marker & dashed GPS line
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const rotDeg = 180 - (data.heading * 180) / Math.PI;
    const busIcon = L.divIcon({
      className: 'riau-bus-icon',
      html: `<div style="transform:rotate(${rotDeg.toFixed(1)}deg);width:26px;height:26px;display:flex;align-items:center;justify-content:center;">
        <svg width="24" height="24" viewBox="0 0 24 24">
          <polygon points="12,1 20,21 12,16 4,21" fill="#111827" stroke="#fbbf24" stroke-width="2.2" stroke-linejoin="round"/>
        </svg>
      </div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    if (!busMarkerRef.current) {
      busMarkerRef.current = L.marker([data.playerLat, data.playerLon], {
        icon: busIcon,
        zIndexOffset: 1000,
      }).addTo(map);
    } else {
      busMarkerRef.current.setLatLng([data.playerLat, data.playerLon]);
      busMarkerRef.current.setIcon(busIcon);
    }

    const activePoi = data.pois[data.activePoiIndex] ?? data.pois[0];
    if (activePoi) {
      const pts: L.LatLngExpression[] = [
        [data.playerLat, data.playerLon],
        [activePoi.lat, activePoi.lon],
      ];
      if (!guideLineRef.current) {
        guideLineRef.current = L.polyline(pts, {
          color: '#fbbf24',
          weight: 2.5,
          dashArray: '6 7',
          opacity: 0.9,
        }).addTo(map);
      } else {
        guideLineRef.current.setLatLngs(pts);
      }
    }
  }, [data.playerLat, data.playerLon, data.heading, data.pois, data.activePoiIndex]);

  const handleFocusBus = () => {
    mapRef.current?.setView([data.playerLat, data.playerLon], 16, { animate: true });
  };

  const handleFitRoute = () => {
    if (!mapRef.current || data.geoCoords.length < 2) return;
    const bounds = L.latLngBounds(data.geoCoords.map(([lon, lat]) => [lat, lon] as L.LatLngExpression));
    if (bounds.isValid()) mapRef.current.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
  };

  const handleJumpToPoi = (lat: number, lon: number) => {
    mapRef.current?.setView([lat, lon], 16, { animate: true });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2.5 sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col gap-2.5 overflow-hidden rounded-xl border border-white/15 bg-[#0d141e] p-3.5 shadow-2xl sm:p-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-2.5">
          <div>
            <div className="flex items-center gap-2">
              <Navigation size={18} className="text-amber-400" />
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                Peta Riau (OSRM) · {data.routeTitle}
              </h2>
            </div>
            <p className="text-xs text-slate-300">
              <span className={data.routeSource === 'osrm-live' ? 'font-semibold text-emerald-400' : 'font-semibold text-amber-300'}>
                {data.routeSource === 'osrm-live' ? 'OSRM Riau Live' : 'Rute Riau Offline'}
              </span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span className="font-mono-num">{data.realKm} km</span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span>Sedang di: <span className="font-semibold text-amber-300">{data.currentStreet}</span></span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={data.routeId}
              onChange={(e) => onSwitchRoute(e.target.value)}
              aria-label="Pilih rute Riau"
              className="max-w-[235px] cursor-pointer rounded-lg border border-amber-400/50 bg-[#141d2a] px-2.5 py-1.5 text-xs font-medium text-white outline-none hover:border-amber-400"
            >
              <optgroup label={`Kota & Kecamatan Pekanbaru (${RIAU_ROUTE_LIST.filter((r) => r.mode === 'kota').length})`}>
                {RIAU_ROUTE_LIST.filter((r) => r.mode === 'kota').map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.realKm.toFixed(0)} km)
                  </option>
                ))}
              </optgroup>
              <optgroup label={`AKAP Lintas Kabupaten/Kota (${RIAU_ROUTE_LIST.filter((r) => r.mode === 'akap').length})`}>
                {RIAU_ROUTE_LIST.filter((r) => r.mode === 'akap').map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.region}: {r.title} ({r.realKm.toFixed(0)} km)
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              onClick={() => onSwitchMission('kota')}
              className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                data.missionMode === 'kota'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <MapPin size={13} />
              <span>Kota</span>
            </button>
            <button
              onClick={() => onSwitchMission('akap')}
              className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                data.missionMode === 'akap'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Route size={13} />
              <span>AKAP</span>
            </button>
            <button
              onClick={onClose}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              <X size={15} />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        {/* Body: Real Leaflet OpenStreetMap + POI list */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto md:grid-cols-12">
          {/* Interactive Map */}
          <div className="flex flex-col gap-2 md:col-span-8">
            <div className="relative overflow-hidden rounded-xl border border-white/15 bg-[#080d14]">
              <div
                ref={containerRef}
                className="riau-leaflet-map h-[48vh] min-h-[300px] max-h-[470px] w-full"
              />

              {/* Quick map toolbar */}
              <div className="pointer-events-auto absolute right-2.5 top-2.5 z-[500] flex flex-wrap gap-1.5">
                <button
                  onClick={handleFocusBus}
                  title="Zoom ke posisi bus dan gang sekitar"
                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-[#0d141e]/92 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg hover:bg-[#1e293b]"
                >
                  <Crosshair size={13} className="text-amber-400" />
                  <span>Bus</span>
                </button>
                <button
                  onClick={handleFitRoute}
                  title="Tampilkan seluruh rute"
                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-[#0d141e]/92 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg hover:bg-[#1e293b]"
                >
                  <Maximize2 size={13} className="text-sky-300" />
                  <span>Rute</span>
                </button>
                <button
                  onClick={() => setMapStyle((s) => (s === 'osm' ? 'dark' : 'osm'))}
                  title="Ganti tampilan peta"
                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-[#0d141e]/92 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg hover:bg-[#1e293b]"
                >
                  <Layers size={13} className="text-emerald-400" />
                  <span>{mapStyle === 'osm' ? 'Jalan & Gang' : 'Mode Gelap'}</span>
                </button>
              </div>
            </div>

            {/* Clicked Street / Gang Inspector Bar */}
            {picked ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs">
                <div className="min-w-0 leading-tight">
                  <div className="font-semibold text-white">{picked.name}</div>
                  <div className="font-mono-num text-[10px] text-slate-300">
                    {picked.lat.toFixed(5)}, {picked.lon.toFixed(5)} · Terdekat di rute: {picked.nearestPoiName}
                  </div>
                </div>
                {!picked.loading && (
                  <button
                    onClick={() => onSelectPoi(picked.nearestPoiIdx)}
                    className="cursor-pointer rounded-md bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Arahkan ke {picked.nearestPoiName}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-300">
                <div className="flex flex-wrap items-center gap-3">
                  {(['pool', 'stop', 'rm', 'spbu'] as LocationKind[]).map((k) => (
                    <span key={k} className="flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: KIND_STYLE[k].fill }} />
                      {KIND_STYLE[k].label}
                    </span>
                  ))}
                </div>
                <span className="text-slate-400">Zoom/klik jalan atau gang mana pun untuk cek nama OSRM</span>
              </div>
            )}
          </div>

          {/* Location List */}
          <div className="hud-scroll flex flex-col gap-2 overflow-y-auto pr-1 md:col-span-4">
            {data.pois.map((poi) => {
              const isActive = poi.index === data.activePoiIndex;
              const style = KIND_STYLE[poi.kind];
              const Icon = style.icon;
              return (
                <div
                  key={poi.index}
                  className={`flex flex-col gap-1.5 rounded-lg border px-3 py-2 transition-colors ${
                    isActive
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-200 hover:bg-white/[0.08]'
                  }`}
                >
                  <button
                    onClick={() => onSelectPoi(poi.index)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${style.badgeClass}`}>
                        <Icon size={15} />
                      </div>
                      <div className="min-w-0 leading-tight">
                        <div className="truncate text-sm font-semibold">{poi.name}</div>
                        <div className="truncate text-[11px] text-amber-300/90">{poi.streetName}</div>
                        <div className="truncate text-[10px] text-slate-400">{poi.region}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="font-mono-num text-xs font-bold text-amber-300">{poi.dist} m</span>
                      <span className={`text-[10px] font-semibold ${isActive ? 'text-emerald-400' : 'text-slate-400'}`}>
                        {isActive ? 'Tujuan GPS' : 'Pilih'}
                      </span>
                    </div>
                  </button>
                  <div className="flex items-center justify-between border-t border-white/10 pt-1 text-[10px] text-slate-400">
                    <span className="font-mono-num">
                      {poi.lat.toFixed(4)}, {poi.lon.toFixed(4)}
                    </span>
                    <button
                      onClick={() => handleJumpToPoi(poi.lat, poi.lon)}
                      className="cursor-pointer font-semibold text-sky-300 hover:text-sky-200"
                    >
                      Lihat jalan
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
