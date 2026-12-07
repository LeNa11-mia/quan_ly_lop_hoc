'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface ClassInfo {
  id: string
  name: string
  grade: string
  delivery_mode: 'online' | 'offline' | null
  fee_per_session: number
}

interface SessionItem {
  id: string
  title: string
  session_date: string
  start_time: string | null
  session_status: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
}

interface AttendanceItem {
  session_id: string
  status: 'present' | 'absent' | 'late'
}

interface TuitionItem {
  id: string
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
      aria-label="Mã QR học phí"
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

export default function StudentTuitionClient({ classId }: { classId: string }) {
  const supabase = useMemo(() => createClient(), [])

  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null)
  const [studentName, setStudentName] = useState('Học sinh')
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [attendance, setAttendance] = useState<AttendanceItem[]>([])
  const [tuitions, setTuitions] = useState<TuitionItem[]>([])
  const [logs, setLogs] = useState<StudentLogItem[]>([])
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const bankId = process.env.NEXT_PUBLIC_TUITION_BANK_ID ?? ''
  const accountNo = process.env.NEXT_PUBLIC_TUITION_ACCOUNT_NO ?? ''
  const accountName = process.env.NEXT_PUBLIC_TUITION_ACCOUNT_NAME ?? ''
  const isPaymentConfigured = Boolean(bankId && accountNo && accountName)

  const loadData = useCallback(async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError) throw userError
    if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

    const userId = userData.user.id
    const metaName =
      typeof userData.user.user_metadata?.full_name === 'string' &&
      userData.user.user_metadata.full_name.trim()
        ? userData.user.user_metadata.full_name.trim()
        : userData.user.email || 'Học sinh'

    const [classRes, sessionsRes, attendanceRes, tuitionRes, logsRes] = await Promise.all([
      supabase
        .from('classes')
        .select('id, name, grade, delivery_mode, fee_per_session')
        .eq('id', classId)
        .maybeSingle(),
      supabase
        .from('sessions')
        .select('id, title, session_date, start_time, session_status')
        .eq('class_id', classId)
        .order('session_date', { ascending: true }),
      supabase.rpc('get_student_class_attendance', { p_class_id: classId }),
      supabase
        .from('tuition_fees')
        .select('id, month_year, total_sessions, fee_per_session, total_amount, status, paid_at, created_at')
        .eq('class_id', classId)
        .eq('student_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('student_logs')
        .select('id, log_type, title, description, points_deducted, created_at')
        .eq('class_id', classId)
        .eq('student_id', userId)
        .order('created_at', { ascending: false }),
    ])

    if (classRes.error) throw classRes.error
    if (!classRes.data) throw new Error('Không tìm thấy lớp học.')
    if (sessionsRes.error) throw sessionsRes.error
    if (attendanceRes.error) throw attendanceRes.error
    if (tuitionRes.error) throw tuitionRes.error
    if (logsRes.error) throw logsRes.error

    return {
      classInfo: classRes.data as ClassInfo,
      studentName: metaName,
      sessions: (sessionsRes.data ?? []) as SessionItem[],
      attendance: (attendanceRes.data ?? []) as AttendanceItem[],
      tuitions: (tuitionRes.data ?? []) as TuitionItem[],
      logs: (logsRes.data ?? []) as StudentLogItem[],
    }
  }, [classId, supabase])

  useEffect(() => {
    let cancelled = false
    const init = async () => {
      try {
        const data = await loadData()
        if (cancelled) return
        setClassInfo(data.classInfo)
        setStudentName(data.studentName)
        setSessions(data.sessions)
        setAttendance(data.attendance)
        setTuitions(data.tuitions)
        setLogs(data.logs)
        try {
          const savedQr = window.localStorage.getItem(`tutor_qr_${classId}`)
          if (savedQr) setQrImageUrl(savedQr)
        } catch {
          // Ignore storage access errors
        }
        setErrorMessage(null)
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(`Không thể tải thông tin học phí: ${getErrorMessage(err)}`)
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

  const currentYear = calendarDate.getFullYear()
  const currentMonthIndex = calendarDate.getMonth()
  const currentMonthNumber = currentMonthIndex + 1
  const currentMonthPad = String(currentMonthNumber).padStart(2, '0')
  const monthYearKey = `${currentMonthPad}/${currentYear}`
  const daysInMonth = new Date(currentYear, currentMonthNumber, 0).getDate()
  const lastDayFormatted = `${String(daysInMonth).padStart(2, '0')}/${currentMonthPad}`

  const feePerSession = Number(classInfo?.fee_per_session ?? 0)

  const attendanceBySession = useMemo(() => {
    const map = new Map<string, AttendanceItem['status']>()
    for (const row of attendance) {
      map.set(row.session_id, row.status)
    }
    return map
  }, [attendance])

  const monthSessions = useMemo(() => {
    const prefix = `${currentYear}-${currentMonthPad}-`
    return sessions.filter((s) => s.session_date.startsWith(prefix))
  }, [sessions, currentYear, currentMonthPad])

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

  const currentTuitionRecord = useMemo(
    () => tuitions.find((t) => t.month_year === monthYearKey) ?? null,
    [tuitions, monthYearKey]
  )

  const paidThisYearSummary = useMemo(() => {
    const yearSuffix = `/${currentYear}`
    const paidRows = tuitions.filter(
      (t) => t.status === 'paid' && t.month_year.endsWith(yearSuffix)
    )
    const total = paidRows.reduce((sum, r) => sum + Number(r.total_amount || 0), 0)
    const months = Array.from(
      new Set(paidRows.map((r) => `Tháng ${Number(r.month_year.split('/')[0])}`))
    )
    return { total, months }
  }, [tuitions, currentYear])

  const monthLogs = useMemo(() => {
    return logs.filter((log) => {
      const d = new Date(log.created_at)
      if (Number.isNaN(d.getTime())) return false
      return d.getFullYear() === currentYear && d.getMonth() === currentMonthIndex
    })
  }, [logs, currentYear, currentMonthIndex])

  const monthViolations = useMemo(
    () => monthLogs.filter((l) => l.log_type === 'violation'),
    [monthLogs]
  )

  const tutorCommentPrefix = `Nhận xét tháng ${currentMonthNumber}:`
  const monthTutorComments = useMemo(
    () => monthLogs.filter((l) => l.title.startsWith(tutorCommentPrefix)),
    [monthLogs, tutorCommentPrefix]
  )
  const evaluationLogs = useMemo(
    () => monthLogs.filter((l) => !l.title.startsWith(tutorCommentPrefix)),
    [monthLogs, tutorCommentPrefix]
  )

  const calendarCells = useMemo(() => {
    const firstDayJs = new Date(currentYear, currentMonthIndex, 1).getDay()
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

  const shiftMonth = (delta: number) => {
    setCalendarDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
  }

  const transferMemo = `HP T${currentMonthNumber} ${getStudentShortCode(studentName)}`
  const vietQrUrl = isPaymentConfigured
    ? `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png?amount=${currentTuitionRecord?.total_amount ?? provisionalAmount}&addInfo=${encodeURIComponent(transferMemo)}&accountName=${encodeURIComponent(accountName)}`
    : null
  const displayQrUrl = qrImageUrl || vietQrUrl

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl p-6 text-center text-sm text-emerald-800/70">
        Đang tải thông tin học phí &amp; nhật ký...
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-2 pb-14 pt-2 sm:px-4">
      {/* Top Header & Navigation Tabs (Read-only Student View) */}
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
            href="/hs/trang-chu#classes"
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
            href={`/hs/lop/${classId}`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Bài học
          </Link>
          <Link
            href={`/hs/lop/${classId}/nhat-ky`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Nhật ký học tập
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

      {/* 3 Summary Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white/95 to-indigo-50/65 p-5 shadow-sm backdrop-blur-md">
          <p className="text-xs font-semibold text-slate-500">Tạm tính tháng {currentMonthNumber}</p>
          <p className="mt-2 text-3xl font-extrabold text-blue-600">
            {formatCurrency(currentTuitionRecord?.total_amount ?? provisionalAmount)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {currentTuitionRecord?.total_sessions ?? billableSessionsCount} buổi ×{' '}
            {formatCurrency(currentTuitionRecord?.fee_per_session ?? feePerSession)} · chốt ngày{' '}
            {lastDayFormatted}
          </p>
        </div>

        <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white/95 to-teal-50/65 p-5 shadow-sm backdrop-blur-md">
          <p className="text-xs font-semibold text-slate-500">Đã đóng năm nay</p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-600">
            {formatCurrency(paidThisYearSummary.total)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {paidThisYearSummary.months.length > 0
              ? paidThisYearSummary.months.join(' và ')
              : `Chưa có hóa đơn đã đóng năm ${currentYear}`}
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
                {currentTuitionRecord.status === 'paid' ? 'Đã thanh toán' : 'Đã chốt · Chờ thanh toán'}
              </span>
            ) : (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                Chưa chốt
              </span>
            )}
          </div>

          <div className="mb-2 grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-500">
            <div>T2</div>
            <div>T3</div>
            <div>T4</div>
            <div>T5</div>
            <div>T6</div>
            <div>T7</div>
            <div>CN</div>
          </div>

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

        {/* Right Column: Read-only QR Code + Monthly Summary */}
        <div className="flex flex-col gap-5 lg:col-span-1">
          <div className="relative overflow-hidden rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/85 via-white/95 to-yellow-50/75 p-5 text-center shadow-sm backdrop-blur-md">
            <CornerBlossom position="top-right" />
            <h2 className="text-left text-base font-extrabold text-slate-800">
              Mã QR đóng học phí
            </h2>

            <div className="mt-4">
              {displayQrUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={displayQrUrl}
                  alt="Mã QR đóng học phí"
                  className="mx-auto h-36 w-36 rounded-2xl border border-emerald-100 bg-white object-contain p-1.5 shadow-xs"
                />
              ) : (
                <DefaultQrGraphic />
              )}
            </div>

            <p className="mt-3 text-xs text-slate-500">Quét mã để chuyển khoản học phí</p>
            <p className="mt-1 text-xs font-extrabold text-slate-800">
              Nội dung CK: {transferMemo}
            </p>
            {isPaymentConfigured && (
              <div className="mt-3 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-2.5 text-left text-[11px] text-slate-600">
                <p>Ngân hàng: <strong className="text-slate-800">{bankId}</strong></p>
                <p>STK: <strong className="font-mono text-slate-800">{accountNo}</strong></p>
                <p>Chủ TK: <strong className="text-slate-800">{accountName}</strong></p>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-violet-200/80 bg-gradient-to-br from-violet-50/75 via-white/95 to-indigo-50/65 p-5 shadow-sm backdrop-blur-md">
            <h2 className="text-base font-extrabold text-slate-800">
              Tóm tắt tháng {currentMonthNumber}
            </h2>

            <dl className="mt-4 divide-y divide-dashed divide-emerald-100 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Buổi tính tiền</dt>
                <dd className="font-bold text-slate-800">
                  {currentTuitionRecord?.total_sessions ?? billableSessionsCount} buổi
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Học phí mỗi buổi</dt>
                <dd className="font-bold text-slate-800">
                  {formatCurrency(currentTuitionRecord?.fee_per_session ?? feePerSession)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Tạm tính</dt>
                <dd className="text-sm font-extrabold text-blue-600">
                  {formatCurrency(currentTuitionRecord?.total_amount ?? provisionalAmount)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Tự động chốt</dt>
                <dd className="font-bold text-slate-800">{lastDayFormatted}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Evaluation Log Card (Read-only) */}
      <section className="relative overflow-hidden rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/65 via-white/95 to-emerald-50/55 p-5 shadow-sm backdrop-blur-md">
        <CornerBlossom position="bottom-right" />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-800">
            🌱 Nhật ký đánh giá · Tháng {currentMonthNumber}
          </h2>
          <span className="text-xs font-medium text-slate-500">
            Học sinh: <strong className="text-slate-700">{studentName}</strong>
          </span>
        </div>

        {evaluationLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/40 p-6 text-center text-xs text-slate-500">
            Chưa có nhật ký đánh giá nào trong tháng {currentMonthNumber}.
          </div>
        ) : (
          <div className="space-y-2.5">
            {evaluationLogs.map((log) => {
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

                  <div className="shrink-0">
                    {isViolation ? (
                      <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-600">
                        +{log.points_deducted > 0 ? log.points_deducted : 1} lỗi
                      </span>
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
      </section>

      {/* Tutor Monthly Comment Card (Read-only) */}
      <section className="relative overflow-hidden rounded-3xl border border-rose-200/80 bg-gradient-to-br from-rose-50/75 via-white/95 to-pink-50/60 p-5 shadow-sm backdrop-blur-md">
        <CornerBlossom position="bottom-right" />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-800">
            🌸 Nhận xét của gia sư · Tháng {currentMonthNumber}
          </h2>
          <span className="rounded-full border border-sky-200 bg-sky-50 px-4 py-1 text-xs font-bold text-sky-700">
            {studentName}
          </span>
        </div>

        {monthTutorComments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/40 p-6 text-center text-xs text-slate-500">
            Gia sư chưa có nhận xét cho tháng {currentMonthNumber}.
          </div>
        ) : (
          <div className="space-y-3">
            {monthTutorComments.map((comment) => {
              const content = comment.title.slice(tutorCommentPrefix.length).trim()
              return (
                <div
                  key={comment.id}
                  className="rounded-2xl border border-emerald-200 bg-white p-4 text-sm text-slate-700"
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{content || comment.title}</p>
                  <p className="mt-2 text-right text-[11px] text-slate-400">
                    Cập nhật lúc {formatLogTimestamp(comment.created_at)}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
