import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Plus, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  buildGoogleMapsSearchUrl,
  FUKUOKA_CENTER,
  type PlaceCategory,
} from '../../types';

export interface PreviewPlaceData {
  name: string;
  address: string;
  lat: number;
  lng: number;
  googleMapsUrl: string;
  category: PlaceCategory;
  area: string;
  openingHours?: string;
  weekdayHours?: string[];
  rating?: number;
  userRatingsTotal?: number;
  openNow?: boolean;
  phone?: string;
  website?: string;
  source?: 'search' | 'map_poi';
}

interface PlacesSearchBoxProps {
  onPreviewPlace: (place: PreviewPlaceData | null) => void;
  onQuickAddManual: () => void;
}

export function inferCategory(types?: string[]): PlaceCategory {
  if (!types) return 'other';
  if (types.includes('cafe') || types.includes('bakery')) return 'cafe';
  if (
    types.includes('restaurant') ||
    types.includes('food') ||
    types.includes('meal_takeaway') ||
    types.includes('bar')
  ) {
    return 'food';
  }
  if (
    types.includes('shopping_mall') ||
    types.includes('department_store') ||
    types.includes('store') ||
    types.includes('clothing_store') ||
    types.includes('drugstore')
  ) {
    return 'shopping';
  }
  if (
    types.includes('tourist_attraction') ||
    types.includes('park') ||
    types.includes('museum') ||
    types.includes('place_of_worship') ||
    types.includes('shrine')
  ) {
    return 'sightseeing';
  }
  return 'other';
}

export function inferArea(address: string): string {
  const knownAreas: [RegExp, string][] = [
    [/博多|Hakata/i, '博多'],
    [/天神|Tenjin/i, '天神'],
    [/中洲|Nakasu/i, '中洲'],
    [/薬院|藥院|Yakuin/i, '藥院'],
    [/大名|Daimyo/i, '大名'],
    [/糸島|Itoshima/i, '糸島'],
    [/太宰府|Dazaifu/i, '太宰府'],
    [/門司|Moji/i, '門司港'],
    [/百道|Momochi|早良/i, '百道濱'],
    [/由布院|湯布院|Yufuin/i, '由布院'],
  ];
  for (const [pattern, label] of knownAreas) {
    if (pattern.test(address)) return label;
  }
  return '福岡市區';
}

export function mapPlaceResultToPreview(
  place: google.maps.places.PlaceResult,
  fallbackName: string,
  fallbackAddress: string,
  source: 'search' | 'map_poi'
): PreviewPlaceData | null {
  if (!place.geometry?.location) return null;
  const lat = place.geometry.location.lat();
  const lng = place.geometry.location.lng();
  const name = place.name || fallbackName;
  const address = place.formatted_address || fallbackAddress;
  const googleMapsUrl = place.url || buildGoogleMapsSearchUrl(name, lat, lng);
  const weekdayHours = place.opening_hours?.weekday_text;
  const openingHours = weekdayHours?.[0] ? weekdayHours.join(' / ') : undefined;

  let openNow: boolean | undefined;
  try {
    if (typeof place.opening_hours?.isOpen === 'function') {
      openNow = place.opening_hours.isOpen();
    }
  } catch {
    openNow = undefined;
  }

  return {
    name,
    address,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    googleMapsUrl,
    category: inferCategory(place.types),
    area: inferArea(address),
    openingHours,
    weekdayHours,
    rating: typeof place.rating === 'number' ? place.rating : undefined,
    userRatingsTotal:
      typeof place.user_ratings_total === 'number' ? place.user_ratings_total : undefined,
    openNow,
    phone: place.formatted_phone_number,
    website: place.website,
    source,
  };
}

export const PLACE_DETAIL_FIELDS = [
  'name',
  'formatted_address',
  'geometry',
  'url',
  'types',
  'opening_hours',
  'rating',
  'user_ratings_total',
  'formatted_phone_number',
  'website',
];

export function PlacesSearchBox({
  onPreviewPlace,
  onQuickAddManual,
}: PlacesSearchBoxProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState<google.maps.places.AutocompletePrediction[]>([]);
  const [searching, setSearching] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const autocompleteRef = useRef<google.maps.places.AutocompleteService | null>(null);
  const placesServiceRef = useRef<google.maps.places.PlacesService | null>(null);
  const debounceRef = useRef<number | null>(null);
  const skipNextSearchRef = useRef<boolean>(false);

  useEffect(() => {
    if (!placesLib) return;
    autocompleteRef.current = new placesLib.AutocompleteService();
    if (map) {
      placesServiceRef.current = new placesLib.PlacesService(map);
    } else {
      placesServiceRef.current = new placesLib.PlacesService(document.createElement('div'));
    }
  }, [placesLib, map]);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!openDropdown) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenDropdown(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [openDropdown]);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      setSearching(false);
      return;
    }

    const trimmed = query.trim();
    if (!trimmed || !autocompleteRef.current) {
      setPredictions([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    debounceRef.current = window.setTimeout(() => {
      autocompleteRef.current?.getPlacePredictions(
        {
          input: trimmed,
          componentRestrictions: { country: 'jp' },
          locationBias: {
            center: FUKUOKA_CENTER,
            radius: 40000,
          },
        },
        (results, status) => {
          setSearching(false);
          if (status === google.maps.places.PlacesServiceStatus.OK && results) {
            setPredictions(results);
            setOpenDropdown(true);
          } else {
            setPredictions([]);
          }
        }
      );
    }, 300);

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleSelectPrediction = (prediction: google.maps.places.AutocompletePrediction) => {
    if (!placesServiceRef.current) return;
    skipNextSearchRef.current = true;
    setOpenDropdown(false);
    setPredictions([]);
    setQuery(prediction.structured_formatting.main_text);

    placesServiceRef.current.getDetails(
      {
        placeId: prediction.place_id,
        fields: PLACE_DETAIL_FIELDS,
      },
      (place, status) => {
        if (status !== google.maps.places.PlacesServiceStatus.OK || !place) {
          return;
        }
        const preview = mapPlaceResultToPreview(
          place,
          prediction.structured_formatting.main_text,
          prediction.description,
          'search'
        );
        if (!preview) return;

        map?.panTo({ lat: preview.lat, lng: preview.lng });
        map?.setZoom(16);
        onPreviewPlace(preview);
      }
    );
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <div className="flex items-center bg-white/95 backdrop-blur-md rounded-2xl shadow-float border border-sea-foam/70 px-3 h-11 gap-2">
        <Search className="w-4 h-4 text-sea-ink shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpenDropdown(true);
          }}
          onFocus={() => {
            if (predictions.length > 0) setOpenDropdown(true);
          }}
          placeholder="搜尋福岡店家、拉麵、景點..."
          className="w-full bg-transparent text-base sm:text-sm text-rock-dark placeholder:text-sand-ink/80 outline-none"
        />
        {searching && <Loader2 className="w-4 h-4 text-net-blue animate-spin shrink-0" />}
        {query && !searching && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setPredictions([]);
              setOpenDropdown(false);
              onPreviewPlace(null);
            }}
            className="p-1 text-sand-ink hover:text-rock-dark"
            aria-label="清除搜尋"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onQuickAddManual}
          title="手動新增地點"
          aria-label="手動新增地點"
          className="shrink-0 w-7 h-7 rounded-xl bg-sea-foam/70 text-net-blue flex items-center justify-center hover:bg-sea-foam transition"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {openDropdown && predictions.length > 0 && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white/98 backdrop-blur-md rounded-2xl shadow-float border border-sea-foam/70 overflow-hidden z-50 max-h-64 overflow-y-auto animate-pop-in">
          {predictions.map((item) => (
            <button
              key={item.place_id}
              type="button"
              onClick={() => handleSelectPrediction(item)}
              className="w-full text-left px-3.5 py-2.5 hover:bg-sea-foam/35 transition flex items-start gap-2.5 border-b border-sea-foam/40 last:border-none"
            >
              <MapPin className="w-4 h-4 text-net-blue shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-rock-dark truncate">
                  {item.structured_formatting.main_text}
                </p>
                <p className="text-xs text-sand-ink truncate">
                  {item.structured_formatting.secondary_text}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
