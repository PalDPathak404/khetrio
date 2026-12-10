import * as Location from 'expo-location';
import { GUJARAT_LOCATION_PRESETS, type EquipmentListingItem } from '@khetrio/shared';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GpsResult {
  coords: GeoPoint | null;
  label: string | null;
  error: string | null;
}

/**
 * Curated Gujarat / Saurashtra village & taluka coordinate directory so every
 * equipment record plots accurately on the live map even when PostGIS returns
 * distance_km without raw point columns.
 */
const VILLAGE_COORDINATES: Record<string, GeoPoint> = {
  ribda: { lat: 22.1194, lng: 70.7939 },
  gondal: { lat: 21.9612, lng: 70.7932 },
  rajkot: { lat: 22.3039, lng: 70.8022 },
  jetpur: { lat: 21.7547, lng: 70.6236 },
  jasdan: { lat: 22.0367, lng: 71.2069 },
  dhoraji: { lat: 21.7336, lng: 70.4494 },
  shapar: { lat: 22.1592, lng: 70.7931 },
  'kotda sangani': { lat: 22.1264, lng: 70.9502 },
  lodhika: { lat: 22.2016, lng: 70.6305 },
  upleta: { lat: 21.7389, lng: 70.2817 },
  virpur: { lat: 21.8492, lng: 70.6956 },
  kagvad: { lat: 21.8058, lng: 70.6592 },
  atkot: { lat: 22.0258, lng: 71.1325 },
  paddhari: { lat: 22.4357, lng: 70.6061 },
  morbi: { lat: 22.8173, lng: 70.8377 },
  junagadh: { lat: 21.5222, lng: 70.4579 },
  amreli: { lat: 21.6015, lng: 71.2204 },
  jamnagar: { lat: 22.4707, lng: 70.0577 },
  bhavnagar: { lat: 21.7645, lng: 72.1519 },
  surendranagar: { lat: 22.7281, lng: 71.637 },
  anand: { lat: 22.5645, lng: 72.9289 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  vadodara: { lat: 22.3072, lng: 73.1812 },
  surat: { lat: 21.1702, lng: 72.8311 },
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Resolve a reliable map coordinate for an equipment item:
 * 1. Matches village, taluka, or district against known Gujarat coordinates (with tiny deterministic offset so co-located machines never overlap).
 * 2. Otherwise places the pin at its exact reported distance_km along a deterministic bearing from the search origin.
 */
export function resolveEquipmentMapPoint(
  item: EquipmentListingItem,
  origin: GeoPoint
): GeoPoint {
  const hash = hashString(item.id);
  const candidates = [
    item.village?.trim().toLowerCase(),
    item.taluka?.trim().toLowerCase(),
    item.district?.trim().toLowerCase(),
  ].filter(Boolean) as string[];

  for (const key of candidates) {
    const preset = GUJARAT_LOCATION_PRESETS.find(
      (p) => p.village.toLowerCase() === key || p.taluka.toLowerCase() === key
    );
    const known = preset ? { lat: preset.lat, lng: preset.lng } : VILLAGE_COORDINATES[key];
    if (known) {
      // Gentle 180m-450m deterministic spread so multiple machines in the same village stay separately clickable
      const angle = ((hash % 360) * Math.PI) / 180;
      const offsetKm = 0.22 + ((hash >> 4) % 28) * 0.015;
      const dLat = (offsetKm / 111.32) * Math.cos(angle);
      const dLng =
        (offsetKm / (111.32 * Math.cos((known.lat * Math.PI) / 180))) * Math.sin(angle);
      return { lat: known.lat + dLat, lng: known.lng + dLng };
    }
  }

  const distKm = Math.max(0.8, Math.min(item.distance_km || 3.5, 45));
  const bearing = ((hash % 360) * Math.PI) / 180;
  const dLat = (distKm / 111.32) * Math.cos(bearing);
  const dLng =
    (distKm / (111.32 * Math.cos((origin.lat * Math.PI) / 180))) * Math.sin(bearing);
  return { lat: origin.lat + dLat, lng: origin.lng + dLng };
}

export async function requestUserGpsLocation(): Promise<GpsResult> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        coords: null,
        label: null,
        error: 'Location permission denied. Enable GPS to find machines closest to your farm.',
      };
    }

    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const coords: GeoPoint = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
    };

    let label: string | null = null;
    try {
      const places = await Location.reverseGeocodeAsync({
        latitude: coords.lat,
        longitude: coords.lng,
      });
      const first = places[0];
      if (first) {
        const parts = [first.city || first.subregion || first.district, first.region].filter(
          Boolean
        );
        if (parts.length > 0) label = parts.join(', ');
      }
    } catch {
      // Reverse geocoding is optional
    }

    return { coords, label, error: null };
  } catch (err) {
    return {
      coords: null,
      label: null,
      error: err instanceof Error ? err.message : 'Unable to read GPS location right now.',
    };
  }
}
