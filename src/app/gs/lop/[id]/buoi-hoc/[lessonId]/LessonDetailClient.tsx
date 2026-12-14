'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ArrowLeft, BookOpen, Clock3, FileText, LockKeyhole, Plus, Trash2, UnlockKeyhole, Upload, Video, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isGoogleDriveUrl } from '@/lib/google-drive'
import { formatFileSize, uploadLessonFiles } from '@/lib/lesson-storage'

interface ClassDetails {
  id: string
  name: string
  grade: string
  delivery_mode: 'online' | 'offline'
  meet_link: string | null
  lessons_unlocked: boolean
}

interface SessionDetails {
  id: string
  title: string
  session_date: string
  start_time: string | null
  note: string | null
  homework_title: string | null
  homework_description: string | null
  homework_deadline: string | null
  is_unlocked: boolean
  session_status: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
  end_time: string | null
}

interface ClassMaterial {
  id: string
  title: string
  file_name: string | null
  file_path: string | null
  file_size: number | null
  drive_url: string | null
  session_id: string | null
  material_type: 'document' | 'homework' | null
}

interface ExamSummary {
  id: string
  title: string
  duration_minutes: number
  status: 'draft' | 'approved' | 'published'
}

interface LessonDetails {
  classData: ClassDetails
  session: SessionDetails
  sessionNumber: number | null
  totalSessions: number
  submissionCount: number
  sessionMaterials: ClassMaterial[]
  sharedMaterials: ClassMaterial[]
  exams: ExamSummary[]
}

function toLocalDateTimeInput(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return localDate.toISOString().slice(0, 16)
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

export default function LessonDetailClient({
  classId,
  lessonId,
}: {
  classId: string
  lessonId: string
}) {
  const supabase = createClient()
  const [lessonDetails, setLessonDetails] = useState<LessonDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingHomework, setSavingHomework] = useState(false)
  const [homeworkTitle, setHomeworkTitle] = useState('')
  const [homeworkDescription, setHomeworkDescription] = useState('')
  const [homeworkDeadline, setHomeworkDeadline] = useState('')
  const [homeworkFiles, setHomeworkFiles] = useState<File[]>([])
  const homeworkFileInputRef = useRef<HTMLInputElement>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [savingUnlock, setSavingUnlock] = useState(false)
  const [downloadingMaterialId, setDownloadingMaterialId] = useState<string | null>(null)
  const [materialTitle, setMaterialTitle] = useState('')
  const [materialDriveUrl, setMaterialDriveUrl] = useState('')
  const [materialType, setMaterialType] = useState<'document' | 'homework'>('document')
  const [savingMaterial, setSavingMaterial] = useState(false)
  const [deletingMaterialId, setDeletingMaterialId] = useState<string | null>(null)

  const fetchLessonDetails = useCallback(async () => {
    const [
      { data: classData, error: classError },
      { data: session, error: sessionError },
      { data: allSessions, error: allSessionsError },
      { count: submissionCount, error: submissionsError },
      { data: materialRows, error: materialsError },
      { data: sharedMaterialRows, error: sharedMaterialsError },
      { data: examRows, error: examsError },
    ] = await Promise.all([
        supabase
          .from('classes')
          .select('id, name, grade, delivery_mode, meet_link, lessons_unlocked')
          .eq('id', classId)
          .maybeSingle(),
        supabase
          .from('sessions')
          .select('id, title, session_date, start_time, end_time, note, homework_title, homework_description, homework_deadline, is_unlocked, session_status')
          .eq('id', lessonId)
          .eq('class_id', classId)
          .maybeSingle(),
        supabase
          .from('sessions')
          .select('id, session_date, created_at')
          .eq('class_id', classId)
          .order('session_date', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('student_submissions')
          .select('id', { count: 'exact', head: true })
          .eq('class_id', classId)
          .eq('lesson_id', lessonId),
        supabase
          .from('class_lessons')
          .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type')
          .eq('class_id', classId)
          .eq('session_id', lessonId)
          .order('created_at', { ascending: true }),
        supabase
          .from('class_lessons')
          .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type')
          .eq('class_id', classId)
          .is('session_id', null)
          .order('created_at', { ascending: true }),
        supabase
          .from('exams')
          .select('id, title, duration_minutes, status')
          .eq('class_id', classId)
          .eq('source_session_id', lessonId)
          .order('created_at', { ascending: false }),
      ])

    if (classError) throw classError
    if (sessionError) throw sessionError
    if (allSessionsError) throw allSessionsError
    if (submissionsError) throw submissionsError
    if (materialsError) throw materialsError
    if (sharedMaterialsError) throw sharedMaterialsError
    if (examsError) throw examsError
    if (!classData || !session) throw new Error('Không tìm thấy buổi học trong lớp này.')

    const orderedSessions = allSessions ?? []
    const sessionIndex = orderedSessions.findIndex((item) => item.id === lessonId)

    return {
      classData: classData as ClassDetails,
      session: session as SessionDetails,
      sessionNumber: sessionIndex >= 0 ? sessionIndex + 1 : null,
      totalSessions: orderedSessions.length,
      submissionCount: submissionCount ?? 0,
      sessionMaterials: (materialRows ?? []) as ClassMaterial[],
      sharedMaterials: (sharedMaterialRows ?? []) as ClassMaterial[],
      exams: (examRows ?? []) as ExamSummary[],
    }
  }, [classId, lessonId, supabase])

  useEffect(() => {
    let cancelled = false

    const loadLessonDetails = async () => {
      try {
        const details = await fetchLessonDetails()
        if (!cancelled) {
          setLessonDetails(details)
          setHomeworkTitle(details.session.homework_title ?? '')
          setHomeworkDescription(details.session.homework_description ?? '')
          setHomeworkDeadline(toLocalDateTimeInput(details.session.homework_deadline))
          setErrorMessage(null)
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(`Không thể tải thông tin buổi học: ${getErrorMessage(error)}`)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadLessonDetails()
    return () => {
      cancelled = true
    }
  }, [fetchLessonDetails])

  const handleSelectHomeworkFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? [])
    if (picked.length === 0) return
    setHomeworkFiles((current) => [...current, ...picked])
    if (homeworkFileInputRef.current) homeworkFileInputRef.current.value = ''
    setErrorMessage(null)
    setSuccessMessage(null)
  }

  const handleSaveHomework = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSavingHomework(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const { error } = await supabase.rpc('set_session_homework', {
        p_session_id: lessonId,
        p_homework_title: homeworkTitle.trim() || null,
        p_homework_description: homeworkDescription.trim() || null,
        p_homework_deadline: homeworkDeadline ? new Date(homeworkDeadline).toISOString() : null,
      })

      if (error) throw error

      const uploadedCount = homeworkFiles.length
      if (uploadedCount > 0) {
        const { data: userData, error: userError } = await supabase.auth.getUser()
        if (userError) throw userError
        if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

        await uploadLessonFiles({
          supabase,
          classId,
          sessionId: lessonId,
          files: homeworkFiles,
          materialType: 'homework',
          userId: userData.user.id,
        })
        setHomeworkFiles([])
      }

      const details = await fetchLessonDetails()
      setLessonDetails(details)
      setHomeworkTitle(details.session.homework_title ?? '')
      setHomeworkDescription(details.session.homework_description ?? '')
      setHomeworkDeadline(toLocalDateTimeInput(details.session.homework_deadline))
      setSuccessMessage(
        uploadedCount > 0
          ? `Đã lưu bài tập và tải lên ${uploadedCount} file đính kèm.`
          : 'Đã lưu bài tập và hạn nộp.',
      )
    } catch (error) {
      setErrorMessage(`Không thể lưu bài tập: ${getErrorMessage(error)}`)
    } finally {
      setSavingHomework(false)
    }
  }

  const handleToggleUnlock = async () => {
    if (!lessonDetails) return
    setSavingUnlock(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error } = await supabase.rpc('update_class_session', {
        p_session_id: lessonDetails.session.id,
        p_title: lessonDetails.session.title,
        p_session_date: lessonDetails.session.session_date,
        p_start_time: lessonDetails.session.start_time,
        p_end_time: lessonDetails.session.end_time,
        p_session_status: lessonDetails.session.session_status,
        p_is_unlocked: !lessonDetails.session.is_unlocked,
      })
      if (error) throw error
      setLessonDetails((current) => current
        ? { ...current, session: { ...current.session, is_unlocked: !current.session.is_unlocked } }
        : current
      )
      setSuccessMessage(lessonDetails.session.is_unlocked ? 'Đã khóa buổi học với học sinh.' : 'Đã mở khóa buổi học cho học sinh.')
    } catch (error) {
      setErrorMessage(`Không thể cập nhật trạng thái buổi học: ${getErrorMessage(error)}`)
    } finally {
      setSavingUnlock(false)
    }
  }

  const handleDownloadMaterial = async (material: ClassMaterial) => {
    if (material.drive_url && isGoogleDriveUrl(material.drive_url)) {
      window.open(material.drive_url, '_blank', 'noopener,noreferrer')
      return
    }
    if (!material.file_path) {
      setErrorMessage('Tài liệu không có đường dẫn hợp lệ.')
      return
    }

    setDownloadingMaterialId(material.id)
    setErrorMessage(null)
    try {
      const { data, error } = await supabase.storage.from('class-lessons').download(material.file_path)
      if (error) throw error
      const objectUrl = URL.createObjectURL(data)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = material.file_name || material.title
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (error) {
      setErrorMessage(`Không thể tải tài liệu: ${getErrorMessage(error)}`)
    } finally {
      setDownloadingMaterialId(null)
    }
  }

  const handleAddMaterial = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const driveUrl = materialDriveUrl.trim()
    if (!isGoogleDriveUrl(driveUrl)) {
      setErrorMessage('Vui lòng nhập đường dẫn Google Drive hoặc Google Docs hợp lệ (https://).')
      return
    }

    setSavingMaterial(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

      const { error: insertError } = await supabase.from('class_lessons').insert({
        class_id: classId,
        session_id: lessonId,
        material_type: materialType,
        title: materialTitle.trim() || (materialType === 'homework' ? 'Tài liệu BTVN' : 'Tài liệu buổi học'),
        drive_url: driveUrl,
        uploaded_by: userData.user.id,
      })
      if (insertError) throw insertError

      const details = await fetchLessonDetails()
      setLessonDetails(details)
      setMaterialTitle('')
      setMaterialDriveUrl('')
      setMaterialType('document')
      setSuccessMessage('Đã thêm tài liệu vào buổi học.')
    } catch (error) {
      setErrorMessage(`Không thể thêm tài liệu: ${getErrorMessage(error)}`)
    } finally {
      setSavingMaterial(false)
    }
  }

  const handleDeleteMaterial = async (material: ClassMaterial) => {
    setDeletingMaterialId(material.id)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      if (material.file_path) {
        const { error: fileError } = await supabase.storage
          .from('class-lessons')
          .remove([material.file_path])
        if (fileError) throw fileError
      }

      const { error: deleteError } = await supabase
        .from('class_lessons')
        .delete()
        .eq('id', material.id)
      if (deleteError) throw deleteError

      setLessonDetails((current) =>
        current
          ? {
              ...current,
              sessionMaterials: current.sessionMaterials.filter((item) => item.id !== material.id),
              sharedMaterials: current.sharedMaterials.filter((item) => item.id !== material.id),
            }
          : current,
      )
      setSuccessMessage('Đã xóa tài liệu khỏi buổi học.')
    } catch (error) {
      setErrorMessage(`Không thể xóa tài liệu: ${getErrorMessage(error)}`)
    } finally {
      setDeletingMaterialId(null)
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-6xl rounded-3xl border border-emerald-100 bg-white/80 p-6 text-sm font-medium text-slate-500 shadow-sm">Đang tải thông tin buổi học...</div>
  }

  if (!lessonDetails) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 shadow-sm">
          {errorMessage ?? 'Không tìm thấy buổi học trong lớp này.'}
        </div>
        <Link href={`/gs/lop/${classId}`} className="text-sm text-slate-600 underline hover:text-slate-900">
          Quay lại lớp học
        </Link>
      </div>
    )
  }

  const { classData, session, sessionNumber, totalSessions } = lessonDetails

  const statusLabel = session.session_status === 'completed'
    ? 'Đã diễn ra'
    : session.session_status === 'cancelled'
      ? 'Đã hủy'
      : session.session_status === 'rescheduled'
        ? 'Đã dời'
        : 'Dự kiến'

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-2 pb-12 pt-2 sm:px-4">
      <header className="relative overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/80 via-white/95 to-teal-50/70 p-5 shadow-sm backdrop-blur-md">
        <svg
          viewBox="0 0 64 56"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1 h-12 w-14 select-none opacity-80"
        >
          <path d="M40 48C44 36 46 28 46 20" stroke="#86efac" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="36" cy="36" rx="5" ry="2.2" transform="rotate(-28 36 36)" fill="#bbf7d0" />
          <ellipse cx="52" cy="33" rx="4.5" ry="2" transform="rotate(24 52 33)" fill="#a7f3d0" />
          <circle cx="46" cy="14" r="4.5" fill="#fbcfe8" />
          <circle cx="40" cy="18" r="4.2" fill="#f9a8d4" />
          <circle cx="52" cy="18" r="4.2" fill="#f9a8d4" />
          <circle cx="42" cy="24" r="4.2" fill="#fbcfe8" />
          <circle cx="50" cy="24" r="4.2" fill="#fbcfe8" />
          <circle cx="46" cy="19" r="3" fill="#fde047" />
        </svg>
        <div className="relative z-10 flex flex-wrap items-start gap-3.5">
          <Link
            href={`/gs/lop/${classId}`}
            aria-label="Quay lại lớp"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-emerald-200/80 bg-white text-slate-600 shadow-xs transition hover:bg-emerald-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {sessionNumber !== null && (
                <span className="inline-flex items-center rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-extrabold text-white shadow-xs">
                  Đang ở Buổi {sessionNumber} / {totalSessions}
                </span>
              )}
              <p className="text-xs font-bold text-emerald-700">
                {classData.name} · Khối {classData.grade} · {statusLabel}
              </p>
            </div>
            <h1 className="mt-1.5 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              {session.title}
            </h1>
            <p className="mt-1 text-xs font-medium text-slate-500">
              {session.session_date}
              {session.start_time ? ` · ${session.start_time.slice(0, 5)}` : ''}
              {session.end_time ? ` – ${session.end_time.slice(0, 5)}` : ''}
            </p>
            {session.note && (
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{session.note}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleToggleUnlock}
            disabled={savingUnlock}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold shadow-xs transition sm:text-sm ${
              session.is_unlocked
                ? 'border-emerald-200 bg-white text-slate-700 hover:bg-emerald-50'
                : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
            } disabled:opacity-50`}
          >
            {session.is_unlocked ? <LockKeyhole className="h-4 w-4" /> : <UnlockKeyhole className="h-4 w-4" />}
            {savingUnlock ? 'Đang lưu...' : session.is_unlocked ? 'Khóa lại' : 'Mở khóa'}
          </button>
        </div>
      </header>

      {errorMessage && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <section className="space-y-4 rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/70 via-white/95 to-blue-50/60 p-5 shadow-sm backdrop-blur-md">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Tài liệu {sessionNumber !== null ? `Buổi ${sessionNumber}` : 'buổi học'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Thêm và quản lý tài liệu bài giảng, tài liệu BTVN cho buổi này.
                </p>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-sky-100 text-sky-700">
                <BookOpen className="h-4 w-4" />
              </span>
            </div>

            <form onSubmit={handleAddMaterial} className="space-y-2.5 rounded-2xl border border-sky-200/70 bg-white/90 p-3.5">
              <p className="text-xs font-bold text-sky-800">
                + Thêm tài liệu vào {sessionNumber !== null ? `Buổi ${sessionNumber}` : 'buổi học này'}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={materialTitle}
                  onChange={(event) => setMaterialTitle(event.target.value)}
                  placeholder="Tên tài liệu (VD: Slide bài giảng)"
                  className="sm:col-span-2 rounded-full border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-sky-500"
                />
                <select
                  value={materialType}
                  onChange={(event) => setMaterialType(event.target.value as 'document' | 'homework')}
                  aria-label="Loại tài liệu"
                  className="rounded-full border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-sky-500"
                >
                  <option value="document">Tài liệu buổi học</option>
                  <option value="homework">Tài liệu BTVN</option>
                </select>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  required
                  value={materialDriveUrl}
                  onChange={(event) => setMaterialDriveUrl(event.target.value)}
                  placeholder="https://drive.google.com/... hoặc https://docs.google.com/..."
                  className="flex-1 rounded-full border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  disabled={savingMaterial || !materialDriveUrl.trim()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-sky-700 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {savingMaterial ? 'Đang thêm...' : 'Thêm tài liệu'}
                </button>
              </div>
            </form>

            {lessonDetails.sessionMaterials.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-sky-200/80 bg-white/80 p-3.5 text-sm text-slate-500">
                Chưa có tài liệu gắn riêng với buổi học này.
              </p>
            ) : (
              <ul className="divide-y divide-sky-100 rounded-2xl border border-sky-100 bg-white/85 px-3">
                {lessonDetails.sessionMaterials.map((material) => (
                  <li key={material.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-xs font-bold text-rose-600">
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-slate-800">{material.title}</p>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            material.material_type === 'homework'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}>
                            {material.material_type === 'homework' ? 'BTVN' : 'Tài liệu'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {material.file_name || (material.drive_url ? 'Google Drive' : 'Tài liệu')}
                          {material.file_size ? ` · ${(material.file_size / (1024 * 1024)).toFixed(1)} MB` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDownloadMaterial(material)}
                        disabled={downloadingMaterialId === material.id}
                        className="rounded-full border border-emerald-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-emerald-50 disabled:opacity-50"
                      >
                        {downloadingMaterialId === material.id
                          ? 'Đang tải...'
                          : material.drive_url && isGoogleDriveUrl(material.drive_url)
                            ? 'Mở tài liệu'
                            : 'Tải xuống'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMaterial(material)}
                        disabled={deletingMaterialId === material.id}
                        aria-label="Xóa tài liệu"
                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingMaterialId === material.id ? '...' : 'Xóa'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {lessonDetails.sharedMaterials.length > 0 && (
              <div className="space-y-2 border-t border-sky-100 pt-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Tài liệu dùng chung của lớp ({lessonDetails.sharedMaterials.length})
                </p>
                <ul className="divide-y divide-sky-100 rounded-2xl border border-sky-100 bg-white/75 px-3">
                  {lessonDetails.sharedMaterials.map((material) => (
                    <li key={material.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-700">{material.title}</p>
                        <p className="text-xs text-slate-500">
                          {material.file_name || (material.drive_url ? 'Google Drive' : 'Tài liệu chung')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDownloadMaterial(material)}
                        disabled={downloadingMaterialId === material.id}
                        className="rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 transition hover:bg-sky-50 disabled:opacity-50"
                      >
                        {downloadingMaterialId === material.id
                          ? 'Đang tải...'
                          : material.drive_url && isGoogleDriveUrl(material.drive_url)
                            ? 'Mở tài liệu'
                            : 'Tải xuống'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <Link
              href={`/gs/lop/${classId}#curriculum`}
              className="inline-flex rounded-full border border-sky-200 bg-white px-4 py-2 text-xs font-bold text-sky-700 shadow-xs transition hover:bg-sky-50"
            >
              Quản lý tài liệu lớp
            </Link>
          </section>

          <section className="space-y-4 rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/60 via-white/95 to-teal-50/55 p-5 shadow-sm backdrop-blur-md">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Bài tập về nhà</h2>
              <p className="text-xs text-slate-500">Giao yêu cầu nộp ảnh và thiết lập hạn nộp cho buổi này.</p>
            </div>
            <form onSubmit={handleSaveHomework} className="space-y-3.5">
              <div>
                <label htmlFor="homework-title" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Tiêu đề bài tập
                </label>
                <input
                  id="homework-title"
                  type="text"
                  value={homeworkTitle}
                  onChange={(event) => setHomeworkTitle(event.target.value)}
                  placeholder="Ví dụ: Bài tập buổi 1"
                  className="w-full rounded-full border border-emerald-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="homework-description" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Nội dung / yêu cầu
                </label>
                <textarea
                  id="homework-description"
                  rows={4}
                  value={homeworkDescription}
                  onChange={(event) => setHomeworkDescription(event.target.value)}
                  placeholder="Nhập nội dung bài tập, trang sách hoặc yêu cầu nộp bài..."
                  className="w-full rounded-2xl border border-emerald-200 bg-white p-3.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="homework-deadline" className="mb-1.5 block text-xs font-bold text-slate-700">
                  Hạn nộp
                </label>
                <input
                  id="homework-deadline"
                  type="datetime-local"
                  value={homeworkDeadline}
                  onChange={(event) => setHomeworkDeadline(event.target.value)}
                  className="w-full rounded-full border border-emerald-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-emerald-500 sm:max-w-sm"
                />
              </div>
              <div className="space-y-2.5">
                <label htmlFor="homework-files" className="block text-xs font-bold text-slate-700">
                  File bài tập đính kèm (PDF, Word, ảnh… tối đa 25 MB/file)
                </label>
                <label
                  htmlFor="homework-files"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-300 bg-white/90 px-4 py-3 text-xs font-bold text-emerald-700 transition hover:border-emerald-400 hover:bg-emerald-50/60"
                >
                  <Upload className="h-4 w-4" />
                  Chọn file bài tập để tải lên
                  <input
                    ref={homeworkFileInputRef}
                    id="homework-files"
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.txt,.zip"
                    onChange={handleSelectHomeworkFiles}
                    className="sr-only"
                  />
                </label>

                {homeworkFiles.length > 0 && (
                  <ul className="space-y-1.5">
                    {homeworkFiles.map((file, index) => (
                      <li
                        key={`${file.name}-${file.size}-${index}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs"
                      >
                        <span className="min-w-0 truncate font-semibold text-emerald-900">
                          {file.name} <span className="font-normal text-emerald-700">({formatFileSize(file.size)})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setHomeworkFiles((current) => current.filter((_, i) => i !== index))}
                          aria-label={`Bỏ chọn ${file.name}`}
                          className="shrink-0 rounded-full p-1 text-emerald-700 hover:bg-emerald-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {(() => {
                  const attachedHomework = lessonDetails.sessionMaterials.filter(
                    (material) => material.material_type === 'homework',
                  )
                  if (attachedHomework.length === 0) return null
                  return (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        File BTVN đã đính kèm ({attachedHomework.length})
                      </p>
                      <ul className="divide-y divide-emerald-100 rounded-2xl border border-emerald-200/70 bg-white/90 px-3">
                        {attachedHomework.map((material) => (
                          <li key={material.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-slate-800">{material.title}</p>
                              <p className="text-[11px] text-slate-500">
                                {material.drive_url
                                  ? 'Google Drive'
                                  : `${material.file_name || 'File bài tập'}${material.file_size ? ` · ${formatFileSize(material.file_size)}` : ''}`}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleDownloadMaterial(material)}
                                disabled={downloadingMaterialId === material.id}
                                className="rounded-full border border-emerald-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-emerald-50 disabled:opacity-50"
                              >
                                {downloadingMaterialId === material.id
                                  ? 'Đang tải...'
                                  : material.drive_url && isGoogleDriveUrl(material.drive_url)
                                    ? 'Mở'
                                    : 'Tải xuống'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteMaterial(material)}
                                disabled={deletingMaterialId === material.id}
                                aria-label="Xóa file bài tập"
                                className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                {deletingMaterialId === material.id ? '...' : 'Xóa'}
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })()}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={savingHomework}
                  className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingHomework ? 'Đang lưu...' : homeworkFiles.length > 0 ? `Lưu bài tập & tải lên (${homeworkFiles.length} file)` : 'Lưu bài tập'}
                </button>
              </div>
            </form>
          </section>

          <section className="space-y-3 rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/75 via-white/95 to-yellow-50/60 p-5 shadow-sm backdrop-blur-md">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Bài nộp</h2>
                <p className="mt-1 text-xs text-slate-500">Xem và chấm bài học sinh.</p>
              </div>
              <span className="rounded-full border border-amber-200 bg-amber-100/80 px-3 py-1 text-xs font-extrabold text-amber-800">
                {lessonDetails.submissionCount}
              </span>
            </div>
            <Link
              href={`/gs/lop/${classId}/buoi-hoc/${lessonId}/cham-bai`}
              className="inline-flex rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              Xem bài nộp &amp; chấm bài
            </Link>
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/65 via-white/95 to-emerald-50/55 p-5 shadow-sm backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-teal-100 text-teal-700">
                <Video className="h-4 w-4" />
              </span>
              <h2 className="text-base font-extrabold text-slate-900">Thông tin buổi học</h2>
            </div>
            <p className="mt-3 text-sm font-medium text-slate-600">
              Hình thức: {classData.delivery_mode === 'online' ? 'Học online' : 'Học offline'}
            </p>
            {classData.delivery_mode === 'online' && classData.meet_link && (
              <a
                href={classData.meet_link}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 inline-flex rounded-full border border-sky-200 bg-sky-50 px-4 py-1.5 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
              >
                Mở Google Meet
              </a>
            )}
            <div className="mt-4 flex items-center gap-2 border-t border-teal-100 pt-3 text-xs font-medium text-slate-500">
              <Clock3 className="h-4 w-4 text-teal-600" />
              {session.start_time
                ? `${session.start_time.slice(0, 5)}${session.end_time ? ` – ${session.end_time.slice(0, 5)}` : ''}`
                : 'Chưa đặt giờ học'}
            </div>
          </section>

          <section className="space-y-3 rounded-3xl border border-violet-200/80 bg-gradient-to-br from-violet-50/75 via-white/95 to-indigo-50/60 p-5 shadow-sm backdrop-blur-md">
            <h2 className="text-base font-extrabold text-slate-900">Đề kiểm tra online</h2>
            {lessonDetails.exams.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-violet-200 bg-white/80 p-4 text-sm text-slate-500">
                Chưa có đề kiểm tra gắn với buổi học này.
              </p>
            ) : (
              lessonDetails.exams.map((exam) => (
                <div
                  key={exam.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white/90 p-3.5"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-800">{exam.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Đề buổi học · {exam.duration_minutes} phút ·{' '}
                      {exam.status === 'approved' ? 'Đã duyệt' : exam.status === 'published' ? 'Đang mở' : 'Bản nháp'}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      exam.status === 'approved' || exam.status === 'published'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {exam.status === 'draft' ? 'Bản nháp' : exam.status === 'approved' ? 'Đã duyệt' : 'Đang mở'}
                  </span>
                </div>
              ))
            )}
            <Link
              href="/gs/de-kiem-tra"
              className="inline-flex rounded-full border border-violet-200 bg-white px-4 py-2 text-xs font-bold text-violet-700 shadow-xs transition hover:bg-violet-50"
            >
              Quản lý đề kiểm tra
            </Link>
          </section>
        </div>
      </div>
    </div>
  )
}
