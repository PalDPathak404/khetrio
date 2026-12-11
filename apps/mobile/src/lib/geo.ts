import * as Location from 'expo-location';
import {
  INDIA_HUB_COORDINATES,
  INDIA_LOCATION_PRESETS,
  type EquipmentListingItem,
} from '@khetrio/shared';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GpsResult {
  coords: GeoPoint | null;
  label: string | null;
  error: string | null;
}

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
 * Resolve a reliable map coordinate for an equipment item across India:
 * 1. Uses explicit lat/lng when present.
 * 2. Matches village, taluka, or district against INDIA_HUB_COORDINATES / INDIA_LOCATION_PRESETS
 *    (with a tiny deterministic offset so co-located machines stay individually clickable).
 * 3. Otherwise places the pin at its reported distance_km along a deterministic bearing from origin.
 */
export function resolveEquipmentMapPoint(
  item: EquipmentListingItem,
  origin: GeoPoint
): GeoPoint {
  if (
    typeof item.lat === 'number' &&
    typeof item.lng === 'number' &&
    Number.isFinite(item.lat) &&
    Number.isFinite(item.lng)
  ) {
    return { lat: item.lat, lng: item.lng };
  }

  const hash = hashString(item.id);
  const candidates = [
    item.village?.trim().toLowerCase(),
    item.taluka?.trim().toLowerCase(),
    item.district?.trim().toLowerCase(),
  ].filter(Boolean) as string[];

  for (const key of candidates) {
    const preset = INDIA_LOCATION_PRESETS.find(
      (p) =>
        p.village.toLowerCase() === key ||
        p.taluka.toLowerCase() === key ||
        p.district.toLowerCase() === key
    );
    const known = preset ? { lat: preset.lat, lng: preset.lng } : INDIA_HUB_COORDINATES[key];
    if (known) {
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
