'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  Film,
  Image as ImageIcon,
  Play,
  X,
} from 'lucide-react';
import {
  buildEquipmentMediaList,
  getDefaultEquipmentImagePath,
  type EquipmentCategory,
  type EquipmentMediaRow,
  type ResolvedEquipmentMedia,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { getPublicSupabaseUrl } from '@/lib/equipment-media';

interface VideoPlayerFrameProps {
  item: ResolvedEquipmentMedia;
  title: string;
  autoPlay?: boolean;
  className?: string;
}

function VideoPlayerFrame({
  item,
  title,
  autoPlay = false,
  className = 'w-full h-full',
}: VideoPlayerFrameProps) {
  if (item.youtubeId) {
    const src = `https://www.youtube-nocookie.com/embed/${item.youtubeId}?rel=0${autoPlay ? '&autoplay=1' : ''}`;
    return (
      <iframe
        src={src}
        title={`${title} video`}
        className={`${className} border-0`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
      />
    );
  }

  return (
    <video
      key={item.url}
      src={item.url}
      controls
      playsInline
      autoPlay={autoPlay}
      preload="metadata"
      className={`${className} bg-black object-contain`}
    >
      Your browser does not support video playback.
    </video>
  );
}

interface EquipmentMediaGalleryProps {
  equipmentId: string;
  category: EquipmentCategory;
  title: string;
  brandModel: string;
  horsepower: number | null;
  condition: string;
  serviceRadiusKm: number;
  mediaRows?: readonly EquipmentMediaRow[] | null;
  supabaseUrl?: string | null;
}

export function EquipmentMediaGallery({
  equipmentId,
  category,
  title,
  brandModel,
  horsepower,
  condition,
  serviceRadiusKm,
  mediaRows,
  supabaseUrl,
}: EquipmentMediaGalleryProps) {
  const fallbackImg = getDefaultEquipmentImagePath(category);
  const resolvedUrl = supabaseUrl ?? getPublicSupabaseUrl();
  const mediaList = useMemo(
    () => buildEquipmentMediaList(category, equipmentId, mediaRows, resolvedUrl),
    [category, equipmentId, mediaRows, resolvedUrl]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  const safeIndex = activeIndex >= mediaList.length ? 0 : activeIndex;
  const activeItem = mediaList[safeIndex]!;
  const videoItems = useMemo(
    () => mediaList.map((m, idx) => ({ item: m, idx })).filter((x) => x.item.mediaType === 'video'),
    [mediaList]
  );
  const photoCount = mediaList.filter((m) => m.mediaType === 'image').length;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + mediaList.length) % mediaList.length);
  };
  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % mediaList.length);
  };

  return (
    <div className="space-y-3">
      {/* Main Stage */}
      <div
        className="relative overflow-hidden rounded-xl border aspect-[16/10] sm:aspect-[16/9]"
        style={{ backgroundColor: colors.forest900, borderColor: colors.sage200 }}
      >
        {activeItem.mediaType === 'video' ? (
          <VideoPlayerFrame item={activeItem} title={title} className="w-full h-full" />
        ) : (
          <img
            src={brokenIds[activeItem.id] ? fallbackImg : activeItem.url}
            alt={`${title} — ${brandModel}`}
            referrerPolicy="no-referrer"
            onError={() => setBrokenIds((prev) => ({ ...prev, [activeItem.id]: true }))}
            className="h-full w-full object-cover"
          />
        )}

        {/* Top-right controls: quick video jump + fullscreen */}
        <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
          {videoItems.length > 0 && activeItem.mediaType !== 'video' && (
            <button
              type="button"
              onClick={() => setActiveIndex(videoItems[0]!.idx)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold shadow-sm transition-transform hover:scale-[1.02]"
              style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Watch Video{videoItems.length > 1 ? ` (${videoItems.length})` : ''}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Open full-screen media viewer"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-black/65 text-white hover:bg-black/80 transition-colors"
          >
            <Expand className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Carousel arrows when multiple media items exist */}
        {mediaList.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous media"
              className="absolute left-3 top-1/2 -translate-y-1/2 min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors z-10"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next media"
              className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors z-10"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </>
        )}

        {/* Measured contrast scrim for caption & specs on image slides */}
        {activeItem.mediaType === 'image' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 py-3.5 text-white flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm sm:text-base font-bold leading-snug">
                {brandModel}
                {horsepower ? ` · ${horsepower} HP` : ''}
              </p>
              <p className="text-xs text-white/85 capitalize">
                {condition} condition · {serviceRadiusKm} km service radius
              </p>
            </div>
            <p className="text-xs font-semibold tabular-nums text-white/90">
              {safeIndex + 1} / {mediaList.length}
              {photoCount > 0 ? ` · ${photoCount} photo${photoCount === 1 ? '' : 's'}` : ''}
              {videoItems.length > 0 ? ` · ${videoItems.length} video${videoItems.length === 1 ? '' : 's'}` : ''}
            </p>
          </div>
        )}
      </div>

      {/* Horizontal Thumbnail Strip for Unlimited Photos & Videos */}
      {mediaList.length > 1 && (
        <div
          className="flex gap-2.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Equipment photos and videos"
        >
          {mediaList.map((media, idx) => {
            const isSelected = idx === safeIndex;
            const thumbSrc =
              media.mediaType === 'video'
                ? media.youtubeId
                  ? `https://img.youtube.com/vi/${media.youtubeId}/hqdefault.jpg`
                  : fallbackImg
                : brokenIds[media.id]
                  ? fallbackImg
                  : media.url;

            return (
              <button
                key={media.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveIndex(idx)}
                className="relative shrink-0 w-24 h-16 sm:w-28 sm:h-[74px] rounded-lg overflow-hidden border-2 transition-all"
                style={{
                  borderColor: isSelected ? colors.forest700 : colors.sage200,
                  opacity: isSelected ? 1 : 0.78,
                }}
              >
                <img
                  src={thumbSrc}
                  alt={`${title} media ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenIds((prev) => ({ ...prev, [media.id]: true }))}
                  className="h-full w-full object-cover"
                />
                {media.mediaType === 'video' && (
                  <span className="absolute inset-0 bg-black/45 flex items-center justify-center text-white">
                    <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`${title} media gallery`}
        >
          <div className="w-full max-w-5xl flex items-center justify-between text-white mb-3">
            <p className="text-sm sm:text-base font-semibold truncate pr-4">
              {title} · {safeIndex + 1} / {mediaList.length}
            </p>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close media viewer"
              className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative w-full max-w-5xl aspect-[16/10] rounded-xl overflow-hidden bg-black flex items-center justify-center">
            {activeItem.mediaType === 'video' ? (
              <VideoPlayerFrame item={activeItem} title={title} autoPlay className="w-full h-full" />
            ) : (
              <img
                src={brokenIds[activeItem.id] ? fallbackImg : activeItem.url}
                alt={title}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain"
              />
            )}

            {mediaList.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous media"
                  className="absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next media"
                  className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface EquipmentCardMediaProps {
  equipmentId: string;
  category: EquipmentCategory;
  title: string;
  mediaRows?: readonly EquipmentMediaRow[] | null;
  supabaseUrl?: string | null;
  href?: string;
}

export function EquipmentCardMedia({
  equipmentId,
  category,
  title,
  mediaRows,
  supabaseUrl,
  href,
}: EquipmentCardMediaProps) {
  const fallbackImg = getDefaultEquipmentImagePath(category);
  const resolvedUrl = supabaseUrl ?? getPublicSupabaseUrl();
  const mediaList = useMemo(
    () => buildEquipmentMediaList(category, equipmentId, mediaRows, resolvedUrl),
    [category, equipmentId, mediaRows, resolvedUrl]
  );

  const primaryPhoto = mediaList.find((m) => m.mediaType === 'image');
  const firstVideo = mediaList.find((m) => m.mediaType === 'video');
  const photoCount = mediaList.filter((m) => m.mediaType === 'image').length;
  const videoCount = mediaList.filter((m) => m.mediaType === 'video').length;

  const [imgFailed, setImgFailed] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  const coverSrc =
    imgFailed || !primaryPhoto
      ? firstVideo?.youtubeId
        ? `https://img.youtube.com/vi/${firstVideo.youtubeId}/hqdefault.jpg`
        : fallbackImg
      : primaryPhoto.url;

  const imageElement = (
    <img
      src={coverSrc}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );

  return (
    <>
      <div
        className="group relative aspect-[16/10] w-full overflow-hidden rounded-lg border"
        style={{ backgroundColor: colors.sage200, borderColor: colors.sage200 }}
      >
        {href ? (
          <Link href={href} className="block h-full w-full">
            {imageElement}
          </Link>
        ) : (
          imageElement
        )}

        {/* Bottom subtle scrim for media count and direct Watch Video action */}
        {(mediaList.length > 1 || firstVideo) && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 py-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/95 tabular-nums">
              {photoCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  {photoCount}
                </span>
              )}
              {videoCount > 0 && (
                <span className="inline-flex items-center gap-1 ml-1.5">
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  {videoCount}
                </span>
              )}
            </span>

            {firstVideo && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setVideoModalOpen(true);
                }}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold shadow-sm transition-transform hover:scale-[1.03]"
                style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Watch Video</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Direct Video Quick-Play Modal from Product Card */}
      {videoModalOpen && firstVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/88 flex flex-col items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`${title} video preview`}
          onClick={() => setVideoModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <p className="text-sm sm:text-base font-semibold truncate pr-4">
                {title} · Video Preview
              </p>
              <button
                type="button"
                onClick={() => setVideoModalOpen(false)}
                aria-label="Close video player"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black border border-white/15">
              <VideoPlayerFrame item={firstVideo} title={title} autoPlay className="w-full h-full" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
