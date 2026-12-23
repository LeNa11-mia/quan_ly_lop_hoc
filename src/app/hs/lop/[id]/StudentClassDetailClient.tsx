'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, CheckCircle2, CreditCard, Download, FileText, NotebookPen, Video } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isGoogleDriveUrl } from '@/lib/google-drive'

interface Session {
  id: string
  title: string
  session_date: string
  start_time: string | null
  is_unlocked: boolean
  session_status: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
}

interface ClassData {
  id: string
  name: string
  grade: string
  fee_per_session: number
  delivery_mode: 'online' | 'offline'
  location: string | null
  meet_link: string | null
  lessons_unlocked: boolean
}

interface Lesson {
  id: string
  title: string
  file_name: string | null
  file_path: string | null
  file_size: number | null
  drive_url: string | null
  session_id: string | null
  material_type: 'document' | 'homework' | null
  created_at: string
}

export default function StudentClassDetailClient({ classId }: { classId: string }) {
  const supabase = createClient()

  const [classData, setClassData] = useState<ClassData | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [attendanceMap, setAttendanceMap] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [downloadingLessonId, setDownloadingLessonId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const lastObservedUnlockState = useRef<boolean | null>(null)

  const fetchClassAndAttendance = useCallback(async () => {
    if (!classId) return
    try {
      setLoading(true)
      setErrorMessage(null)

      const { data: cls, error: classError } = await supabase
        .from('classes')
        .select('id, name, grade, fee_per_session, delivery_mode, location, meet_link, lessons_unlocked')
        .eq('id', classId)
        .single()
      if (classError) throw classError
      const isUnlocked = Number(cls.lessons_unlocked) !== 0
      lastObservedUnlockState.current = isUnlocked
      setClassData({ ...cls, lessons_unlocked: isUnlocked })

      const { data: sessData, error: sessionsError } = await supabase
        .from('sessions')
        .select('id, title, session_date, start_time, is_unlocked, session_status')
        .eq('class_id', classId)
        .order('session_date', { ascending: true })
      if (sessionsError) throw sessionsError

      setSessions(sessData || [])

      const { data: lessonData, error: lessonsError } = await supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
      if (lessonsError) throw lessonsError
      setLessons(lessonData || [])

      const { data: { user } } = await supabase.auth.getUser()
      if (user && sessData && sessData.length > 0) {
        const { data: attData, error: attendanceError } = await supabase.rpc(
          'get_student_class_attendance',
          { p_class_id: classId },
        )
        if (attendanceError) throw attendanceError

        const map: Record<string, string> = {}
        attData?.forEach((item: { session_id: string; status: string }) => {
          map[item.session_id] = item.status
        })
        setAttendanceMap(map)
      } else {
        setAttendanceMap({})
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String(err.message)
            : String(err)
      setErrorMessage(`Không thể tải dữ liệu lớp học: ${message}`)
    } finally {
      setLoading(false)
    }
  }, [classId, supabase])

  const refreshUnlockState = useCallback(async () => {
    if (document.visibilityState !== 'visible') return

    const { data, error } = await supabase
      .from('classes')
      .select('lessons_unlocked')
      .eq('id', classId)
      .maybeSingle()

    if (error) {
      setErrorMessage(`Không thể tải trạng thái mở khóa: ${error.message}`)
      return
    }
    if (!data) return

    const isUnlocked = Number(data.lessons_unlocked) !== 0
    if (lastObservedUnlockState.current !== isUnlocked) {
      lastObservedUnlockState.current = isUnlocked
      setClassData((current) => current ? { ...current, lessons_unlocked: isUnlocked } : current)
    }

    const [{ data: sessionData, error: sessionsError }, { data: lessonData, error: lessonsError }] = await Promise.all([
      supabase
        .from('sessions')
        .select('id, title, session_date, start_time, is_unlocked, session_status')
        .eq('class_id', classId)
        .order('session_date', { ascending: true }),
      supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
    ])

    if (sessionsError) {
      setErrorMessage(`Không thể cập nhật lịch học: ${sessionsError.message}`)
      return
    }
    if (lessonsError) {
      setErrorMessage(`Không thể cập nhật tài liệu lớp: ${lessonsError.message}`)
      return
    }

    const { data: attendanceData, error: attendanceError } = await supabase.rpc(
      'get_student_class_attendance',
      { p_class_id: classId },
    )
    if (attendanceError) {
      setErrorMessage(`Không thể cập nhật điểm danh: ${attendanceError.message}`)
      return
    }

    const nextAttendanceMap: Record<string, string> = {}
    attendanceData?.forEach((item: { session_id: string; status: string }) => {
      nextAttendanceMap[item.session_id] = item.status
    })
    setSessions(sessionData || [])
    setLessons(lessonData || [])
    setAttendanceMap(nextAttendanceMap)
    setErrorMessage(null)
  }, [classId, supabase])

  useEffect(() => {
    const loadTimer = window.setTimeout(() => {
      void fetchClassAndAttendance()
    }, 0)
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') fetchClassAndAttendance()
    }

    const refreshInterval = window.setInterval(refreshUnlockState, 10000)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)

    return () => {
      window.clearTimeout(loadTimer)
      window.clearInterval(refreshInterval)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [fetchClassAndAttendance, refreshUnlockState])

  const handleDownloadLesson = async (lesson: Lesson) => {
    if (lesson.drive_url && isGoogleDriveUrl(lesson.drive_url)) {
      window.open(lesson.drive_url, '_blank', 'noopener,noreferrer')
      return
    }
    if (!lesson.file_path) {
      setErrorMessage('Tài liệu không có đường dẫn hợp lệ.')
      return
    }
    const filePath = lesson.file_path

    setDownloadingLessonId(lesson.id)
    setErrorMessage(null)

    try {
      const { data, error } = await supabase.storage
        .from('class-lessons')
        .download(filePath)
      if (error) throw error

      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = lesson.file_name || lesson.title
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setErrorMessage(`Không thể tải tài liệu: ${message}`)
    } finally {
      setDownloadingLessonId(null)
    }
  }

  const renderStatusBadge = (status?: string) => {
    switch (status) {
      case 'present':
        return <span className="px-2.5 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full">✅ Có mặt</span>
      case 'absent':
        return <span className="px-2.5 py-1 bg-red-100 text-red-700 text-xs font-bold rounded-full">❌ Vắng</span>
      case 'late':
        return <span className="px-2.5 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full">⚠️ Đi muộn</span>
      default:
        return <span className="px-2.5 py-1 bg-slate-100 text-slate-500 text-xs font-medium rounded-full">Chưa điểm danh</span>
    }
  }

  if (loading) return <div className="student-detail-loading">Đang tải thông tin lớp học...</div>
  if (!classData) return <div className="student-detail-loading is-error">Không tìm thấy thông tin lớp học.</div>

  const completedSessions = sessions.filter((session) => session.session_status === 'completed').length

  return (
    <div className="student-class-detail">
      <header className="student-class-hero">
        <div className="student-class-title-row">
          <div className="student-class-title-wrap">
            <h1>{classData.name}</h1>
            <span className={`student-mode-badge ${classData.delivery_mode}`}>{classData.delivery_mode === 'offline' ? 'Hình thức Offline' : 'Hình thức Online'}</span>
          </div>
          <Link href="/hs/trang-chu#classes" className="student-back-classes"><ArrowLeft size={14} /> Danh sách lớp</Link>
        </div>
        <div className="student-class-toolbar">
          {classData.delivery_mode === 'online' ? (
            classData.meet_link ? (
              <a href={classData.meet_link} target="_blank" rel="noreferrer" className="student-meet-primary"><Video size={14} /> Tham gia Google Meet <ArrowUpRight size={13} /></a>
            ) : (
              <span className="student-offline-note"><Video size={14} /> Chưa cập nhật link Google Meet</span>
            )
          ) : (
            <span className="student-offline-note"><CalendarDays size={14} /> {classData.location || 'Lớp học trực tiếp'}</span>
          )}
          <nav className="student-class-tabs" aria-label="Thông tin lớp học">
            <a href="#sessions" className="active"><BookOpen size={13} /> Bài học</a>
            <Link href={`/hs/lop/${classId}/hoc-phi`}><CreditCard size={13} /> Học phí</Link>
            <Link href={`/hs/lop/${classId}/nhat-ky`}><NotebookPen size={13} /> Nhật ký học tập</Link>
          </nav>
        </div>
      </header>

      {errorMessage && <div role="alert" className="student-detail-error">{errorMessage}</div>}

      <section id="sessions" className="student-detail-card">
        <div className="student-detail-section-heading">
          <div><h2><BookOpen size={18} /> Danh sách bài học</h2><p>Tài liệu và bài tập được sắp xếp bên trong từng buổi học.</p></div>
          {sessions.length > 0 && <span className="student-progress-badge"><CheckCircle2 size={13} /> Đã hoàn thành: {completedSessions}/{sessions.length} buổi</span>}
        </div>

        {sessions.length === 0 ? <div className="student-detail-empty"><BookOpen size={22} /><strong>Chưa có buổi học nào</strong><span>Gia sư sẽ cập nhật lịch học và tài liệu tại đây.</span></div> : (
          <div className="student-session-list">{sessions.map((session, index) => {
            const attachedLessons = lessons.filter((lesson) => lesson.session_id === session.id)
            return <article className={`student-session-row ${session.session_status === 'completed' ? 'is-completed' : session.is_unlocked ? 'is-upcoming' : 'is-locked'}`} key={session.id}>
              <div className={`student-session-number ${session.session_status === 'completed' ? 'completed' : session.is_unlocked ? 'upcoming' : 'locked'}`}>{session.session_status === 'completed' ? <CheckCircle2 size={16} /> : String(index + 1).padStart(2, '0')}</div>
              <div className="student-session-copy">
                <h3>{session.title}</h3>
                <p><CalendarDays size={12} /> {session.session_date}{session.start_time ? ` · ${session.start_time.slice(0, 5)}` : ''}<span>·</span>{session.is_unlocked ? 'Đã mở khóa' : 'Nội dung đang khóa'}</p>
                <div className="student-session-badges">
                  {session.session_status === 'completed' ? <span className="student-open-badge"><CheckCircle2 size={11} /> Đã học</span> : <span className="student-not-completed">Chưa học</span>}
                  {attendanceMap[session.id] && renderStatusBadge(attendanceMap[session.id])}
                </div>
                {attachedLessons.length > 0 && <div className="student-session-materials">{attachedLessons.map((lesson) => <div className="student-session-material" key={lesson.id}>
                  <span className="student-session-material-name"><FileText size={12} /><span>{lesson.title}<small>{lesson.material_type === 'homework' ? 'Bài tập về nhà' : lesson.file_name || 'Tài liệu bài giảng'}</small></span></span>
                  {lesson.drive_url && isGoogleDriveUrl(lesson.drive_url) ? <a href={lesson.drive_url} target="_blank" rel="noopener noreferrer">Mở tài liệu <ArrowUpRight size={11} /></a> : <button type="button" onClick={() => handleDownloadLesson(lesson)} disabled={downloadingLessonId === lesson.id}><Download size={11} />{downloadingLessonId === lesson.id ? 'Đang tải...' : 'Tải tài liệu'}</button>}
                </div>)}</div>}
              </div>
              <Link href={`/hs/lop/${classId}/buoi/${session.id}`} className={`student-session-link ${session.is_unlocked ? '' : 'is-locked'}`}>
                {session.is_unlocked ? 'Vào buổi học & Tài liệu' : 'Xem chi tiết & Chuẩn bị'} <ArrowRight size={14} />
              </Link>
            </article>
          })}</div>
        )}
      </section>

    </div>
  )
}
