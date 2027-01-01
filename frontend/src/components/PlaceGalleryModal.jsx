import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Images,
  Loader2,
  MapPin,
  X,
} from 'lucide-react';
import { fetchPlaceGallery, isValidPlaceImageUrl } from '../utils/placeImage';
import { buildGoogleMapsPlaceUrl } from '../utils/mapUtils';

/**
 * Full-screen reference photo gallery lightbox popup for any destination,
 * landmark, temple, beach, or itinerary stop.
 */
export default function PlaceGalleryModal({ open, place, onClose }) {
  const initialPhotos = useMemo(() => {
    if (!place?.initialUrl || !isValidPlaceImageUrl(place.initialUrl)) return [];
    return [
      {
        url: place.initialUrl.trim(),
        title: place.name,
        source: 'Featured',
      },
    ];
  }, [place?.initialUrl, place?.name]);

  const [photos, setPhotos] = useState(initialPhotos);
  const [wikiUrl, setWikiUrl] = useState(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [imgLoaded, setImgLoaded] = useState(false);
  const thumbRefs = useRef([]);

  const mapsUrl =
    place?.mapsUrl ||
    buildGoogleMapsPlaceUrl(place?.name || '', null, null, place?.state || '', place?.country || '');

  // Fetch multi-photo reference gallery (Wikimedia Commons + Wikipedia)
  useEffect(() => {
    if (!open || !place?.name) return undefined;
    let active = true;
    setLoading(true);
    setPhotos(initialPhotos);
    setActiveIdx(0);
    setWikiUrl(null);

    fetchPlaceGallery(place.name, place.country, place.state, place.initialUrl)
      .then((result) => {
        if (!active) return;
        const list = Array.isArray(result?.photos) ? result.photos : [];
        if (list.length > 0) {
          setPhotos(list);
          setActiveIdx(0);
        } else if (initialPhotos.length > 0) {
          setPhotos(initialPhotos);
        }
        setWikiUrl(result?.wikiUrl || null);
      })
      .catch(() => {
        // Keep initial photo cleanly if network gallery fetch fails
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, place?.name, place?.country, place?.state, place?.initialUrl, initialPhotos]);

  // Reset image fade state whenever selected photo changes
  const safeIdx = photos.length === 0 ? 0 : Math.min(activeIdx, photos.length - 1);
  const current = photos[safeIdx] || null;
  useEffect(() => {
    if (safeIdx !== activeIdx) {
      setActiveIdx(safeIdx);
    }
  }, [safeIdx, activeIdx]);

  useEffect(() => {
    setImgLoaded(false);
    const el = thumbRefs.current[safeIdx];
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [safeIdx, current?.url]);

  // Keyboard navigation + Escape close + lock body scroll while open
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        setActiveIdx((i) => (i + 1) % photos.length);
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        setActiveIdx((i) => (i - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, photos.length]);

  if (!open || !place) return null;

  const handlePrev = () => {
    if (photos.length <= 1) return;
    setActiveIdx((i) => (i - 1 + photos.length) % photos.length);
  };

  const handleNext = () => {
    if (photos.length <= 1) return;
    setActiveIdx((i) => (i + 1) % photos.length);
  };

  const removePhotoByUrl = (failedUrl) => {
    if (!failedUrl) return;
    setPhotos((prev) => prev.filter((p) => p.url !== failedUrl));
  };

  const handleMainImageError = () => {
    if (current?.url) removePhotoByUrl(current.url);
  };

  const subtitle = [place.state, place.country].filter(Boolean).join(', ');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Reference photos for ${place.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex flex-col justify-between bg-[#0B1220]/90 p-3 backdrop-blur-md sm:p-5"
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0F172A]/75 px-3.5 py-2.5 text-white shadow-lg sm:px-4"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0D5C54] text-white">
            <Images className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-bold text-white sm:text-base">
              {place.name}
            </h2>
            <p className="truncate text-[11px] text-white/70">
              {subtitle || 'Reference photos'}
              {photos.length > 0 ? ` · ${safeIdx + 1} / ${photos.length}` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden h-8 items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 sm:inline-flex"
            >
              <MapPin className="h-3.5 w-3.5 text-[#BFE2DC]" /> Maps
            </a>
          )}
          {wikiUrl && (
            <a
              href={wikiUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden h-8 items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 sm:inline-flex"
            >
              Wikipedia <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo gallery"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/25"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Photo Stage */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative mx-auto my-3 flex min-h-0 w-full max-w-5xl flex-1 items-center justify-center"
      >
        {photos.length > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous photo"
            className="absolute left-1 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#0F172A]/75 text-white shadow-lg backdrop-blur-sm transition hover:bg-[#0D5C54] active:scale-95 sm:left-3 sm:h-11 sm:w-11"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div className="relative flex h-full max-h-[64vh] w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#0F172A]/60">
          {current ? (
            <>
              {!imgLoaded && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="h-7 w-7 animate-spin text-[#BFE2DC]" />
                </div>
              )}
              <img
                key={current.url}
                src={current.url}
                alt={current.title || place.name}
                onLoad={() => setImgLoaded(true)}
                onError={handleMainImageError}
                className={`max-h-[64vh] w-full object-contain transition-opacity duration-300 ${
                  imgLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </>
          ) : loading ? (
            <div className="flex flex-col items-center gap-2 py-16 text-white/80">
              <Loader2 className="h-7 w-7 animate-spin text-[#BFE2DC]" />
              <span className="text-xs font-medium">Loading reference photos...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-white/80">
              <Images className="h-9 w-9 text-[#BFE2DC]/70" />
              <p className="text-sm font-semibold text-white">No extra reference photos found</p>
              <p className="text-xs text-white/65">
                Open Google Maps to explore street views and traveler photos of {place.name}.
              </p>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0D5C54] px-4 text-xs font-semibold text-white hover:bg-[#09423C]"
              >
                <MapPin className="h-3.5 w-3.5" /> Open in Google Maps
              </a>
            </div>
          )}

          {loading && photos.length > 0 && (
            <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-sm">
              <Loader2 className="h-3 w-3 animate-spin text-[#BFE2DC]" /> Loading more...
            </span>
          )}
        </div>

        {photos.length > 1 && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next photo"
            className="absolute right-1 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#0F172A]/75 text-white shadow-lg backdrop-blur-sm transition hover:bg-[#0D5C54] active:scale-95 sm:right-3 sm:h-11 sm:w-11"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Caption + Thumbnail Strip */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto w-full max-w-5xl space-y-2.5 rounded-2xl border border-white/10 bg-[#0F172A]/75 px-3.5 py-2.5 text-white shadow-lg sm:px-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold text-white">
              {current?.title || place.name}
            </span>
            {current?.source && (
              <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#BFE2DC]">
                {current.source}
                {current.year ? ` · ${current.year}` : ''}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {current?.url && (
              <a
                href={current.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BFE2DC] hover:underline"
              >
                Full photo <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/85 hover:underline sm:hidden"
            >
              Maps <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {photos.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {photos.map((photo, idx) => {
              const active = idx === safeIdx;
              return (
                <button
                  key={`${photo.url}-${idx}`}
                  ref={(el) => {
                    thumbRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-label={`View photo ${idx + 1}: ${photo.title || place.name}`}
                  className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition sm:h-14 sm:w-20 ${
                    active
                      ? 'border-[#5EEAD4] opacity-100 ring-2 ring-[#5EEAD4]/40'
                      : 'border-transparent opacity-60 hover:opacity-95'
                  }`}
                >
                  <img
                    src={photo.url}
                    alt=""
                    loading="lazy"
                    onError={() => removePhotoByUrl(photo.url)}
                    className="h-full w-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
