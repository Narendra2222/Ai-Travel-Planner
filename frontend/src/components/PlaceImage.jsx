import { useEffect, useRef, useState } from 'react';
import { Compass, Images } from 'lucide-react';
import {
  getCachedPlaceImage,
  isValidPlaceImageUrl,
  resolvePlaceImage,
} from '../utils/placeImage';
import { usePlaceGallery } from '../context/PlaceGalleryContext';

/**
 * Reusable photo component for Explore Places & Trip views:
 * 1) Uses valid curated URL immediately.
 * 2) Falls back to Wikipedia REST Summary / MediaWiki pageimages (1200px) with caching.
 * 3) Displays a shimmer skeleton while loading and a deep-teal compass gradient on failure.
 * 4) When enableGallery is true, clicking opens the reference photo gallery popup.
 */
export default function PlaceImage({
  src,
  name = '',
  country = '',
  state = '',
  alt,
  className = '',
  imgClassName = '',
  aspectClass = 'aspect-[4/3]',
  compact = false,
  loading = 'lazy',
  enableGallery = false,
  mapsUrl = null,
}) {
  const { openGallery } = usePlaceGallery();
  const curatedValid = isValidPlaceImageUrl(src) ? src.trim() : null;

  const [resolvedUrl, setResolvedUrl] = useState(() => {
    if (curatedValid) return curatedValid;
    const cached = getCachedPlaceImage(name, country, state);
    return cached || null;
  });
  const [triedCurated, setTriedCurated] = useState(Boolean(curatedValid));
  const [triedWiki, setTriedWiki] = useState(() => {
    if (curatedValid) return false;
    return getCachedPlaceImage(name, country, state) !== undefined;
  });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [failedAll, setFailedAll] = useState(() => {
    if (curatedValid) return false;
    const cached = getCachedPlaceImage(name, country, state);
    return cached === null;
  });
  const imgRef = useRef(null);

  // Reset cleanly when the place or curated URL changes
  useEffect(() => {
    const valid = isValidPlaceImageUrl(src) ? src.trim() : null;
    if (valid) {
      setResolvedUrl(valid);
      setTriedCurated(true);
      setTriedWiki(false);
      setImgLoaded(false);
      setFailedAll(false);
      return;
    }

    const cached = getCachedPlaceImage(name, country, state);
    setTriedCurated(false);
    setImgLoaded(false);
    if (cached !== undefined) {
      setResolvedUrl(cached || null);
      setTriedWiki(true);
      setFailedAll(cached === null);
    } else {
      setResolvedUrl(null);
      setTriedWiki(false);
      setFailedAll(false);
    }
  }, [src, name, country, state]);

  // Handle browser-cached images that finish before onLoad listener fires
  useEffect(() => {
    const el = imgRef.current;
    if (resolvedUrl && el && el.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    }
  }, [resolvedUrl]);

  // Fetch Wikipedia photo whenever we don't yet have a valid URL to display
  useEffect(() => {
    if (resolvedUrl || triedWiki || failedAll || !name?.trim()) return;
    let cancelled = false;

    resolvePlaceImage(name, country, state).then((wikiUrl) => {
      if (cancelled) return;
      setTriedWiki(true);
      if (wikiUrl) {
        setResolvedUrl(wikiUrl);
      } else {
        setFailedAll(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [resolvedUrl, triedWiki, failedAll, name, country, state]);

  const handleImgError = () => {
    setImgLoaded(false);
    if (triedCurated && !triedWiki) {
      // Curated URL broke — fall through to Wikipedia lookup
      setTriedCurated(false);
      setResolvedUrl(null);
      return;
    }
    setResolvedUrl(null);
    setFailedAll(true);
  };

  const showShimmer = !failedAll && (!resolvedUrl || !imgLoaded);
  const canOpenGallery = enableGallery && Boolean(name?.trim());

  const handleOpenGallery = (e) => {
    if (!canOpenGallery) return;
    e.preventDefault();
    e.stopPropagation();
    openGallery({
      name,
      country,
      state,
      initialUrl: resolvedUrl || curatedValid || null,
      mapsUrl,
    });
  };

  return (
    <div
      onClick={canOpenGallery ? handleOpenGallery : undefined}
      role={canOpenGallery ? 'button' : undefined}
      tabIndex={canOpenGallery ? 0 : undefined}
      aria-label={canOpenGallery ? `View reference photos for ${name}` : undefined}
      onKeyDown={
        canOpenGallery
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') handleOpenGallery(e);
            }
          : undefined
      }
      title={canOpenGallery ? `Click to view reference photos of ${name}` : undefined}
      className={`relative w-full overflow-hidden bg-[#0B3A36] ${
        canOpenGallery ? 'group/img cursor-zoom-in' : ''
      } ${aspectClass} ${className}`}
    >
      {showShimmer && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-br from-[#EAF4F2] via-[#E8E4DC] to-[#D2E7E3]"
        />
      )}

      {resolvedUrl && !failedAll && (
        <img
          ref={imgRef}
          src={resolvedUrl}
          alt={alt || `${name}${country ? `, ${country}` : ''}`}
          loading={loading}
          onLoad={() => setImgLoaded(true)}
          onError={handleImgError}
          className={`h-full w-full object-cover transition-opacity duration-500 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          } ${imgClassName}`}
        />
      )}

      {failedAll && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#0D5C54] via-[#0B4A44] to-[#0B3A36] px-3 text-center text-white/90">
          <Compass className={compact ? 'h-5 w-5 text-[#BFE2DC]' : 'h-9 w-9 text-[#BFE2DC]'} />
          {!compact && name && (
            <span className="line-clamp-2 text-sm font-semibold tracking-tight text-white/95">
              {name}
            </span>
          )}
        </div>
      )}

      {canOpenGallery && !compact && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#0F172A]/60 px-2.5 py-1 text-[11px] font-semibold text-white opacity-90 backdrop-blur-md transition group-hover/img:bg-[#0D5C54]/90 sm:opacity-0 sm:group-hover/img:opacity-100"
        >
          <Images className="h-3 w-3" /> Photos
        </span>
      )}
    </div>
  );
}
