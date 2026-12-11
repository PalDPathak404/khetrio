import { useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import {
  type EquipmentCategory,
  type EquipmentMediaRow,
  type ResolvedEquipmentMedia,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import {
  getMobileDefaultEquipmentImage,
  getResolvedMobileMedia,
} from '../lib/equipment-media';

function buildVideoPlayerHtml(item: ResolvedEquipmentMedia, autoPlay: boolean): string {
  if (item.youtubeId) {
    const safeId = item.youtubeId.replace(/[^A-Za-z0-9_-]/g, '');
    const src = `https://www.youtube-nocookie.com/embed/${safeId}?rel=0&playsinline=1${autoPlay ? '&autoplay=1' : ''}`;
    return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/>
<style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}iframe{width:100%;height:100%;border:0;}</style>
</head>
<body>
<iframe src="${src}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>
</body>
</html>`;
  }

  const escapedUrl = item.url.replace(/"/g, '&quot;');
  return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/>
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;}
  video{width:100%;height:100%;object-fit:contain;background:#000;}
</style>
</head>
<body>
<video controls playsinline ${autoPlay ? 'autoplay' : ''} preload="metadata" src="${escapedUrl}"></video>
</body>
</html>`;
}

interface MobileVideoModalProps {
  visible: boolean;
  title: string;
  video: ResolvedEquipmentMedia | null;
  onClose: () => void;
}

export function MobileVideoModal({
  visible,
  title,
  video,
  onClose,
}: MobileVideoModalProps) {
  if (!visible || !video) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.modalTopBar}>
          <Text style={styles.modalTitle} numberOfLines={1}>
            {title} · Video
          </Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close video"
            style={styles.modalCloseBtn}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
        <View style={styles.modalVideoStage}>
          <WebView
            originWhitelist={['*']}
            source={{ html: buildVideoPlayerHtml(video, true) }}
            allowsFullscreenVideo
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            domStorageEnabled
            style={styles.videoWebView}
          />
        </View>
      </View>
    </Modal>
  );
}

interface MobileEquipmentCardPhotoProps {
  equipmentId: string;
  category: EquipmentCategory;
  title: string;
  mediaRows?: readonly EquipmentMediaRow[] | null;
  height?: number;
  onPressCard?: () => void;
}

export function MobileEquipmentCardPhoto({
  equipmentId,
  category,
  title,
  mediaRows,
  height = 176,
  onPressCard,
}: MobileEquipmentCardPhotoProps) {
  const defaultSource = getMobileDefaultEquipmentImage(category);
  const mediaList = useMemo(
    () => getResolvedMobileMedia(category, equipmentId, mediaRows),
    [category, equipmentId, mediaRows]
  );

  const primaryPhoto = mediaList.find((m) => m.mediaType === 'image');
  const firstVideo = mediaList.find((m) => m.mediaType === 'video') ?? null;
  const photoCount = mediaList.filter((m) => m.mediaType === 'image').length;
  const videoCount = mediaList.filter((m) => m.mediaType === 'video').length;

  const [remoteFailed, setRemoteFailed] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  const useLocal = !primaryPhoto || primaryPhoto.isDefaultFallback || remoteFailed;
  const imageSource = useLocal
    ? firstVideo?.youtubeId && !remoteFailed
      ? { uri: `https://img.youtube.com/vi/${firstVideo.youtubeId}/hqdefault.jpg` }
      : defaultSource
    : { uri: primaryPhoto.url };

  return (
    <>
      <Pressable
        onPress={onPressCard}
        disabled={!onPressCard}
        style={[styles.cardPhotoWrap, { height }]}
      >
        <Image
          source={imageSource}
          style={styles.cardPhotoImg}
          resizeMode="cover"
          onError={() => setRemoteFailed(true)}
        />

        {(mediaList.length > 1 || firstVideo) && (
          <View style={styles.cardScrim}>
            <View style={styles.mediaCountsRow}>
              {photoCount > 0 && (
                <View style={styles.mediaCountItem}>
                  <Ionicons name="images-outline" size={13} color="#FFFFFF" />
                  <Text style={styles.mediaCountText}>{photoCount}</Text>
                </View>
              )}
              {videoCount > 0 && (
                <View style={styles.mediaCountItem}>
                  <Ionicons name="videocam-outline" size={13} color="#FFFFFF" />
                  <Text style={styles.mediaCountText}>{videoCount}</Text>
                </View>
              )}
            </View>

            {firstVideo && (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation?.();
                  setVideoModalOpen(true);
                }}
                accessibilityRole="button"
                style={styles.watchVideoPill}
              >
                <Ionicons name="play" size={13} color={colors.ink900} />
                <Text style={styles.watchVideoText}>Watch Video</Text>
              </Pressable>
            )}
          </View>
        )}
      </Pressable>

      <MobileVideoModal
        visible={videoModalOpen}
        title={title}
        video={firstVideo}
        onClose={() => setVideoModalOpen(false)}
      />
    </>
  );
}

interface MobileEquipmentDetailGalleryProps {
  equipmentId: string;
  category: EquipmentCategory;
  title: string;
  mediaRows?: readonly EquipmentMediaRow[] | null;
}

export function MobileEquipmentDetailGallery({
  equipmentId,
  category,
  title,
  mediaRows,
}: MobileEquipmentDetailGalleryProps) {
  const defaultSource = getMobileDefaultEquipmentImage(category);
  const mediaList = useMemo(
    () => getResolvedMobileMedia(category, equipmentId, mediaRows),
    [category, equipmentId, mediaRows]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  const safeIndex = activeIndex >= mediaList.length ? 0 : activeIndex;
  const activeItem = mediaList[safeIndex]!;
  const videoItems = useMemo(
    () => mediaList.map((item, idx) => ({ item, idx })).filter((x) => x.item.mediaType === 'video'),
    [mediaList]
  );

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + mediaList.length) % mediaList.length);
  };
  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % mediaList.length);
  };

  return (
    <View style={styles.galleryContainer}>
      <View style={styles.detailStage}>
        {activeItem.mediaType === 'video' ? (
          <WebView
            key={activeItem.id}
            originWhitelist={['*']}
            source={{ html: buildVideoPlayerHtml(activeItem, false) }}
            allowsFullscreenVideo
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            domStorageEnabled
            style={styles.videoWebView}
          />
        ) : (
          <Image
            source={
              activeItem.isDefaultFallback || brokenIds[activeItem.id]
                ? defaultSource
                : { uri: activeItem.url }
            }
            style={styles.detailPhoto}
            resizeMode="cover"
            onError={() =>
              setBrokenIds((prev) => ({ ...prev, [activeItem.id]: true }))
            }
          />
        )}

        {/* Top-right controls: Jump to video / Expand video */}
        <View style={styles.detailTopControls}>
          {videoItems.length > 0 && activeItem.mediaType !== 'video' && (
            <Pressable
              onPress={() => setActiveIndex(videoItems[0]!.idx)}
              accessibilityRole="button"
              style={styles.watchVideoPill}
            >
              <Ionicons name="play" size={14} color={colors.ink900} />
              <Text style={styles.watchVideoText}>
                Watch Video{videoItems.length > 1 ? ` (${videoItems.length})` : ''}
              </Text>
            </Pressable>
          )}
          {activeItem.mediaType === 'video' && (
            <Pressable
              onPress={() => setVideoModalOpen(true)}
              accessibilityRole="button"
              style={styles.expandBtn}
            >
              <Ionicons name="expand-outline" size={18} color="#FFFFFF" />
            </Pressable>
          )}
        </View>

        {/* Left / Right arrows when multiple media items exist */}
        {mediaList.length > 1 && (
          <>
            <Pressable
              onPress={handlePrev}
              accessibilityLabel="Previous media"
              style={[styles.arrowBtn, styles.arrowLeft]}
            >
              <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={handleNext}
              accessibilityLabel="Next media"
              style={[styles.arrowBtn, styles.arrowRight]}
            >
              <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
            </Pressable>
          </>
        )}

        {/* Counter badge */}
        <View style={styles.counterBadge}>
          <Text style={styles.counterText}>
            {safeIndex + 1} / {mediaList.length}
          </Text>
        </View>
      </View>

      {/* Scrollable Thumbnail Strip for Unlimited Photos & Videos */}
      {mediaList.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbRow}
        >
          {mediaList.map((m, idx) => {
            const selected = idx === safeIndex;
            const thumbSource =
              m.mediaType === 'video'
                ? m.youtubeId
                  ? { uri: `https://img.youtube.com/vi/${m.youtubeId}/hqdefault.jpg` }
                  : defaultSource
                : m.isDefaultFallback || brokenIds[m.id]
                  ? defaultSource
                  : { uri: m.url };

            return (
              <Pressable
                key={m.id}
                onPress={() => setActiveIndex(idx)}
                style={[styles.thumbItem, selected && styles.thumbItemSelected]}
              >
                <Image
                  source={thumbSource}
                  style={styles.thumbImg}
                  resizeMode="cover"
                  onError={() => setBrokenIds((prev) => ({ ...prev, [m.id]: true }))}
                />
                {m.mediaType === 'video' && (
                  <View style={styles.thumbVideoOverlay}>
                    <Ionicons name="play" size={18} color="#FFFFFF" />
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <MobileVideoModal
        visible={videoModalOpen}
        title={title}
        video={activeItem.mediaType === 'video' ? activeItem : null}
        onClose={() => setVideoModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cardPhotoWrap: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.sage200,
    position: 'relative',
  },
  cardPhotoImg: { width: '100%', height: '100%' },
  cardScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(15, 29, 22, 0.62)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mediaCountsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mediaCountItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mediaCountText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  watchVideoPill: {
    backgroundColor: colors.gold500,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  watchVideoText: {
    color: colors.ink900,
    fontSize: 12,
    fontWeight: '800',
  },
  galleryContainer: { gap: 10 },
  detailStage: {
    width: '100%',
    height: 235,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.forest900,
    borderWidth: 1,
    borderColor: colors.sage200,
    position: 'relative',
  },
  detailPhoto: { width: '100%', height: '100%' },
  videoWebView: { flex: 1, backgroundColor: '#000000' },
  detailTopControls: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expandBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowLeft: { left: 10 },
  arrowRight: { right: 10 },
  counterBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: 'rgba(0,0,0,0.68)',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  thumbRow: { gap: 8, paddingVertical: 2 },
  thumbItem: {
    width: 82,
    height: 58,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.sage200,
    opacity: 0.78,
  },
  thumbItemSelected: {
    borderColor: colors.forest700,
    opacity: 1,
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbVideoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    padding: 16,
    gap: 12,
  },
  modalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  modalCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalVideoStage: {
    width: '100%',
    height: 260,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
});
