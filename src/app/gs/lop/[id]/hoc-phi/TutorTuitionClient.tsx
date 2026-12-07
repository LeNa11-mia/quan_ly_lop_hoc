'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, Upload, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface ClassInfo {
  id: string
  name: string
  grade: string
  delivery_mode: 'online' | 'offline' | null
  fee_per_session: number
}

interface StudentItem {
  student_id: string
  full_name: string
  email: string
}

interface SessionItem {
  id: string
  title: string
  session_date: string
  start_time: string | null
  end_time: string | null
  session_status: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
}

interface AttendanceItem {
  session_id: string
  student_id: string
  status: 'present' | 'absent' | 'late'
}

interface TuitionItem {
  id: string
  student_id: string
  month_year: string
  total_sessions: number
  fee_per_session: number
  total_amount: number
  status: 'pending' | 'paid'
  paid_at: string | null
  created_at: string
}

interface StudentLogItem {
  id: string
  student_id: string
  log_type: 'violation' | 'praise' | 'note'
  title: string
  description: string | null
  points_deducted: number
  created_at: string
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

function formatCurrency(amount: number) {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`
}

function formatShortCurrencyK(amount: number) {
  const k = Math.round(amount / 1000)
  return `+${k}k`
}

function toLocalDateStr(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatLogTimestamp(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${dd}/${mm} ${hh}:${min}`
}

function getStudentShortCode(fullName: string) {
  const trimmed = fullName.trim()
  if (!trimmed) return 'HOCSINH'
  const parts = trimmed.split(/\s+/)
  const last = parts[parts.length - 1] || trimmed
  return last
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
}

function DefaultQrGraphic() {
  return (
    <svg
      viewBox="0 0 120 120"
      className="mx-auto h-32 w-32 rounded-xl border border-emerald-100 bg-white p-2 text-slate-900"
      aria-label="Mã QR mặc định"
    >
      <rect x="8" y="8" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="6" />
      <rect x="17" y="17" width="10" height="10" fill="currentColor" />
      <rect x="84" y="8" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="6" />
      <rect x="93" y="17" width="10" height="10" fill="currentColor" />
      <rect x="8" y="84" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="6" />
      <rect x="17" y="93" width="10" height="10" fill="currentColor" />
      <rect x="46" y="10" width="8" height="8" fill="currentColor" />
      <rect x="62" y="10" width="8" height="8" fill="currentColor" />
      <rect x="46" y="26" width="8" height="8" fill="currentColor" />
      <rect x="54" y="34" width="16" height="8" fill="currentColor" />
      <rect x="10" y="46" width="8" height="8" fill="currentColor" />
      <rect x="26" y="54" width="16" height="8" fill="currentColor" />
      <rect x="50" y="50" width="16" height="16" fill="currentColor" />
      <rect x="74" y="46" width="8" height="16" fill="currentColor" />
      <rect x="90" y="54" width="20" height="8" fill="currentColor" />
      <rect x="46" y="74" width="16" height="8" fill="currentColor" />
      <rect x="70" y="74" width="8" height="16" fill="currentColor" />
      <rect x="86" y="74" width="16" height="8" fill="currentColor" />
      <rect x="46" y="94" width="8" height="16" fill="currentColor" />
      <rect x="62" y="94" width="16" height="8" fill="currentColor" />
      <rect x="94" y="90" width="16" height="16" fill="currentColor" />
    </svg>
  )
}

function CornerBlossom({ position = 'bottom-right' }: { position?: 'bottom-right' | 'top-right' }) {
  return (
    <svg
      viewBox="0 0 80 56"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute h-12 w-16 select-none opacity-75 ${
        position === 'top-right' ? 'right-2 top-1 -scale-y-100' : 'bottom-1 right-2'
      }`}
    >
      <path
        d="M10 46C28 38 46 28 68 10"
        stroke="#86efac"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <ellipse cx="34" cy="34" rx="5" ry="2.4" transform="rotate(-24 34 34)" fill="#bbf7d0" />
      <ellipse cx="50" cy="24" rx="4.5" ry="2.2" transform="rotate(-35 50 24)" fill="#a7f3d0" />
      <circle cx="58" cy="18" r="4" fill="#fbcfe8" />
      <circle cx="58" cy="18" r="1.5" fill="#fde047" />
      <circle cx="67" cy="11" r="3" fill="#bae6fd" />
      <circle cx="44" cy="34" r="2.8" fill="#f9a8d4" />
    </svg>
  )
}

export default function TutorTuitionClient({ classId }: { classId: string }) {
  const supabase = useMemo(() => createClient(), [])
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null)
  const [students, setStudents] = useState<StudentItem[]>([])
  const [selectedStudentId, setSelectedStudentId] = useState<string>('')
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [attendance, setAttendance] = useState<AttendanceItem[]>([])
  const [tuitions, setTuitions] = useState<TuitionItem[]>([])
  const [logs, setLogs] = useState<StudentLogItem[]>([])
  const [loading, setLoading] = useState(true)

  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  // QR upload state (persisted in localStorage per class)
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null)

  // Add note form state
  const [showAddNote, setShowAddNote] = useState(false)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteType, setNoteType] = useState<'note' | 'violation' | 'praise'>('note')
  const [savingNote, setSavingNote] = useState(false)
  const [disablingLogId, setDisablingLogId] = useState<string | null>(null)

  // Tutor comment state
  const [commentText, setCommentText] = useState('')
  const [showToStudent, setShowToStudent] = useState(true)
  const [savingComment, setSavingComment] = useState(false)

  // Tuition action state
  const [finalizingTuition, setFinalizingTuition] = useState(false)
  const [updatingTuitionId, setUpdatingTuitionId] = useState<string | null>(null)

  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const [classRes, studentsRes, sessionsRes, tuitionRes, logsRes] = await Promise.all([
      supabase
        .from('classes')
        .select('id, name, grade, delivery_mode, fee_per_session')
        .eq('id', classId)
        .maybeSingle(),
      supabase.rpc('get_tutor_class_students', { p_class_id: classId }),
      supabase
        .from('sessions')
        .select('id, title, session_date, start_time, end_time, session_status')
        .eq('class_id', classId)
        .order('session_date', { ascending: true }),
      supabase
        .from('tuition_fees')
        .select('id, student_id, month_year, total_sessions, fee_per_session, total_amount, status, paid_at, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false }),
      supabase
        .from('student_logs')
        .select('id, student_id, log_type, title, description, points_deducted, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false }),
    ])

    if (classRes.error) throw classRes.error
    if (!classRes.data) throw new Error('Không tìm thấy lớp học.')
    if (studentsRes.error) throw studentsRes.error
    if (sessionsRes.error) throw sessionsRes.error
    if (tuitionRes.error) throw tuitionRes.error
    if (logsRes.error) throw logsRes.error

    const loadedSessions = (sessionsRes.data ?? []) as SessionItem[]
    const sessionIds = loadedSessions.map((s) => s.id)
    let loadedAttendance: AttendanceItem[] = []
    if (sessionIds.length > 0) {
      const attRes = await supabase
        .from('attendance')
        .select('session_id, student_id, status')
        .in('session_id', sessionIds)
      if (attRes.error) throw attRes.error
      loadedAttendance = (attRes.data ?? []) as AttendanceItem[]
    }

    const mappedStudents: StudentItem[] = ((studentsRes.data ?? []) as Array<{
      id: string
      full_name: string | null
      email: string | null
    }>).map((s) => ({
      student_id: s.id,
      full_name: s.full_name || 'Học sinh',
      email: s.email || '',
    }))

    return {
      classInfo: classRes.data as ClassInfo,
      students: mappedStudents,
      sessions: loadedSessions,
      attendance: loadedAttendance,
      tuitions: (tuitionRes.data ?? []) as TuitionItem[],
      logs: (logsRes.data ?? []) as StudentLogItem[],
    }
  }, [classId, supabase])

  const refreshAll = useCallback(async () => {
    const data = await loadData()
    setClassInfo(data.classInfo)
    setStudents(data.students)
    setSessions(data.sessions)
    setAttendance(data.attendance)
    setTuitions(data.tuitions)
    setLogs(data.logs)
    setSelectedStudentId((prev) => {
      if (prev && data.students.some((s) => s.student_id === prev)) return prev
      return data.students[0]?.student_id ?? ''
    })
  }, [loadData])

  useEffect(() => {
    let cancelled = false
    const init = async () => {
      try {
        const data = await loadData()
        if (cancelled) return
        const firstStudentId = data.students[0]?.student_id ?? ''
        setClassInfo(data.classInfo)
        setStudents(data.students)
        setSessions(data.sessions)
        setAttendance(data.attendance)
        setTuitions(data.tuitions)
        setLogs(data.logs)
        setSelectedStudentId(firstStudentId)
        try {
          const savedQr = window.localStorage.getItem(`tutor_qr_${classId}`)
          if (savedQr) setQrImageUrl(savedQr)
          if (firstStudentId) {
            const now = new Date()
            const initialMonthKey = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`
            const savedDraft = window.localStorage.getItem(
              `tutor_comment_draft_${classId}_${firstStudentId}_${initialMonthKey}`
            )
            if (savedDraft) setCommentText(savedDraft)
          }
        } catch {
          // Ignore storage access errors
        }
        setErrorMessage(null)
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(`Không thể tải dữ liệu học phí & nhật ký: ${getErrorMessage(err)}`)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void init()
    return () => {
      cancelled = true
    }
  }, [classId, loadData])

  const loadDraftFor = useCallback(
    (studentId: string, monthKey: string) => {
      if (!studentId) {
        setCommentText('')
        return
      }
      try {
        const savedDraft = window.localStorage.getItem(
          `tutor_comment_draft_${classId}_${studentId}_${monthKey}`
        )
        setCommentText(savedDraft ?? '')
      } catch {
        setCommentText('')
      }
    },
    [classId]
  )

  const currentYear = calendarDate.getFullYear()
  const currentMonthIndex = calendarDate.getMonth() // 0-11
  const currentMonthNumber = currentMonthIndex + 1
  const currentMonthPad = String(currentMonthNumber).padStart(2, '0')
  const monthYearKey = `${currentMonthPad}/${currentYear}`
  const daysInMonth = new Date(currentYear, currentMonthNumber, 0).getDate()
  const lastDayFormatted = `${String(daysInMonth).padStart(2, '0')}/${currentMonthPad}`

  const selectedStudent = students.find((s) => s.student_id === selectedStudentId) ?? null
  const feePerSession = Number(classInfo?.fee_per_session ?? 0)

  // Map attendance by session_id for the selected student
  const attendanceBySession = useMemo(() => {
    const map = new Map<string, AttendanceItem['status']>()
    for (const row of attendance) {
      if (!selectedStudentId || row.student_id === selectedStudentId) {
        map.set(row.session_id, row.status)
      }
    }
    return map
  }, [attendance, selectedStudentId])

  // Sessions belonging to the currently displayed month
  const monthSessions = useMemo(() => {
    const prefix = `${currentYear}-${currentMonthPad}-`
    return sessions.filter((s) => s.session_date.startsWith(prefix))
  }, [sessions, currentYear, currentMonthPad])

  // Billable sessions in the month (present or late)
  const billableSessionsCount = useMemo(() => {
    let count = 0
    for (const s of monthSessions) {
      if (s.session_status === 'cancelled') continue
      const att = attendanceBySession.get(s.id)
      if (att === 'present' || att === 'late') {
        count += 1
      }
    }
    return count
  }, [monthSessions, attendanceBySession])

  const provisionalAmount = billableSessionsCount * feePerSession

  // Current month tuition record for selected student
  const currentTuitionRecord = useMemo(() => {
    if (!selectedStudentId) return null
    return (
      tuitions.find(
        (t) => t.student_id === selectedStudentId && t.month_year === monthYearKey
      ) ?? null
    )
  }, [tuitions, selectedStudentId, monthYearKey])

  // Paid this year calculation
  const paidThisYearSummary = useMemo(() => {
    const yearSuffix = `/${currentYear}`
    const paidRows = tuitions.filter(
      (t) =>
        t.status === 'paid' &&
        t.month_year.endsWith(yearSuffix) &&
        (!selectedStudentId || t.student_id === selectedStudentId)
    )
    const total = paidRows.reduce((sum, r) => sum + Number(r.total_amount || 0), 0)
    const months = Array.from(
      new Set(paidRows.map((r) => `Tháng ${Number(r.month_year.split('/')[0])}`))
    )
    return { total, months }
  }, [tuitions, currentYear, selectedStudentId])

  // Logs filtered by selected student & month
  const monthLogs = useMemo(() => {
    return logs.filter((log) => {
      if (selectedStudentId && log.student_id !== selectedStudentId) return false
      const d = new Date(log.created_at)
      if (Number.isNaN(d.getTime())) return false
      return d.getFullYear() === currentYear && d.getMonth() === currentMonthIndex
    })
  }, [logs, selectedStudentId, currentYear, currentMonthIndex])

  const monthViolations = useMemo(
    () => monthLogs.filter((l) => l.log_type === 'violation'),
    [monthLogs]
  )

  // Calendar grid (Monday first: 0=T2 ... 6=CN)
  const calendarCells = useMemo(() => {
    const firstDayJs = new Date(currentYear, currentMonthIndex, 1).getDay() // 0=Sun..6=Sat
    const leadingEmpty = (firstDayJs + 6) % 7
    const cells: Array<{ day: number | null; dateStr: string | null }> = []
    for (let i = 0; i < leadingEmpty; i += 1) {
      cells.push({ day: null, dateStr: null })
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = `${currentYear}-${currentMonthPad}-${String(day).padStart(2, '0')}`
      cells.push({ day, dateStr })
    }
    return cells
  }, [currentYear, currentMonthIndex, daysInMonth, currentMonthPad])

  const todayStr = toLocalDateStr(new Date())

  const handleQrFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setErrorMessage('Vui lòng chọn tệp hình ảnh (PNG, JPG, WEBP...).')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('Ảnh mã QR không được vượt quá 5MB.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null
      if (!result) {
        setErrorMessage('Không thể đọc tệp ảnh mã QR.')
        return
      }
      setQrImageUrl(result)
      try {
        window.localStorage.setItem(`tutor_qr_${classId}`, result)
      } catch {
        setErrorMessage('Ảnh quá lớn để lưu bộ nhớ trình duyệt, nhưng vẫn hiển thị tạm thời.')
      }
      setErrorMessage(null)
      setSuccessMessage('Đã tải lên ảnh mã QR nhận học phí.')
    }
    reader.readAsDataURL(file)
  }

  const handleRemoveQr = () => {
    setQrImageUrl(null)
    try {
      window.localStorage.removeItem(`tutor_qr_${classId}`)
    } catch {
      // Ignore
    }
    setSuccessMessage('Đã xóa ảnh mã QR tùy chỉnh.')
  }

  const handleFinalizeTuition = async () => {
    if (!selectedStudentId) {
      setErrorMessage('Chưa có học sinh trong lớp để chốt học phí.')
      return
    }
    setFinalizingTuition(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error } = await supabase.rpc('upsert_student_tuition', {
        p_class_id: classId,
        p_student_id: selectedStudentId,
        p_month_year: monthYearKey,
        p_total_sessions: billableSessionsCount,
        p_fee_per_session: feePerSession,
      })
      if (error) throw error
      await refreshAll()
      setSuccessMessage(`Đã chốt học phí tháng ${monthYearKey} cho ${selectedStudent?.full_name ?? 'học sinh'}.`)
    } catch (err) {
      setErrorMessage(`Lỗi chốt học phí: ${getErrorMessage(err)}`)
    } finally {
      setFinalizingTuition(false)
    }
  }

  const handleTogglePaid = async (tuition: TuitionItem) => {
    const nextStatus = tuition.status === 'paid' ? 'pending' : 'paid'
    setUpdatingTuitionId(tuition.id)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { data, error } = await supabase
        .from('tuition_fees')
        .update({
          status: nextStatus,
          paid_at: nextStatus === 'paid' ? new Date().toISOString() : null,
        })
        .eq('id', tuition.id)
        .select('id, status, paid_at')
        .single()
      if (error) throw error

      setTuitions((prev) =>
        prev.map((item) =>
          item.id === tuition.id ? { ...item, status: data.status, paid_at: data.paid_at } : item
        )
      )
      setSuccessMessage(
        nextStatus === 'paid' ? 'Đã đánh dấu đã thu học phí.' : 'Đã chuyển trạng thái về chưa thu.'
      )
    } catch (err) {
      setErrorMessage(`Lỗi cập nhật trạng thái thu phí: ${getErrorMessage(err)}`)
    } finally {
      setUpdatingTuitionId(null)
    }
  }

  const handleAddNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedStudentId || !noteTitle.trim()) return

    setSavingNote(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('Vui lòng đăng nhập lại.')

      const { error } = await supabase.from('student_logs').insert({
        class_id: classId,
        student_id: selectedStudentId,
        log_type: noteType,
        title: noteTitle.trim(),
        description: null,
        points_deducted: noteType === 'violation' ? 1 : 0,
        created_by: user.id,
      })
      if (error) throw error

      setNoteTitle('')
      setShowAddNote(false)
      await refreshAll()
      setSuccessMessage('Đã thêm mục vào nhật ký đánh giá.')
    } catch (err) {
      setErrorMessage(`Không thể thêm ghi chú: ${getErrorMessage(err)}`)
    } finally {
      setSavingNote(false)
    }
  }

  const handleDisableViolation = async (logId: string) => {
    setDisablingLogId(logId)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error } = await supabase.from('student_logs').delete().eq('id', logId)
      if (error) throw error
      setLogs((prev) => prev.filter((item) => item.id !== logId))
      setSuccessMessage('Đã vô hiệu hóa lỗi khỏi nhật ký.')
    } catch (err) {
      setErrorMessage(`Không thể vô hiệu hóa lỗi: ${getErrorMessage(err)}`)
    } finally {
      setDisablingLogId(null)
    }
  }

  const handleSaveDraft = () => {
    if (!selectedStudentId) return
    try {
      window.localStorage.setItem(
        `tutor_comment_draft_${classId}_${selectedStudentId}_${monthYearKey}`,
        commentText
      )
      setSuccessMessage('Đã lưu nháp nhận xét.')
      setErrorMessage(null)
    } catch {
      setErrorMessage('Không thể lưu nháp vào trình duyệt.')
    }
  }

  const handleSaveComment = async () => {
    if (!selectedStudentId) {
      setErrorMessage('Chưa có học sinh để lưu nhận xét.')
      return
    }
    if (!commentText.trim()) {
      setErrorMessage('Vui lòng nhập nội dung nhận xét.')
      return
    }

    setSavingComment(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      if (showToStudent) {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser()
        if (userError) throw userError
        if (!user) throw new Error('Vui lòng đăng nhập lại.')

        const { error } = await supabase.from('student_logs').insert({
          class_id: classId,
          student_id: selectedStudentId,
          log_type: 'note',
          title: `Nhận xét tháng ${currentMonthNumber}: ${commentText.trim()}`,
          description: null,
          points_deducted: 0,
          created_by: user.id,
        })
        if (error) throw error
        await refreshAll()
      }

      try {
        window.localStorage.setItem(
          `tutor_comment_draft_${classId}_${selectedStudentId}_${monthYearKey}`,
          commentText.trim()
        )
      } catch {
        // Ignore
      }

      setSuccessMessage(
        showToStudent
          ? 'Đã lưu nhận xét và hiển thị cho học sinh.'
          : 'Đã lưu nhận xét riêng tư cho gia sư.'
      )
    } catch (err) {
      setErrorMessage(`Không thể lưu nhận xét: ${getErrorMessage(err)}`)
    } finally {
      setSavingComment(false)
    }
  }

  const shiftMonth = (delta: number) => {
    const nextDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + delta, 1)
    setCalendarDate(nextDate)
    const nextMonthKey = `${String(nextDate.getMonth() + 1).padStart(2, '0')}/${nextDate.getFullYear()}`
    loadDraftFor(selectedStudentId, nextMonthKey)
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl p-6 text-center text-sm text-emerald-800/70">
        Đang tải dữ liệu học phí &amp; nhật ký...
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-2 pb-14 pt-2 sm:px-4">
      {/* Top Header & Navigation Tabs */}
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white/95 to-blue-50/75 p-5 shadow-sm backdrop-blur-md">
        <CornerBlossom position="bottom-right" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-800 sm:text-2xl">
              {classInfo?.name ?? 'Lớp học'}
            </h1>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              Hình thức: {classInfo?.delivery_mode === 'offline' ? 'Offline' : 'Online'}
            </span>
          </div>

          <Link
            href="/gs/lop"
            className="rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-emerald-50"
          >
            ← Danh sách lớp
          </Link>
        </div>

        <nav
          aria-label="Điều hướng lớp học"
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-emerald-100/80 pt-3.5"
        >
          <Link
            href={`/gs/lop/${classId}`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Tổng quan
          </Link>
          <Link
            href={`/gs/lop/${classId}`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Học sinh
          </Link>
          <Link
            href={`/gs/lop/${classId}/lich-diem-danh`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Lịch &amp; Điểm danh
          </Link>
          <Link
            href={`/gs/lop/${classId}/chuong-trinh`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Chương trình
          </Link>
          <Link
            href={`/gs/lop/${classId}/btvn`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Bài nộp
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-1.5 text-xs font-bold text-rose-700">
            🌸 Học phí &amp; Nhật ký
          </span>
        </nav>
      </section>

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

      {/* 3 Summary Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white/95 to-indigo-50/65 p-5 shadow-sm backdrop-blur-md">
          <p className="text-xs font-semibold text-slate-500">Tạm tính tháng {currentMonthNumber}</p>
          <p className="mt-2 text-3xl font-extrabold text-blue-600">
            {formatCurrency(provisionalAmount)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {billableSessionsCount} buổi × {formatCurrency(feePerSession)} · chốt ngày {lastDayFormatted}
          </p>
        </div>

        <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white/95 to-teal-50/65 p-5 shadow-sm backdrop-blur-md">
          <p className="text-xs font-semibold text-slate-500">Đã thu năm nay</p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-600">
            {formatCurrency(paidThisYearSummary.total)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {paidThisYearSummary.months.length > 0
              ? paidThisYearSummary.months.join(' và ')
              : `Chưa có hóa đơn đã thu năm ${currentYear}`}
          </p>
        </div>

        <div className="rounded-3xl border border-rose-200/80 bg-gradient-to-br from-rose-50/90 via-white/95 to-pink-50/65 p-5 shadow-sm backdrop-blur-md">
          <p className="text-xs font-semibold text-slate-500">Lỗi tháng {currentMonthNumber}</p>
          <p className="mt-2 text-3xl font-extrabold text-rose-500">
            {monthViolations.length} lỗi
          </p>
          <p className="mt-2 truncate text-xs text-slate-500">
            {monthViolations.length > 0
              ? monthViolations.map((v) => v.title).slice(0, 2).join(', ')
              : 'Chưa có lỗi nào trong tháng'}
          </p>
        </div>
      </section>

      {/* Main 2-Column Section: Calendar + QR & Monthly Summary */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left: Monthly Calendar */}
        <div className="relative overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/65 via-white/95 to-teal-50/55 p-5 shadow-sm backdrop-blur-md lg:col-span-2">
          <CornerBlossom position="bottom-right" />
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-800">
                🌿 Lịch tháng {currentMonthPad}/{currentYear}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Tháng trước"
                  className="grid h-7 w-7 place-items-center rounded-full border border-emerald-100 bg-white text-slate-600 transition hover:bg-emerald-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Tháng sau"
                  className="grid h-7 w-7 place-items-center rounded-full border border-emerald-100 bg-white text-slate-600 transition hover:bg-emerald-50"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {currentTuitionRecord ? (
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  currentTuitionRecord.status === 'paid'
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                {currentTuitionRecord.status === 'paid' ? 'Đã thu' : 'Đã chốt · Chờ thu'}
              </span>
            ) : (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                Chưa chốt
              </span>
            )}
          </div>

          {/* Weekday Headers */}
          <div className="mb-2 grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-500">
            <div>T2</div>
            <div>T3</div>
            <div>T4</div>
            <div>T5</div>
            <div>T6</div>
            <div>T7</div>
            <div>CN</div>
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-2">
            {calendarCells.map((cell, index) => {
              if (!cell.day || !cell.dateStr) {
                return <div key={`empty-${index}`} className="min-h-[60px]" />
              }

              const daySessions = monthSessions.filter((s) => s.session_date === cell.dateStr)
              const primarySession = daySessions[0] ?? null
              const attStatus = primarySession ? attendanceBySession.get(primarySession.id) : undefined
              const isToday = cell.dateStr === todayStr

              const isPresent = attStatus === 'present' || attStatus === 'late'
              const isAbsent = attStatus === 'absent'

              let cellStyle = 'border-emerald-100 bg-white text-slate-700'
              if (isPresent) {
                cellStyle = 'border-emerald-200 bg-emerald-50/90 text-emerald-800'
              } else if (isAbsent) {
                cellStyle = 'border-rose-200 bg-rose-50/90 text-rose-700'
              }

              if (isToday) {
                cellStyle = `${cellStyle} ring-2 ring-blue-500 border-blue-500`
              }

              return (
                <div
                  key={cell.dateStr}
                  className={`flex min-h-[62px] flex-col justify-between rounded-xl border p-2 text-xs transition ${cellStyle}`}
                >
                  <span className={`font-bold ${isToday ? 'text-blue-600' : ''}`}>
                    {cell.day}
                  </span>
                  {primarySession && (
                    <span className="truncate text-[11px] font-bold">
                      {isPresent
                        ? formatShortCurrencyK(feePerSession)
                        : isAbsent
                          ? 'Vắng'
                          : primarySession.start_time?.slice(0, 5) || 'Dự kiến'}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          {/* Legend */}
          <div className="mt-5 flex flex-wrap items-center gap-5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Có mặt (tính tiền)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              Vắng (không tính)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              Dự kiến
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
              Hôm nay
            </span>
          </div>
        </div>

        {/* Right Column: QR Code + Monthly Summary */}
        <div className="flex flex-col gap-5 lg:col-span-1">
          {/* QR Card */}
          <div className="relative overflow-hidden rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/85 via-white/95 to-yellow-50/75 p-5 text-center shadow-sm backdrop-blur-md">
            <CornerBlossom position="top-right" />
            <h2 className="text-left text-base font-extrabold text-slate-800">
              Mã QR nhận học phí
            </h2>

            <div className="mt-4">
              {qrImageUrl ? (
                <div className="relative mx-auto w-fit">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrImageUrl}
                    alt="Mã QR nhận học phí"
                    className="mx-auto h-36 w-36 rounded-2xl border border-emerald-100 bg-white object-contain p-1.5 shadow-xs"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveQr}
                    title="Xóa ảnh mã QR"
                    className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border border-rose-200 bg-white text-rose-600 shadow-sm hover:bg-rose-50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <DefaultQrGraphic />
              )}
            </div>

            <p className="mt-3 text-xs text-slate-500">Học sinh quét mã để chuyển khoản</p>
            <p className="mt-1 text-xs font-extrabold text-slate-800">
              Nội dung CK: HP T{currentMonthNumber}{' '}
              {selectedStudent ? getStudentShortCode(selectedStudent.full_name) : 'HOCSINH'}
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleQrFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <Upload className="h-4 w-4" />
              {qrImageUrl ? 'Đổi ảnh mã QR' : 'Tải ảnh mã QR lên'}
            </button>
          </div>

          {/* Monthly Summary Card */}
          <div className="rounded-3xl border border-violet-200/80 bg-gradient-to-br from-violet-50/75 via-white/95 to-indigo-50/65 p-5 shadow-sm backdrop-blur-md">
            <h2 className="text-base font-extrabold text-slate-800">
              Tóm tắt tháng {currentMonthNumber}
            </h2>

            <dl className="mt-4 divide-y divide-dashed divide-emerald-100 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Buổi tính tiền</dt>
                <dd className="font-bold text-slate-800">{billableSessionsCount} buổi</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Học phí mỗi buổi</dt>
                <dd className="font-bold text-slate-800">{formatCurrency(feePerSession)}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Tạm tính</dt>
                <dd className="text-sm font-extrabold text-blue-600">
                  {formatCurrency(provisionalAmount)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Tự động chốt</dt>
                <dd className="font-bold text-slate-800">{lastDayFormatted}</dd>
              </div>
            </dl>

            {selectedStudent && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleFinalizeTuition}
                  disabled={finalizingTuition}
                  className="flex-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                >
                  {finalizingTuition ? 'Đang chốt...' : 'Chốt học phí'}
                </button>
                {currentTuitionRecord && (
                  <button
                    type="button"
                    onClick={() => handleTogglePaid(currentTuitionRecord)}
                    disabled={updatingTuitionId === currentTuitionRecord.id}
                    className={`flex-1 rounded-full px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                      currentTuitionRecord.status === 'paid'
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                    }`}
                  >
                    {updatingTuitionId === currentTuitionRecord.id
                      ? 'Đang lưu...'
                      : currentTuitionRecord.status === 'paid'
                        ? 'Đã thu ✓'
                        : 'Đánh dấu đã thu'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Evaluation Log Card */}
      <section className="relative overflow-hidden rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/65 via-white/95 to-emerald-50/55 p-5 shadow-sm backdrop-blur-md">
        <CornerBlossom position="bottom-right" />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-800">
            🌱 Nhật ký đánh giá · Tháng {currentMonthNumber}
          </h2>
          {selectedStudent && (
            <span className="text-xs font-medium text-slate-500">
              Học sinh: <strong className="text-slate-700">{selectedStudent.full_name}</strong>
            </span>
          )}
        </div>

        {monthLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/40 p-6 text-center text-xs text-slate-500">
            Chưa có nhật ký đánh giá nào trong tháng {currentMonthNumber}.
          </div>
        ) : (
          <div className="space-y-2.5">
            {monthLogs.map((log) => {
              const isViolation = log.log_type === 'violation'
              return (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        isViolation
                          ? 'bg-rose-500'
                          : log.log_type === 'praise'
                            ? 'bg-emerald-500'
                            : 'bg-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-400">
                        {formatLogTimestamp(log.created_at)}
                      </p>
                      <p className="truncate text-sm font-bold text-slate-800">{log.title}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isViolation ? (
                      <>
                        <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-600">
                          +{log.points_deducted > 0 ? log.points_deducted : 1} lỗi
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDisableViolation(log.id)}
                          disabled={disablingLogId === log.id}
                          className="rounded-full border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                        >
                          {disablingLogId === log.id ? 'Đang xử lý...' : 'Vô hiệu hóa lỗi'}
                        </button>
                      </>
                    ) : (
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                        {log.log_type === 'praise' ? 'Khen ngợi' : 'Ghi chú'}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showAddNote && (
          <form
            onSubmit={handleAddNote}
            className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-3"
          >
            <select
              value={noteType}
              onChange={(e) => setNoteType(e.target.value as 'note' | 'violation' | 'praise')}
              className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="note">Ghi chú</option>
              <option value="violation">Lỗi vi phạm</option>
              <option value="praise">Khen ngợi</option>
            </select>
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Ví dụ: Ghi chú: làm bài cẩn thận, trình bày gọn"
              required
              className="min-w-[220px] flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={savingNote}
              className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {savingNote ? 'Đang lưu...' : 'Lưu'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddNote(false)}
              className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
          </form>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setShowAddNote((prev) => !prev)}
            className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
          >
            + Thêm ghi chú
          </button>
        </div>
      </section>

      {/* Tutor Monthly Comment Card */}
      <section className="relative overflow-hidden rounded-3xl border border-rose-200/80 bg-gradient-to-br from-rose-50/75 via-white/95 to-pink-50/60 p-5 shadow-sm backdrop-blur-md">
        <CornerBlossom position="bottom-right" />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-800">
            🌸 Nhận xét của gia sư · Tháng {currentMonthNumber}
          </h2>

          {students.length > 0 && (
            <select
              aria-label="Chọn học sinh"
              value={selectedStudentId}
              onChange={(e) => {
                const nextId = e.target.value
                setSelectedStudentId(nextId)
                loadDraftFor(nextId, monthYearKey)
              }}
              className="rounded-full border border-sky-200 bg-sky-50 px-4 py-1.5 text-xs font-bold text-sky-700 outline-none transition hover:bg-sky-100"
            >
              {students.map((student) => (
                <option key={student.student_id} value={student.student_id}>
                  {student.full_name}
                </option>
              ))}
            </select>
          )}
        </div>

        <textarea
          value={commentText}
          onChange={(e) => setCommentText(e.target.value.slice(0, 1000))}
          maxLength={1000}
          rows={4}
          placeholder="Nhập nhận xét về tiến độ học tập, điểm mạnh và mục tiêu tháng tới cho học sinh..."
          className="w-full rounded-2xl border border-emerald-200 bg-white p-4 text-sm text-slate-800 outline-none transition focus:border-emerald-500"
        />
        <div className="mt-1.5 text-right text-xs text-slate-400">
          {commentText.length} / 1000 ký tự
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex cursor-pointer items-center gap-3 text-xs font-bold text-slate-700">
            <button
              type="button"
              role="switch"
              aria-checked={showToStudent}
              onClick={() => setShowToStudent((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                showToStudent ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                  showToStudent ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
            Hiển thị cho học sinh sau khi lưu
          </label>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleSaveDraft}
              className="rounded-full border border-emerald-200 bg-white px-5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-emerald-50"
            >
              Lưu nháp
            </button>
            <button
              type="button"
              onClick={handleSaveComment}
              disabled={savingComment}
              className="rounded-full bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {savingComment ? 'Đang lưu...' : 'Lưu nhận xét'}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
