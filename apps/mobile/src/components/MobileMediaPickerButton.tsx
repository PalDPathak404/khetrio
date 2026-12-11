import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { EQUIPMENT_MEDIA_BUCKET, type EquipmentMediaType } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';

export interface UploadedMobileMediaItem {
  storagePath: string;
  mediaType: EquipmentMediaType;
  fileName: string;
}

interface MobileMediaPickerButtonProps {
  supabaseUrl: string;
  supabaseAnonKey: string;
  accessToken: string;
  userId: string;
  folderId: string;
  label?: string;
  onUploaded: (items: UploadedMobileMediaItem[]) => void;
  onError: (message: string) => void;
}

/**
 * Zero-native-dependency multi-photo & video uploader for Android/iOS using
 * react-native-webview's native file chooser. Uploads arbitrarily many photos
 * (up to 8 MB each) and videos (up to 50 MB each) directly to Supabase Storage
 * without bloating the JS bridge or adding native Gradle dependencies.
 */
export function MobileMediaPickerButton({
  supabaseUrl,
  supabaseAnonKey,
  accessToken,
  userId,
  folderId,
  label = 'Pick Photos & Videos from Phone',
  onUploaded,
  onError,
}: MobileMediaPickerButtonProps) {
  const html = useMemo(() => {
    const configJson = JSON.stringify({
      supabaseUrl: supabaseUrl.replace(/\/+$/, ''),
      anonKey: supabaseAnonKey,
      accessToken,
      userId,
      folderId,
      bucket: EQUIPMENT_MEDIA_BUCKET,
      label,
    }).replace(/</g, '\\u003c');

    return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/>
<style>
  * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
  html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
  label {
    display: flex; align-items: center; justify-content: center; gap: 8px;
    width: 100%; height: 48px; border-radius: 10px;
    border: 1.5px solid #1E5A3B; background: #FBF9F4; color: #103927;
    font-size: 14px; font-weight: 700; cursor: pointer; padding: 0 12px;
    user-select: none; -webkit-tap-highlight-color: transparent;
  }
  label.busy { opacity: 0.65; pointer-events: none; }
  input { display: none; }
</style>
</head>
<body>
  <label id="btn">
    <span id="txt"></span>
    <input id="picker" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" multiple />
  </label>
  <script>
    const cfg = ${configJson};
    const btn = document.getElementById('btn');
    const txt = document.getElementById('txt');
    const picker = document.getElementById('picker');
    txt.textContent = cfg.label;

    function post(payload) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    }

    function extFor(file) {
      if (file.type === 'image/png') return 'png';
      if (file.type === 'image/webp') return 'webp';
      if (file.type === 'video/mp4') return 'mp4';
      if (file.type === 'video/webm') return 'webm';
      if (file.type === 'video/quicktime') return 'mov';
      return 'jpg';
    }

    picker.addEventListener('change', async () => {
      const files = Array.from(picker.files || []);
      picker.value = '';
      if (!files.length) return;

      btn.classList.add('busy');
      const uploaded = [];
      const errors = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isVideo = (file.type || '').startsWith('video/');
        const maxBytes = isVideo ? 50 * 1024 * 1024 : 8 * 1024 * 1024;
        if (file.size > maxBytes) {
          errors.push(file.name + ' is too large (max ' + (isVideo ? '50 MB' : '8 MB') + ').');
          continue;
        }

        txt.textContent = 'Uploading ' + (i + 1) + ' of ' + files.length + '…';
        const rand = Math.random().toString(36).slice(2, 8);
        const path = cfg.userId + '/' + cfg.folderId + '/' + Date.now() + '-' + i + '-' + rand + '.' + extFor(file);
        const endpoint = cfg.supabaseUrl + '/storage/v1/object/' + cfg.bucket + '/' + path.split('/').map(encodeURIComponent).join('/');

        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Authorization': 'Bearer ' + cfg.accessToken,
              'apikey': cfg.anonKey,
              'Content-Type': file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
              'x-upsert': 'false'
            },
            body: file
          });
          if (!res.ok) {
            const msg = await res.text().catch(() => 'Upload failed');
            errors.push(file.name + ': ' + msg.slice(0, 140));
          } else {
            uploaded.push({
              storagePath: path,
              mediaType: isVideo ? 'video' : 'image',
              fileName: file.name
            });
          }
        } catch (err) {
          errors.push(file.name + ': Network upload error');
        }
      }

      txt.textContent = cfg.label;
      btn.classList.remove('busy');

      if (uploaded.length) post({ type: 'uploaded', items: uploaded });
      if (errors.length) post({ type: 'error', message: errors[0] });
    });
  </script>
</body>
</html>`;
  }, [supabaseUrl, supabaseAnonKey, accessToken, userId, folderId, label]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as
        | { type: 'uploaded'; items: UploadedMobileMediaItem[] }
        | { type: 'error'; message: string };
      if (parsed.type === 'uploaded' && Array.isArray(parsed.items)) {
        onUploaded(parsed.items);
      } else if (parsed.type === 'error' && parsed.message) {
        onError(parsed.message);
      }
    } catch {
      // Ignore malformed messages
    }
  };

  return (
    <View style={styles.wrap}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        style={styles.webView}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 50,
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.ivory50,
  },
  webView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
