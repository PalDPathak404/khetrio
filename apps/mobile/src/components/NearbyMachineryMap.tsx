import { useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
  allItems?: EquipmentListingItem[];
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
  inRadius: boolean;
}

export function NearbyMachineryMap({
  center,
  isGpsActive,
  radiusKm,
  items,
  allItems,
  lang,
  onPressGps,
  onSelectViewDetails,
  onSelectBookNow,
}: NearbyMachineryMapProps) {
  const webViewRef = useRef<WebView | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);
  const [satelliteMode, setSatelliteMode] = useState(false);

  const { combinedItems, inRadiusIds } = useMemo(() => {
    const radiusSet = new Set(items.map((item) => item.id));
    const map = new Map<string, EquipmentListingItem>();
    for (const item of items) map.set(item.id, item);
    for (const item of allItems ?? []) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    const list = Array.from(map.values()).sort((a, b) => a.distance_km - b.distance_km);
    return { combinedItems: list, inRadiusIds: radiusSet };
  }, [items, allItems]);

  const pins: MapPinPayload[] = useMemo(
    () =>
      combinedItems.map((item) => {
        const pt = resolveEquipmentMapPoint(item, center);
        const rate = item.hourly_rate_paise ?? item.per_acre_rate_paise ?? item.daily_rate_paise;
        return {
          id: item.id,
          lat: pt.lat,
          lng: pt.lng,
          title: item.title,
          priceLabel: rate ? formatPaiseToInr(rate) : 'Quote',
          village: `${item.village}, ${item.district}`,
          distanceKm: Number(item.distance_km.toFixed(1)),
          verified: Boolean(item.equipment_verified_at),
          inRadius: inRadiusIds.has(item.id),
        };
      }),
    [combinedItems, center, inRadiusIds]
  );

  const selectedItem = useMemo(
    () =>
      combinedItems.find((item) => item.id === selectedId) ??
      items[0] ??
      null,
    [combinedItems, items, selectedId]
  );

  const mapHtml = useMemo(() => {
    const safeCenter = JSON.stringify(center);
    const safePins = JSON.stringify(pins);
    const initialSelectedId = JSON.stringify(items[0]?.id ?? null);
    const isSatellite = JSON.stringify(satelliteMode);
    const gpsFlag = JSON.stringify(isGpsActive);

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
    .k-pin.far {
      background: #2C5545;
      border-color: #DCE5DD;
      opacity: 0.92;
    }
    .k-pin.verified { border-color: #D99B2E; }
    .k-pin.active {
      background: #D99B2E;
      color: #132119;
      border-color: #143326;
      opacity: 1;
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
      box-shadow: 0 0 0 7px rgba(37,99,235,0.28);
    }
    .leaflet-tooltip {
      background: #143326;
      color: #FAF8F2;
      border: 1px solid #D99B2E;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 8px;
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
    const isGpsActive = ${gpsFlag};

    const map = L.map('map', { zoomControl: false, attributionControl: true, minZoom: 4 }).setView([center.lat, center.lng], 11);
    const tileUrl = isSatellite
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    L.tileLayer(tileUrl, {
      maxZoom: 18,
      attribution: isSatellite ? 'Esri Imagery' : '&copy; OpenStreetMap',
    }).addTo(map);

    // Search coverage circle around user's active GPS or selected hub
    const circle = L.circle([center.lat, center.lng], {
      radius: radiusMeters,
      color: '#2563EB',
      weight: 2,
      dashArray: '6 6',
      fillColor: '#2563EB',
      fillOpacity: 0.08,
    }).addTo(map);

    // Farmer / search center marker
    const userIcon = L.divIcon({ className: '', html: '<div class="user-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
    const inRadiusPins = pins.filter((p) => p.inRadius);
    L.marker([center.lat, center.lng], { icon: userIcon, zIndexOffset: 700 })
      .bindTooltip(isGpsActive ? 'You are here' : 'Search center', {
        direction: 'top',
        offset: [0, -10],
        permanent: isGpsActive && inRadiusPins.length === 0,
      })
      .addTo(map);

    const markerMap = {};
    const nearbyBounds = L.latLngBounds([[center.lat, center.lng]]);
    const allBounds = L.latLngBounds([[center.lat, center.lng]]);

    function createPinIcon(pin, isActive) {
      const cls = ['k-pin', !pin.inRadius ? 'far' : '', pin.verified ? 'verified' : '', isActive ? 'active' : ''].join(' ').trim();
      return L.divIcon({
        className: '',
        html: '<div class="' + cls + '">' + (pin.verified ? '<span class="k-pin-dot"></span>' : '') + '<span>' + pin.priceLabel + '</span></div>',
        iconSize: [0, 0],
      });
    }

    function selectPinById(pinId, shouldPan) {
      activeId = pinId;
      Object.keys(markerMap).forEach((k) => {
        const item = markerMap[k];
        item.marker.setIcon(createPinIcon(item.pin, k === activeId));
        item.marker.setZIndexOffset(k === activeId ? 900 : (item.pin.inRadius ? 300 : 150));
      });
      if (shouldPan && markerMap[pinId]) {
        const pt = markerMap[pinId].pin;
        map.setView([pt.lat, pt.lng], Math.max(map.getZoom(), 10), { animate: true });
      }
    }

    pins.forEach((pin) => {
      const marker = L.marker([pin.lat, pin.lng], {
        icon: createPinIcon(pin, pin.id === activeId),
        zIndexOffset: pin.id === activeId ? 900 : (pin.inRadius ? 300 : 150),
      }).addTo(map);

      marker.on('click', () => {
        selectPinById(pin.id, true);
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', id: pin.id }));
        }
      });

      markerMap[pin.id] = { marker, pin };
      allBounds.extend([pin.lat, pin.lng]);
      if (pin.inRadius) nearbyBounds.extend([pin.lat, pin.lng]);
    });

    if (inRadiusPins.length > 0) {
      map.fitBounds(nearbyBounds.pad(0.28), { maxZoom: 13 });
    } else {
      // Keep user's live GPS / selected hub clearly visible right when the map loads
      map.fitBounds(circle.getBounds(), { padding: [18, 18], maxZoom: 12 });
    }

    window.khetrioZoomAllIndia = function () {
      if (pins.length > 0) {
        map.fitBounds(allBounds.pad(0.18), { maxZoom: 11, animate: true });
      }
    };
    window.khetrioFocusPin = function (pinId) {
      selectPinById(pinId, true);
    };
  </script>
</body>
</html>`;
  }, [center, pins, items, radiusKm, satelliteMode, isGpsActive]);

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

  const handleZoomOutAllIndia = () => {
    webViewRef.current?.injectJavaScript('window.khetrioZoomAllIndia && window.khetrioZoomAllIndia(); true;');
  };

  const handleFocusPin = (id: string) => {
    setSelectedId(id);
    webViewRef.current?.injectJavaScript(
      `window.khetrioFocusPin && window.khetrioFocusPin(${JSON.stringify(id)}); true;`
    );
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

        {/* Floating Map Controls (Top Left + Top Right) */}
        <View pointerEvents="box-none" style={styles.mapOverlayTop}>
          <View style={styles.countChip}>
            <Ionicons name="location" size={14} color={colors.gold500} />
            <Text style={styles.countChipText}>
              {items.length} nearby · {combinedItems.length} India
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

            {combinedItems.length > items.length && (
              <Pressable
                onPress={handleZoomOutAllIndia}
                accessibilityRole="button"
                accessibilityLabel="Zoom out to see all machines across India"
                style={styles.floatingBtnGold}
              >
                <Ionicons name="expand-outline" size={17} color={colors.ink900} />
                <Text style={styles.floatingBtnGoldText}>All India</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>

      {/* Helpful notice when 0 machines are inside radius, while keeping map visible */}
      {items.length === 0 && (
        <View style={styles.emptyBanner}>
          <Ionicons name="compass-outline" size={20} color={colors.forest700} />
          <Text style={styles.emptyBannerText}>
            0 machines within {radiusKm} km here. Zoom out on the map or tap{' '}
            <Text style={{ fontWeight: '800' }}>All India</Text> to explore {combinedItems.length}{' '}
            machines across India.
          </Text>
        </View>
      )}

      {/* Quick horizontal jump pills for far machines when radius has 0 matches */}
      {items.length === 0 && combinedItems.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickStrip}
        >
          {combinedItems.slice(0, 8).map((eq) => {
            const active = selectedItem?.id === eq.id;
            return (
              <Pressable
                key={eq.id}
                onPress={() => handleFocusPin(eq.id)}
                style={[styles.quickChip, active && styles.quickChipActive]}
              >
                <Text
                  style={[styles.quickChipTitle, active && styles.quickChipTitleActive]}
                  numberOfLines={1}
                >
                  {eq.village}, {eq.district}
                </Text>
                <Text style={[styles.quickChipSub, active && styles.quickChipSubActive]}>
                  {eq.distance_km.toFixed(0)} km · {formatPaiseToInr(eq.hourly_rate_paise)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Selected Pin Quick Card */}
      {selectedItem ? (
        <View style={styles.previewCard}>
          <View style={styles.previewHeader}>
            <View style={styles.previewTitleCol}>
              <Text style={styles.previewTitle} numberOfLines={1}>
                {selectedItem.title}
              </Text>
              <Text style={styles.previewSub} numberOfLines={1}>
                {selectedItem.village}, {selectedItem.district} ·{' '}
                {selectedItem.distance_km.toFixed(1)} km away
              </Text>
            </View>
            <View style={styles.previewRateBox}>
              <Text style={styles.previewRate}>
                {formatPaiseToInr(
                  selectedItem.hourly_rate_paise ??
                    selectedItem.per_acre_rate_paise ??
                    selectedItem.daily_rate_paise
                )}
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
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sm },
  mapFrame: {
    height: 375,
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
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  overlayBtnCol: { gap: 8, alignItems: 'flex-end' },
  floatingBtn: {
    minHeight: 38,
    paddingHorizontal: 11,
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
  floatingBtnGold: {
    minHeight: 38,
    paddingHorizontal: 11,
    borderRadius: 12,
    backgroundColor: colors.gold500,
    borderWidth: 1,
    borderColor: colors.forest900,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    elevation: 3,
  },
  floatingBtnGoldText: {
    color: colors.ink900,
    fontSize: 13,
    fontWeight: '800',
  },
  quickStrip: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.ivory100,
    borderWidth: 1,
    borderColor: colors.sage200,
    maxWidth: 180,
  },
  quickChipActive: {
    backgroundColor: colors.forest900,
    borderColor: colors.forest900,
  },
  quickChipTitle: { color: colors.forest900, fontSize: 13, fontWeight: '800' },
  quickChipTitleActive: { color: colors.ivory50 },
  quickChipSub: {
    color: colors.sage600,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  quickChipSubActive: { color: colors.gold100 },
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
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: 14,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyBannerText: { flex: 1, color: colors.ink900, fontSize: 13.5, lineHeight: 20 },
});
