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

export const NEW_PLACE_DETAIL_FIELDS = [
  'displayName',
  'formattedAddress',
  'location',
  'googleMapsURI',
  'types',
  'regularOpeningHours',
  'rating',
  'userRatingCount',
  'nationalPhoneNumber',
  'websiteURI',
];

export function inferCategory(types?: string[]): PlaceCategory {
  if (!types) return 'other';
  if (types.includes('cafe') || types.includes('coffee_shop') || types.includes('bakery')) {
    return 'cafe';
  }
  if (
    types.includes('restaurant') ||
    types.includes('food') ||
    types.includes('ramen_restaurant') ||
    types.includes('japanese_restaurant') ||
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
    types.includes('drugstore') ||
    types.includes('supermarket')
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

export async function mapNewPlaceToPreview(
  place: google.maps.places.Place,
  fallbackName: string,
  fallbackAddress: string,
  source: 'search' | 'map_poi'
): Promise<PreviewPlaceData | null> {
  if (!place.location) return null;
  const lat = place.location.lat();
  const lng = place.location.lng();
  const name = place.displayName || fallbackName;
  const address = place.formattedAddress || fallbackAddress;
  const googleMapsUrl = place.googleMapsURI || buildGoogleMapsSearchUrl(name, lat, lng);
  const weekdayHours = place.regularOpeningHours?.weekdayDescriptions;
  const openingHours = weekdayHours?.[0] ? weekdayHours.join(' / ') : undefined;

  let openNow: boolean | undefined;
  try {
    if (typeof place.isOpen === 'function') {
      openNow = await place.isOpen();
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
      typeof place.userRatingCount === 'number' ? place.userRatingCount : undefined,
    openNow,
    phone: place.nationalPhoneNumber ?? undefined,
    website: place.websiteURI ?? undefined,
    source,
  };
}

export function PlacesSearchBox({
  onPreviewPlace,
  onQuickAddManual,
}: PlacesSearchBoxProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState<google.maps.places.PlacePrediction[]>([]);
  const [searching, setSearching] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const debounceRef = useRef<number | null>(null);
  const skipNextSearchRef = useRef<boolean>(false);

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
    if (!trimmed || !placesLib?.AutocompleteSuggestion) {
      setPredictions([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    debounceRef.current = window.setTimeout(() => {
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }
      placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['jp'],
        locationBias: {
          center: FUKUOKA_CENTER,
          radius: 40000,
        },
        language: 'zh-TW',
        sessionToken: sessionTokenRef.current,
      })
        .then(({ suggestions }) => {
          if (cancelled) return;
          const list = suggestions
            .map((s) => s.placePrediction)
            .filter((p): p is google.maps.places.PlacePrediction => Boolean(p));
          setPredictions(list);
          setOpenDropdown(list.length > 0);
        })
        .catch(() => {
          if (!cancelled) setPredictions([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query, placesLib]);

  const handleSelectPrediction = async (prediction: google.maps.places.PlacePrediction) => {
    skipNextSearchRef.current = true;
    setOpenDropdown(false);
    setPredictions([]);
    const mainLabel = prediction.mainText?.text || prediction.text.text;
    const secondaryLabel = prediction.secondaryText?.text || prediction.text.text;
    setQuery(mainLabel);

    try {
      const place = prediction.toPlace();
      await place.fetchFields({ fields: NEW_PLACE_DETAIL_FIELDS });
      // Reset session token after Place Details completes per Google billing best practice
      sessionTokenRef.current = null;
      const preview = await mapNewPlaceToPreview(place, mainLabel, secondaryLabel, 'search');
      if (!preview) return;
      map?.panTo({ lat: preview.lat, lng: preview.lng });
      map?.setZoom(16);
      onPreviewPlace(preview);
    } catch {
      sessionTokenRef.current = null;
    }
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
              sessionTokenRef.current = null;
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
              key={item.placeId}
              type="button"
              onClick={() => void handleSelectPrediction(item)}
              className="w-full text-left px-3.5 py-2.5 hover:bg-sea-foam/35 transition flex items-start gap-2.5 border-b border-sea-foam/40 last:border-none"
            >
              <MapPin className="w-4 h-4 text-net-blue shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-rock-dark truncate">
                  {item.mainText?.text || item.text.text}
                </p>
                {item.secondaryText?.text && (
                  <p className="text-xs text-sand-ink truncate">{item.secondaryText.text}</p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
