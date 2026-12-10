# Khetrio Android APK Hosting Directory

Place your built Android APK file here named exactly:

```
apps/web/public/downloads/khetrio.apk
```

Once present, the Web app's `/download` page and navbar download button will automatically serve `/downloads/khetrio.apk` as a direct `Khetrio.apk` download.

Alternatively, upload the APK to GitHub Releases and set `NEXT_PUBLIC_ANDROID_APK_URL` in your web deployment environment to the direct `.apk` asset URL.
