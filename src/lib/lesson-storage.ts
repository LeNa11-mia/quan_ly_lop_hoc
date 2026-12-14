import type { SupabaseClient } from '@supabase/supabase-js'

export const MAX_LESSON_FILE_SIZE = 25 * 1024 * 1024 // 25 MB (matches class-lessons bucket limit)

export function buildSafeLessonStoragePath(classId: string, sessionId: string | null, originalName: string) {
  const extMatch = originalName.match(/(\.[a-zA-Z0-9]+)$/)
  const ext = extMatch ? extMatch[1].toLowerCase() : ''
  const baseName =
    originalName
      .slice(0, ext ? -ext.length : undefined)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'file'

  const folder = sessionId ? `${classId}/${sessionId}` : classId
  return `${folder}/${crypto.randomUUID()}-${baseName}${ext}`
}

export function formatFileSize(bytes: number | null) {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export async function uploadLessonFiles({
  supabase,
  classId,
  sessionId,
  files,
  materialType,
  userId,
}: {
  supabase: SupabaseClient
  classId: string
  sessionId: string | null
  files: File[]
  materialType: 'document' | 'homework'
  userId: string
}) {
  const uploadedPaths: string[] = []

  try {
    for (const file of files) {
      if (file.size > MAX_LESSON_FILE_SIZE) {
        throw new Error(`File "${file.name}" vượt quá giới hạn 25 MB.`)
      }

      const filePath = buildSafeLessonStoragePath(classId, sessionId, file.name)
      const { error: uploadError } = await supabase.storage
        .from('class-lessons')
        .upload(filePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        })

      if (uploadError) throw uploadError
      uploadedPaths.push(filePath)

      const { error: insertError } = await supabase.from('class_lessons').insert({
        class_id: classId,
        session_id: sessionId,
        title: file.name,
        file_name: file.name,
        file_path: filePath,
        content_type: file.type || 'application/octet-stream',
        file_size: file.size,
        drive_url: null,
        material_type: materialType,
        uploaded_by: userId,
      })

      if (insertError) throw insertError
    }
  } catch (error) {
    if (uploadedPaths.length > 0) {
      await supabase.storage.from('class-lessons').remove(uploadedPaths)
    }
    throw error
  }
}
