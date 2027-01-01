import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Coffee,
  Compass,
  Crosshair,
  Download,
  ExternalLink,
  FolderKanban,
  Globe,
  Heart,
  Loader2,
  MapPin,
  Navigation,
  Pencil,
  Phone,
  Plus,
  Radio,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Train,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useUi } from '../../contexts/UiContext';
import { useFirestoreCollection } from '../../hooks/useFirestoreCollection';
import {
  buildGoogleMapsSearchUrl,
  FUKUOKA_CENTER,
  getCategoryMeta,
  isFukuokaCoord,
  isKyushuCoord,
  isSafeExternalUrl,
  PLACE_CATEGORIES,
  type ItineraryItem,
  type ItineraryPlan,
  type Place,
  type PlaceCategory,
  type TripMember,
} from '../../types';
import { ImportPlacesModal } from './ImportPlacesModal';
import { ItineraryFormModal } from './ItineraryFormModal';
import { DEFAULT_LEGACY_PLAN_ID, ItineraryPlanModal } from './ItineraryPlanModal';
import {
  distanceMeters,
  formatDistance,
  formatRelativeTime,
  LocationShareModal,
} from './LocationShareModal';
import { PlaceFormModal } from './PlaceFormModal';
import {
  mapNewPlaceToPreview,
  NEW_PLACE_DETAIL_FIELDS,
  PlacesSearchBox,
  type PreviewPlaceData,
} from './PlacesSearchBox';
import { WeatherWidget } from './WeatherWidget';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
const MAPS_MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID';

type RegionScope = 'all' | 'fukuoka' | 'kyushu' | 'other';

function CategoryGlyph({
  category,
  darkIcon = false,
}: {
  category: PlaceCategory;
  darkIcon?: boolean;
}) {
  const cls = `w-3.5 h-3.5 ${darkIcon ? 'text-rock-dark' : 'text-white'}`;
  switch (category) {
    case 'food':
      return <Utensils className={cls} />;
    case 'cafe':
      return <Coffee className={cls} />;
    case 'shopping':
      return <ShoppingBag className={cls} />;
    case 'sightseeing':
      return <Sparkles className={cls} />;
    default:
      return <MapPin className={cls} />;
  }
}

function RoutePolyline({ path }: { path: google.maps.LatLngLiteral[] }) {
  const map = useMap();

  useEffect(() => {
    if (!map || path.length < 2) return;
    const lineSymbol: google.maps.Symbol = {
      path: 'M 0,-1 0,1',
      strokeOpacity: 0.9,
      strokeColor: '#406591',
      strokeWeight: 3.5,
      scale: 3.2,
    };

    const polyline = new google.maps.Polyline({
      path,
      strokeOpacity: 0,
      icons: [
        {
          icon: lineSymbol,
          offset: '0',
          repeat: '14px',
        },
      ],
      map,
    });

    return () => {
      polyline.setMap(null);
    };
  }, [map, path]);

  return null;
}

function MapController({
  focusTarget,
  boundsPoints,
  boundsKey,
}: {
  focusTarget: { lat: number; lng: number; zoom?: number; ts: number } | null;
  boundsPoints: google.maps.LatLngLiteral[];
  boundsKey: string;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
    if (focusTarget.zoom) {
      map.setZoom(focusTarget.zoom);
    }
  }, [map, focusTarget]);

  // Auto fitBounds whenever switching to a Day N that has stops
  useEffect(() => {
    if (!map || !boundsKey || boundsPoints.length === 0) return;
    if (boundsPoints.length === 1) {
      map.panTo(boundsPoints[0]);
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    boundsPoints.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, { top: 190, right: 44, bottom: 110, left: 44 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, boundsKey]);

  return null;
}

function PoiLookupController({
  request,
  onResolved,
  onError,
}: {
  request: { placeId: string; ts: number } | null;
  onResolved: (preview: PreviewPlaceData) => void;
  onError: () => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  useEffect(() => {
    if (!request || !placesLib?.Place) return;
    let active = true;

    (async () => {
      try {
        const place = new placesLib.Place({
          id: request.placeId,
          requestedLanguage: 'zh-TW',
        });
        await place.fetchFields({ fields: NEW_PLACE_DETAIL_FIELDS });
        if (!active) return;
        const preview = await mapNewPlaceToPreview(place, '', '', 'map_poi');
        if (!active) return;
        if (preview) {
          map?.panTo({ lat: preview.lat, lng: preview.lng });
          onResolved(preview);
        } else {
          onError();
        }
      } catch (err) {
        console.error('[Places API (New) POI Lookup Error]', err);
        if (active) onError();
      }
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, placesLib, map]);

  return null;
}

export function MapTab() {
  const { user, members, updateMyLocation, clearMyLocation } = useAuth();
  const { confirm, showToast, openSettings } = useUi();

  const {
    items: places,
    addItem: addPlace,
    batchAddItems: batchAddPlaces,
    updateItem: updatePlace,
    deleteItem: deletePlace,
  } = useFirestoreCollection<Place>('places', (a, b) => b.createdAt - a.createdAt);

  const {
    items: itinerary,
    addItem: addItinerary,
    batchAddItems: batchAddItinerary,
    batchUpdateItems: batchUpdateItinerary,
    updateItem: updateItinerary,
    deleteItem: deleteItinerary,
  } = useFirestoreCollection<ItineraryItem>('itinerary', (a, b) =>
    a.day !== b.day ? a.day - b.day : a.order - b.order
  );

  const {
    items: itineraryPlans,
    addItem: addItineraryPlan,
    updateItem: updateItineraryPlan,
    deleteItem: deleteItineraryPlan,
  } = useFirestoreCollection<ItineraryPlan>('itineraryPlans', (a, b) => a.createdAt - b.createdAt);

  // Filter & navigation state
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [extraDays, setExtraDays] = useState<number>(3);
  const [planModal, setPlanModal] = useState<{ open: boolean; tab: 'manage' | 'import' }>({
    open: false,
    tab: 'manage',
  });
  const [regionScope, setRegionScope] = useState<RegionScope>('all');
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | 'all'>('all');
  const [rainyOnly, setRainyOnly] = useState<boolean>(false);
  const [listKeyword, setListKeyword] = useState<string>('');
  const [isSheetOpen, setIsSheetOpen] = useState<boolean>(false);
  const touchStartYRef = useRef<number | null>(null);

  // Selection & modal state
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [previewPlace, setPreviewPlace] = useState<PreviewPlaceData | null>(null);
  const [previewHoursExpanded, setPreviewHoursExpanded] = useState<boolean>(false);
  const [pendingPoiRequest, setPendingPoiRequest] = useState<{
    placeId: string;
    ts: number;
  } | null>(null);
  const [loadingPoi, setLoadingPoi] = useState<boolean>(false);
  const [draftPin, setDraftPin] = useState<{ lat: number; lng: number } | null>(null);
  const [placeModal, setPlaceModal] = useState<{
    open: boolean;
    initial?: Partial<Place> | null;
    editId?: string;
  }>({ open: false });
  const [itineraryModal, setItineraryModal] = useState<{
    open: boolean;
    initial?: Partial<ItineraryItem> | null;
    editId?: string;
  }>({ open: false });
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [selectedMemberUid, setSelectedMemberUid] = useState<string | null>(null);
  const [isLiveSharing, setIsLiveSharing] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [statusDraft, setStatusDraft] = useState('');
  const lastLiveWriteRef = useRef<{ lat: number; lng: number; ts: number } | null>(null);
  const statusDraftRef = useRef(statusDraft);
  useEffect(() => {
    statusDraftRef.current = statusDraft;
  }, [statusDraft]);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    ts: number;
  } | null>(null);
  const [mapsAuthError, setMapsAuthError] = useState<boolean>(false);
  const [dayBoundsTrigger, setDayBoundsTrigger] = useState<number>(0);

  // Listen for Google Maps auth failure callback
  useEffect(() => {
    const win = window as unknown as { gm_authFailure?: () => void };
    const prev = win.gm_authFailure;
    win.gm_authFailure = () => {
      setMapsAuthError(true);
      prev?.();
    };
    return () => {
      win.gm_authFailure = prev;
    };
  }, []);

  const currentMember = members.find((m) => m.uid === user?.uid);
  const currentUserName =
    currentMember?.displayName?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    '旅伴';

  const hasLegacyItems = useMemo(
    () => itinerary.some((item) => !item.planId || item.planId === DEFAULT_LEGACY_PLAN_ID),
    [itinerary]
  );

  const activePlan = useMemo(
    () => itineraryPlans.find((p) => p.id === activePlanId) ?? null,
    [itineraryPlans, activePlanId]
  );

  const activePlanName = useMemo(() => {
    if (!activePlanId) return '';
    if (activePlan) return activePlan.name;
    return itineraryPlans.length === 0 ? '每日行程' : '預設行程';
  }, [activePlanId, activePlan, itineraryPlans.length]);

  const planItinerary = useMemo(() => {
    if (!activePlanId) return [];
    return itinerary.filter(
      (item) => (item.planId ?? DEFAULT_LEGACY_PLAN_ID) === activePlanId
    );
  }, [itinerary, activePlanId]);

  const daysCount = useMemo(() => {
    const maxFromDb = planItinerary.reduce((max, item) => Math.max(max, item.day), 0);
    if (activePlan) {
      return Math.max(1, activePlan.daysCount, maxFromDb);
    }
    return Math.max(3, extraDays, maxFromDb);
  }, [planItinerary, activePlan, extraDays]);

  // Target plan days count for ItineraryFormModal even when triggered from "全部口袋名單"
  const modalDaysCount = useMemo(() => {
    const targetPlanId = activePlanId ?? itineraryPlans[0]?.id ?? DEFAULT_LEGACY_PLAN_ID;
    const targetPlan = itineraryPlans.find((p) => p.id === targetPlanId) ?? null;
    const maxFromTarget = itinerary
      .filter((item) => (item.planId ?? DEFAULT_LEGACY_PLAN_ID) === targetPlanId)
      .reduce((max, item) => Math.max(max, item.day), 0);
    if (targetPlan) {
      return Math.max(1, targetPlan.daysCount, maxFromTarget);
    }
    return Math.max(daysCount, maxFromTarget);
  }, [activePlanId, itineraryPlans, itinerary, daysCount]);

  const placeById = useMemo(() => {
    const map = new Map<string, Place>();
    for (const p of places) map.set(p.id, p);
    return map;
  }, [places]);

  const hasNonFukuokaPlaces = useMemo(
    () => places.some((p) => !isFukuokaCoord(p.lat, p.lng)),
    [places]
  );

  const filteredPlaces = useMemo(() => {
    const kw = listKeyword.trim().toLowerCase();
    return places.filter((p) => {
      if (regionScope === 'fukuoka' && !isFukuokaCoord(p.lat, p.lng)) return false;
      if (regionScope === 'kyushu' && !isKyushuCoord(p.lat, p.lng)) return false;
      if (regionScope === 'other' && isKyushuCoord(p.lat, p.lng)) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (rainyOnly && !p.isRainyBackup) return false;
      if (kw) {
        const hay = `${p.name} ${p.area} ${p.address ?? ''} ${p.notes}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [places, regionScope, categoryFilter, rainyOnly, listKeyword]);

  const dayItems = useMemo(() => {
    if (selectedDay === null || !activePlanId) return [];
    return planItinerary
      .filter((item) => item.day === selectedDay)
      .sort((a, b) => a.order - b.order);
  }, [planItinerary, selectedDay, activePlanId]);

  const dayStopsWithCoords = useMemo(() => {
    const stops: { item: ItineraryItem; place: Place; seq: number }[] = [];
    dayItems.forEach((item, idx) => {
      if (item.placeId) {
        const place = placeById.get(item.placeId);
        if (place) {
          stops.push({ item, place, seq: idx + 1 });
        }
      }
    });
    return stops;
  }, [dayItems, placeById]);

  const routePath = useMemo(
    () => dayStopsWithCoords.map((s) => ({ lat: s.place.lat, lng: s.place.lng })),
    [dayStopsWithCoords]
  );

  const selectedPlace = selectedPlaceId ? placeById.get(selectedPlaceId) ?? null : null;

  const membersWithLocation = useMemo(
    () =>
      members
        .filter((m) => Boolean(m.location))
        .sort((a, b) => (b.location?.updatedAt ?? 0) - (a.location?.updatedAt ?? 0)),
    [members]
  );

  const selectedMember = selectedMemberUid
    ? membersWithLocation.find((m) => m.uid === selectedMemberUid) ?? null
    : null;

  const myLocation = useMemo(
    () => membersWithLocation.find((m) => m.uid === user?.uid)?.location ?? null,
    [membersWithLocation, user?.uid]
  );
  const myLocationRef = useRef(myLocation);
  useEffect(() => {
    myLocationRef.current = myLocation;
  }, [myLocation]);

  // Tick every 30s while companion locations exist so relative times & live-pulse staleness stay accurate
  const [locationClockNow, setLocationClockNow] = useState<number>(() => Date.now());
  useEffect(() => {
    if (membersWithLocation.length === 0) return;
    setLocationClockNow(Date.now());
    const timer = window.setInterval(() => setLocationClockNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [membersWithLocation.length]);

  // Live GPS watcher (throttled to >= 15s OR >= 15m movement to preserve battery & Firestore quota)
  useEffect(() => {
    if (!isLiveSharing) return;
    if (!navigator.geolocation) {
      showToast({ message: '此裝置不支援 GPS 定位', tone: 'error' });
      setIsLiveSharing(false);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const now = Date.now();
        const prev = lastLiveWriteRef.current;
        if (prev) {
          const elapsed = now - prev.ts;
          const moved = distanceMeters(prev.lat, prev.lng, lat, lng);
          if (elapsed < 15000 && moved < 15) return;
        }
        lastLiveWriteRef.current = { lat, lng, ts: now };
        void updateMyLocation({
          lat,
          lng,
          accuracy: Math.round(pos.coords.accuracy),
          statusText: statusDraftRef.current.trim() || undefined,
          isLive: true,
          updatedAt: now,
        });
      },
      (err) => {
        // Only disable sharing on explicit permission denial; ignore transient indoor/subway GPS timeouts
        if (err.code === err.PERMISSION_DENIED) {
          showToast({
            message: '無法讀取即時定位：請確認手機已允許 CoTrip／瀏覽器存取「位置」權限',
            tone: 'error',
            durationMs: 4200,
          });
          setIsLiveSharing(false);
          if (myLocationRef.current) {
            void updateMyLocation({
              ...myLocationRef.current,
              isLive: false,
            });
          }
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [isLiveSharing, updateMyLocation, showToast]);

  const handleToggleLiveSharing = () => {
    if (isLiveSharing) {
      setIsLiveSharing(false);
      lastLiveWriteRef.current = null;
      if (myLocation) {
        // Preserve original GPS updatedAt timestamp so stale coordinates aren't marked "剛剛更新"
        void updateMyLocation({
          ...myLocation,
          isLive: false,
        });
      }
      showToast({ message: '已暫停即時位置更新（保留最後打卡點）', tone: 'info' });
    } else {
      lastLiveWriteRef.current = null;
      setIsLiveSharing(true);
      showToast({ message: '已開啟即時位置分享', tone: 'success' });
    }
  };

  const handleCheckInOnce = async () => {
    if (!navigator.geolocation) {
      showToast({ message: '此裝置不支援 GPS 定位', tone: 'error' });
      return;
    }
    setIsCheckingIn(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        try {
          await updateMyLocation({
            lat,
            lng,
            accuracy: Math.round(pos.coords.accuracy),
            statusText: statusDraft.trim() || undefined,
            isLive: isLiveSharing,
            updatedAt: Date.now(),
          });
          setFocusTarget({ lat, lng, zoom: 16, ts: Date.now() });
          showToast({ message: '已在地圖上標註「我在這裡」', tone: 'success' });
        } catch {
          showToast({ message: '位置上傳失敗，請稍後再試', tone: 'error' });
        } finally {
          setIsCheckingIn(false);
        }
      },
      (err) => {
        setIsCheckingIn(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? '無法取得位置：請確認手機已允許 CoTrip／瀏覽器存取「位置」權限'
            : '定位逾時或室內 GPS 訊號微弱，請稍後再試或移至窗邊';
        showToast({ message: msg, tone: 'error', durationMs: 4200 });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleClearMyLocation = async () => {
    setIsLiveSharing(false);
    lastLiveWriteRef.current = null;
    try {
      await clearMyLocation();
      if (selectedMemberUid === user?.uid) setSelectedMemberUid(null);
      showToast({ message: '已清除我的地圖位置標記', tone: 'info' });
    } catch {
      showToast({ message: '清除位置失敗，請稍後再試', tone: 'error' });
    }
  };

  // Mutual exclusion helpers: never let floating detail/preview cards collide with expanded sheet
  const openSheet = () => {
    setSelectedPlaceId(null);
    setSelectedMemberUid(null);
    setPreviewPlace(null);
    setDraftPin(null);
    setIsSheetOpen(true);
  };

  const toggleSheet = () => {
    if (isSheetOpen) {
      setIsSheetOpen(false);
    } else {
      openSheet();
    }
  };

  const selectPin = (placeId: string) => {
    setPreviewPlace(null);
    setDraftPin(null);
    setSelectedMemberUid(null);
    setIsSheetOpen(false);
    setSelectedPlaceId(placeId);
  };

  const selectMemberPin = (member: TripMember) => {
    setPreviewPlace(null);
    setDraftPin(null);
    setSelectedPlaceId(null);
    setIsSheetOpen(false);
    setSelectedMemberUid(member.uid);
    if (member.location) {
      setFocusTarget({
        lat: member.location.lat,
        lng: member.location.lng,
        zoom: 16,
        ts: Date.now(),
      });
    }
  };

  const handleToggleVote = async (place: Place) => {
    if (!user) return;
    try {
      const hasVoted = place.votes.includes(user.uid);
      const nextVotes = hasVoted
        ? place.votes.filter((uid) => uid !== user.uid)
        : [...place.votes, user.uid];
      await updatePlace(place.id, { votes: nextVotes });
    } catch {
      showToast({ message: '更新投票失敗，請稍後再試', tone: 'error' });
    }
  };

  const handleMapClick = (ev: MapMouseEvent) => {
    // Clicking a native Google Maps POI icon fetches full Google Place info into our Beachcombing card
    const clickedPoiId = ev.detail.placeId;
    if (clickedPoiId) {
      ev.stop();
      setSelectedPlaceId(null);
      setSelectedMemberUid(null);
      setDraftPin(null);
      setPreviewPlace(null);
      setPreviewHoursExpanded(false);
      setIsSheetOpen(false);
      setLoadingPoi(true);
      setPendingPoiRequest({ placeId: clickedPoiId, ts: Date.now() });
      return;
    }

    if (!ev.detail.latLng) return;
    if (selectedPlaceId || selectedMemberUid || previewPlace || draftPin || isSheetOpen || loadingPoi) {
      setSelectedPlaceId(null);
      setSelectedMemberUid(null);
      setPreviewPlace(null);
      setPreviewHoursExpanded(false);
      setPendingPoiRequest(null);
      setLoadingPoi(false);
      setDraftPin(null);
      setIsSheetOpen(false);
      return;
    }
    // Drop a lightweight draft pin + confirmation bar instead of abruptly opening a modal
    const { lat, lng } = ev.detail.latLng;
    setDraftPin({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    });
  };

  const handleSelectPlan = (planId: string, dayToOpen = 1) => {
    setActivePlanId(planId);
    setSelectedDay(dayToOpen);
    setDayBoundsTrigger((t) => t + 1);
    setSelectedPlaceId(null);
    setSelectedMemberUid(null);
    setPreviewPlace(null);
    setDraftPin(null);
  };

  const handleAddDayToCurrentPlan = async () => {
    const nextDay = daysCount + 1;
    if (activePlan) {
      try {
        await updateItineraryPlan(activePlan.id, { daysCount: nextDay });
        setSelectedDay(nextDay);
        showToast({ message: `已新增 Day ${nextDay}`, tone: 'success' });
      } catch {
        showToast({ message: '新增天數失敗，請稍後再試', tone: 'error' });
      }
    } else {
      setExtraDays((prev) => Math.max(prev, daysCount) + 1);
      setSelectedDay(nextDay);
    }
  };

  const handleDuplicatePlan = async (
    sourcePlanId: string,
    sourceName: string,
    sourceDaysCount: number
  ) => {
    try {
      const now = Date.now();
      const newPlanId = await addItineraryPlan({
        name: `${sourceName}（複製）`,
        daysCount: sourceDaysCount,
        createdBy: currentUserName,
        createdAt: now,
      });
      if (!newPlanId) return;
      const sourceItems = itinerary.filter(
        (it) => (it.planId ?? DEFAULT_LEGACY_PLAN_ID) === sourcePlanId
      );
      if (sourceItems.length > 0) {
        await batchAddItinerary(
          sourceItems.map((it) => ({
            planId: newPlanId,
            day: it.day,
            order: it.order,
            time: it.time,
            placeId: it.placeId,
            customTitle: it.customTitle,
            transportNote: it.transportNote,
            bookingUrl: it.bookingUrl,
            isBooked: it.isBooked,
            updatedBy: currentUserName,
            updatedAt: now,
          }))
        );
      }
      handleSelectPlan(newPlanId, 1);
      showToast({ message: `已複製為「${sourceName}（複製）」`, tone: 'success' });
    } catch {
      showToast({ message: '複製方案失敗，請稍後再試', tone: 'error' });
    }
  };

  const handleDeletePlan = async (plan: ItineraryPlan) => {
    const linkedStops = itinerary.filter((it) => it.planId === plan.id);
    const ok = await confirm({
      title: `刪除方案「${plan.name}」？`,
      description:
        linkedStops.length > 0
          ? `將一併移除此方案內的 ${linkedStops.length} 筆每日行程（不會刪除口袋名單中的地點）。`
          : '確定要刪除此行程方案嗎？',
      confirmLabel: '刪除方案',
      destructive: true,
    });
    if (!ok) return;
    try {
      if (linkedStops.length > 0) {
        await Promise.all(linkedStops.map((it) => deleteItinerary(it.id)));
      }
      await deleteItineraryPlan(plan.id);
      if (activePlanId === plan.id) {
        setActivePlanId(null);
        setSelectedDay(null);
      }
      showToast({ message: `已刪除方案「${plan.name}」`, tone: 'info' });
    } catch {
      showToast({ message: '刪除方案失敗，請稍後再試', tone: 'error' });
    }
  };

  const handleQuickAddPreview = async (preview: PreviewPlaceData) => {
    try {
      const newId = await addPlace({
        name: preview.name,
        category: preview.category,
        area: preview.area,
        lat: preview.lat,
        lng: preview.lng,
        address: preview.address,
        googleMapsUrl: preview.googleMapsUrl,
        bookingUrl: preview.website,
        openingHours: preview.openingHours,
        isRainyBackup: false,
        notes: '',
        votes: user ? [user.uid] : [],
        createdBy: currentUserName,
        createdAt: Date.now(),
      });
      setPreviewPlace(null);
      if (newId) selectPin(newId);
      showToast({ message: `已將「${preview.name}」加入口袋名單`, tone: 'success' });
    } catch {
      showToast({ message: '新增地點失敗，請稍後再試', tone: 'error' });
    }
  };

  const handleDeletePlace = async (place: Place) => {
    const linkedItems = itinerary.filter((it) => it.placeId === place.id);
    const description =
      linkedItems.length > 0
        ? `此地點目前有 ${linkedItems.length} 筆關聯的每日行程。刪除後，相關行程將自動保留地點名稱並轉為純文字事項，不會遺失行程紀錄。`
        : '刪除後旅伴同步清單也會一併移除。';

    const ok = await confirm({
      title: `確定要刪除「${place.name}」嗎？`,
      description,
      confirmLabel: '刪除地點',
      destructive: true,
    });
    if (!ok) return;

    try {
      if (selectedPlaceId === place.id) setSelectedPlaceId(null);
      if (linkedItems.length > 0) {
        await Promise.all(
          linkedItems.map((it) =>
            updateItinerary(it.id, {
              placeId: undefined,
              customTitle: place.name,
              updatedBy: currentUserName,
              updatedAt: Date.now(),
            })
          )
        );
      }
      await deletePlace(place.id);
      showToast({ message: `已刪除「${place.name}」`, tone: 'info' });
    } catch {
      showToast({ message: '刪除地點失敗，請稍後再試', tone: 'error' });
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= dayItems.length) return;
    const reordered = [...dayItems];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    const now = Date.now();
    const updates = reordered
      .map((item, idx) =>
        item.order !== idx
          ? {
              id: item.id,
              data: {
                order: idx,
                updatedBy: currentUserName,
                updatedAt: now,
              },
            }
          : null
      )
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    if (updates.length === 0) return;
    try {
      await batchUpdateItinerary(updates);
    } catch {
      showToast({ message: '更新排序失敗', tone: 'error' });
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      showToast({ message: '此裝置不支援定位功能', tone: 'error' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFocusTarget({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          zoom: 15,
          ts: Date.now(),
        });
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? '無法取得目前位置：請確認手機已允許 CoTrip／瀏覽器存取「位置」權限'
            : '定位逾時或室內 GPS 訊號微弱，請稍後再試';
        showToast({ message: msg, tone: 'error', durationMs: 4000 });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSheetTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleSheetTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = endY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (deltaY < -24) {
      openSheet();
    } else if (deltaY > 24) {
      setIsSheetOpen(false);
    }
  };

  const sheetHeightClass = isSheetOpen ? 'h-[66dvh]' : 'h-[56px]';
  const hasMapsKey = Boolean(MAPS_API_KEY && MAPS_API_KEY.trim().length > 10);
  const hasFloatingCard = Boolean(
    selectedPlace || selectedMember || previewPlace || draftPin || loadingPoi
  );

  const matchingSavedPlaceForPreview = useMemo(() => {
    if (!previewPlace) return null;
    const norm = previewPlace.name.trim().toLowerCase();
    return (
      places.find((p) => {
        if (p.name.trim().toLowerCase() === norm) return true;
        return (
          Math.abs(p.lat - previewPlace.lat) < 0.00035 &&
          Math.abs(p.lng - previewPlace.lng) < 0.00035
        );
      }) ?? null
    );
  }, [previewPlace, places]);

  return (
    <div className="relative h-map-safe w-full overflow-hidden bg-canvas">
      {/* Map Canvas or Graceful Fallback */}
      {hasMapsKey && !mapsAuthError ? (
        <APIProvider
          apiKey={MAPS_API_KEY!}
          language="zh-TW"
          region="JP"
          onError={() => setMapsAuthError(true)}
        >
          <div className="absolute inset-0">
            <GoogleMap
              defaultCenter={FUKUOKA_CENTER}
              defaultZoom={13}
              mapId={MAPS_MAP_ID}
              gestureHandling="greedy"
              disableDefaultUI
              clickableIcons={true}
              onClick={handleMapClick}
              className="w-full h-full"
            >
              <MapController
                focusTarget={focusTarget}
                boundsPoints={selectedDay !== null ? routePath : []}
                boundsKey={
                  selectedDay !== null && activePlanId
                    ? `plan-${activePlanId}-day-${selectedDay}-${dayBoundsTrigger}`
                    : ''
                }
              />
              <PoiLookupController
                request={pendingPoiRequest}
                onResolved={(preview) => {
                  setLoadingPoi(false);
                  setPreviewHoursExpanded(false);
                  setPreviewPlace(preview);
                }}
                onError={() => {
                  setLoadingPoi(false);
                  showToast({ message: '無法讀取此地點的詳細資訊', tone: 'error' });
                }}
              />

              {/* Day N Route Dashed Polyline */}
              {selectedDay !== null && <RoutePolyline path={routePath} />}

              {/* Day N Numbered Pins */}
              {selectedDay !== null &&
                dayStopsWithCoords.map(({ item, place, seq }) => {
                  const isSelected = selectedPlaceId === place.id;
                  return (
                    <AdvancedMarker
                      key={item.id}
                      position={{ lat: place.lat, lng: place.lng }}
                      zIndex={isSelected ? 50 : seq}
                      onClick={() => selectPin(place.id)}
                    >
                      <button
                        type="button"
                        data-selected={isSelected}
                        className={`map-pin-shell w-8 h-8 rounded-full bg-net-blue text-white font-bold text-xs tabular-nums flex items-center justify-center ${
                          isSelected ? 'ring-4 ring-net-blue/30' : ''
                        }`}
                        title={`${seq}. ${place.name}`}
                      >
                        {seq}
                      </button>
                    </AdvancedMarker>
                  );
                })}

              {/* Pocket List Category Pins */}
              {selectedDay === null &&
                filteredPlaces.map((place) => {
                  const meta = getCategoryMeta(place.category);
                  const isSelected = selectedPlaceId === place.id;
                  return (
                    <AdvancedMarker
                      key={place.id}
                      position={{ lat: place.lat, lng: place.lng }}
                      zIndex={isSelected ? 50 : 1}
                      onClick={() => selectPin(place.id)}
                    >
                      <button
                        type="button"
                        data-selected={isSelected}
                        style={{ backgroundColor: meta.pinColor }}
                        className={`map-pin-shell w-8 h-8 rounded-full flex items-center justify-center relative ${
                          isSelected ? 'ring-4 ring-net-blue/30' : ''
                        }`}
                        title={place.name}
                      >
                        <CategoryGlyph category={place.category} darkIcon={meta.pinIconDark} />
                        {place.isRainyBackup && (
                          <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-shell-purple border border-white flex items-center justify-center text-rock-dark">
                            <CloudRain className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    </AdvancedMarker>
                  );
                })}

              {/* Companion Live / Check-in Avatar Pins */}
              {membersWithLocation.map((member) => {
                const loc = member.location!;
                const isSelected = selectedMemberUid === member.uid;
                const isRecentlyLive =
                  loc.isLive && locationClockNow - loc.updatedAt < 5 * 60 * 1000;
                return (
                  <AdvancedMarker
                    key={`member-${member.uid}`}
                    position={{ lat: loc.lat, lng: loc.lng }}
                    zIndex={isSelected ? 65 : 45}
                    onClick={() => selectMemberPin(member)}
                  >
                    <button
                      type="button"
                      data-selected={isSelected}
                      className="relative flex flex-col items-center group"
                      title={`${member.displayName}${loc.statusText ? `：${loc.statusText}` : ''}`}
                    >
                      <span className="relative flex items-center justify-center">
                        {isRecentlyLive && (
                          <span className="absolute -inset-1.5 rounded-full bg-net-blue/35 animate-ping" />
                        )}
                        {member.photoURL ? (
                          <img
                            src={member.photoURL}
                            alt={member.displayName}
                            className={`map-pin-shell w-9 h-9 rounded-full object-cover ${
                              isSelected ? 'ring-4 ring-net-blue/35' : ''
                            }`}
                          />
                        ) : (
                          <span
                            className={`map-pin-shell w-9 h-9 rounded-full bg-net-blue text-white text-xs font-bold flex items-center justify-center ${
                              isSelected ? 'ring-4 ring-net-blue/35' : ''
                            }`}
                          >
                            {member.displayName.slice(0, 1)}
                          </span>
                        )}
                      </span>
                      <span className="mt-1 px-2 py-0.5 rounded-full bg-rock-dark/90 text-white text-[10px] font-semibold shadow-sm max-w-[110px] truncate">
                        {member.displayName}
                        {loc.statusText ? ` · ${loc.statusText}` : ''}
                      </span>
                    </button>
                  </AdvancedMarker>
                );
              })}

              {/* Search Preview Marker */}
              {previewPlace && (
                <AdvancedMarker
                  position={{ lat: previewPlace.lat, lng: previewPlace.lng }}
                  zIndex={60}
                >
                  <div className="map-pin-shell w-9 h-9 rounded-full bg-terracotta text-white flex items-center justify-center animate-bounce">
                    <MapPin className="w-4 h-4" />
                  </div>
                </AdvancedMarker>
              )}

              {/* Draft Click Marker */}
              {draftPin && (
                <AdvancedMarker position={draftPin} zIndex={60}>
                  <div className="map-pin-shell w-8 h-8 rounded-full bg-net-blue text-white flex items-center justify-center ring-4 ring-sea-foam">
                    <Plus className="w-4 h-4" />
                  </div>
                </AdvancedMarker>
              )}
            </GoogleMap>
          </div>

          {/* Top Floating Controls centered on max-w-2xl axis, z-30 so dropdowns clear cards */}
          <div className="absolute top-safe-3 inset-x-0 z-30 pointer-events-none px-3">
            <div className="max-w-2xl mx-auto flex flex-col gap-2">
              {/* Row 1: Search bar (right padding clears floating ¥ button) */}
              <div className="flex items-center gap-2 pr-14 pointer-events-auto">
                <PlacesSearchBox
                  onPreviewPlace={(p) => {
                    setSelectedPlaceId(null);
                    setDraftPin(null);
                    if (p) setIsSheetOpen(false);
                    setPreviewPlace(p);
                  }}
                  onQuickAddManual={() => {
                    setDraftPin(null);
                    setPlaceModal({ open: true, initial: null });
                  }}
                />
              </div>

              {/* Row 2: Weather compact bar + Settings button + active keyword indicator */}
              <div className="pointer-events-auto flex items-center gap-2 flex-wrap">
                <WeatherWidget />
                <button
                  type="button"
                  onClick={() => openSettings()}
                  aria-label="開啟設定"
                  className="inline-flex items-center gap-1.5 bg-white/95 backdrop-blur px-3 py-1.5 rounded-full shadow-card border border-sea-foam/70 text-xs font-semibold text-net-blue hover:bg-white active:scale-95 transition"
                >
                  <Settings className="w-3.5 h-3.5" />
                  設定
                </button>
                {selectedDay === null && listKeyword.trim() && !isSheetOpen && (
                  <button
                    type="button"
                    onClick={() => setListKeyword('')}
                    className="inline-flex items-center gap-1 bg-net-blue text-white px-2.5 py-1 rounded-full text-[11px] font-medium shadow-card"
                  >
                    篩選：{listKeyword.trim()}
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Row 3: Pocket List & Multi-Plan Selector Pills */}
              <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActivePlanId(null);
                    setSelectedDay(null);
                    setSelectedPlaceId(null);
                    setDraftPin(null);
                  }}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold shadow-card border transition ${
                    activePlanId === null
                      ? 'bg-net-blue text-white border-net-blue'
                      : 'bg-white/95 text-rock-dark border-sea-foam/70'
                  }`}
                >
                  全部口袋名單 ({places.length})
                </button>

                {(itineraryPlans.length === 0 || hasLegacyItems) && (
                  <button
                    type="button"
                    onClick={() => handleSelectPlan(DEFAULT_LEGACY_PLAN_ID, 1)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold shadow-card border transition inline-flex items-center gap-1 ${
                      activePlanId === DEFAULT_LEGACY_PLAN_ID
                        ? 'bg-net-blue text-white border-net-blue'
                        : 'bg-white/95 text-rock-dark border-sea-foam/70'
                    }`}
                  >
                    <FolderKanban className="w-3.5 h-3.5" />
                    {itineraryPlans.length === 0 ? '每日行程' : '預設行程'}
                  </button>
                )}

                {itineraryPlans.map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => handleSelectPlan(plan.id, 1)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold shadow-card border transition inline-flex items-center gap-1 ${
                      activePlanId === plan.id
                        ? 'bg-net-blue text-white border-net-blue'
                        : 'bg-white/95 text-rock-dark border-sea-foam/70'
                    }`}
                  >
                    <FolderKanban className="w-3.5 h-3.5" />
                    <span className="max-w-[140px] truncate">{plan.name}</span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setPlanModal({ open: true, tab: 'manage' })}
                  className="shrink-0 px-2.5 py-1.5 rounded-full text-xs font-medium bg-white/92 text-net-blue border border-sea-foam/70 shadow-card hover:bg-sea-foam/60 transition inline-flex items-center gap-1"
                  title="新增、管理或匯入行程方案"
                >
                  <Plus className="w-3.5 h-3.5" />
                  方案
                </button>
              </div>

              {/* Row 4A: Day 1..N Pills (shown when an itinerary plan is selected) */}
              {activePlanId !== null && selectedDay !== null && (
                <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 animate-fade-in">
                  {Array.from({ length: daysCount }, (_, i) => i + 1).map((d) => {
                    const dayCount = planItinerary.filter((it) => it.day === d).length;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setSelectedDay(d);
                          setDayBoundsTrigger((t) => t + 1);
                          setSelectedPlaceId(null);
                          setPreviewPlace(null);
                          setDraftPin(null);
                        }}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition tabular-nums ${
                          selectedDay === d
                            ? 'bg-sea-foam text-net-blue border-net-blue/40 shadow-card'
                            : 'bg-white/92 text-rock-dark border-sea-foam/70'
                        }`}
                      >
                        Day {d}
                        {dayCount > 0 && (
                          <span className="ml-1 opacity-75">({dayCount})</span>
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => void handleAddDayToCurrentPlan()}
                    className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/92 text-net-blue border border-sea-foam/70 hover:bg-sea-foam/60 transition inline-flex items-center gap-0.5"
                    title="新增一天行程"
                  >
                    <Plus className="w-3 h-3" />
                    天數
                  </button>

                  <button
                    type="button"
                    onClick={() => setPlanModal({ open: true, tab: 'manage' })}
                    className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/92 text-sand-ink border border-sea-foam/70 hover:text-net-blue transition inline-flex items-center gap-1"
                    title="管理或匯入行程方案"
                  >
                    <FolderKanban className="w-3 h-3" />
                    管理
                  </button>
                </div>
              )}

              {/* Row 4B: Region, Category & Rainy Backup Pills (Pocket List mode) */}
              {activePlanId === null && (
                <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {hasNonFukuokaPlaces && (
                    <>
                      {(
                        [
                          { id: 'all', label: '全區域' },
                          { id: 'fukuoka', label: '僅福岡' },
                          { id: 'kyushu', label: '九州' },
                        ] as const
                      ).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setRegionScope(r.id);
                            if (r.id === 'fukuoka') {
                              setFocusTarget({ ...FUKUOKA_CENTER, zoom: 13, ts: Date.now() });
                            }
                          }}
                          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                            regionScope === r.id
                              ? 'bg-net-blue text-white border-net-blue font-semibold'
                              : 'bg-white/92 text-rock-dark border-sea-foam/70'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                      <span className="w-px h-4 bg-sea-foam shrink-0 mx-0.5" aria-hidden="true" />
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                      categoryFilter === 'all'
                        ? 'bg-sea-foam text-net-blue border-net-blue/30 font-semibold'
                        : 'bg-white/92 text-sand-ink border-sea-foam/70'
                    }`}
                  >
                    全部分類
                  </button>
                  {PLACE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setCategoryFilter(cat.value)}
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border transition inline-flex items-center gap-1.5 ${
                        categoryFilter === cat.value
                          ? 'bg-sea-foam text-net-blue border-net-blue/30 font-semibold'
                          : 'bg-white/92 text-rock-dark border-sea-foam/70'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: cat.pinColor }}
                      />
                      {cat.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setRainyOnly((v) => !v)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition inline-flex items-center gap-1 ${
                      rainyOnly
                        ? 'bg-shell-purple text-rock-dark border-shell-purple'
                        : 'bg-white/92 text-rock-dark border-sea-foam/70'
                    }`}
                  >
                    <CloudRain className="w-3 h-3 text-net-blue" />
                    雨天備案
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Bottom-Right Map Utility Buttons (Live Location Share, Recenter Fukuoka & My Location) */}
          {!isSheetOpen && !hasFloatingCard && (
            <div className="absolute inset-x-0 bottom-[68px] z-20 pointer-events-none px-3">
              <div className="max-w-2xl mx-auto flex justify-end">
                <div className="pointer-events-auto flex flex-col items-end gap-2">
                  <button
                    type="button"
                    onClick={() => setLocationModalOpen(true)}
                    className={`h-10 px-3 rounded-full shadow-float border text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition ${
                      isLiveSharing
                        ? 'bg-net-blue text-white border-white'
                        : 'bg-white/95 backdrop-blur text-net-blue border-sea-foam/70 hover:bg-white'
                    }`}
                  >
                    <Radio className={`w-3.5 h-3.5 ${isLiveSharing ? 'animate-pulse' : ''}`} />
                    <span>
                      {isLiveSharing
                        ? '即時定位中'
                        : membersWithLocation.length > 0
                          ? `旅伴位置 (${membersWithLocation.length})`
                          : '我在這'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFocusTarget({ ...FUKUOKA_CENTER, zoom: 13, ts: Date.now() })
                    }
                    title="回到福岡市中心"
                    aria-label="回到福岡市中心"
                    className="w-10 h-10 rounded-full bg-white/95 backdrop-blur text-net-blue shadow-float border border-sea-foam/70 flex items-center justify-center hover:bg-white active:scale-95 transition"
                  >
                    <Compass className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleLocateMe}
                    title="定位我的目前位置"
                    aria-label="定位我的目前位置"
                    className="w-10 h-10 rounded-full bg-white/95 backdrop-blur text-net-blue shadow-float border border-sea-foam/70 flex items-center justify-center hover:bg-white active:scale-95 transition"
                  >
                    <Crosshair className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </APIProvider>
      ) : (
        /* Graceful fallback when Google Maps API key is missing or fails */
        <div className="absolute inset-0 bg-[#EEF4F8] flex flex-col pt-safe-3 px-3">
          <div className="max-w-2xl w-full mx-auto flex flex-col gap-2">
            <div className="flex items-center gap-2 pr-14 flex-wrap">
              <WeatherWidget />
              <button
                type="button"
                onClick={() => openSettings()}
                className="px-3 py-1.5 rounded-full bg-white text-net-blue border border-sea-foam/70 text-xs font-semibold inline-flex items-center gap-1 shadow-card"
              >
                <Settings className="w-3.5 h-3.5" />
                設定
              </button>
              <button
                type="button"
                onClick={() => setPlaceModal({ open: true, initial: null })}
                className="px-3 py-1.5 rounded-full bg-net-blue text-white text-xs font-semibold inline-flex items-center gap-1 shadow-card"
              >
                <Plus className="w-3.5 h-3.5" />
                手動新增地點
              </button>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setActivePlanId(null);
                  setSelectedDay(null);
                }}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                  activePlanId === null
                    ? 'bg-net-blue text-white border-net-blue'
                    : 'bg-white text-rock-dark border-sea-foam/70'
                }`}
              >
                全部口袋名單 ({places.length})
              </button>
              {(itineraryPlans.length === 0 || hasLegacyItems) && (
                <button
                  type="button"
                  onClick={() => handleSelectPlan(DEFAULT_LEGACY_PLAN_ID, 1)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    activePlanId === DEFAULT_LEGACY_PLAN_ID
                      ? 'bg-net-blue text-white border-net-blue'
                      : 'bg-white text-rock-dark border-sea-foam/70'
                  }`}
                >
                  {itineraryPlans.length === 0 ? '每日行程' : '預設行程'}
                </button>
              )}
              {itineraryPlans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => handleSelectPlan(plan.id, 1)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    activePlanId === plan.id
                      ? 'bg-net-blue text-white border-net-blue'
                      : 'bg-white text-rock-dark border-sea-foam/70'
                  }`}
                >
                  {plan.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPlanModal({ open: true, tab: 'manage' })}
                className="shrink-0 px-2.5 py-1.5 rounded-full text-xs bg-white text-net-blue border border-sea-foam/70 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                方案
              </button>
            </div>
            {activePlanId !== null && selectedDay !== null && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {Array.from({ length: daysCount }, (_, i) => i + 1).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDay(d)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                      selectedDay === d
                        ? 'bg-sea-foam text-net-blue border-net-blue/40'
                        : 'bg-white text-rock-dark border-sea-foam/70'
                    }`}
                  >
                    Day {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handleAddDayToCurrentPlan()}
                  className="shrink-0 px-2.5 py-1 rounded-full text-xs bg-white text-net-blue border border-sea-foam/70 inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  天數
                </button>
              </div>
            )}

            <div className="mt-2 bg-white/95 rounded-2xl p-5 border border-sea-foam/70 shadow-card">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-sea-foam text-net-blue flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-rock-dark mb-1">
                    尚未載入 Google Maps 地圖圖資
                  </h3>
                  <p className="text-xs text-sand-ink leading-relaxed">
                    請確認環境變數{' '}
                    <code className="px-1 py-0.5 rounded bg-sea-foam/60 text-net-blue">
                      VITE_GOOGLE_MAPS_API_KEY
                    </code>{' '}
                    已填入且啟用 Maps JavaScript API 與 Places API。下方口袋名單與每日行程仍可正常共編使用。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Draft Map-Click Confirmation Bar (prevents accidental modal popups) */}
      {draftPin && !previewPlace && !selectedPlace && (
        <div className="absolute left-3 right-3 bottom-[68px] z-[25] max-w-lg mx-auto animate-pop-in">
          <div className="bg-white rounded-2xl p-3.5 shadow-float border border-sea-foam/80 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-rock-dark">在此座標新增私房地點？</p>
              <p className="text-[11px] text-sand-ink tabular-nums mt-0.5">
                {draftPin.lat}, {draftPin.lng}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setDraftPin(null)}
                className="px-3 py-2 rounded-xl bg-canvas text-sand-ink text-xs font-medium"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  const coords = draftPin;
                  setDraftPin(null);
                  setPlaceModal({
                    open: true,
                    initial: {
                      lat: coords.lat,
                      lng: coords.lng,
                      googleMapsUrl: buildGoogleMapsSearchUrl('', coords.lat, coords.lng),
                      area: '福岡市區',
                      category: 'other',
                    },
                  });
                }}
                className="px-3.5 py-2 rounded-xl bg-net-blue text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                新增地點
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading Pill while fetching native Google Maps POI details */}
      {loadingPoi && !previewPlace && (
        <div className="absolute left-3 right-3 bottom-[68px] z-[25] max-w-lg mx-auto flex justify-center animate-pop-in">
          <div className="bg-white rounded-full px-4 py-2.5 shadow-float border border-sea-foam/80 inline-flex items-center gap-2 text-xs font-semibold text-net-blue">
            <Loader2 className="w-4 h-4 animate-spin" />
            正在讀取 Google Maps 地點資訊...
          </div>
        </div>
      )}

      {/* Rich Google Maps POI / Search Preview Card */}
      {previewPlace && (
        <div className="absolute left-3 right-3 bottom-[68px] z-[25] max-w-lg mx-auto animate-pop-in">
          <div className="bg-white rounded-2xl p-4 shadow-float border border-sea-foam/80 max-h-[55dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      getCategoryMeta(previewPlace.category).badgeBg
                    } ${getCategoryMeta(previewPlace.category).badgeText}`}
                  >
                    {getCategoryMeta(previewPlace.category).label}
                  </span>
                  <span className="text-[11px] text-sand-ink">{previewPlace.area}</span>
                  {previewPlace.openNow !== undefined && (
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        previewPlace.openNow
                          ? 'bg-sea-foam text-net-blue'
                          : 'bg-terracotta/15 text-terracotta-ink'
                      }`}
                    >
                      {previewPlace.openNow ? '營業中' : '目前已打烊'}
                    </span>
                  )}
                </div>
                <h4 className="text-base font-bold text-rock-dark leading-snug">
                  {previewPlace.name}
                </h4>
                {previewPlace.rating !== undefined && (
                  <div className="flex items-center gap-1 mt-1 text-xs tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[#C99A5B] text-[#C99A5B]" />
                    <span className="font-bold text-rock-dark">
                      {previewPlace.rating.toFixed(1)}
                    </span>
                    {previewPlace.userRatingsTotal !== undefined && (
                      <span className="text-sand-ink">
                        ({previewPlace.userRatingsTotal.toLocaleString()} 則 Google 評價)
                      </span>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewPlace(null);
                  setPreviewHoursExpanded(false);
                }}
                aria-label="關閉預覽"
                className="p-1.5 text-sand-ink hover:text-rock-dark shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewPlace.address && (
              <p className="text-xs text-sand-ink mt-1.5 leading-relaxed">{previewPlace.address}</p>
            )}

            {previewPlace.weekdayHours && previewPlace.weekdayHours.length > 0 && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setPreviewHoursExpanded((v) => !v)}
                  className="text-xs text-net-blue font-medium inline-flex items-center gap-1 hover:underline"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0 text-sea-ink" />
                  <span>{previewHoursExpanded ? '收合營業時間' : '查看營業時間'}</span>
                  {previewHoursExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {previewHoursExpanded && (
                  <ul className="mt-1.5 bg-canvas rounded-xl p-2.5 space-y-1 text-[11px] text-rock-dark/90 tabular-nums">
                    {previewPlace.weekdayHours.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {(previewPlace.phone || isSafeExternalUrl(previewPlace.website)) && (
              <div className="flex items-center gap-3 mt-2 text-xs flex-wrap">
                {previewPlace.phone && (
                  <a
                    href={`tel:${previewPlace.phone}`}
                    className="text-sea-ink hover:text-net-blue inline-flex items-center gap-1 tabular-nums"
                  >
                    <Phone className="w-3 h-3" />
                    {previewPlace.phone}
                  </a>
                )}
                {isSafeExternalUrl(previewPlace.website) && (
                  <a
                    href={previewPlace.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sea-ink hover:text-net-blue inline-flex items-center gap-1"
                  >
                    <Globe className="w-3 h-3" />
                    官方網站
                  </a>
                )}
              </div>
            )}

            <div className="flex gap-2 mt-3 flex-wrap">
              {matchingSavedPlaceForPreview ? (
                <button
                  type="button"
                  onClick={() => selectPin(matchingSavedPlaceForPreview.id)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-net-blue text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  已在口袋名單・檢視詳情
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleQuickAddPreview(previewPlace)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-net-blue text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    加入口袋名單
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaceModal({
                        open: true,
                        initial: { ...previewPlace, bookingUrl: previewPlace.website },
                      });
                      setPreviewPlace(null);
                    }}
                    className="py-2.5 px-3 rounded-xl bg-canvas border border-sea-foam/70 text-rock-dark text-xs font-semibold"
                  >
                    編輯加入
                  </button>
                </>
              )}
              <a
                href={previewPlace.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-3 rounded-xl bg-sea-foam/70 text-net-blue text-xs font-semibold inline-flex items-center gap-1"
              >
                <Navigation className="w-3.5 h-3.5" />
                Google Maps
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Selected Companion Location Card */}
      {selectedMember && selectedMember.location && !previewPlace && !isSheetOpen && (
        <div className="absolute left-3 right-3 bottom-[68px] z-[25] max-w-lg mx-auto animate-pop-in">
          <div className="bg-white rounded-2xl p-4 shadow-float border border-sea-foam/80">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                {selectedMember.photoURL ? (
                  <img
                    src={selectedMember.photoURL}
                    alt={selectedMember.displayName}
                    className="w-11 h-11 rounded-full object-cover border-2 border-sea-foam shrink-0"
                  />
                ) : (
                  <span className="w-11 h-11 rounded-full bg-net-blue text-white font-bold text-base flex items-center justify-center shrink-0">
                    {selectedMember.displayName.slice(0, 1)}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-base font-bold text-rock-dark truncate">
                      {selectedMember.displayName}
                    </h4>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        selectedMember.location.isLive &&
                        locationClockNow - selectedMember.location.updatedAt < 5 * 60 * 1000
                          ? 'bg-net-blue text-white'
                          : 'bg-sea-foam text-net-blue'
                      }`}
                    >
                      {selectedMember.location.isLive &&
                      locationClockNow - selectedMember.location.updatedAt < 5 * 60 * 1000
                        ? '即時位置'
                        : '位置打卡'}
                    </span>
                  </div>
                  <p className="text-xs text-sand-ink mt-0.5 tabular-nums">
                    {formatRelativeTime(selectedMember.location.updatedAt, locationClockNow)}更新
                    {myLocation && selectedMember.uid !== user?.uid
                      ? ` · 距離你 ${formatDistance(
                          distanceMeters(
                            myLocation.lat,
                            myLocation.lng,
                            selectedMember.location.lat,
                            selectedMember.location.lng
                          )
                        )}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMemberUid(null)}
                aria-label="關閉旅伴位置卡"
                className="p-1.5 text-sand-ink hover:text-rock-dark"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedMember.location.statusText && (
              <p className="text-xs text-rock-dark bg-canvas rounded-xl px-3 py-2 mt-2.5">
                「{selectedMember.location.statusText}」
              </p>
            )}

            <div className="flex items-center gap-2 mt-3">
              <a
                href={buildGoogleMapsSearchUrl(
                  '',
                  selectedMember.location.lat,
                  selectedMember.location.lng
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 px-3 rounded-xl bg-net-blue text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                開啟 Google Maps 導航去找他
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setSelectedMemberUid(null);
                  setLocationModalOpen(true);
                }}
                className="py-2.5 px-3 rounded-xl bg-sea-foam/70 text-net-blue text-xs font-semibold shrink-0"
              >
                位置管理
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Place Detail Floating Card (mutually exclusive with open sheet) */}
      {selectedPlace && !previewPlace && !isSheetOpen && (
        <div className="absolute left-3 right-3 bottom-[68px] z-[25] max-w-lg mx-auto animate-pop-in">
          <div className="bg-white rounded-2xl p-4 shadow-float border border-sea-foam/80">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      getCategoryMeta(selectedPlace.category).badgeBg
                    } ${getCategoryMeta(selectedPlace.category).badgeText}`}
                  >
                    {getCategoryMeta(selectedPlace.category).label}
                  </span>
                  <span className="text-[11px] text-sand-ink">{selectedPlace.area}</span>
                  {selectedPlace.isRainyBackup && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-shell-purple/45 text-rock-dark inline-flex items-center gap-1">
                      <CloudRain className="w-3 h-3 text-net-blue" />
                      雨天備案
                    </span>
                  )}
                </div>
                <h4 className="text-base font-bold text-rock-dark truncate">
                  {selectedPlace.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlaceId(null)}
                className="p-1.5 text-sand-ink hover:text-rock-dark"
                aria-label="關閉地點詳情"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedPlace.address && (
              <p className="text-xs text-sand-ink mt-1 line-clamp-1">{selectedPlace.address}</p>
            )}
            {selectedPlace.openingHours && (
              <p className="text-xs text-sand-ink mt-1 flex items-center gap-1 line-clamp-1">
                <Clock className="w-3.5 h-3.5 shrink-0 text-sea-ink" />
                {selectedPlace.openingHours}
              </p>
            )}
            {selectedPlace.notes && (
              <p className="text-xs text-rock-dark bg-canvas rounded-xl px-3 py-2 mt-2 leading-relaxed">
                {selectedPlace.notes}
              </p>
            )}

            <div className="flex items-center gap-2 mt-3 flex-wrap">
              <button
                type="button"
                onClick={() => void handleToggleVote(selectedPlace)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition border tabular-nums ${
                  user && selectedPlace.votes.includes(user.uid)
                    ? 'bg-shell-purple/50 text-rock-dark border-shell-purple'
                    : 'bg-canvas text-sand-ink border-sea-foam/70'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    user && selectedPlace.votes.includes(user.uid)
                      ? 'fill-net-blue text-net-blue'
                      : ''
                  }`}
                />
                想去 {selectedPlace.votes.length}
              </button>

              <button
                type="button"
                onClick={() =>
                  setItineraryModal({
                    open: true,
                    initial: {
                      day: selectedDay ?? 1,
                      placeId: selectedPlace.id,
                    },
                  })
                }
                className="px-3 py-2 rounded-xl bg-net-blue text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                排入行程
              </button>

              <a
                href={
                  isSafeExternalUrl(selectedPlace.googleMapsUrl)
                    ? selectedPlace.googleMapsUrl
                    : buildGoogleMapsSearchUrl(
                        selectedPlace.name,
                        selectedPlace.lat,
                        selectedPlace.lng
                      )
                }
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-sea-foam/70 text-net-blue text-xs font-semibold inline-flex items-center gap-1"
              >
                <Navigation className="w-3.5 h-3.5" />
                導航
                <ExternalLink className="w-3 h-3" />
              </a>

              {isSafeExternalUrl(selectedPlace.bookingUrl) && (
                <a
                  href={selectedPlace.bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-xl bg-shell-purple/40 text-rock-dark text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Globe className="w-3.5 h-3.5 text-net-blue" />
                  訂位／官網
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}

              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setPlaceModal({
                      open: true,
                      initial: selectedPlace,
                      editId: selectedPlace.id,
                    })
                  }
                  className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-net-blue"
                  aria-label="編輯地點"
                  title="編輯地點"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeletePlace(selectedPlace)}
                  className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-terracotta-ink"
                  aria-label="刪除地點"
                  title="刪除地點"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Single-step Toggleable Bottom Sheet (Up / Down) */}
      <section
        aria-label="行程與口袋名單抽屜"
        className={`absolute left-0 right-0 bottom-0 z-20 bg-white rounded-t-[22px] shadow-sheet border-t border-sea-foam/60 flex flex-col transition-all duration-200 max-w-2xl mx-auto overflow-hidden ${sheetHeightClass}`}
      >
        {/* Clean, spacious 56px Sheet Handle Header (never crowds on 360px screens) */}
        <div
          onClick={toggleSheet}
          onTouchStart={handleSheetTouchStart}
          onTouchEnd={handleSheetTouchEnd}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') toggleSheet();
          }}
          className={`px-4 cursor-pointer select-none shrink-0 flex flex-col justify-center ${
            isSheetOpen ? 'h-[60px] border-b border-sea-foam/50' : 'h-[56px]'
          }`}
        >
          <div className="w-9 h-1 rounded-full bg-sand-shell/35 mx-auto mb-1.5" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold text-rock-dark truncate">
                {selectedDay === null
                  ? '口袋名單'
                  : `${activePlanName} · Day ${selectedDay}`}
              </h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-sea-foam/75 text-net-blue font-semibold tabular-nums shrink-0">
                {selectedDay === null ? filteredPlaces.length : dayItems.length} 筆
              </span>
            </div>
            <div
              className="flex items-center gap-1.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {selectedDay === null ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftPin(null);
                    setPlaceModal({ open: true, initial: null });
                  }}
                  className="px-3 py-1.5 rounded-full bg-net-blue text-white text-xs font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setItineraryModal({
                      open: true,
                      initial: { day: selectedDay },
                    })
                  }
                  className="px-3 py-1.5 rounded-full bg-net-blue text-white text-xs font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增行程
                </button>
              )}
              <button
                type="button"
                onClick={toggleSheet}
                className="p-2 rounded-full bg-canvas text-sand-ink hover:text-rock-dark"
                aria-label={isSheetOpen ? '收合清單' : '展開清單'}
              >
                {isSheetOpen ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Sheet Body */}
        {isSheetOpen && (
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
            {selectedDay === null ? (
              <>
                {/* Pocket List Keyword Search + Import Button */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-2 bg-canvas rounded-xl px-3 py-2 border border-sea-foam/60">
                    <Search className="w-3.5 h-3.5 text-sand-ink shrink-0" />
                    <input
                      type="text"
                      value={listKeyword}
                      onChange={(e) => setListKeyword(e.target.value)}
                      placeholder="篩選關鍵字、區域或備註..."
                      className="w-full bg-transparent text-base sm:text-xs text-rock-dark outline-none placeholder:text-sand-ink/80"
                    />
                    {listKeyword && (
                      <button
                        type="button"
                        onClick={() => setListKeyword('')}
                        aria-label="清除關鍵字"
                        className="text-sand-ink"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="shrink-0 px-3 py-2 rounded-xl bg-sea-foam/75 text-net-blue text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-sea-foam transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    匯入收藏
                  </button>
                </div>

                {filteredPlaces.length === 0 ? (
                  <div className="text-center py-8 px-4">
                    <MapPin className="w-8 h-8 text-sea-blue/70 mx-auto mb-2" />
                    <p className="text-sm font-medium text-rock-dark mb-1">
                      尚未有符合條件的口袋地點
                    </p>
                    <p className="text-xs text-sand-ink">
                      使用上方搜尋框找福岡店家，或點擊「匯入收藏」／地圖空白處新增地點！
                    </p>
                  </div>
                ) : (
                  filteredPlaces.map((place) => {
                    const meta = getCategoryMeta(place.category);
                    const voted = Boolean(user && place.votes.includes(user.uid));
                    return (
                      <div
                        key={place.id}
                        onClick={() => {
                          selectPin(place.id);
                          setFocusTarget({
                            lat: place.lat,
                            lng: place.lng,
                            zoom: 15,
                            ts: Date.now(),
                          });
                        }}
                        className={`p-3.5 rounded-2xl border transition cursor-pointer ${
                          selectedPlaceId === place.id
                            ? 'bg-sea-foam/30 border-net-blue/40'
                            : 'bg-canvas border-sea-foam/50 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeBg} ${meta.badgeText}`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-[11px] text-sand-ink">{place.area}</span>
                              {place.isRainyBackup && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-shell-purple/45 text-rock-dark font-medium inline-flex items-center gap-0.5">
                                  <CloudRain className="w-2.5 h-2.5 text-net-blue" />
                                  雨備
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold text-rock-dark truncate">
                              {place.name}
                            </h3>
                            {place.notes && (
                              <p className="text-xs text-sand-ink mt-1 line-clamp-1">
                                {place.notes}
                              </p>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => void handleToggleVote(place)}
                              aria-label="投票想去"
                              className={`px-2 py-1.5 rounded-full text-xs font-semibold tabular-nums inline-flex items-center gap-1 border ${
                                voted
                                  ? 'bg-shell-purple/45 text-rock-dark border-shell-purple'
                                  : 'bg-white text-sand-ink border-sea-foam/70'
                              }`}
                            >
                              <Heart
                                className={`w-3 h-3 ${
                                  voted ? 'fill-net-blue text-net-blue' : ''
                                }`}
                              />
                              {place.votes.length}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setItineraryModal({
                                  open: true,
                                  initial: { day: 1, placeId: place.id },
                                })
                              }
                              className="p-2 rounded-xl bg-white text-net-blue border border-sea-foam/70 hover:bg-sea-foam/50"
                              aria-label="排入行程"
                              title="排入行程"
                            >
                              <CalendarPlus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPlaceModal({
                                  open: true,
                                  initial: place,
                                  editId: place.id,
                                })
                              }
                              className="p-2 rounded-xl bg-white text-sand-ink hover:text-net-blue border border-sea-foam/70"
                              aria-label="編輯地點"
                              title="編輯"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePlace(place)}
                              className="p-2 rounded-xl bg-white text-sand-ink hover:text-terracotta-ink border border-sea-foam/70"
                              aria-label="刪除地點"
                              title="刪除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            ) : dayItems.length === 0 ? (
              <div className="text-center py-8 px-4">
                <CalendarPlus className="w-8 h-8 text-sea-blue/70 mx-auto mb-2" />
                <p className="text-sm font-medium text-rock-dark mb-1">
                  Day {selectedDay} 尚未安排行程
                </p>
                <p className="text-xs text-sand-ink mb-3">
                  從口袋名單挑選景點，或新增班機／交通移動事項。
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setItineraryModal({ open: true, initial: { day: selectedDay } })
                  }
                  className="px-4 py-2 rounded-xl bg-net-blue text-white text-xs font-semibold"
                >
                  + 安排第一個行程
                </button>
              </div>
            ) : (
              <div className="relative space-y-2.5">
                {dayItems.map((item, idx) => {
                  const linkedPlace = item.placeId ? placeById.get(item.placeId) : undefined;
                  const title = linkedPlace?.name ?? item.customTitle ?? '未命名行程';
                  const isLast = idx === dayItems.length - 1;
                  return (
                    <div key={item.id} className="relative flex gap-2.5">
                      {/* Timeline rail + numbered badge */}
                      <div className="flex flex-col items-center shrink-0 pt-3">
                        <div className="w-7 h-7 rounded-full bg-net-blue text-white text-xs font-bold tabular-nums flex items-center justify-center shadow-sm z-10">
                          {idx + 1}
                        </div>
                        {!isLast && (
                          <div className="w-0 flex-1 border-l-2 border-dashed border-net-blue/35 my-1" />
                        )}
                      </div>

                      {/* Itinerary card */}
                      <div
                        onClick={() => {
                          if (linkedPlace) {
                            selectPin(linkedPlace.id);
                            setFocusTarget({
                              lat: linkedPlace.lat,
                              lng: linkedPlace.lng,
                              zoom: 15,
                              ts: Date.now(),
                            });
                          }
                        }}
                        className="flex-1 min-w-0 p-3.5 rounded-2xl bg-canvas border border-sea-foam/60 hover:bg-white transition cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              {item.time && (
                                <span className="text-xs font-bold tabular-nums text-net-blue bg-sea-foam/75 px-2 py-0.5 rounded-md">
                                  {item.time}
                                </span>
                              )}
                              <h3 className="text-sm font-semibold text-rock-dark truncate">
                                {title}
                              </h3>
                            </div>

                            {item.transportNote && (
                              <p className="text-xs text-sand-ink mt-1 flex items-center gap-1">
                                <Train className="w-3.5 h-3.5 text-sea-ink shrink-0" />
                                <span>{item.transportNote}</span>
                              </p>
                            )}

                            <div
                              className="flex items-center gap-2 mt-2 flex-wrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  void updateItinerary(item.id, {
                                    isBooked: !item.isBooked,
                                    updatedBy: currentUserName,
                                    updatedAt: Date.now(),
                                  })
                                }
                                className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 border transition ${
                                  item.isBooked
                                    ? 'bg-sea-foam text-net-blue border-net-blue/30'
                                    : 'bg-white text-sand-ink border-sea-foam/70'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {item.isBooked ? '已預約' : '未預約'}
                              </button>

                              {linkedPlace && (
                                <a
                                  href={
                                    linkedPlace.googleMapsUrl ||
                                    buildGoogleMapsSearchUrl(
                                      linkedPlace.name,
                                      linkedPlace.lat,
                                      linkedPlace.lng
                                    )
                                  }
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] text-net-blue font-medium inline-flex items-center gap-0.5 hover:underline"
                                >
                                  <Navigation className="w-3 h-3" />
                                  導航
                                </a>
                              )}

                              {isSafeExternalUrl(item.bookingUrl || linkedPlace?.bookingUrl) && (
                                <a
                                  href={item.bookingUrl || linkedPlace?.bookingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] font-semibold text-net-blue bg-sea-foam/65 px-2 py-0.5 rounded-full inline-flex items-center gap-1 hover:bg-sea-foam transition"
                                >
                                  <Globe className="w-3 h-3" />
                                  訂位／官網
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          </div>

                          {/* Larger touch targets for reorder / edit / delete */}
                          <div
                            className="flex flex-col items-end gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => void handleReorder(idx, -1)}
                                className="p-2 rounded-xl bg-white border border-sea-foam/70 text-sand-ink hover:text-net-blue disabled:opacity-30"
                                aria-label="上移行程"
                                title="上移"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === dayItems.length - 1}
                                onClick={() => void handleReorder(idx, 1)}
                                className="p-2 rounded-xl bg-white border border-sea-foam/70 text-sand-ink hover:text-net-blue disabled:opacity-30"
                                aria-label="下移行程"
                                title="下移"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setItineraryModal({
                                    open: true,
                                    initial: item,
                                    editId: item.id,
                                  })
                                }
                                className="p-2 rounded-xl bg-white border border-sea-foam/70 text-sand-ink hover:text-net-blue"
                                aria-label="編輯行程"
                                title="編輯行程"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: `移除「${title}」？`,
                                    description: `將從 Day ${selectedDay} 行程表中移除此項目（不會刪除口袋名單中的地點）。`,
                                    confirmLabel: '移除',
                                    destructive: true,
                                  });
                                  if (ok) {
                                    await deleteItinerary(item.id);
                                    showToast({ message: `已從 Day ${selectedDay} 移除`, tone: 'info' });
                                  }
                                }}
                                className="p-2 rounded-xl bg-white border border-sea-foam/70 text-sand-ink hover:text-terracotta-ink"
                                aria-label="移除行程"
                                title="移除行程"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Place Add/Edit Modal */}
      {placeModal.open && (
        <PlaceFormModal
          initialPlace={placeModal.initial}
          isEdit={Boolean(placeModal.editId)}
          onClose={() => {
            setPlaceModal({ open: false });
            setDraftPin(null);
          }}
          onSave={async (data) => {
            try {
              if (placeModal.editId) {
                await updatePlace(placeModal.editId, data);
                showToast({ message: '已更新地點資訊', tone: 'success' });
              } else {
                const createdId = await addPlace({
                  ...data,
                  votes: user ? [user.uid] : [],
                  createdBy: currentUserName,
                  createdAt: Date.now(),
                });
                if (createdId) {
                  selectPin(createdId);
                  setFocusTarget({
                    lat: data.lat,
                    lng: data.lng,
                    zoom: 15,
                    ts: Date.now(),
                  });
                }
                showToast({ message: `已新增「${data.name}」`, tone: 'success' });
              }
            } catch (err) {
              showToast({ message: '儲存地點失敗，請稍後再試', tone: 'error' });
              throw err;
            }
          }}
        />
      )}

      {/* Itinerary Add/Edit Modal */}
      {itineraryModal.open && (
        <ItineraryFormModal
          planName={
            activePlanName ||
            itineraryPlans[0]?.name ||
            '每日行程'
          }
          daysCount={modalDaysCount}
          places={places}
          defaultDay={selectedDay ?? 1}
          initialItem={itineraryModal.initial}
          isEdit={Boolean(itineraryModal.editId)}
          onClose={() => setItineraryModal({ open: false })}
          onSave={async (data) => {
            const targetPlanId =
              activePlanId ?? itineraryPlans[0]?.id ?? DEFAULT_LEGACY_PLAN_ID;
            const targetPlanItems = itinerary.filter(
              (i) => (i.planId ?? DEFAULT_LEGACY_PLAN_ID) === targetPlanId
            );
            try {
              if (itineraryModal.editId) {
                const prevItem = itinerary.find((i) => i.id === itineraryModal.editId);
                const itemPlanId = prevItem?.planId ?? targetPlanId;
                const movedDay = prevItem && prevItem.day !== data.day;
                const nextOrder = movedDay
                  ? itinerary
                      .filter(
                        (i) =>
                          (i.planId ?? DEFAULT_LEGACY_PLAN_ID) === itemPlanId &&
                          i.day === data.day
                      )
                      .reduce((m, i) => Math.max(m, i.order), -1) + 1
                  : prevItem?.order ?? 0;

                await updateItinerary(itineraryModal.editId, {
                  ...data,
                  planId: itemPlanId,
                  order: nextOrder,
                  updatedBy: currentUserName,
                  updatedAt: Date.now(),
                });
                if (movedDay) {
                  setActivePlanId(itemPlanId);
                  setSelectedDay(data.day);
                  setDayBoundsTrigger((t) => t + 1);
                  showToast({ message: `已移至 Day ${data.day}`, tone: 'success' });
                } else {
                  showToast({ message: '已更新行程項目', tone: 'success' });
                }
              } else {
                const existingDayItems = targetPlanItems.filter((i) => i.day === data.day);
                const nextOrder =
                  existingDayItems.reduce((m, i) => Math.max(m, i.order), -1) + 1;
                await addItinerary({
                  ...data,
                  planId: targetPlanId,
                  order: nextOrder,
                  updatedBy: currentUserName,
                  updatedAt: Date.now(),
                });
                setActivePlanId(targetPlanId);
                setSelectedDay(data.day);
                setDayBoundsTrigger((t) => t + 1);
                showToast({ message: `已排入 Day ${data.day}`, tone: 'success' });
              }
            } catch (err) {
              showToast({ message: '儲存行程失敗，請稍後再試', tone: 'error' });
              throw err;
            }
          }}
        />
      )}

      {/* Multi-Plan Itinerary Manager & JSON Importer */}
      {planModal.open && (
        <ItineraryPlanModal
          plans={itineraryPlans}
          hasLegacyItems={hasLegacyItems}
          activePlanId={activePlanId}
          places={places}
          itinerary={itinerary}
          currentUserName={currentUserName}
          currentUserUid={user?.uid}
          initialTab={planModal.tab}
          onSelectPlan={(pid, day) => handleSelectPlan(pid, day ?? 1)}
          onCreatePlan={async (data) => {
            const id = await addItineraryPlan(data);
            showToast({ message: `已建立行程方案「${data.name}」`, tone: 'success' });
            return id;
          }}
          onUpdatePlan={async (id, data) => {
            await updateItineraryPlan(id, data);
            showToast({ message: '已更新行程方案', tone: 'success' });
          }}
          onDeletePlan={handleDeletePlan}
          onDuplicatePlan={handleDuplicatePlan}
          onImported={(newPlanId, summary) => {
            handleSelectPlan(newPlanId, 1);
            openSheet();
            showToast({ message: summary, tone: 'success' });
          }}
          onClose={() => setPlanModal({ open: false, tab: 'manage' })}
        />
      )}

      {/* Companion Live Location & Check-in Modal */}
      {locationModalOpen && (
        <LocationShareModal
          currentUserUid={user?.uid}
          membersWithLocation={membersWithLocation}
          now={locationClockNow}
          isLiveSharing={isLiveSharing}
          isCheckingIn={isCheckingIn}
          statusDraft={statusDraft}
          onStatusDraftChange={setStatusDraft}
          onToggleLive={handleToggleLiveSharing}
          onCheckInOnce={handleCheckInOnce}
          onClearMyLocation={handleClearMyLocation}
          onFocusMember={selectMemberPin}
          onClose={() => setLocationModalOpen(false)}
        />
      )}

      {/* Import Google Maps Saved Places Modal */}
      {importModalOpen && (
        <ImportPlacesModal
          existingPlaces={places}
          currentUserName={currentUserName}
          currentUserUid={user?.uid}
          onBatchAddPlaces={batchAddPlaces}
          onClose={() => setImportModalOpen(false)}
        />
      )}
    </div>
  );
}
