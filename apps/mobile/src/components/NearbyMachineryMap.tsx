import { useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import {
  formatPaiseToInr,
  t,
  type EquipmentListingItem,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets } from '@khetrio/ui-tokens';
import { resolveEquipmentMapPoint, type GeoPoint } from '../lib/geo';

interface NearbyMachineryMapProps {
  center: GeoPoint;
  isGpsActive: boolean;
  radiusKm: number;
  items: EquipmentListingItem[];
  lang: PreferredLanguage;
  onPressGps: () => void;
  onSelectViewDetails: (equipmentId: string) => void;
  onSelectBookNow: (equipmentId: string) => void;
}

interface MapPinPayload {
  id: string;
  lat: number;
  lng: number;
  title: string;
  priceLabel: string;
  village: string;
  distanceKm: number;
  verified: boolean;
}

export function NearbyMachineryMap({
  center,
  isGpsActive,
  radiusKm,
  items,
  lang,
  onPressGps,
  onSelectViewDetails,
  onSelectBookNow,
}: NearbyMachineryMapProps) {
  const webViewRef = useRef<WebView | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);
  const [satelliteMode, setSatelliteMode] = useState(false);

  const pins: MapPinPayload[] = useMemo(
    () =>
      items.map((item) => {
        const pt = resolveEquipmentMapPoint(item, center);
        const rate = item.hourly_rate_paise ?? item.per_acre_rate_paise ?? item.daily_rate_paise;
        return {
          id: item.id,
          lat: pt.lat,
          lng: pt.lng,
          title: item.title,
          priceLabel: rate ? formatPaiseToInr(rate) : 'Quote',
          village: item.village,
          distanceKm: Number(item.distance_km.toFixed(1)),
          verified: Boolean(item.equipment_verified_at),
        };
      }),
    [items, center]
  );

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedId) ?? items[0] ?? null,
    [items, selectedId]
  );

  const mapHtml = useMemo(() => {
    const safeCenter = JSON.stringify(center);
    const safePins = JSON.stringify(pins);
    const initialSelectedId = JSON.stringify(pins[0]?.id ?? null);
    const isSatellite = JSON.stringify(satelliteMode);

    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #E9EFEA; font-family: system-ui, -apple-system, sans-serif; }
    .leaflet-control-attribution { font-size: 9px !important; background: rgba(251,249,244,0.75) !important; }
    .k-pin {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #143326;
      color: #FBF9F4;
      border: 2px solid #FBF9F4;
      border-radius: 10px;
      padding: 5px 9px;
      font-size: 12px;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(20,51,38,0.34);
      transform: translate(-50%, -100%);
      transition: transform 0.16s ease, background 0.16s ease;
    }
    .k-pin.verified { border-color: #D99B2E; }
    .k-pin.active {
      background: #D99B2E;
      color: #132119;
      border-color: #143326;
      transform: translate(-50%, -108%) scale(1.12);
      z-index: 900 !important;
    }
    .k-pin-dot {
      width: 6px;
      height: 6px;
      border-radius: 99px;
      background: #D99B2E;
      display: inline-block;
    }
    .k-pin.active .k-pin-dot { background: #143326; }
    .user-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #2563EB;
      border: 3px solid #FFFFFF;
      box-shadow: 0 0 0 6px rgba(37,99,235,0.28);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const center = ${safeCenter};
    const pins = ${safePins};
    let activeId = ${initialSelectedId};
    const radiusMeters = ${Math.max(1, radiusKm) * 1000};
    const isSatellite = ${isSatellite};

    const map = L.map('map', { zoomControl: false, attributionControl: true }).setView([center.lat, center.lng], 11);
    if (isSatellite) {
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18,
        attribution: 'Esri Imagery'
      }).addTo(map);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; CARTO'
      }).addTo(map);
    } else {
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap &copy; CARTO'
      }).addTo(map);
    }

    // Search coverage circle
    const circle = L.circle([center.lat, center.lng], {
      radius: radiusMeters,
      color: '#1B4332',
      weight: 2,
      dashArray: '6 6',
      fillColor: '#52725D',
      fillOpacity: 0.10,
    }).addTo(map);

    // Farmer / search center marker
    const userIcon = L.divIcon({ className: '', html: '<div class="user-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
    L.marker([center.lat, center.lng], { icon: userIcon, zIndexOffset: 500 }).addTo(map);

    const markerMap = {};
    const bounds = L.latLngBounds([[center.lat, center.lng]]);

    function createPinIcon(pin, isActive) {
      const cls = ['k-pin', pin.verified ? 'verified' : '', isActive ? 'active' : ''].join(' ').trim();
      return L.divIcon({
        className: '',
        html: '<div class="' + cls + '">' + (pin.verified ? '<span class="k-pin-dot"></span>' : '') + '<span>' + pin.priceLabel + '</span></div>',
        iconSize: [0, 0],
      });
    }

    pins.forEach((pin) => {
      const marker = L.marker([pin.lat, pin.lng], {
        icon: createPinIcon(pin, pin.id === activeId),
        zIndexOffset: pin.id === activeId ? 900 : 200,
      }).addTo(map);

      marker.on('click', () => {
        activeId = pin.id;
        Object.keys(markerMap).forEach((k) => {
          const item = markerMap[k];
          item.marker.setIcon(createPinIcon(item.pin, k === activeId));
          item.marker.setZIndexOffset(k === activeId ? 900 : 200);
        });
        map.panTo([pin.lat, pin.lng], { animate: true, duration: 0.35 });
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', id: pin.id }));
        }
      });

      markerMap[pin.id] = { marker, pin };
      bounds.extend([pin.lat, pin.lng]);
    });

    if (pins.length > 0) {
      map.fitBounds(bounds.pad(0.28), { maxZoom: 13 });
    } else {
      map.fitBounds(circle.getBounds(), { padding: [16, 16] });
    }
  </script>
</body>
</html>`;
  }, [center, pins, radiusKm, satelliteMode]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as { type?: string; id?: string };
      if (parsed.type === 'select' && parsed.id) {
        setSelectedId(parsed.id);
      }
    } catch {
      // Ignore malformed bridge events
    }
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.mapFrame}>
        <WebView
          ref={webViewRef}
          source={{ html: mapHtml }}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          nestedScrollEnabled
          onMessage={handleMessage}
          style={styles.webview}
        />

        {/* Floating Map Controls (Top Right) */}
        <View pointerEvents="box-none" style={styles.mapOverlayTop}>
          <View style={styles.countChip}>
            <Ionicons name="location" size={14} color={colors.gold500} />
            <Text style={styles.countChipText}>
              {items.length} {items.length === 1 ? 'machine' : 'machines'} · {radiusKm} km
            </Text>
          </View>

          <View style={styles.overlayBtnCol}>
            <Pressable
              onPress={() => setSatelliteMode((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel="Toggle satellite map"
              style={styles.floatingBtn}
            >
              <Ionicons
                name={satelliteMode ? 'map-outline' : 'earth-outline'}
                size={18}
                color={colors.forest900}
              />
              <Text style={styles.floatingBtnText}>
                {satelliteMode ? 'Map' : 'Satellite'}
              </Text>
            </Pressable>

            <Pressable
              onPress={onPressGps}
              accessibilityRole="button"
              accessibilityLabel="Center on my GPS location"
              style={[styles.floatingBtn, isGpsActive && styles.floatingBtnGpsActive]}
            >
              <Ionicons
                name="locate"
                size={18}
                color={isGpsActive ? colors.ivory50 : colors.forest900}
              />
              <Text
                style={[
                  styles.floatingBtnText,
                  isGpsActive && styles.floatingBtnTextActive,
                ]}
              >
                GPS
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Selected Pin Quick Card */}
      {selectedItem ? (
        <View style={styles.previewCard}>
          <View style={styles.previewHeader}>
            <View style={styles.previewTitleCol}>
              <Text style={styles.previewTitle} numberOfLines={1}>
                {selectedItem.title}
              </Text>
              <Text style={styles.previewSub} numberOfLines={1}>
                {selectedItem.village}, {selectedItem.taluka} ·{' '}
                {selectedItem.distance_km.toFixed(1)} km away
              </Text>
            </View>
            <View style={styles.previewRateBox}>
              <Text style={styles.previewRate}>
                {formatPaiseToInr(selectedItem.hourly_rate_paise)}
              </Text>
              <Text style={styles.previewRateUnit}>{t(lang, 'perHour')}</Text>
            </View>
          </View>

          <View style={styles.previewActions}>
            <Pressable
              onPress={() => onSelectViewDetails(selectedItem.id)}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>{t(lang, 'viewDetails')}</Text>
            </Pressable>
            <Pressable
              onPress={() => onSelectBookNow(selectedItem.id)}
              style={styles.primaryBtn}
            >
              <Ionicons name="calendar-outline" size={16} color={colors.ivory50} />
              <Text style={styles.primaryBtnText}>{t(lang, 'requestBooking')}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.emptyBanner}>
          <Ionicons name="compass-outline" size={20} color={colors.sage600} />
          <Text style={styles.emptyBannerText}>
            No machinery found within {radiusKm} km here. Try expanding radius or switching village.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sm },
  mapFrame: {
    height: 360,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: colors.sage200,
    backgroundColor: '#E9EFEA',
  },
  webview: { flex: 1, backgroundColor: 'transparent' },
  mapOverlayTop: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  countChip: {
    backgroundColor: 'rgba(20, 51, 38, 0.92)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countChipText: {
    color: colors.ivory50,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  overlayBtnCol: { gap: 8, alignItems: 'flex-end' },
  floatingBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(251, 249, 244, 0.96)',
    borderWidth: 1,
    borderColor: colors.sage200,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    elevation: 3,
  },
  floatingBtnGpsActive: {
    backgroundColor: colors.forest700,
    borderColor: colors.forest900,
  },
  floatingBtnText: {
    color: colors.forest900,
    fontSize: 13,
    fontWeight: '700',
  },
  floatingBtnTextActive: { color: colors.ivory50 },
  previewCard: {
    backgroundColor: colors.ivory100,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.forest700,
    padding: spacing.md,
    gap: spacing.sm,
    elevation: 2,
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  previewTitleCol: { flex: 1, gap: 2 },
  previewTitle: { color: colors.ink900, fontSize: 17, fontWeight: '800' },
  previewSub: {
    color: colors.sage600,
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  previewRateBox: { alignItems: 'flex-end' },
  previewRate: {
    color: colors.forest900,
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  previewRateUnit: { color: colors.sage600, fontSize: 12, fontWeight: '600' },
  previewActions: { flexDirection: 'row', gap: spacing.sm },
  primaryBtn: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  primaryBtnText: { color: colors.ivory50, fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory50,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryBtnText: { color: colors.ink900, fontSize: 15, fontWeight: '700' },
  emptyBanner: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 14,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyBannerText: { flex: 1, color: colors.sage600, fontSize: 14, lineHeight: 20 },
});
