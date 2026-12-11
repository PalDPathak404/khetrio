-- Migration 0014: Unlimited equipment photo & video gallery + public storage bucket policies

-- 1. Extend public.equipment_images to support both photos and videos with optional captions
ALTER TABLE public.equipment_images
  ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'image',
  ADD COLUMN IF NOT EXISTS caption text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'equipment_images_media_type_check'
  ) THEN
    ALTER TABLE public.equipment_images
      ADD CONSTRAINT equipment_images_media_type_check
      CHECK (media_type IN ('image', 'video'));
  END IF;
END $$;

-- 2. Allow unauthenticated guests (anon) to view photos & videos of active equipment
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'equipment_images'
      AND policyname = 'equipment_images_select_public_active'
  ) THEN
    CREATE POLICY equipment_images_select_public_active
      ON public.equipment_images FOR SELECT
      TO anon
      USING (
        EXISTS (
          SELECT 1 FROM public.equipment e
          WHERE e.id = equipment_images.equipment_id
            AND e.is_active = true
        )
      );
  END IF;
END $$;

-- 3. Provision/upgrade the equipment-photos storage bucket for unlimited photos + videos (up to 50 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'equipment-photos',
  'equipment-photos',
  true,
  52428800,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ];

-- 4. Storage RLS policies: public read, authenticated owner write/delete under their own user-id prefix
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'equipment_photos_public_read'
  ) THEN
    CREATE POLICY equipment_photos_public_read
      ON storage.objects FOR SELECT
      TO public
      USING (bucket_id = 'equipment-photos');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'equipment_photos_owner_insert'
  ) THEN
    CREATE POLICY equipment_photos_owner_insert
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'equipment-photos'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'equipment_photos_owner_update'
  ) THEN
    CREATE POLICY equipment_photos_owner_update
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (
        bucket_id = 'equipment-photos'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'equipment_photos_owner_delete'
  ) THEN
    CREATE POLICY equipment_photos_owner_delete
      ON storage.objects FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'equipment-photos'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END $$;
