'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  Paperclip,
  Upload,
  Video,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { getHomeworkStoragePath } from '@/lib/homework-storage'
import { isGoogleDriveUrl } from '@/lib/google-drive'
import { formatFileSize } from '@/lib/lesson-storage'

interface GradeData {
  score: number
  feedback: string | null
  graded_at: string
}

interface SubmissionData {
  id: string
  image_urls: string[]
  submitted_at: string
  is_late: boolean
  status: string
  homework_grades: GradeData[]
}

interface ClassDetails {
  id: string
  name: string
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
  end_time: string | null
  is_unlocked: boolean
  session_status: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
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

interface LessonDetailsData {
  classData: ClassDetails
  session: SessionDetails
  sessionNumber: number | null
  totalSessions: number
  materials: ClassMaterial[]
}

interface SubmissionRow {
  id: string
  image_urls: string[] | null
  submitted_at: string
  is_late: boolean | null
  status: string | null
}

interface GradeRow {
  score: number
  feedback: string | null
  graded_at: string
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new window.Image()

    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const maxDimension = 1200
      const scale = Math.min(1, maxDimension / Math.max(image.width, image.height))
      const width = Math.round(image.width * scale)
      const height = Math.round(image.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height

      const context = canvas.getContext('2d')
      if (!context) {
        reject(new Error('Không thể xử lý ảnh trên trình duyệt này.'))
        return
      }

      context.drawImage(image, 0, 0, width, height)
      canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Không thể nén ảnh.')),
        'image/jpeg',
        0.75
      )
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error(`Không thể đọc ảnh ${file.name}.`))
    }
    image.src = objectUrl
  })
}

export default function StudentLessonClient({
  classId,
  lessonId,
}: {
  classId: string
  lessonId: string
}) {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [submission, setSubmission] = useState<SubmissionData | null>(null)
  const [classData, setClassData] = useState<ClassDetails | null>(null)
  const [session, setSession] = useState<SessionDetails | null>(null)
  const [sessionNumber, setSessionNumber] = useState<number | null>(null)
  const [totalSessions, setTotalSessions] = useState(0)
  const [materials, setMaterials] = useState<ClassMaterial[]>([])
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [downloadingMaterialId, setDownloadingMaterialId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchLessonDetails = useCallback(async (): Promise<LessonDetailsData> => {
    const [
      { data: classRow, error: classError },
      { data: sessionRow, error: sessionError },
      { data: allSessions, error: allSessionsError },
    ] =
      await Promise.all([
        supabase
          .from('classes')
          .select('id, name, delivery_mode, meet_link, lessons_unlocked')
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
      ])

    if (classError) throw classError
    if (sessionError) throw sessionError
    if (allSessionsError) throw allSessionsError
    if (!classRow || !sessionRow) {
      throw new Error('Không tìm thấy buổi học trong lớp này.')
    }

    const [{ data: sessionMaterials, error: sessionMaterialsError }, { data: classMaterials, error: classMaterialsError }] = await Promise.all([
      supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type')
        .eq('class_id', classId)
        .eq('session_id', lessonId)
        .order('created_at', { ascending: false }),
      supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type')
        .eq('class_id', classId)
        .is('session_id', null)
        .order('created_at', { ascending: false }),
    ])
    if (sessionMaterialsError) throw sessionMaterialsError
    if (classMaterialsError) throw classMaterialsError
    const lessonMaterials = [
      ...((sessionMaterials ?? []) as ClassMaterial[]),
      ...((classMaterials ?? []) as ClassMaterial[]),
    ]

    const orderedSessions = allSessions ?? []
    const sessionIndex = orderedSessions.findIndex((item) => item.id === lessonId)

    return {
      classData: classRow as ClassDetails,
      session: sessionRow as SessionDetails,
      sessionNumber: sessionIndex >= 0 ? sessionIndex + 1 : null,
      totalSessions: orderedSessions.length,
      materials: lessonMaterials,
    }
  }, [classId, lessonId, supabase])

  const fetchStudentSubmission = useCallback(async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError) throw userError
    if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

    const { data, error } = await supabase
      .from('student_submissions')
      .select('id, image_urls, submitted_at, is_late, status')
      .eq('class_id', classId)
      .eq('lesson_id', lessonId)
      .eq('student_id', userData.user.id)
      .maybeSingle()

    if (error) throw error
    if (!data) return null

    const submissionRow = data as SubmissionRow
    const [{ data: grades, error: gradesError }, signedImageUrls] = await Promise.all([
      supabase
        .from('homework_grades')
        .select('score, feedback, graded_at')
        .eq('submission_id', submissionRow.id)
        .order('graded_at', { ascending: false })
        .limit(1),
      Promise.all((submissionRow.image_urls ?? []).map(async (storedPath) => {
        const { data: signedFile, error: signedUrlError } = await supabase.storage
          .from('homework_submissions')
          .createSignedUrl(getHomeworkStoragePath(storedPath), 3600)
        if (signedUrlError) throw signedUrlError
        return signedFile.signedUrl
      })),
    ])

    if (gradesError) throw gradesError

    return {
      id: submissionRow.id,
      image_urls: signedImageUrls,
      submitted_at: submissionRow.submitted_at,
      is_late: Boolean(submissionRow.is_late),
      status: submissionRow.status ?? 'submitted',
      homework_grades: (grades ?? []) as GradeRow[],
    } satisfies SubmissionData
  }, [classId, lessonId, supabase])

  useEffect(() => {
    let cancelled = false

    const loadSubmission = async () => {
      try {
        const [result, lessonDetails] = await Promise.all([
          fetchStudentSubmission(),
          fetchLessonDetails(),
        ])
        if (!cancelled) {
          setSubmission(result)
          setClassData(lessonDetails.classData)
          setSession(lessonDetails.session)
          setSessionNumber(lessonDetails.sessionNumber)
          setTotalSessions(lessonDetails.totalSessions)
          setMaterials(lessonDetails.materials)
          setErrorMessage(null)
        }
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải thông tin buổi học: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadSubmission()
    return () => {
      cancelled = true
    }
  }, [fetchLessonDetails, fetchStudentSubmission])

  useEffect(() => () => previews.forEach((preview) => URL.revokeObjectURL(preview)), [previews])

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    setSelectedFiles(files.filter((file) => file.type.startsWith('image/')))
    setPreviews(files
      .filter((file) => file.type.startsWith('image/'))
      .map((file) => URL.createObjectURL(file)))
    setErrorMessage(null)
    setSuccessMessage(null)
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
    const filePath = material.file_path

    setDownloadingMaterialId(material.id)
    setErrorMessage(null)

    try {
      const { data, error } = await supabase.storage
        .from('class-lessons')
        .download(filePath)
      if (error) throw error

      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = material.file_name || material.title
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setErrorMessage(`Không thể tải tài liệu: ${getErrorMessage(error)}`)
    } finally {
      setDownloadingMaterialId(null)
    }
  }

  const handleSubmitHomework = async () => {
    if (selectedFiles.length === 0) {
      setErrorMessage('Vui lòng chọn ảnh bài làm.')
      return
    }

    setIsUploading(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    const uploadedPaths: string[] = []

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

      const uploadedUrls: string[] = []
      for (const [index, file] of selectedFiles.entries()) {
        const compressedImage = await compressImage(file)
        const filePath = `${classId}/${lessonId}/${userData.user.id}/${crypto.randomUUID()}-${index}.jpg`
        const { data: uploadedFile, error: uploadError } = await supabase.storage
          .from('homework_submissions')
          .upload(filePath, compressedImage, { contentType: 'image/jpeg' })

        if (uploadError) throw uploadError
        uploadedPaths.push(uploadedFile.path)

        uploadedUrls.push(uploadedFile.path)
      }

      const { error: submissionError } = await supabase
        .from('student_submissions')
        .upsert({
          class_id: classId,
          lesson_id: lessonId,
          student_id: userData.user.id,
          image_urls: uploadedUrls,
          submitted_at: new Date().toISOString(),
        }, { onConflict: 'class_id,lesson_id,student_id' })

      if (submissionError) throw submissionError

      const result = await fetchStudentSubmission()
      setSubmission(result)
      setSelectedFiles([])
      setPreviews([])
      if (fileInputRef.current) fileInputRef.current.value = ''
      setSuccessMessage('Đã nộp bài tập thành công.')
    } catch (error) {
      if (uploadedPaths.length > 0) {
        await supabase.storage.from('homework_submissions').remove(uploadedPaths)
      }
      setErrorMessage(`Lỗi nộp bài: ${getErrorMessage(error)}`)
    } finally {
      setIsUploading(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-2 py-6 sm:px-4">
        <div className="rounded-3xl border border-emerald-200/80 bg-white/85 p-8 text-center text-sm font-medium text-slate-500 shadow-sm backdrop-blur-md">
          Đang tải thông tin buổi học...
        </div>
      </div>
    )
  }

  const grade = submission?.homework_grades[0]
  const submissionIsLate = Boolean(submission?.is_late) || Boolean(
    submission && session?.homework_deadline &&
    new Date(submission.submitted_at) > new Date(session.homework_deadline)
  )
  const deadlineHasPassed = Boolean(
    session?.homework_deadline && new Date() > new Date(session.homework_deadline)
  )

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-2 pb-12 pt-2 sm:px-4">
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
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {sessionNumber !== null && (
                <span className="inline-flex items-center rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-extrabold text-white shadow-xs">
                  Đang ở Buổi {sessionNumber} / {totalSessions}
                </span>
              )}
              <span className="text-xs font-bold text-emerald-700">
                {classData?.name || `Mã lớp: ${classId}`}
              </span>
              {classData && (
                <span className="rounded-full border border-teal-200 bg-white/90 px-3 py-0.5 text-xs font-semibold text-teal-800">
                  Hình thức: {classData.delivery_mode === 'online' ? 'Học Online' : 'Học Offline'}
                </span>
              )}
            </div>
            <h1 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              {session?.title || 'Chi tiết buổi học'}
            </h1>
            {session && (
              <p className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
                <CalendarDays className="h-3.5 w-3.5 text-emerald-600" />
                <span>
                  Ngày học: {session.session_date}
                  {session.start_time ? ` · ${session.start_time.slice(0, 5)}` : ''}
                  {session.end_time ? ` – ${session.end_time.slice(0, 5)}` : ''}
                </span>
              </p>
            )}
            {session?.note && (
              <p className="mt-3 whitespace-pre-wrap rounded-2xl border border-emerald-100/90 bg-white/80 px-3.5 py-2.5 text-sm text-slate-700">
                {session.note}
              </p>
            )}
          </div>
          <Link
            href={`/hs/lop/${classId}`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại lớp học
          </Link>
        </div>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm font-medium text-rose-700 shadow-xs backdrop-blur-sm"
        >
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm font-medium text-emerald-800 shadow-xs backdrop-blur-sm"
        >
          {successMessage}
        </div>
      )}

      {session && classData && classData.delivery_mode === 'online' && classData.meet_link && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-teal-200/80 bg-gradient-to-r from-teal-50/80 via-white/95 to-sky-50/70 p-4 shadow-sm backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-teal-100 text-teal-700">
              <Video className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-teal-950">Phòng học trực tuyến</p>
              <p className="break-all text-xs text-teal-700">{classData.meet_link}</p>
            </div>
          </div>
          <a
            href={classData.meet_link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Vào lớp học
          </a>
        </section>
      )}

      <div className={session && classData ? 'grid items-start gap-5 lg:grid-cols-2' : 'space-y-5'}>
        {session && classData && (
          <div className="space-y-5">
            {(() => {
              const homeworkAttachments = materials.filter(
                (material) => material.session_id === lessonId && material.material_type === 'homework',
              )
              const hasHomeworkBox = Boolean(
                session.homework_title ||
                  session.homework_description ||
                  session.homework_deadline ||
                  homeworkAttachments.length > 0,
              )
              if (!hasHomeworkBox) return null
              return (
                <section className="space-y-3.5 rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/80 via-white/95 to-yellow-50/65 p-5 shadow-sm backdrop-blur-md">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-base font-extrabold text-amber-950">
                      {session.homework_title || 'Bài tập về nhà'}
                    </h2>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700">
                      <Clock3 className="h-4 w-4" />
                    </span>
                  </div>
                  {session.homework_description && (
                    <p className="whitespace-pre-wrap text-sm text-amber-950/90">
                      {session.homework_description}
                    </p>
                  )}
                  {session.homework_deadline && (
                    <p className="rounded-2xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2 text-xs font-semibold text-amber-900">
                      Hạn nộp: {new Date(session.homework_deadline).toLocaleString('vi-VN')}
                      {deadlineHasPassed && !submission && ' · Đã quá hạn, vẫn có thể nộp và sẽ được đánh dấu trễ'}
                    </p>
                  )}
                  {homeworkAttachments.length > 0 && (
                    <div className="space-y-2 border-t border-amber-200/80 pt-3">
                      <p className="text-xs font-bold text-amber-900">
                        File bài tập đính kèm ({homeworkAttachments.length})
                      </p>
                      <ul className="space-y-2">
                        {homeworkAttachments.map((file) => (
                          <li
                            key={file.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/70 bg-white/85 px-3.5 py-2.5 text-xs"
                          >
                            <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-amber-950">
                              <Paperclip className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                              <span className="truncate">
                                {file.title}
                                {file.file_size ? ` · ${formatFileSize(file.file_size)}` : ''}
                              </span>
                            </span>
                            {file.drive_url && isGoogleDriveUrl(file.drive_url) ? (
                              <a
                                href={file.drive_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-50"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Mở tài liệu
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleDownloadMaterial(file)}
                                disabled={downloadingMaterialId === file.id}
                                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-50 disabled:opacity-50"
                              >
                                <Download className="h-3 w-3" />
                                {downloadingMaterialId === file.id ? 'Đang tải...' : 'Tải file bài tập'}
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )
            })()}

            <section className="space-y-4 rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/75 via-white/95 to-blue-50/60 p-5 shadow-sm backdrop-blur-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Tài liệu và giáo trình</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Tài liệu và bài giảng được mở theo trạng thái của lớp và buổi học.
                  </p>
                </div>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-sky-100 text-sky-700">
                  <BookOpen className="h-4 w-4" />
                </span>
              </div>
              {!classData.lessons_unlocked && !session.is_unlocked ? (
                <p className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-sm font-medium text-amber-800">
                  Gia sư chưa mở khóa buổi học này. Bạn có thể quay lại sau.
                </p>
              ) : materials.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-sky-200/80 bg-white/80 p-4 text-sm text-slate-500">
                  Chưa có tài liệu đính kèm cho lớp học này.
                </p>
              ) : (
                <ul className="divide-y divide-sky-100 rounded-2xl border border-sky-100 bg-white/85 px-3.5">
                  {materials.map((material) => (
                    <li
                      key={material.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                          <FileText className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="break-words text-sm font-bold text-slate-800">{material.title}</p>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              !material.session_id
                                ? 'bg-slate-100 text-slate-600'
                                : material.material_type === 'homework'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-sky-100 text-sky-800'
                            }`}>
                              {!material.session_id
                                ? 'Tài liệu chung'
                                : material.material_type === 'homework'
                                  ? 'Tài liệu BTVN'
                                  : 'Tài liệu buổi học'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">{material.drive_url
                            ? 'Google Drive'
                            : `${material.file_name || 'Tài liệu đã tải lên'}${material.file_size ? ` · ${(material.file_size / (1024 * 1024)).toFixed(1)} MB` : ''}`}
                          </p>
                        </div>
                      </div>
                      {material.drive_url && isGoogleDriveUrl(material.drive_url) ? (
                        <a
                          href={material.drive_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-sky-50"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Mở Google Drive
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDownloadMaterial(material)}
                          disabled={downloadingMaterialId === material.id}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-sky-50 disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingMaterialId === material.id ? 'Đang tải...' : 'Tải về'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        <div className="space-y-5">
          {submission ? (
            <section className="space-y-5 rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/65 via-white/95 to-teal-50/55 p-5 shadow-sm backdrop-blur-md">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-emerald-100 pb-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                  <div>
                    <span className="block text-xs font-semibold text-slate-500">Thời gian nộp bài</span>
                    <span className="text-sm font-bold text-slate-800">
                      {new Date(submission.submitted_at).toLocaleString('vi-VN')}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                    submissionIsLate
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {submissionIsLate ? 'Nộp muộn' : 'Nộp đúng hạn'}
                  </span>
                  {grade ? (
                    <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
                      Đã chấm điểm
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      Đang chờ chấm
                    </span>
                  )}
                </div>
              </div>

              {grade ? (
                <div className="space-y-3 rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 to-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-base font-extrabold text-emerald-900">Kết quả bài tập</h2>
                    <p className="text-right">
                      <span className="text-3xl font-extrabold text-emerald-700">{grade.score}</span>
                      <span className="font-bold text-emerald-800"> / 10 điểm</span>
                    </p>
                  </div>
                  {grade.feedback && (
                    <div className="space-y-2 border-t border-emerald-200 pt-3">
                      <h3 className="text-xs font-bold uppercase text-emerald-800">Nhận xét của gia sư</h3>
                      <blockquote className="whitespace-pre-line rounded-xl border border-emerald-100 bg-white/90 p-3 text-sm italic text-emerald-950">
                        {grade.feedback}
                      </blockquote>
                    </div>
                  )}
                  {grade.graded_at && (
                    <p className="text-xs font-medium text-emerald-800">
                      Chấm lúc: {new Date(grade.graded_at).toLocaleString('vi-VN')}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-sm font-medium text-amber-800">
                  Gia sư đang kiểm tra và chấm bài. Kết quả sẽ hiển thị tại đây khi hoàn tất.
                </div>
              )}

              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-800">
                  Bài làm đã nộp ({submission.image_urls.length} ảnh)
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {submission.image_urls.map((url, index) => (
                    <a
                      key={`${submission.id}-${index}`}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="relative block aspect-square overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-xs transition hover:opacity-90"
                    >
                      <Image
                        src={url}
                        alt={`Ảnh bài làm ${index + 1}`}
                        fill
                        unoptimized
                        sizes="(max-width: 640px) 50vw, 33vw"
                        className="object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            </section>
          ) : (
            <section className="space-y-4 rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/65 via-white/95 to-teal-50/55 p-5 shadow-sm backdrop-blur-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Nộp bài tập về nhà</h2>
                  <p className="mt-1 text-xs text-slate-500">Chọn ảnh rõ nét, có thể nộp nhiều ảnh cùng lúc.</p>
                </div>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <Upload className="h-4 w-4" />
                </span>
              </div>
              <div className="rounded-2xl border-2 border-dashed border-emerald-200/90 bg-white/85 p-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileSelect}
                  className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-full file:border file:border-emerald-200 file:bg-emerald-50 file:px-4 file:py-2 file:text-xs file:font-bold file:text-emerald-800 hover:file:bg-emerald-100"
                />
              </div>

              {previews.length > 0 && (
                <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-3">
                  {previews.map((preview, index) => (
                    <div
                      key={`${preview}-${index}`}
                      className="relative aspect-square overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-xs"
                    >
                      <Image
                        src={preview}
                        alt={`Ảnh xem trước ${index + 1}`}
                        fill
                        unoptimized
                        sizes="(max-width: 640px) 50vw, 33vw"
                        className="object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleSubmitHomework}
                disabled={isUploading || selectedFiles.length === 0}
                className="w-full rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
              >
                {isUploading ? 'Đang gửi bài...' : 'Nộp bài ngay'}
              </button>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
