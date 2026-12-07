'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Clock3, Info, Save, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type SessionStatus = 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
type AttendanceStatus = 'present' | 'absent' | 'late'

interface Session {
  id: string
  title: string
  session_date: string
  start_time: string | null
  end_time: string | null
  session_status: SessionStatus
  is_unlocked: boolean
}

interface Student {
  id: string
  full_name: string
  email: string
}

interface AttendanceRow {
  session_id: string
  student_id: string
  status: AttendanceStatus
}

interface ClassInfo {
  name: string
  fee_per_session: number
}

const sessionStatuses: { value: SessionStatus; label: string; color: string }[] = [
  { value: 'completed', label: 'Đã diễn ra', color: 'bg-emerald-700 text-white shadow-xs' },
  { value: 'cancelled', label: 'Hủy', color: 'bg-rose-600 text-white shadow-xs' },
  { value: 'rescheduled', label: 'Dời', color: 'bg-amber-500 text-white shadow-xs' },
]

const attendanceStatuses: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'Có mặt' },
  { value: 'late', label: 'Muộn' },
  { value: 'absent', label: 'Vắng' },
]

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) return String(error.message)
  return String(error)
}

function localDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatMonth(date: Date) {
  return new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric' }).format(date)
}

function formatDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.slice(0, 10))
  if (!match) return 'Chưa chọn ngày'

  const [, yearValue, monthValue, dayValue] = match
  const year = Number(yearValue)
  const month = Number(monthValue)
  const day = Number(dayValue)
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return 'Ngày không hợp lệ'
  }

  return new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
    .format(date)
}

function toTimeInput(value: string | null) {
  return value?.slice(0, 5) ?? ''
}

export default function AttendanceCalendarClient({ classId }: { classId: string }) {
  const supabase = useMemo(() => createClient(), [])
  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [attendance, setAttendance] = useState<AttendanceRow[]>([])
  const [selectedDate, setSelectedDate] = useState('')
  const [selectedSessionId, setSelectedSessionId] = useState('')
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [title, setTitle] = useState('')
  const [sessionDate, setSessionDate] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('scheduled')
  const [attendanceValues, setAttendanceValues] = useState<Record<string, AttendanceStatus>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const [{ data: classRow, error: classError }, { data: sessionRows, error: sessionsError }, { data: studentRows, error: studentsError }] = await Promise.all([
      supabase.from('classes').select('name, fee_per_session').eq('id', classId).maybeSingle(),
      supabase.from('sessions').select('id, title, session_date, start_time, end_time, session_status, is_unlocked').eq('class_id', classId).order('session_date', { ascending: true }),
      supabase.rpc('get_tutor_class_students', { p_class_id: classId }),
    ])
    if (classError) throw classError
    if (sessionsError) throw sessionsError
    if (studentsError) throw studentsError
    if (!classRow) throw new Error('Không tìm thấy lớp học.')

    const loadedSessions = (sessionRows ?? []) as Session[]
    const sessionIds = loadedSessions.map((session) => session.id)
    let loadedAttendance: AttendanceRow[] = []
    if (sessionIds.length) {
      const { data, error } = await supabase
        .from('attendance')
        .select('session_id, student_id, status')
        .in('session_id', sessionIds)
      if (error) throw error
      loadedAttendance = (data ?? []) as AttendanceRow[]
    }

    setClassInfo(classRow as ClassInfo)
    setSessions(loadedSessions)
    setStudents((studentRows ?? []).map((student: { id: string; full_name: string | null; email: string | null }) => ({
      id: student.id,
      full_name: student.full_name || 'Học sinh',
      email: student.email || '',
    })))
    setAttendance(loadedAttendance)
    return loadedSessions
  }, [classId, supabase])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const loadedSessions = await loadData()
        if (cancelled) return
        const today = localDateString(new Date())
        const firstSession = loadedSessions.find((session) => session.session_date >= today) ?? loadedSessions[0]
        setSelectedDate(firstSession?.session_date ?? today)
        setSelectedSessionId(firstSession?.id ?? '')
        setErrorMessage(null)
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải lịch và điểm danh: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [loadData])

  const selectedSession = sessions.find((session) => session.id === selectedSessionId) ?? null
  const sessionsOnSelectedDate = sessions.filter((session) => session.session_date === selectedDate)

  useEffect(() => {
    if (!selectedSession) return
    const timer = window.setTimeout(() => {
      setTitle(selectedSession.title)
      setSessionDate(selectedSession.session_date)
      setStartTime(toTimeInput(selectedSession.start_time))
      setEndTime(toTimeInput(selectedSession.end_time))
      setSessionStatus(selectedSession.session_status ?? 'scheduled')
      const existing = new Map(
        attendance
          .filter((record) => record.session_id === selectedSession.id)
          .map((record) => [record.student_id, record.status])
      )
      setAttendanceValues(Object.fromEntries(students.map((student) => [student.id, existing.get(student.id) ?? 'present'])))
      setSuccessMessage(null)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [attendance, selectedSession, students])

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear()
    const month = calendarMonth.getMonth()
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: daysInMonth }, (_, index) => localDateString(new Date(year, month, index + 1))),
    ]
  }, [calendarMonth])

  const attendanceTotals = useMemo(() => {
    const present = Object.values(attendanceValues).filter((value) => value === 'present').length
    const late = Object.values(attendanceValues).filter((value) => value === 'late').length
    const absent = Object.values(attendanceValues).filter((value) => value === 'absent').length
    return {
      present,
      late,
      absent,
      fee: sessionStatus === 'completed' ? present * Number(classInfo?.fee_per_session ?? 0) : 0,
    }
  }, [attendanceValues, classInfo?.fee_per_session, sessionStatus])

  const chooseDate = (date: string) => {
    setSelectedDate(date)
    const session = sessions.find((item) => item.session_date === date)
    setSelectedSessionId(session?.id ?? '')
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedSession) return
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error: sessionError } = await supabase.rpc('update_class_session', {
        p_session_id: selectedSession.id,
        p_title: title.trim(),
        p_session_date: sessionDate,
        p_start_time: startTime || null,
        p_end_time: endTime || null,
        p_session_status: sessionStatus,
        p_is_unlocked: selectedSession.is_unlocked,
      })
      if (sessionError) throw sessionError

      setSessions((current) => current.map((session) => session.id === selectedSession.id ? {
        ...session,
        title: title.trim(),
        session_date: sessionDate,
        start_time: startTime || null,
        end_time: endTime || null,
        session_status: sessionStatus,
      } : session))

      if (students.length && sessionStatus === 'completed') {
        const records = students.map((student) => ({
          session_id: selectedSession.id,
          student_id: student.id,
          status: attendanceValues[student.id] ?? 'present',
        }))
        const { error: attendanceError } = await supabase
          .from('attendance')
          .upsert(records, { onConflict: 'session_id,student_id' })
        if (attendanceError) {
          throw new Error(`Đã lưu thông tin buổi học, nhưng không thể lưu điểm danh: ${attendanceError.message}`)
        }
      }

      await loadData()
      setSelectedDate(sessionDate)
      setCalendarMonth(new Date(Number(sessionDate.slice(0, 4)), Number(sessionDate.slice(5, 7)) - 1, 1))
      setSuccessMessage(sessionStatus === 'completed' ? 'Lịch buổi học và điểm danh đã được lưu.' : 'Đã lưu thông tin buổi học. Điểm danh chỉ được lưu khi buổi học đã diễn ra.')
    } catch (error) {
      setErrorMessage(`Không thể lưu lịch và điểm danh: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="p-6 text-slate-500">Đang tải lịch và điểm danh...</div>
  if (!classInfo) return <div role="alert" className="p-6 text-red-700">{errorMessage ?? 'Không tìm thấy lớp học.'}</div>

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-2 pb-12 pt-2 sm:px-4">
      <form onSubmit={handleSave} className="space-y-5">
        {/* Header Card */}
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

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <Link
                href={`/gs/lop/${classId}`}
                aria-label="Quay lại lớp"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-emerald-200/80 bg-white text-slate-600 shadow-xs transition hover:bg-emerald-50"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  {classInfo.name}
                </p>
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                  Lịch &amp; Điểm danh
                </h1>
                <p className="text-xs font-medium text-slate-500">{formatMonth(calendarMonth)}</p>
              </div>
            </div>

            <button
              type="submit"
              disabled={!selectedSession || saving}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Đang lưu...' : 'Lưu'}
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

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(300px,0.82fr)_minmax(0,1.18fr)]">
          {/* Left Calendar Card */}
          <section className="rounded-3xl border border-emerald-100 bg-white/90 p-5 shadow-sm backdrop-blur-md">
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-500 transition hover:bg-emerald-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-extrabold capitalize text-slate-800">
                {formatMonth(calendarMonth)}
              </h2>
              <button
                type="button"
                aria-label="Tháng sau"
                onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-500 transition hover:bg-emerald-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-slate-400">
              {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((day) => (
                <div key={day} className="py-2">
                  {day}
                </div>
              ))}
              {calendarDays.map((date, index) => {
                const daySessions = date ? sessions.filter((session) => session.session_date === date) : []
                const isSelected = selectedDate === date
                return date ? (
                  <button
                    key={date}
                    type="button"
                    onClick={() => chooseDate(date)}
                    className={`relative mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-2xl text-xs transition ${
                      isSelected
                        ? 'border-2 border-emerald-400 bg-emerald-100/80 font-extrabold text-emerald-900 shadow-xs'
                        : 'font-semibold text-slate-700 hover:bg-emerald-50'
                    }`}
                    aria-label={`${date}${daySessions.length ? `, ${daySessions.length} buổi học` : ''}`}
                  >
                    {Number(date.slice(-2))}
                    {daySessions.length > 0 && (
                      <span
                        className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${
                          daySessions.some((session) => session.session_status === 'cancelled')
                            ? 'bg-rose-500'
                            : daySessions.some((session) => session.session_status === 'completed')
                              ? 'bg-emerald-600'
                              : 'bg-sky-500'
                        }`}
                      />
                    )}
                  </button>
                ) : (
                  <span key={`empty-${index}`} className="h-10" />
                )
              })}
            </div>

            <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-emerald-100/80 pt-3.5 text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Đã diễn ra
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-600">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                Dự kiến
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-500">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Hủy
              </span>
            </div>
          </section>

          {/* Right Column */}
          <div className="space-y-5">
            {/* Session Details Card */}
            <section className="rounded-3xl border border-emerald-100 bg-white/90 p-5 shadow-sm backdrop-blur-md">
              {selectedSession ? (
                <>
                  <h2 className="text-base font-extrabold capitalize text-slate-900">
                    {formatDate(sessionDate || selectedSession.session_date)}
                    {startTime ? ` · ${startTime}` : ''}
                    {endTime ? ` – ${endTime}` : ''}
                  </h2>

                  <div className="mt-4">
                    <span className="block text-xs font-bold text-slate-600">Trạng thái buổi</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-2xl border border-emerald-100 bg-emerald-50/55 p-1.5">
                      {sessionStatuses.map((status) => (
                        <button
                          key={status.value}
                          type="button"
                          aria-pressed={sessionStatus === status.value}
                          onClick={() => setSessionStatus(status.value)}
                          className={`rounded-xl px-2 py-2 text-xs font-bold transition ${
                            sessionStatus === status.value
                              ? status.color
                              : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
                          }`}
                        >
                          {status.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                    <label className="text-xs font-bold text-slate-600">
                      Ngày học
                      <input
                        required
                        type="date"
                        value={sessionDate}
                        onChange={(event) => setSessionDate(event.target.value)}
                        className="mt-1.5 w-full rounded-full border border-emerald-100 bg-white px-4 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-400"
                      />
                    </label>
                    <label className="text-xs font-bold text-slate-600">
                      Nội dung buổi
                      <input
                        required
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        className="mt-1.5 w-full rounded-full border border-emerald-100 bg-white px-4 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-400"
                      />
                    </label>
                    <label className="text-xs font-bold text-slate-600">
                      Bắt đầu
                      <input
                        type="time"
                        value={startTime}
                        onChange={(event) => setStartTime(event.target.value)}
                        className="mt-1.5 w-full rounded-full border border-emerald-100 bg-white px-4 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-400"
                      />
                    </label>
                    <label className="text-xs font-bold text-slate-600">
                      Kết thúc
                      <input
                        type="time"
                        value={endTime}
                        onChange={(event) => setEndTime(event.target.value)}
                        className="mt-1.5 w-full rounded-full border border-emerald-100 bg-white px-4 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-400"
                      />
                    </label>
                  </div>
                </>
              ) : (
                <div className="py-3">
                  <h2 className="font-extrabold text-slate-800">{formatDate(selectedDate)}</h2>
                  <p className="mt-2 text-sm text-slate-500">Ngày này chưa có buổi học.</p>
                  <Link
                    href={`/gs/lop/${classId}`}
                    className="mt-3 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    Tạo buổi học từ trang lớp
                  </Link>
                </div>
              )}
            </section>

            {/* Attendance Card */}
            {selectedSession && (
              <section className="rounded-3xl border border-emerald-100 bg-white/90 p-5 shadow-sm backdrop-blur-md">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">Điểm danh</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{students.length} học sinh</p>
                  </div>
                  {students.length > 0 && (
                    <button
                      type="button"
                      disabled={sessionStatus !== 'completed'}
                      onClick={() =>
                        setAttendanceValues(
                          Object.fromEntries(students.map((student) => [student.id, 'present']))
                        )
                      }
                      className="rounded-full border border-emerald-200 bg-emerald-50/70 px-4 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                    >
                      Tất cả có mặt
                    </button>
                  )}
                </div>

                {sessionStatus !== 'completed' && (
                  <p className="mb-3 rounded-2xl border border-slate-100 bg-slate-50/90 px-4 py-3 text-xs text-slate-500">
                    Chuyển trạng thái sang “Đã diễn ra” để ghi nhận điểm danh và tính học phí.
                  </p>
                )}

                {students.length === 0 ? (
                  <p className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-500">
                    Chưa có học sinh trong lớp.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {students.map((student) => (
                      <div
                        key={student.id}
                        className="flex flex-col gap-2.5 rounded-2xl border border-emerald-100/90 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-extrabold text-sky-700">
                            {student.full_name.slice(0, 1).toLocaleUpperCase('vi')}
                          </span>
                          <span className="truncate text-sm font-bold text-slate-800">
                            {student.full_name}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          {attendanceStatuses.map((status) => (
                            <button
                              key={status.value}
                              disabled={sessionStatus !== 'completed'}
                              type="button"
                              aria-pressed={attendanceValues[student.id] === status.value}
                              onClick={() =>
                                setAttendanceValues((current) => ({
                                  ...current,
                                  [student.id]: status.value,
                                }))
                              }
                              className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                attendanceValues[student.id] === status.value
                                  ? status.value === 'present'
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : status.value === 'late'
                                      ? 'border-amber-500 bg-amber-500 text-white'
                                      : 'border-rose-500 bg-rose-500 text-white'
                                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                              }`}
                            >
                              {status.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </form>

      <section className="rounded-3xl border border-sky-200/80 bg-gradient-to-r from-sky-50/80 via-white/95 to-emerald-50/70 p-4 shadow-sm backdrop-blur-md sm:p-5">
        <div className="space-y-3">
          {selectedSession && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-sky-200/70 bg-white/85 px-4 py-3 text-xs text-sky-900">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700">
                <Info className="h-4 w-4" />
              </span>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">
                  Học phí buổi này: {attendanceTotals.present} học sinh có mặt ×{' '}
                  {Number(classInfo.fee_per_session).toLocaleString('vi-VN')}đ ={' '}
                  <strong className="font-extrabold text-blue-700">
                    {attendanceTotals.fee.toLocaleString('vi-VN')}đ
                  </strong>
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-700">
                  Muộn: {attendanceTotals.late}
                </span>
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-bold text-rose-600">
                  Vắng: {attendanceTotals.absent}
                </span>
              </div>
            </div>
          )}

          {sessionsOnSelectedDate.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-100 bg-white/80 px-4 py-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                <Clock3 className="h-4 w-4 text-emerald-600" />
                Buổi cùng ngày:
              </span>
              {sessionsOnSelectedDate.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => setSelectedSessionId(session.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedSessionId === session.id
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-emerald-50/50'
                  }`}
                >
                  {session.title}
                </button>
              ))}
            </div>
          )}

          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-white/80 px-4 py-2 text-xs font-medium text-slate-500">
            <Users className="h-3.5 w-3.5 text-emerald-600" />
            <span>Chọn ngày trên lịch để xem và cập nhật từng buổi.</span>
          </div>
        </div>
      </section>
    </div>
  )
}
