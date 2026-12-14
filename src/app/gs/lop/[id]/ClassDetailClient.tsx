'use client'

import { useState, useEffect, useCallback, useMemo, useRef, type ChangeEvent } from 'react'
import Link from 'next/link'
import { TutorClassNavigation } from '@/components/TutorClassNavigation'
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  FileText,
  Plus,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isGoogleDriveUrl } from '@/lib/google-drive'
import { formatFileSize, uploadLessonFiles } from '@/lib/lesson-storage'

interface ClassData {
  id: string
  name: string
  grade: string
  invite_code: string
  fee_per_session: number
  delivery_mode: 'online' | 'offline'
  location: string | null
  meet_link: string | null
  lessons_unlocked: boolean
}

interface Student {
  id: string
  full_name: string
  email: string
}

interface StudentLog {
  id: string
  student_id: string
  log_type: 'violation' | 'praise' | 'note'
  title: string
  description: string | null
  points_deducted: number
  created_at: string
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

interface Curriculum {
  id: string
  title: string
  grade_level: number | null
}

interface Session {
  id: string
  title: string
  session_date: string
  start_time: string | null
  end_time?: string | null
  note: string | null
  homework_title?: string | null
  homework_description?: string | null
  homework_deadline?: string | null
  is_unlocked?: boolean
  session_status?: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
  created_at?: string
}

function toLocalDateTimeInput(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return localDate.toISOString().slice(0, 16)
}

interface AttendanceRecord {
  student_id: string
  status: 'present' | 'absent' | 'late'
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

export default function ClassDetailClient({ classId }: { classId: string }) {
  const supabase = createClient()

  const [classData, setClassData] = useState<ClassData | null>(null)
  const [students, setStudents] = useState<Student[]>([])
  const [studentLogs, setStudentLogs] = useState<StudentLog[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [curricula, setCurricula] = useState<Curriculum[]>([])
  const [appliedCurriculumIds, setAppliedCurriculumIds] = useState<string[]>([])
  const [selectedCurriculumId, setSelectedCurriculumId] = useState('')
  const [loading, setLoading] = useState(true)
  const [deliveryMode, setDeliveryMode] = useState<'online' | 'offline'>('online')
  const [location, setLocation] = useState('')
  const [meetLink, setMeetLink] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)
  const [savingUnlock, setSavingUnlock] = useState(false)
  const [lessonTitle, setLessonTitle] = useState('')
  const [lessonDriveUrl, setLessonDriveUrl] = useState('')
  const [lessonSessionId, setLessonSessionId] = useState('')
  const [lessonMaterialType, setLessonMaterialType] = useState<'document' | 'homework'>('document')
  const [savingLesson, setSavingLesson] = useState(false)
  const [deletingLessonId, setDeletingLessonId] = useState<string | null>(null)
  const [downloadingLessonId, setDownloadingLessonId] = useState<string | null>(null)

  // Buổi học đang mở chi tiết (tài liệu & BTVN)
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null)
  const [expandedSessionTab, setExpandedSessionTab] = useState<'materials' | 'homework'>('materials')
  const [sessionMaterialTitle, setSessionMaterialTitle] = useState('')
  const [sessionMaterialDriveUrl, setSessionMaterialDriveUrl] = useState('')
  const [sessionMaterialType, setSessionMaterialType] = useState<'document' | 'homework'>('document')
  const [savingSessionMaterial, setSavingSessionMaterial] = useState(false)
  const [sessionHwTitle, setSessionHwTitle] = useState('')
  const [sessionHwDescription, setSessionHwDescription] = useState('')
  const [sessionHwDeadline, setSessionHwDeadline] = useState('')
  const [sessionHwFiles, setSessionHwFiles] = useState<File[]>([])
  const sessionHwFileInputRef = useRef<HTMLInputElement>(null)
  const [savingSessionHw, setSavingSessionHw] = useState(false)

  // Form tạo buổi học
  const [newSessionTitle, setNewSessionTitle] = useState('')
  const [newSessionDate, setNewSessionDate] = useState('')
  const [creatingSession, setCreatingSession] = useState(false)
  const [applyingCurriculum, setApplyingCurriculum] = useState(false)
  const [curriculumStartDate, setCurriculumStartDate] = useState('')

  // Điểm danh
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [attendanceData, setAttendanceData] = useState<Record<string, 'present' | 'absent' | 'late'>>({})
  const [savingAttendance, setSavingAttendance] = useState(false)
  const [activeLogStudentId, setActiveLogStudentId] = useState<string | null>(null)
  const [logType, setLogType] = useState<StudentLog['log_type']>('violation')
  const [logTitle, setLogTitle] = useState('')
  const [logDescription, setLogDescription] = useState('')
  const [logPoints, setLogPoints] = useState('0')
  const [savingLog, setSavingLog] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<'overview' | 'students' | 'sessions'>('overview')

  useEffect(() => {
    const syncViewToHash = () => {
      const hash = window.location.hash.slice(1)
      const nextView: 'overview' | 'students' | 'sessions' =
        hash === 'students'
          ? 'students'
          : hash === 'curriculum' || hash === 'session-management'
            ? 'sessions'
            : 'overview'
      setActiveView(nextView)
      if (hash) {
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
          document.getElementById(hash)?.scrollIntoView({ block: 'start' })
        }))
      }
    }

    syncViewToHash()
    window.addEventListener('hashchange', syncViewToHash)
    window.addEventListener('popstate', syncViewToHash)
    return () => {
      window.removeEventListener('hashchange', syncViewToHash)
      window.removeEventListener('popstate', syncViewToHash)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const today = new Date().toISOString().split('T')[0]
      setNewSessionDate(today)
      setCurriculumStartDate(today)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  // Tải thông tin lớp, danh sách học sinh và danh sách buổi học
  const fetchClassInfo = useCallback(async () => {
    if (!classId) return
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(classId)) {
      setLoading(false)
      return
    }
    try {
      setLoading(true)

      const { data: cls, error: classError } = await supabase
        .from('classes')
        .select('*')
        .eq('id', classId)
        .single()
      if (classError) throw classError
      setClassData({ ...cls, lessons_unlocked: Number(cls.lessons_unlocked) !== 0 })
      setDeliveryMode(cls.delivery_mode ?? 'online')
      setLocation(cls.location ?? '')
      setMeetLink(cls.meet_link ?? '')

      const { data: lessonData, error: lessonError } = await supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
      if (lessonError) throw lessonError
      setLessons(lessonData || [])

      const { data: studentData, error: studentsError } = await supabase.rpc(
        'get_tutor_class_students',
        { p_class_id: classId }
      )
      if (studentsError) throw studentsError
      setStudents((studentData ?? []).map((student: {
        id: string
        full_name: string | null
        email: string | null
      }) => ({
        id: student.id,
        full_name: student.full_name && student.full_name !== student.email ? student.full_name : 'Học sinh',
        email: student.email || '',
      })))

      const { data: logData, error: logsError } = await supabase
        .from('student_logs')
        .select('id, student_id, log_type, title, description, points_deducted, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
      if (logsError) throw logsError
      setStudentLogs((logData ?? []) as StudentLog[])

      const { data: sessData } = await supabase
        .from('sessions')
        .select('*')
        .eq('class_id', classId)
        .order('session_date', { ascending: false })

      setSessions(sessData || [])

      const [curriculaResult, applicationsResult] = await Promise.all([
        supabase
          .from('curricula')
          .select('id, title, grade_level')
          .order('title', { ascending: true }),
        supabase
          .from('class_curriculum_applications')
          .select('curriculum_id')
          .eq('class_id', classId),
      ])

      if (curriculaResult.error) throw curriculaResult.error
      if (applicationsResult.error) throw applicationsResult.error
      const availableCurricula = (curriculaResult.data ?? []) as Curriculum[]
      const gradeCurricula = availableCurricula.filter((curriculum) =>
        curriculum.grade_level === null || curriculum.grade_level === Number(cls.grade),
      )
      const appliedIds = (applicationsResult.data ?? []).map((application) => application.curriculum_id)
      setCurricula(gradeCurricula)
      setAppliedCurriculumIds(appliedIds)
      setSelectedCurriculumId((current) => (
        current && gradeCurricula.some((curriculum) => curriculum.id === current && !appliedIds.includes(current))
          ? current
          : gradeCurricula.find((curriculum) => !appliedIds.includes(curriculum.id))?.id ?? ''
      ))
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String(err.message)
            : String(err)
      setMsg(`Lỗi tải dữ liệu lớp học: ${message}`)
    } finally {
      setLoading(false)
    }
  }, [classId, supabase])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchClassInfo()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [fetchClassInfo])

  const handleSaveClassSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSettings(true)
    setMsg(null)

    try {
      const { data, error } = await supabase
        .from('classes')
        .update({
          delivery_mode: deliveryMode,
          location: deliveryMode === 'offline' ? location.trim() || null : null,
          meet_link: deliveryMode === 'online' ? meetLink.trim() || null : null,
        })
        .eq('id', classId)
        .select('*')
        .single()

      if (error) throw error
      setClassData(data)
      setMsg('Đã cập nhật hình thức và thông tin địa điểm học.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setMsg(`Lỗi cập nhật thông tin lớp: ${message}`)
    } finally {
      setSavingSettings(false)
    }
  }

  const handleToggleLessons = async () => {
    if (!classData) return
    const nextUnlocked = !classData.lessons_unlocked
    setSavingUnlock(true)
    setMsg(null)

    try {
      const { data, error } = await supabase
        .from('classes')
        .update({ lessons_unlocked: nextUnlocked ? 1 : 0 })
        .eq('id', classId)
        .select('lessons_unlocked')
        .single()

      if (error) throw error
      const isUnlocked = Number(data.lessons_unlocked) !== 0
      setClassData({ ...classData, lessons_unlocked: isUnlocked })
      setMsg(isUnlocked ? 'Đã mở khóa tài liệu dùng chung của lớp.' : 'Đã khóa tài liệu dùng chung của lớp.')
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String(err.message)
            : String(err)
      setMsg(`Lỗi thay đổi trạng thái mở khóa: ${message}`)
    } finally {
      setSavingUnlock(false)
    }
  }

  const handleSaveLessonLink = async (e: React.FormEvent) => {
    e.preventDefault()
    const driveUrl = lessonDriveUrl.trim()
    if (!isGoogleDriveUrl(driveUrl)) {
      setMsg('Vui lòng nhập đường dẫn Google Drive hoặc Google Docs hợp lệ (https://).')
      return
    }

    setSavingLesson(true)
    setMsg(null)

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

      const { error: lessonError } = await supabase.from('class_lessons').insert({
        class_id: classId,
        session_id: lessonSessionId || null,
        material_type: lessonSessionId ? lessonMaterialType : null,
        title: lessonTitle.trim() || (lessonSessionId && lessonMaterialType === 'homework' ? 'Tài liệu BTVN' : 'Tài liệu'),
        drive_url: driveUrl,
        uploaded_by: userData.user.id,
      })
      if (lessonError) throw lessonError

      const { data, error: refreshError } = await supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
      if (refreshError) throw refreshError

      setLessons(data || [])
      setLessonTitle('')
      setLessonDriveUrl('')
      setLessonSessionId('')
      setLessonMaterialType('document')
      setMsg('Đã thêm liên kết tài liệu vào lớp học.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setMsg(`Lỗi thêm liên kết tài liệu: ${message}`)
    } finally {
      setSavingLesson(false)
    }
  }

  const handleDownloadLesson = async (lesson: Lesson) => {
    if (lesson.drive_url && isGoogleDriveUrl(lesson.drive_url)) {
      window.open(lesson.drive_url, '_blank', 'noopener,noreferrer')
      return
    }
    if (!lesson.file_path) {
      setMsg('Tài liệu không có đường dẫn hợp lệ.')
      return
    }
    const filePath = lesson.file_path

    setDownloadingLessonId(lesson.id)
    setMsg(null)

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
      setMsg(`Lỗi tải tài liệu về: ${message}`)
    } finally {
      setDownloadingLessonId(null)
    }
  }

  const handleDeleteLesson = async (lesson: Lesson) => {
    setDeletingLessonId(lesson.id)
    setMsg(null)

    try {
      if (lesson.file_path) {
        const { error: fileError } = await supabase.storage
          .from('class-lessons')
          .remove([lesson.file_path])
        if (fileError) throw fileError
      }

      const { error: lessonError } = await supabase
        .from('class_lessons')
        .delete()
        .eq('id', lesson.id)
      if (lessonError) throw lessonError

      setLessons((current) => current.filter((item) => item.id !== lesson.id))
      setMsg('Đã xóa tài liệu khỏi lớp.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setMsg(`Lỗi xóa tài liệu: ${message}`)
    } finally {
      setDeletingLessonId(null)
    }
  }

  // Tạo buổi học mới
  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSessionTitle.trim() || !classId) return

    setCreatingSession(true)
    setMsg(null)

    try {
      const { error } = await supabase.from('sessions').insert({
        class_id: classId,
        title: newSessionTitle,
        session_date: newSessionDate,
      })

      if (error) throw error

      setNewSessionTitle('')
      setMsg('Đã tạo buổi học thành công!')
      fetchClassInfo()
    } catch (err: unknown) {
      setMsg(`Lỗi: ${getErrorMessage(err)}`)
    } finally {
      setCreatingSession(false)
    }
  }

  const handleApplyCurriculum = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedCurriculumId || !curriculumStartDate) {
      setMsg('Vui lòng chọn giáo trình và ngày bắt đầu.')
      return
    }

    const curriculum = curricula.find((item) => item.id === selectedCurriculumId)
    if (!curriculum) {
      setMsg('Không tìm thấy giáo trình đã chọn.')
      return
    }
    const willReplaceOldSessions = appliedCurriculumIds.length === 0 && sessions.length > 0
    const confirmMessage = willReplaceOldSessions
      ? `Áp dụng "${curriculum.title}"? ${sessions.length} buổi học cũ của lớp sẽ bị xóa và thay thế bằng các buổi học cùng tài liệu mẫu của giáo trình này. Mỗi giáo trình chỉ áp dụng một lần cho mỗi lớp.`
      : `Áp dụng "${curriculum.title}"? Các buổi học và tài liệu mẫu sẽ được thêm vào lớp. Mỗi giáo trình chỉ áp dụng một lần cho mỗi lớp.`
    if (!window.confirm(confirmMessage)) {
      return
    }

    setApplyingCurriculum(true)
    setMsg(null)
    try {
      const { data, error } = await supabase.rpc('apply_curriculum_to_class', {
        p_class_id: classId,
        p_curriculum_id: selectedCurriculumId,
        p_start_date: curriculumStartDate,
      })
      if (error) throw error

      setExpandedSessionId(null)
      setActiveSessionId(null)
      await fetchClassInfo()
      setMsg(
        willReplaceOldSessions
          ? `Đã thay thế các buổi học cũ bằng ${data} buổi học từ giáo trình "${curriculum.title}" và đồng bộ tài liệu mẫu.`
          : `Đã tạo ${data} buổi học từ giáo trình "${curriculum.title}" và đồng bộ tài liệu mẫu.`,
      )
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String(err.message)
            : String(err)
      setMsg(`Lỗi áp dụng giáo trình: ${message}`)
    } finally {
      setApplyingCurriculum(false)
    }
  }

  const sessionNumberMap = useMemo(() => {
    const sorted = [...sessions].sort((a, b) => {
      const dateCompare = a.session_date.localeCompare(b.session_date)
      if (dateCompare !== 0) return dateCompare
      const createdCompare = (a.created_at ?? '').localeCompare(b.created_at ?? '')
      if (createdCompare !== 0) return createdCompare
      return a.id.localeCompare(b.id)
    })
    const map = new Map<string, number>()
    sorted.forEach((session, idx) => {
      map.set(session.id, idx + 1)
    })
    return map
  }, [sessions])

  const handleToggleSessionPanel = (session: Session) => {
    if (expandedSessionId === session.id) {
      setExpandedSessionId(null)
      return
    }
    setExpandedSessionId(session.id)
    setExpandedSessionTab('materials')
    setSessionMaterialTitle('')
    setSessionMaterialDriveUrl('')
    setSessionMaterialType('document')
    setSessionHwTitle(session.homework_title ?? '')
    setSessionHwDescription(session.homework_description ?? '')
    setSessionHwDeadline(toLocalDateTimeInput(session.homework_deadline))
    setSessionHwFiles([])
    setMsg(null)
  }

  const handleSelectSessionHwFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? [])
    if (picked.length === 0) return
    setSessionHwFiles((current) => [...current, ...picked])
    if (sessionHwFileInputRef.current) sessionHwFileInputRef.current.value = ''
    setMsg(null)
  }

  const handleAddSessionMaterial = async (e: React.FormEvent, sessionId: string) => {
    e.preventDefault()
    const driveUrl = sessionMaterialDriveUrl.trim()
    if (!isGoogleDriveUrl(driveUrl)) {
      setMsg('Vui lòng nhập đường dẫn Google Drive hoặc Google Docs hợp lệ (https://).')
      return
    }

    setSavingSessionMaterial(true)
    setMsg(null)

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

      const { error: lessonError } = await supabase.from('class_lessons').insert({
        class_id: classId,
        session_id: sessionId,
        material_type: sessionMaterialType,
        title: sessionMaterialTitle.trim() || (sessionMaterialType === 'homework' ? 'Tài liệu BTVN' : 'Tài liệu buổi học'),
        drive_url: driveUrl,
        uploaded_by: userData.user.id,
      })
      if (lessonError) throw lessonError

      const { data, error: refreshError } = await supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
      if (refreshError) throw refreshError

      setLessons(data || [])
      setSessionMaterialTitle('')
      setSessionMaterialDriveUrl('')
      setSessionMaterialType('document')
      const sessionNum = sessionNumberMap.get(sessionId)
      setMsg(`Đã thêm tài liệu vào ${sessionNum ? `Buổi ${sessionNum}` : 'buổi học'}.`)
    } catch (err) {
      setMsg(`Lỗi thêm tài liệu buổi học: ${getErrorMessage(err)}`)
    } finally {
      setSavingSessionMaterial(false)
    }
  }

  const handleSaveSessionHomework = async (e: React.FormEvent, sessionId: string) => {
    e.preventDefault()
    setSavingSessionHw(true)
    setMsg(null)

    try {
      const nextTitle = sessionHwTitle.trim() || null
      const nextDescription = sessionHwDescription.trim() || null
      const nextDeadline = sessionHwDeadline ? new Date(sessionHwDeadline).toISOString() : null

      const { error } = await supabase.rpc('set_session_homework', {
        p_session_id: sessionId,
        p_homework_title: nextTitle,
        p_homework_description: nextDescription,
        p_homework_deadline: nextDeadline,
      })
      if (error) throw error

      const uploadedCount = sessionHwFiles.length
      if (uploadedCount > 0) {
        const { data: userData, error: userError } = await supabase.auth.getUser()
        if (userError) throw userError
        if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

        await uploadLessonFiles({
          supabase,
          classId,
          sessionId,
          files: sessionHwFiles,
          materialType: 'homework',
          userId: userData.user.id,
        })
        setSessionHwFiles([])

        const { data: refreshedLessons, error: refreshError } = await supabase
          .from('class_lessons')
          .select('id, title, file_name, file_path, file_size, drive_url, session_id, material_type, created_at')
          .eq('class_id', classId)
          .order('created_at', { ascending: false })
        if (refreshError) throw refreshError
        setLessons(refreshedLessons || [])
      }

      setSessions((current) =>
        current.map((item) =>
          item.id === sessionId
            ? {
                ...item,
                homework_title: nextTitle,
                homework_description: nextDescription,
                homework_deadline: nextDeadline,
              }
            : item,
        ),
      )
      const sessionNum = sessionNumberMap.get(sessionId)
      setMsg(
        uploadedCount > 0
          ? `Đã lưu BTVN và tải lên ${uploadedCount} file cho ${sessionNum ? `Buổi ${sessionNum}` : 'buổi học'}.`
          : `Đã lưu bài tập về nhà cho ${sessionNum ? `Buổi ${sessionNum}` : 'buổi học'}.`,
      )
    } catch (err) {
      setMsg(`Lỗi lưu bài tập về nhà: ${getErrorMessage(err)}`)
    } finally {
      setSavingSessionHw(false)
    }
  }

  // Mở bảng điểm danh
  const handleOpenAttendance = async (sessionId: string) => {
    setActiveSessionId(sessionId)
    setMsg(null)

    const { data } = await supabase
      .from('attendance')
      .select('student_id, status')
      .eq('session_id', sessionId)

    const initialMap: Record<string, 'present' | 'absent' | 'late'> = {}
    students.forEach((s) => {
      initialMap[s.id] = 'present'
    })

    if (data) {
      for (const item of data as AttendanceRecord[]) {
        initialMap[item.student_id] = item.status
      }
    }

    setAttendanceData(initialMap)
  }

  // Lưu kết quả điểm danh
  const handleSaveAttendance = async () => {
    if (!activeSessionId) return
    setSavingAttendance(true)
    setMsg(null)

    try {
      const records = Object.entries(attendanceData).map(([student_id, status]) => ({
        session_id: activeSessionId,
        student_id,
        status,
      }))

      const { error } = await supabase
        .from('attendance')
        .upsert(records, { onConflict: 'session_id,student_id' })

      if (error) throw error

      setMsg('Đã lưu dữ liệu điểm danh thành công!')
      setActiveSessionId(null)
    } catch (err: unknown) {
      setMsg(`Lỗi lưu điểm danh: ${getErrorMessage(err)}`)
    } finally {
      setSavingAttendance(false)
    }
  }

  const handleCreateStudentLog = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!activeLogStudentId || !logTitle.trim()) return

    setSavingLog(true)
    setMsg(null)

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('Vui lòng đăng nhập lại.')

      const { error } = await supabase.from('student_logs').insert({
        class_id: classId,
        student_id: activeLogStudentId,
        log_type: logType,
        title: logTitle.trim(),
        description: logDescription.trim() || null,
        points_deducted: logType === 'violation' ? Number(logPoints) || 0 : 0,
        created_by: user.id,
      })
      if (error) throw error

      const { data, error: refreshError } = await supabase
        .from('student_logs')
        .select('id, student_id, log_type, title, description, points_deducted, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
      if (refreshError) throw refreshError

      setStudentLogs((data ?? []) as StudentLog[])
      setLogTitle('')
      setLogDescription('')
      setLogPoints('0')
      setActiveLogStudentId(null)
      setMsg('Đã lưu nhật ký học sinh.')
    } catch (err) {
      const message = err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
          ? String(err.message)
          : String(err)
      setMsg(`Lỗi lưu nhật ký: ${message}`)
    } finally {
      setSavingLog(false)
    }
  }

  if (loading) {
    return <div className="p-6 text-slate-500">Đang tải dữ liệu lớp học...</div>
  }

  if (!classData) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 rounded-3xl border border-rose-200 bg-rose-50/90 p-6 text-sm text-rose-700 shadow-sm">
        <p>Lớp học không tồn tại hoặc bạn không có quyền truy cập.</p>
        <Link href="/gs/lop" className="inline-flex rounded-full border border-rose-200 bg-white px-4 py-2 font-bold text-rose-700 transition hover:bg-rose-100">Quay lại danh sách lớp</Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-2 sm:p-4">
      <section id="overview" className="rounded-3xl border border-emerald-100/90 bg-white/80 p-4 shadow-sm backdrop-blur-md sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50/80 px-3 py-1 text-xs font-semibold text-emerald-800"><BookOpen className="h-3.5 w-3.5" /> Lớp học · Khối {classData.grade}</div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-800 sm:text-2xl">{classData.name}</h1>
            <p className="mt-1 text-sm text-slate-500">Theo dõi tiến độ buổi học, điểm danh, bài tập và học phí.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500"><span>Mã mời học sinh:</span><code className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">{classData.invite_code}</code><button type="button" onClick={async () => { await navigator.clipboard.writeText(classData.invite_code); setMsg('Đã sao chép mã mời.') }} className="inline-flex items-center gap-1 rounded-full border border-emerald-100 bg-white px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-50"><Copy className="h-3 w-3" /> Sao chép</button><Link href="/hs/trang-chu" className="font-semibold text-emerald-800 underline underline-offset-2">Trang nhập mã tham gia</Link></div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link href={`/gs/lop/${classId}/bao-cao`} className="rounded-full border border-emerald-100 bg-white/80 px-4 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50">Báo cáo lớp</Link>
            <button type="button" onClick={() => setActiveView('sessions')} className="rounded-full bg-emerald-800 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900">＋ Thêm buổi học</button>
          </div>
        </div>
        <div className="mt-5 border-t border-emerald-100 pt-3">
          <TutorClassNavigation
            classId={classId}
            active={activeView === 'students' ? 'students' : activeView === 'sessions' ? 'sessions' : 'overview'}
            onSelect={(key) => {
              if (key === 'students' || key === 'sessions' || key === 'overview') {
                setActiveView(key)
              }
            }}
          />
        </div>
      </section>

      {msg && <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3 text-sm text-emerald-800">{msg}</div>}

      {activeView === 'overview' && <>
      <section aria-label="Tổng quan lớp học" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-3xl border border-emerald-100 bg-white/80 p-4 shadow-sm backdrop-blur-md sm:p-5"><div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-slate-600 sm:text-sm">Sĩ số lớp</span><span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Users className="h-4 w-4" /></span></div><p className="mt-2 text-3xl font-extrabold text-emerald-900">{students.length}</p><p className="mt-1 text-xs text-slate-500">học sinh trong lớp</p></div>
        <div className="rounded-3xl border border-sky-100 bg-white/80 p-4 shadow-sm backdrop-blur-md sm:p-5"><div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-slate-600 sm:text-sm">Buổi học đã lên lịch</span><span className="grid h-9 w-9 place-items-center rounded-full bg-sky-100 text-sky-700"><CalendarDays className="h-4 w-4" /></span></div><p className="mt-2 text-3xl font-extrabold text-sky-700">{sessions.length}</p><p className="mt-1 text-xs text-slate-500">buổi học của lớp</p></div>
        <div className="rounded-3xl border border-amber-100 bg-white/80 p-4 shadow-sm backdrop-blur-md sm:p-5"><div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-slate-600 sm:text-sm">Tài liệu lớp</span><span className="grid h-9 w-9 place-items-center rounded-full bg-amber-100 text-amber-700"><FileText className="h-4 w-4" /></span></div><p className="mt-2 text-3xl font-extrabold text-amber-700">{lessons.length}</p><p className="mt-1 text-xs text-slate-500">{classData.lessons_unlocked ? 'Đang chia sẻ với học sinh' : 'Đang khóa với học sinh'}</p></div>
        <div className="rounded-3xl border border-rose-100 bg-white/80 p-4 shadow-sm backdrop-blur-md sm:p-5"><div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-slate-600 sm:text-sm">Học phí mỗi buổi</span><span className="grid h-9 w-9 place-items-center rounded-full bg-rose-100 text-rose-700"><Wallet className="h-4 w-4" /></span></div><p className="mt-2 text-2xl font-extrabold text-rose-700">{Number(classData.fee_per_session).toLocaleString('vi-VN')}<span className="ml-1 text-sm">đ</span></p><p className="mt-1 text-xs text-slate-500">mức học phí của lớp</p></div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div><h2 className="font-bold text-slate-800">Buổi học gần đây</h2><p className="mt-1 text-xs text-slate-500">Danh sách buổi học đã lên lịch</p></div>
            <button type="button" onClick={() => setActiveView('sessions')} className="shrink-0 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100">Quản lý buổi học</button>
          </div>
          {sessions.length ? <div className="divide-y divide-emerald-50">{sessions.slice(0, 4).map((session) => {
            const sessionNum = sessionNumberMap.get(session.id)
            const sessionMaterialCount = lessons.filter((l) => l.session_id === session.id).length
            return (
              <div key={session.id} className="flex items-center justify-between gap-3 py-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('sessions')
                    handleToggleSessionPanel(session)
                  }}
                  className="min-w-0 flex-1 text-left group"
                >
                  <div className="flex items-center gap-2">
                    {sessionNum && (
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        Buổi {sessionNum}
                      </span>
                    )}
                    <p className="truncate text-sm font-semibold text-slate-700 group-hover:text-emerald-800">{session.title}</p>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {session.session_date} · {sessionMaterialCount} tài liệu
                    {(session.homework_title || session.homework_description) ? ' · Có BTVN' : ''}
                  </p>
                </button>
                <button type="button" onClick={() => { setActiveView('sessions'); handleOpenAttendance(session.id) }} className="shrink-0 rounded-full border border-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">Điểm danh</button>
              </div>
            )
          })}</div> : <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/50 p-6 text-center text-sm text-slate-500">Lớp chưa có buổi học nào.</div>}
        </div>
        <div className="rounded-3xl border border-sky-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-bold text-slate-800">Tài liệu lớp học</h2><p className="mt-1 text-xs text-slate-500">{lessons.length} tài liệu · {classData.lessons_unlocked ? 'Đang chia sẻ' : 'Đang khóa'}</p></div><button type="button" onClick={() => setActiveView('sessions')} className="shrink-0 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100">Mở tài liệu</button></div>
          {lessons.length ? <ul className="space-y-2">{lessons.slice(0, 4).map((lesson) => <li key={lesson.id} className="truncate rounded-2xl bg-sky-50/70 px-3 py-2.5 text-sm font-medium text-slate-700">{lesson.title}</li>)}</ul> : <div className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 p-6 text-center text-sm text-slate-500">Chưa có tài liệu được thêm vào lớp.</div>}
        </div>
      </section>
      </>}

      {activeView !== 'overview' && <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {activeView === 'sessions' && <div className="space-y-6 xl:col-span-2">
          <div className="rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">Không gian lớp học</p>
            <h2 className="mt-1 text-xl font-extrabold text-slate-800">Buổi học &amp; Giáo trình</h2>
            <p className="mt-1 text-sm text-slate-500">Ấn vào từng buổi học để mở tài liệu buổi học, bài tập về nhà (BTVN) và điểm danh.</p>
          </div>

          <div id="sessions" className="space-y-4 rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-slate-800 text-lg">Danh sách buổi học ({sessions.length})</h2>
                <p className="text-xs text-slate-500">Nhấn vào buổi học để thêm tài liệu và quản lý BTVN của buổi đó.</p>
              </div>
              {expandedSessionId && (() => {
                const current = sessions.find((item) => item.id === expandedSessionId)
                const num = sessionNumberMap.get(expandedSessionId)
                if (!current) return null
                return (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                    Đang mở: {num ? `Buổi ${num}/${sessions.length}` : 'Buổi học'} · {current.title}
                  </span>
                )
              })()}
            </div>
            {sessions.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">Chưa có buổi học nào được tạo.</p>
            ) : (
              <div className="space-y-3">
                {sessions.map((s) => {
                  const sessionNum = sessionNumberMap.get(s.id)
                  const sessionLessons = lessons.filter((lesson) => lesson.session_id === s.id)
                  const isExpanded = expandedSessionId === s.id
                  const hasHomework = Boolean(s.homework_title || s.homework_description || s.homework_deadline)

                  return (
                    <div
                      key={s.id}
                      className={`overflow-hidden rounded-2xl border transition ${
                        isExpanded
                          ? 'border-emerald-300 bg-white shadow-sm ring-1 ring-emerald-100'
                          : 'border-slate-200 bg-slate-50/80 hover:border-emerald-200 hover:bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <button
                          type="button"
                          onClick={() => handleToggleSessionPanel(s)}
                          aria-expanded={isExpanded}
                          className="flex min-w-0 flex-1 items-start gap-3 text-left"
                        >
                          <span className={`mt-0.5 inline-flex shrink-0 items-center justify-center rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                            isExpanded
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            Buổi {sessionNum ?? '?'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="truncate font-bold text-slate-800">{s.title}</h3>
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4 shrink-0 text-emerald-700" />
                              ) : (
                                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span>📅 {s.session_date}</span>
                              <span>·</span>
                              <span className="font-medium text-sky-700">{sessionLessons.length} tài liệu</span>
                              {hasHomework && (
                                <>
                                  <span>·</span>
                                  <span className="font-medium text-amber-700">Có BTVN</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-2">
                          <Link
                            href={`/gs/lop/${classId}/buoi-hoc/${s.id}`}
                            className="px-3 py-1.5 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 transition"
                          >
                            Trang chi tiết
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleOpenAttendance(s.id)}
                            className="px-3.5 py-1.5 bg-green-600 text-white text-xs font-semibold rounded-lg hover:bg-green-700 transition"
                          >
                            {activeSessionId === s.id ? 'Đang điểm danh' : 'Điểm danh'}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-emerald-100 bg-emerald-50/25 p-4 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-2.5">
                            <div className="min-w-0">
                              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                                Đang ở Buổi {sessionNum ?? '?'} / {sessions.length}
                              </p>
                              <p className="truncate text-sm font-bold text-slate-900">
                                {s.title} <span className="font-normal text-slate-500">({s.session_date})</span>
                              </p>
                            </div>
                            <div className="flex gap-1.5 rounded-full border border-emerald-200 bg-white p-1">
                              <button
                                type="button"
                                onClick={() => setExpandedSessionTab('materials')}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
                                  expandedSessionTab === 'materials'
                                    ? 'bg-sky-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <FileText className="h-3.5 w-3.5" />
                                Tài liệu ({sessionLessons.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedSessionTab('homework')}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
                                  expandedSessionTab === 'homework'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <ClipboardList className="h-3.5 w-3.5" />
                                BTVN
                              </button>
                            </div>
                          </div>

                          {expandedSessionTab === 'materials' ? (
                            <div className="space-y-4">
                              {sessionLessons.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-sky-200 bg-white p-3.5 text-sm text-slate-500">
                                  Chưa có tài liệu nào gắn với Buổi {sessionNum ?? '?'}. Thêm link Google Drive bên dưới.
                                </p>
                              ) : (
                                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                                  {sessionLessons.map((lesson) => (
                                    <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <p className="font-semibold text-sm text-slate-800 break-words">{lesson.title}</p>
                                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                            lesson.material_type === 'homework'
                                              ? 'bg-amber-100 text-amber-800'
                                              : 'bg-sky-100 text-sky-800'
                                          }`}>
                                            {lesson.material_type === 'homework' ? 'Tài liệu BTVN' : 'Tài liệu buổi học'}
                                          </span>
                                        </div>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                          {lesson.drive_url
                                            ? 'Google Drive'
                                            : `${lesson.file_name || 'Tài liệu đã tải lên'}${lesson.file_size ? ` · ${(lesson.file_size / (1024 * 1024)).toFixed(1)} MB` : ''}`}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleDownloadLesson(lesson)}
                                          disabled={downloadingLessonId === lesson.id}
                                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                        >
                                          {downloadingLessonId === lesson.id
                                            ? 'Đang tải...'
                                            : lesson.drive_url ? 'Mở Drive' : 'Tải xuống'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteLesson(lesson)}
                                          disabled={deletingLessonId === lesson.id}
                                          aria-label="Xóa tài liệu"
                                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                          {deletingLessonId === lesson.id ? '...' : 'Xóa'}
                                        </button>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              <form onSubmit={(e) => handleAddSessionMaterial(e, s.id)} className="space-y-2.5 rounded-xl border border-sky-200/80 bg-white p-3.5">
                                <p className="text-xs font-bold text-sky-800">
                                  + Thêm tài liệu vào Buổi {sessionNum ?? '?'} ({s.title})
                                </p>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                  <input
                                    type="text"
                                    value={sessionMaterialTitle}
                                    onChange={(e) => setSessionMaterialTitle(e.target.value)}
                                    placeholder="Tên tài liệu (VD: Slide bài giảng)"
                                    className="sm:col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500"
                                  />
                                  <select
                                    value={sessionMaterialType}
                                    onChange={(e) => setSessionMaterialType(e.target.value as 'document' | 'homework')}
                                    aria-label="Loại tài liệu"
                                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500"
                                  >
                                    <option value="document">Tài liệu buổi học</option>
                                    <option value="homework">Tài liệu BTVN</option>
                                  </select>
                                </div>
                                <div className="flex flex-col gap-2 sm:flex-row">
                                  <input
                                    type="url"
                                    required
                                    value={sessionMaterialDriveUrl}
                                    onChange={(e) => setSessionMaterialDriveUrl(e.target.value)}
                                    placeholder="https://drive.google.com/... hoặc https://docs.google.com/..."
                                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500"
                                  />
                                  <button
                                    type="submit"
                                    disabled={savingSessionMaterial || !sessionMaterialDriveUrl.trim()}
                                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-700 disabled:opacity-50"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    {savingSessionMaterial ? 'Đang thêm...' : `Thêm vào Buổi ${sessionNum ?? '?'}`}
                                  </button>
                                </div>
                              </form>
                            </div>
                          ) : (
                            <form onSubmit={(e) => handleSaveSessionHomework(e, s.id)} className="space-y-3 rounded-xl border border-emerald-200/80 bg-white p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-emerald-800">
                                  Bài tập về nhà · Buổi {sessionNum ?? '?'} ({s.title})
                                </p>
                                <Link
                                  href={`/gs/lop/${classId}/buoi-hoc/${s.id}/cham-bai`}
                                  className="text-xs font-bold text-emerald-700 underline hover:text-emerald-900"
                                >
                                  Xem bài nộp &amp; chấm bài →
                                </Link>
                              </div>
                              <input
                                type="text"
                                value={sessionHwTitle}
                                onChange={(e) => setSessionHwTitle(e.target.value)}
                                placeholder={`Tiêu đề BTVN (VD: Bài tập Buổi ${sessionNum ?? 1})`}
                                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                              />
                              <textarea
                                rows={3}
                                value={sessionHwDescription}
                                onChange={(e) => setSessionHwDescription(e.target.value)}
                                placeholder="Nội dung bài tập, trang sách hoặc yêu cầu nộp ảnh..."
                                className="w-full rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-emerald-500"
                              />
                              <div className="space-y-2">
                                <label
                                  htmlFor={`session-hw-files-${s.id}`}
                                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/30 px-3 py-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50"
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  Chọn file bài tập đính kèm (PDF, Word, ảnh… tối đa 25 MB)
                                  <input
                                    ref={sessionHwFileInputRef}
                                    id={`session-hw-files-${s.id}`}
                                    type="file"
                                    multiple
                                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.txt,.zip"
                                    onChange={handleSelectSessionHwFiles}
                                    className="sr-only"
                                  />
                                </label>
                                {sessionHwFiles.length > 0 && (
                                  <ul className="space-y-1">
                                    {sessionHwFiles.map((file, idx) => (
                                      <li key={`${file.name}-${file.size}-${idx}`} className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs">
                                        <span className="truncate font-semibold text-emerald-900">
                                          {file.name} <span className="font-normal text-emerald-700">({formatFileSize(file.size)})</span>
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => setSessionHwFiles((current) => current.filter((_, i) => i !== idx))}
                                          aria-label={`Bỏ chọn ${file.name}`}
                                          className="rounded-full p-0.5 text-emerald-700 hover:bg-emerald-100"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                                {(() => {
                                  const hwFiles = sessionLessons.filter((item) => item.material_type === 'homework')
                                  if (hwFiles.length === 0) return null
                                  return (
                                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5">
                                      {hwFiles.map((hw) => (
                                        <li key={hw.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                                          <span className="min-w-0 truncate font-medium text-slate-700">
                                            📎 {hw.title}
                                            {hw.file_size ? ` (${formatFileSize(hw.file_size)})` : ''}
                                          </span>
                                          <div className="flex shrink-0 items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => handleDownloadLesson(hw)}
                                              disabled={downloadingLessonId === hw.id}
                                              className="rounded border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-50"
                                            >
                                              {hw.drive_url ? 'Mở' : 'Tải'}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteLesson(hw)}
                                              disabled={deletingLessonId === hw.id}
                                              className="rounded border border-red-200 bg-white px-2 py-0.5 font-semibold text-red-600 hover:bg-red-50"
                                            >
                                              Xóa
                                            </button>
                                          </div>
                                        </li>
                                      ))}
                                    </ul>
                                  )
                                })()}
                              </div>
                              <div className="flex flex-wrap items-end justify-between gap-3">
                                <label className="space-y-1 text-xs font-semibold text-slate-600">
                                  Hạn nộp
                                  <input
                                    type="datetime-local"
                                    value={sessionHwDeadline}
                                    onChange={(e) => setSessionHwDeadline(e.target.value)}
                                    className="block rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                                  />
                                </label>
                                <button
                                  type="submit"
                                  disabled={savingSessionHw}
                                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  {savingSessionHw
                                    ? 'Đang lưu...'
                                    : sessionHwFiles.length > 0
                                      ? `Lưu BTVN & tải ${sessionHwFiles.length} file`
                                      : `Lưu BTVN Buổi ${sessionNum ?? '?'}`}
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          <div id="lesson-materials" className="space-y-4 rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-slate-800 text-lg">Mở khóa bài giảng</h2>
                <p className="text-sm text-slate-500">
                  Tài liệu dùng chung của lớp {classData.lessons_unlocked ? 'đang hiển thị với học sinh' : 'đang bị khóa'}.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleLessons}
                disabled={savingUnlock}
                aria-pressed={classData.lessons_unlocked}
                className={`shrink-0 px-4 py-2 text-sm font-semibold rounded-lg transition disabled:opacity-50 ${
                  classData.lessons_unlocked
                    ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                    : 'bg-green-600 text-white hover:bg-green-700'
                }`}
              >
                {savingUnlock
                  ? 'Đang lưu...'
                  : classData.lessons_unlocked
                  ? '🔒 Khóa lại'
                  : '🔓 Mở khóa'}
              </button>
            </div>
          </div>

          <div id="settings" className="space-y-4 rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
            <h2 className="font-bold text-slate-800 text-lg">Hình thức học</h2>
            <form onSubmit={handleSaveClassSettings} className="space-y-3">
              <div className="flex flex-wrap gap-3">
                {(['online', 'offline'] as const).map((mode) => (
                  <label
                    key={mode}
                    className={`flex items-center gap-2 px-4 py-2 border rounded-lg cursor-pointer ${
                      deliveryMode === mode
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryMode"
                      value={mode}
                      checked={deliveryMode === mode}
                      onChange={() => setDeliveryMode(mode)}
                    />
                    {mode === 'online' ? 'Online' : 'Offline'}
                  </label>
                ))}
              </div>
              {deliveryMode === 'offline' ? (
                <label className="block space-y-1">
                  <span className="text-sm font-medium text-slate-700">Địa chỉ / phòng học</span>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Ví dụ: 12 Nguyễn Trãi, phòng 204"
                    className="w-full rounded-full border border-emerald-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </label>
              ) : (
              <label className="block space-y-1">
                <span className="text-sm font-medium text-slate-700">Link Google Meet</span>
                <input
                  type="url"
                  value={meetLink}
                  onChange={(e) => setMeetLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                />
              </label>
              )}
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
              >
                {savingSettings ? 'Đang lưu...' : 'Lưu thông tin lớp'}
              </button>
            </form>
          </div>

          <div id="materials" className="space-y-4 rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
            <div>
              <h2 className="font-bold text-slate-800 text-lg">Tài liệu và bài giảng</h2>
              <p className="text-sm text-slate-500">
                Thêm liên kết Google Drive để học sinh truy cập tài liệu của lớp.
              </p>
            </div>
            <form onSubmit={handleSaveLessonLink} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={lessonSessionId}
                  onChange={(e) => setLessonSessionId(e.target.value)}
                  aria-label="Chọn buổi học gắn tài liệu"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                >
                  <option value="">Tài liệu dùng chung của lớp</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Buổi {sessionNumberMap.get(s.id) ?? '?'} · {s.title} ({s.session_date})
                    </option>
                  ))}
                </select>
                {lessonSessionId && (
                  <select
                    value={lessonMaterialType}
                    onChange={(e) => setLessonMaterialType(e.target.value as 'document' | 'homework')}
                    aria-label="Loại tài liệu buổi học"
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                  >
                    <option value="document">Tài liệu buổi học</option>
                    <option value="homework">Tài liệu BTVN</option>
                  </select>
                )}
              </div>
              <input
                type="text"
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Tên bài giảng (không bắt buộc)"
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <input
                type="url"
                required
                value={lessonDriveUrl}
                onChange={(e) => setLessonDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/... hoặc https://docs.google.com/..."
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <p className="text-xs text-slate-500">
                Hãy cấp quyền truy cập phù hợp trên Google Drive để học sinh mở được tài liệu.
              </p>
              <button
                type="submit"
                disabled={savingLesson || !lessonDriveUrl.trim()}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
              >
                {savingLesson ? 'Đang lưu...' : 'Thêm liên kết tài liệu'}
              </button>
            </form>
            {lessons.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có tài liệu nào trong lớp.</p>
            ) : (
              <ul className="divide-y">
                {lessons.map((lesson) => (
                  <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 break-words">{lesson.title}</p>
                      {lesson.session_id && (
                        <p className="text-xs font-medium text-violet-700">
                          {sessionNumberMap.get(lesson.session_id) ? `Buổi ${sessionNumberMap.get(lesson.session_id)} · ` : 'Buổi học: '}
                          {sessions.find((session) => session.id === lesson.session_id)?.title || 'Buổi học trong giáo trình'}
                          {lesson.material_type === 'homework' ? ' · Bài tập về nhà' : ' · Tài liệu'}
                        </p>
                      )}
                      <p className="text-xs text-slate-500">
                        {lesson.drive_url ? 'Google Drive' : `${lesson.file_name || 'Tài liệu đã tải lên'}${lesson.file_size ? ` · ${(lesson.file_size / (1024 * 1024)).toFixed(1)} MB` : ''}`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadLesson(lesson)}
                        disabled={downloadingLessonId === lesson.id}
                        className="px-3 py-1.5 border text-sm rounded-lg hover:bg-slate-50 disabled:opacity-50"
                      >
                        {downloadingLessonId === lesson.id
                          ? 'Đang tải...'
                          : lesson.drive_url ? 'Mở Google Drive' : 'Tải xuống'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLesson(lesson)}
                        disabled={deletingLessonId === lesson.id}
                        className="px-3 py-1.5 border border-red-200 text-red-600 text-sm rounded-lg hover:bg-red-50 disabled:opacity-50"
                      >
                        {deletingLessonId === lesson.id ? 'Đang xóa...' : 'Xóa'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div id="curriculum" className="space-y-4 rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
            <div>
              <h2 className="font-bold text-slate-800 text-lg">Áp dụng giáo trình mẫu</h2>
              <p className="text-sm text-slate-500">
                Tạo các buổi học theo thứ tự, cách nhau một tuần và sao chép link tài liệu vào lớp.
              </p>
            </div>
            {curricula.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có giáo trình mẫu. Hãy tạo giáo trình trước.</p>
            ) : curricula.every((curriculum) => appliedCurriculumIds.includes(curriculum.id)) ? (
              <p className="text-sm text-slate-500">Tất cả giáo trình hiện có đã được áp dụng cho lớp này.</p>
            ) : (
              <form onSubmit={handleApplyCurriculum} className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <select
                  required
                  value={selectedCurriculumId}
                  onChange={(event) => setSelectedCurriculumId(event.target.value)}
                  className="rounded-lg border px-3 py-2 text-sm"
                  aria-label="Chọn giáo trình mẫu"
                >
                  {curricula.filter((curriculum) => !appliedCurriculumIds.includes(curriculum.id)).map((curriculum) => (
                    <option key={curriculum.id} value={curriculum.id}>
                      {curriculum.title}{curriculum.grade_level ? ` · Khối ${curriculum.grade_level}` : ''}
                    </option>
                  ))}
                </select>
                <label className="space-y-1 text-xs font-medium text-slate-600">
                  Ngày bắt đầu
                  <input
                    type="date"
                    required
                    value={curriculumStartDate}
                    onChange={(event) => setCurriculumStartDate(event.target.value)}
                    className="block w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={applyingCurriculum || !selectedCurriculumId}
                  className="self-end rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  {applyingCurriculum ? 'Đang áp dụng...' : 'Áp dụng giáo trình'}
                </button>
              </form>
            )}
            {appliedCurriculumIds.length > 0 && (
              <p className="text-xs text-slate-500">
                Đã áp dụng: {curricula
                  .filter((curriculum) => appliedCurriculumIds.includes(curriculum.id))
                  .map((curriculum) => curriculum.title)
                  .join(', ')}
              </p>
            )}
          </div>

          <div id="session-management" className="space-y-4 rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
            <h2 className="font-bold text-slate-800 text-lg">Tạo buổi học mới</h2>
            <form onSubmit={handleCreateSession} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Tên/Nội dung (Ví dụ: Buổi 1 - Hàm số)"
                value={newSessionTitle}
                onChange={(e) => setNewSessionTitle(e.target.value)}
                className="md:col-span-2 px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <input
                type="date"
                required
                value={newSessionDate}
                onChange={(e) => setNewSessionDate(e.target.value)}
                className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <button
                type="submit"
                disabled={creatingSession}
                className="md:col-span-3 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
              >
                {creatingSession ? 'Đang lưu...' : '+ Thêm buổi học'}
              </button>
            </form>
          </div>
        </div>}

        <div className={activeView === 'students' ? 'xl:col-span-3' : 'space-y-6'}>
          {activeSessionId ? (
            <div id="attendance" className="space-y-4 rounded-3xl border border-emerald-200 bg-white/85 p-5 shadow-sm backdrop-blur-md">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h2 className="font-bold text-slate-800 text-lg">Điểm danh buổi học</h2>
                  {(() => {
                    const activeSession = sessions.find((s) => s.id === activeSessionId)
                    const activeNum = sessionNumberMap.get(activeSessionId)
                    if (!activeSession) return null
                    return (
                      <p className="mt-1 text-xs font-semibold text-emerald-700">
                        Đang điểm danh: {activeNum ? `Buổi ${activeNum}/${sessions.length} · ` : ''}{activeSession.title} ({activeSession.session_date})
                      </p>
                    )
                  })()}
                </div>
                <button
                  onClick={() => setActiveSessionId(null)}
                  className="text-xs text-slate-400 hover:text-slate-600"
                >
                  ✕ Đóng
                </button>
              </div>

              {students.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có học sinh nào trong lớp.</p>
              ) : (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {students.map((std) => (
                    <div key={std.id} className="p-3 border rounded-lg space-y-2 bg-slate-50">
                      <p className="font-semibold text-slate-800 text-sm">{std.full_name}</p>
                      <div className="flex gap-2">
                        {(['present', 'absent', 'late'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              setAttendanceData((prev) => ({ ...prev, [std.id]: st }))
                            }
                            className={`flex-1 py-1 text-xs font-medium rounded border transition ${
                              attendanceData[std.id] === st
                                ? st === 'present'
                                  ? 'bg-green-600 text-white border-green-600'
                                  : st === 'absent'
                                  ? 'bg-red-600 text-white border-red-600'
                                  : 'bg-amber-500 text-white border-amber-500'
                                : 'bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {st === 'present' ? 'Có mặt' : st === 'absent' ? 'Vắng' : 'Đi muộn'}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={handleSaveAttendance}
                disabled={savingAttendance || students.length === 0}
                className="w-full py-2.5 bg-green-600 text-white font-medium text-sm rounded-lg hover:bg-green-700 transition disabled:opacity-50"
              >
                {savingAttendance ? 'Đang lưu...' : 'Lưu kết quả điểm danh'}
              </button>
            </div>
          ) : activeView === 'students' ? (
            <div id="students" className="space-y-4 rounded-3xl border border-emerald-100 bg-white/80 p-5 shadow-sm backdrop-blur-md">
              <h2 className="font-bold text-slate-800 text-lg">
                Học sinh trong lớp ({students.length})
              </h2>
              {students.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có học sinh nào nhập mã mời vào lớp.</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {students.map((std, idx) => (
                    <div key={std.id} className="space-y-3 rounded-lg border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                            {idx + 1}
                          </div>
                          <div className="truncate">
                            <p className="truncate text-sm font-medium text-slate-800">{std.full_name}</p>
                            <p className="truncate text-xs text-slate-400">{std.email}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveLogStudentId((current) => current === std.id ? null : std.id)}
                          className="shrink-0 rounded-md border border-blue-200 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                        >
                          {activeLogStudentId === std.id ? 'Đóng' : 'Ghi nhật ký'}
                        </button>
                      </div>

                      {studentLogs.filter((log) => log.student_id === std.id).length > 0 && (
                        <ul className="space-y-2 border-t pt-3">
                          {studentLogs
                            .filter((log) => log.student_id === std.id)
                            .map((log) => (
                              <li key={log.id} className="rounded-md bg-slate-50 p-2.5 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-800">
                                    {log.log_type === 'violation' ? 'Vi phạm' : log.log_type === 'praise' ? 'Khen thưởng' : 'Nhắc nhở'}: {log.title}
                                  </span>
                                  <span className="text-slate-500">
                                    {new Date(log.created_at).toLocaleDateString('vi-VN')}
                                  </span>
                                </div>
                                {log.description && <p className="mt-1 whitespace-pre-wrap text-slate-600">{log.description}</p>}
                                {log.points_deducted > 0 && (
                                  <p className="mt-1 font-medium text-red-700">Trừ {log.points_deducted} điểm</p>
                                )}
                              </li>
                            ))}
                        </ul>
                      )}

                      {activeLogStudentId === std.id && (
                        <form onSubmit={handleCreateStudentLog} className="space-y-3 border-t pt-3">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <label className="space-y-1 text-xs font-medium text-slate-700">
                              Loại nhật ký
                              <select
                                value={logType}
                                onChange={(event) => setLogType(event.target.value as StudentLog['log_type'])}
                                className="w-full rounded-md border px-2.5 py-2 text-sm"
                              >
                                <option value="violation">Lỗi / Vi phạm</option>
                                <option value="praise">Khen thưởng</option>
                                <option value="note">Nhắc nhở</option>
                              </select>
                            </label>
                            {logType === 'violation' && (
                              <label className="space-y-1 text-xs font-medium text-slate-700">
                                Điểm trừ
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={logPoints}
                                  onChange={(event) => setLogPoints(event.target.value)}
                                  className="w-full rounded-md border px-2.5 py-2 text-sm"
                                />
                              </label>
                            )}
                          </div>
                          <input
                            required
                            value={logTitle}
                            onChange={(event) => setLogTitle(event.target.value)}
                            placeholder="Tiêu đề ghi nhận"
                            className="w-full rounded-md border px-2.5 py-2 text-sm"
                          />
                          <textarea
                            rows={2}
                            value={logDescription}
                            onChange={(event) => setLogDescription(event.target.value)}
                            placeholder="Mô tả thêm (không bắt buộc)"
                            className="w-full rounded-md border px-2.5 py-2 text-sm"
                          />
                          <button
                            type="submit"
                            disabled={savingLog}
                            className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            {savingLog ? 'Đang lưu...' : 'Lưu nhật ký'}
                          </button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-3xl border border-emerald-100 bg-white/80 p-6 text-center shadow-sm backdrop-blur-md">
              <CalendarDays className="mx-auto h-9 w-9 rounded-full bg-emerald-50 p-2 text-emerald-700" />
              <h2 className="mt-3 font-bold text-slate-800">Chọn một buổi học để điểm danh</h2>
              <p className="mt-1 text-sm text-slate-500">Mở điểm danh trực tiếp từ danh sách buổi học bên cạnh.</p>
            </div>
          )}
        </div>
      </div>}
    </div>
  )
}
