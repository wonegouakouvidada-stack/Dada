-- Keep the user_files table aligned with the formats accepted by the Cloudflare R2 API.
alter table public.user_files
  drop constraint if exists user_files_extension_check,
  drop constraint if exists user_files_content_type_check;

alter table public.user_files
  add constraint user_files_extension_check
  check (extension = any (array[
    'zip','pdf','doc','docx','jpg','jpeg','png','webp','txt','csv','rtf',
    'gif','bmp','tif','tiff','mp4','mov','webm','mp3','wav','m4a'
  ]::text[]));

alter table public.user_files
  add constraint user_files_content_type_check
  check (content_type = any (array[
    'application/zip','application/x-zip-compressed','application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg','image/png','image/webp','text/plain','text/csv',
    'application/rtf','text/rtf','image/gif','image/bmp','image/tiff',
    'video/mp4','video/quicktime','video/webm','audio/mpeg','audio/wav',
    'audio/x-wav','audio/mp4'
  ]::text[]));
