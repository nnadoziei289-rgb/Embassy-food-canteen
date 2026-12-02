import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Clock,
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Route as RouteIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RESTAURANT_INFO } from '../data/embassyData';

const OSOGBO_HUB_QUERIES = [
  { id: 'oke-fia', label: 'Oke-Fia Roundabout', query: 'Oke-Fia Roundabout, Osogbo, Osun State, Nigeria' },
  { id: 'station-rd', label: 'Station Road', query: 'Station Road, Osogbo, Osun State, Nigeria' },
  { id: 'dada-estate', label: 'Dada Estate', query: 'Dada Estate, Osogbo, Osun State, Nigeria' },
  { id: 'old-garage', label: 'Old Garage', query: 'Old Garage, Osogbo, Osun State, Nigeria' },
];

// Country-level initial viewport prior to live Places API (New) lookup
const NIGERIA_INITIAL_CENTER = { lat: 9.082, lng: 8.6753 };

interface ResolvedDestination {
  location: google.maps.LatLngLiteral;
  displayName: string;
  formattedAddress: string;
  googleMapsURI: string;
}

interface RouteSummary {
  distanceText: string;
  durationText: string;
  originLabel: string;
}

function isQuotaError(err: unknown): boolean {
  const text = String(err || '').toUpperCase();
  return (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('429')
  );
}

function formatDistanceMeters(meters?: number | null): string {
  if (!meters || meters <= 0) return 'Nearby in Osogbo';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDurationSeconds(duration?: string | number | null): string {
  if (typeof duration === 'number' && duration > 0) {
    return `${Math.max(1, Math.round(duration / 60))} mins drive`;
  }
  if (typeof duration === 'string') {
    const secs = Number.parseInt(duration.replace(/[^\d]/g, ''), 10);
    if (Number.isFinite(secs) && secs > 0) {
      return `${Math.max(1, Math.round(secs / 60))} mins drive`;
    }
  }
  return 'Live route active';
}

function MapDirectionsInner() {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const [destination, setDestination] = useState<ResolvedDestination | null>(null);
  const [originCoords, setOriginCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [originLabel, setOriginLabel] = useState<string>('');
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState('');
  const [loadingRoute, setLoadingRoute] = useState(false);

  const [addressQuery, setAddressQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  // Resolve Embassy Food Canteen via Places API (New) Text Search (no LLM-hardcoded coords)
  useEffect(() => {
    if (!placesLib || !map) return;
    let cancelled = false;

    const resolveDestination = async () => {
      try {
        const queries = [
          'Embassy Food Canteen, Jaleyemi, Osogbo, Nigeria',
          'Jaleyemi Junction, Osogbo, Osun State, Nigeria',
        ];
        for (const textQuery of queries) {
          const { places } = await placesLib.Place.searchByText({
            textQuery,
            fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
            region: 'NG',
          });
          if (cancelled) return;
          const top = places?.[0];
          if (top?.location) {
            const loc = {
              lat: top.location.lat(),
              lng: top.location.lng(),
            };
            setDestination({
              location: loc,
              displayName: top.displayName || RESTAURANT_INFO.name,
              formattedAddress: top.formattedAddress || RESTAURANT_INFO.address,
              googleMapsURI:
                top.googleMapsURI ||
                'https://www.google.com/maps/search/?api=1&query=Embassy+Food+Canteen+Jaleyemi+Osogbo+Nigeria',
            });
            map.panTo(loc);
            map.setZoom(16);
            return;
          }
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setRouteError('Unable to load live map marker right now.');
      }
    };

    void resolveDestination();
    return () => {
      cancelled = true;
    };
  }, [placesLib, map]);

  // Fetch address autocomplete suggestions via Places API (New)
  useEffect(() => {
    if (!placesLib || addressQuery.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const request: google.maps.places.AutocompleteRequest = {
          input: addressQuery.trim(),
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['NG'],
          locationBias: destination?.location
            ? { center: destination.location, radius: 25000 }
            : undefined,
        };
        const { suggestions: results } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
        if (!cancelled) {
          setSuggestions(results || []);
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled) setSuggestions([]);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addressQuery, placesLib, destination]);

  // Compute driving route whenever originCoords & destination change using Routes API Route class
  useEffect(() => {
    if (!routesLib || !map || !destination || !originCoords) return;
    let cancelled = false;

    const computeDrivingRoute = async () => {
      setLoadingRoute(true);
      setRouteError('');
      try {
        for (const existing of polylinesRef.current) {
          existing.setMap(null);
        }
        polylinesRef.current = [];

        const request: google.maps.routes.ComputeRoutesRequest = {
          origin: originCoords,
          destination: destination.location,
          travelMode: 'DRIVING',
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
          language: 'en',
          region: 'NG',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        };

        const response = await routesLib.Route.computeRoutes(request);
        if (cancelled) return;

        const bestRoute = response.routes?.[0];

        if (!bestRoute) {
          setRouteError('No driving route returned for this starting point.');
          return;
        }

        const created = bestRoute.createPolylines({
          polylineOptions: {
            geodesic: true,
            strokeColor: '#0E5A36',
            strokeOpacity: 0.92,
            strokeWeight: 5,
            map,
          },
        });
        polylinesRef.current = created;

        if (bestRoute.viewport) {
          map.fitBounds(bestRoute.viewport, 48);
        } else {
          const bounds = new google.maps.LatLngBounds();
          bounds.extend(originCoords);
          bounds.extend(destination.location);
          map.fitBounds(bounds, 48);
        }

        setRouteSummary({
          distanceText: formatDistanceMeters(bestRoute.distanceMeters),
          durationText: formatDurationSeconds(
            bestRoute.durationMillis ? bestRoute.durationMillis / 1000 : null
          ),
          originLabel,
        });
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled) {
          setRouteError('Unable to calculate driving route right now. Use Open in Google Maps.');
        }
      } finally {
        if (!cancelled) setLoadingRoute(false);
      }
    };

    void computeDrivingRoute();

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, destination, originCoords, originLabel]);

  // Cleanup polylines on unmount
  useEffect(() => {
    return () => {
      for (const existing of polylinesRef.current) {
        existing.setMap(null);
      }
      polylinesRef.current = [];
    };
  }, []);

  const handleSelectHub = useCallback(
    async (hub: (typeof OSOGBO_HUB_QUERIES)[number]) => {
      if (!placesLib) return;
      setLoadingRoute(true);
      setRouteError('');
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: hub.query,
          fields: ['location', 'displayName'],
          region: 'NG',
        });
        const top = places?.[0];
        if (!top?.location) {
          setRouteError(`Could not locate ${hub.label} right now.`);
          setLoadingRoute(false);
          return;
        }
        setOriginLabel(hub.label);
        setOriginCoords({
          lat: top.location.lat(),
          lng: top.location.lng(),
        });
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setRouteError('Unable to load route starting point.');
        setLoadingRoute(false);
      }
    },
    [placesLib]
  );

  const handleSelectSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;
    try {
      const place = prediction.toPlace();
      await place.fetchFields({ fields: ['location', 'formattedAddress', 'displayName'] });
      sessionTokenRef.current = null;
      setSuggestions([]);
      if (place.location) {
        const label = place.displayName || place.formattedAddress || addressQuery;
        setAddressQuery(label);
        setOriginLabel(label);
        setOriginCoords({
          lat: place.location.lat(),
          lng: place.location.lng(),
        });
      }
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setRouteError('Unable to resolve selected address.');
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setRouteError('GPS location is not supported in this browser.');
      return;
    }
    setLoadingRoute(true);
    setRouteError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOriginLabel('Your Current Location');
        setOriginCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        setLoadingRoute(false);
        setRouteError('Location permission denied. Pick an Osogbo landmark or type an address.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const externalDirectionsUrl = destination
    ? `https://www.google.com/maps/dir/?api=1&destination=${destination.location.lat},${destination.location.lng}`
    : 'https://www.google.com/maps/search/?api=1&query=Embassy+Food+Canteen+Jaleyemi+Osogbo+Nigeria';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch min-w-0">
      {/* Left Interactive Directions Controls */}
      <div className="lg:col-span-5 border-t border-[#F4A24B]/45 pt-6 flex flex-col justify-between gap-5 min-w-0">
        <div className="space-y-4 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#6FD09C]">
            <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Interactive Jaleyemi Map &amp; Route Finder</span>
          </div>

          <div className="min-w-0">
            <h3 className="font-display text-xl font-semibold text-white break-words">
              {destination?.displayName || RESTAURANT_INFO.name}
            </h3>
            <p className="text-xs text-[#D6CFC9] mt-1 leading-relaxed break-words">
              {destination?.formattedAddress || RESTAURANT_INFO.address}
            </p>
          </div>

          {/* Search Origin Input with Places API (New) Autocomplete */}
          <div className="relative min-w-0">
            <label htmlFor="osogbo-origin-input" className="block text-xs text-[#D6CFC9] mb-1.5">
              Preview driving route from your Osogbo location:
            </label>
            <div className="flex gap-2 min-w-0">
              <input
                id="osogbo-origin-input"
                type="text"
                value={addressQuery}
                onChange={(e) => setAddressQuery(e.target.value)}
                placeholder="Type street or landmark in Osogbo..."
                className="flex-1 min-w-0 px-0 py-2 min-h-[44px] rounded-none bg-transparent border-0 border-b border-white/30 text-xs sm:text-sm text-white placeholder:text-[#968E87] focus:outline-none focus:border-[#F4A24B]"
              />
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                title="Use My Current Location"
                aria-label="Use my current location"
                className="px-3 py-2 min-h-[44px] rounded-lg bg-[#0E5A36]/55 hover:bg-[#0E5A36]/80 border border-[#6FD09C]/35 text-white text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#6FD09C]" />
                <span className="hidden sm:inline">GPS</span>
              </button>
            </div>

            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-1 z-30 rounded-lg bg-[#1B1715] border border-white/20 shadow-xl divide-y divide-white/10 max-h-48 overflow-y-auto">
                {suggestions.map((s, idx) => {
                  const text = s.placePrediction?.text?.text;
                  if (!text) return null;
                  return (
                    <button
                      key={`${s.placePrediction?.placeId || idx}`}
                      type="button"
                      onClick={() => handleSelectSuggestion(s)}
                      className="w-full text-left px-3 py-2 text-xs text-[#F5EFE9] hover:bg-white/10 cursor-pointer"
                    >
                      {text}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Osogbo Hub Buttons */}
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#F4A24B] mb-2">
              Quick Osogbo Routes
            </p>
            <div className="grid grid-cols-2 gap-2">
              {OSOGBO_HUB_QUERIES.map((hub) => {
                const active = originLabel === hub.label;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => handleSelectHub(hub)}
                    className={`px-3 py-2 min-h-[44px] rounded-[10px] border text-xs font-medium text-left transition-colors duration-150 ease-out cursor-pointer ${
                      active
                        ? 'bg-[#6FD09C] border-[#6FD09C] text-[#1D1917] font-semibold'
                        : 'bg-transparent border-white/20 text-[#E5DFDA] hover:border-[#F4A24B]/60 hover:bg-white/10'
                    }`}
                  >
                    {hub.label}
                  </button>
                );
              })}
            </div>
          </div>

          {loadingRoute && (
            <p className="text-xs text-[#F09A3E]">Computing live Osogbo driving route...</p>
          )}

          {routeError && (
            <p role="alert" className="text-xs text-[#FCA5A5] bg-red-950/40 border border-red-400/30 rounded-lg px-3 py-2">
              {routeError}
            </p>
          )}

          {routeSummary && (
            <div className="p-3.5 rounded-lg bg-[#0E5A36]/25 border border-[#6FD09C]/35 space-y-1 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#6FD09C]">
                <RouteIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>From {routeSummary.originLabel}</span>
              </div>
              <div className="flex items-center gap-3 text-white tabular-nums pt-0.5">
                <span>{routeSummary.distanceText}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#F09A3E]" aria-hidden="true" />
                  {routeSummary.durationText}
                </span>
              </div>
            </div>
          )}
        </div>

        <a
          href={externalDirectionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-2.5 px-4 min-h-[44px] rounded-lg bg-[#B81D2B] hover:bg-[#961522] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Navigation className="w-4 h-4" aria-hidden="true" />
          <span>Turn-by-Turn Directions in Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Right Interactive Map Container (explicit height required by CF2) */}
      <div className="lg:col-span-7 rounded-[10px] overflow-hidden border border-white/15 h-[360px] sm:h-[420px] relative bg-[#14110F]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={NIGERIA_INITIAL_CENTER}
          defaultZoom={6}
          gestureHandling="cooperative"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={() => setInfoOpen(false)}
          className="w-full h-full"
        >
          {destination && (
            <AdvancedMarker
              ref={markerRef}
              position={destination.location}
              title={destination.displayName}
              onClick={() => setInfoOpen((prev) => !prev)}
            >
              <Pin background="#B81D2B" borderColor="#7E101A" glyphColor="#FFFBF5" scale={1.15} />
            </AdvancedMarker>
          )}

          {originCoords && (
            <AdvancedMarker position={originCoords} title={originLabel || 'Origin'}>
              <Pin background="#0E5A36" borderColor="#0A4328" glyphColor="#FFFBF5" scale={0.95} />
            </AdvancedMarker>
          )}

          {destination && infoOpen && marker && (
            <InfoWindow anchor={marker} maxWidth={250} onCloseClick={() => setInfoOpen(false)}>
              <div className="p-1 text-[#1B1715] space-y-1">
                <p className="font-semibold text-sm">{destination.displayName}</p>
                <p className="text-xs text-[#574D47]">{destination.formattedAddress}</p>
                <a
                  href={destination.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-semibold text-[#0E5A36] underline"
                >
                  View Place Details
                </a>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    </div>
  );
}

export default function JaleyemiMapSection() {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

  if (!apiKey) {
    return (
      <div className="border-t border-white/25 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B5ACA5] inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Jaleyemi Junction Map</span>
          </p>
          <p className="text-sm text-[#E5DFDA]">
            {RESTAURANT_INFO.address} — Opposite Jaleyemi Hospital, Osogbo.
          </p>
        </div>
        <a
          href="https://www.google.com/maps/search/?api=1&query=Embassy+Food+Canteen+Jaleyemi+Osogbo+Nigeria"
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2.5 min-h-[44px] rounded-lg bg-[#B81D2B] text-white text-xs font-medium inline-flex items-center gap-2 shrink-0 hover:bg-[#961522]"
        >
          <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Open in Google Maps</span>
        </a>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['marker', 'places', 'routes']} language="en" region="NG">
      <MapDirectionsInner />
    </APIProvider>
  );
}
