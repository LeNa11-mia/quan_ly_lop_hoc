'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Archive, ArrowUpRight, BookOpen, CalendarDays, MapPin, Plus, Search, Sprout, Trash2, Video } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface TutorClass {
  id: string
  name: string
  grade: string
  delivery_mode: 'online' | 'offline' | null
  meet_link: string | null
  is_archived: boolean
  created_at: string
}

interface ClassSession {
  id: string
  class_id: string
  title: string
  session_date: string
  start_time: string | null
  session_status: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
}

interface ClassCard extends TutorClass {
  studentCount: number
  studentNames: string[]
  studentInitials: string[]
  nextSession: ClassSession | null
  scheduleDays: string[]
  scheduleTime: string | null
  completedSessions: number
  totalSessions: number
}

interface ClassStudent {
  id: string
  full_name: string | null
  email: string | null
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

function getLocalDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatSessionDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: 'numeric', month: 'short' })
    .format(new Date(year, month - 1, day))
}

function formatTime(value: string | null) {
  return value ? value.slice(0, 5) : 'Chưa đặt giờ'
}

function formatCreatedDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value.slice(0, 10) + 'T12:00:00'))
}

function getWeekday(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day).getDay()
}

const weekdayLabels = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

export default function TutorClassesPage() {
  const supabase = useMemo(() => createClient(), [])
  const [classes, setClasses] = useState<ClassCard[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingClassId, setLoadingClassId] = useState<string | null>(null)
  const [deletingClass, setDeletingClass] = useState<ClassCard | null>(null)
  const [deletingInProgress, setDeletingInProgress] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [todayLabel, setTodayLabel] = useState('')

  const loadClasses = useCallback(async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError) throw userError
    if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

    const { data, error: classesError } = await supabase
      .from('classes')
      .select('id, name, grade, delivery_mode, meet_link, is_archived, created_at')
      .eq('tutor_id', userData.user.id)
      .order('created_at', { ascending: false })
    if (classesError) throw classesError

    const classList = (data ?? []) as TutorClass[]
    if (classList.length === 0) {
      setClasses([])
      return
    }

    const classIds = classList.map((item) => item.id)
    const [sessionResult, ...studentResults] = await Promise.all([
      supabase
        .from('sessions')
        .select('id, class_id, title, session_date, start_time, session_status')
        .in('class_id', classIds)
        .order('session_date', { ascending: true }),
      ...classIds.map((classId) => supabase.rpc('get_tutor_class_students', { p_class_id: classId })),
    ])
    if (sessionResult.error) throw sessionResult.error

    const studentsByClass = new Map<string, ClassStudent[]>()
    for (const [index, result] of studentResults.entries()) {
      if (result.error) throw result.error
      studentsByClass.set(classIds[index], (result.data ?? []) as ClassStudent[])
    }

    const today = getLocalDateString(new Date())
    const sessions = (sessionResult.data ?? []) as ClassSession[]
    setClasses(classList.map((item) => {
      const classSessions = sessions.filter((session) => session.class_id === item.id)
      const classStudents = studentsByClass.get(item.id) ?? []
      const activeSessions = classSessions.filter((session) => session.session_status !== 'cancelled')
      const weekdays = [...new Set(classSessions.map((session) => getWeekday(session.session_date)))]
        .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      const scheduleTime = classSessions.find((session) => session.start_time)?.start_time ?? null
      return {
        ...item,
        studentCount: classStudents.length,
        studentNames: classStudents.map((student) => student.full_name || student.email || ''),
        studentInitials: classStudents.slice(0, 3).map((student) => (
          (student.full_name || student.email || '?').trim().slice(0, 1).toLocaleUpperCase('vi')
        )),
        nextSession: classSessions.find((session) => session.session_date >= today) ?? null,
        scheduleDays: weekdays.map((day) => weekdayLabels[day]),
        scheduleTime,
        completedSessions: activeSessions.filter((session) => session.session_status === 'completed').length,
        totalSessions: activeSessions.length,
      }
    }))
  }, [supabase])

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      setTodayLabel(new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date()))
    }, 0)
    const load = async () => {
      try {
        await loadClasses()
      } catch (loadError) {
        if (!cancelled) setError(`Không thể tải danh sách lớp: ${getErrorMessage(loadError)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      window.clearTimeout(timer)
      cancelled = true
    }
  }, [loadClasses])

  const visibleClasses = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('vi')
    return classes.filter((item) => (
      item.is_archived === showArchived
      && (!query || `${item.name} ${item.grade} ${item.studentNames.join(' ')}`.toLocaleLowerCase('vi').includes(query))
    ))
  }, [classes, search, showArchived])

  const handleToggleArchive = async (item: ClassCard) => {
    setLoadingClassId(item.id)
    setError(null)
    setSuccessMessage(null)
    try {
      const { error: updateError } = await supabase
        .from('classes')
        .update({ is_archived: !item.is_archived })
        .eq('id', item.id)
      if (updateError) throw updateError
      setClasses((current) => current.map((classItem) => (
        classItem.id === item.id ? { ...classItem, is_archived: !item.is_archived } : classItem
      )))
    } catch (updateError) {
      setError(`Không thể ${item.is_archived ? 'khôi phục' : 'lưu trữ'} lớp: ${getErrorMessage(updateError)}`)
    } finally {
      setLoadingClassId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingClass || deletingInProgress) return
    setDeletingInProgress(true)
    setError(null)
    setSuccessMessage(null)
    try {
      const { error: deleteError } = await supabase
        .from('classes')
        .delete()
        .eq('id', deletingClass.id)
      if (deleteError) throw deleteError
      setClasses((current) => current.filter((classItem) => classItem.id !== deletingClass.id))
      setSuccessMessage(`Đã xóa lớp "${deletingClass.name}".`)
      setDeletingClass(null)
    } catch (deleteError) {
      setError(`Không thể xóa lớp: ${getErrorMessage(deleteError)}`)
    } finally {
      setDeletingInProgress(false)
    }
  }

  const activeCount = classes.filter((item) => !item.is_archived).length
  const archivedCount = classes.length - activeCount

  if (loading) {
    return <div className="animate-pulse space-y-5">
      <div className="h-28 rounded-3xl bg-white/70" />
      <div className="h-14 rounded-3xl bg-white/70" />
      <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((item) => <div key={item} className="h-56 rounded-3xl bg-white/70" />)}</div>
    </div>
  }

  return (
    <div className="space-y-5 pb-5">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/70 bg-white/75 p-5 shadow-sm backdrop-blur-md sm:px-6">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-emerald-800"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Góc lớp học · Gia sư</p>
          <h1 className="mt-2 font-[var(--font-tutor-head)] text-2xl font-bold tracking-tight text-[#14532d] sm:text-3xl">Danh sách lớp học <span aria-hidden="true">✨</span></h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 sm:text-sm">Quản lý các lớp đang hoạt động, theo dõi tiến độ bài giảng và lịch học của học sinh.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-white/75 px-3 py-2 text-[11px] font-semibold text-slate-600 shadow-sm"><CalendarDays className="h-3.5 w-3.5 text-emerald-700" />{todayLabel || 'Lịch lớp học'}</span>
          <Link href="/gs/lop/tao-moi" className="inline-flex items-center gap-2 rounded-full border border-emerald-300/80 bg-emerald-100 px-4 py-2.5 text-xs font-bold text-emerald-900 shadow-sm transition hover:bg-emerald-200/80 sm:text-sm">
          <Plus className="h-4 w-4" /> Tạo lớp mới
        </Link>
        </div>
      </header>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {successMessage && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{successMessage}</div>}

      <div className="flex flex-col gap-2 rounded-3xl border border-white/70 bg-white/75 p-2 shadow-sm backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:rounded-full">
        <div className="flex gap-1">
          <button type="button" onClick={() => setShowArchived(false)} aria-pressed={!showArchived} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${!showArchived ? 'bg-emerald-100 text-emerald-900 shadow-sm' : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-800'}`}>
            <span>🌱</span>Đang hoạt động <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px]">{activeCount}</span>
          </button>
          <button type="button" onClick={() => setShowArchived(true)} aria-pressed={showArchived} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${showArchived ? 'bg-emerald-100 text-emerald-900 shadow-sm' : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-800'}`}>
            Đã lưu trữ <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px]">{archivedCount}</span>
          </button>
        </div>
        <label className="relative block sm:w-64">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên lớp, học sinh..." className="w-full rounded-full border border-emerald-100 bg-white/80 py-2 pl-10 pr-4 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100 sm:text-sm" />
        </label>
      </div>

      {visibleClasses.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-emerald-200 bg-white/65 px-5 py-14 text-center shadow-sm backdrop-blur-md">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-emerald-700"><BookOpen className="h-6 w-6" /></div>
          <h2 className="mt-4 font-semibold text-[#14532d]">{search ? 'Không tìm thấy lớp phù hợp' : showArchived ? 'Chưa có lớp được lưu trữ' : 'Bạn chưa có lớp học nào'}</h2>
          <p className="mt-1 text-sm text-slate-500">{search ? 'Thử từ khóa khác để tìm lớp học.' : showArchived ? 'Các lớp bạn lưu trữ sẽ xuất hiện ở đây.' : 'Tạo lớp đầu tiên để bắt đầu quản lý học sinh và lịch dạy.'}</p>
          {!showArchived && !search && <Link href="/gs/lop/tao-moi" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#14532d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Tạo lớp mới</Link>}
        </section>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {visibleClasses.map((item) => {
              const progress = item.totalSessions > 0
                ? Math.round((item.completedSessions / item.totalSessions) * 100)
                : 0
              const scheduleText = item.scheduleDays.length > 0
                ? item.scheduleDays.join(', ')
                : 'Chưa có lịch cố định'
              return (
                <article key={item.id} className="flex min-w-0 flex-col rounded-3xl border border-white/75 bg-white/75 p-4 shadow-sm backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className={'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ' + (item.delivery_mode === 'online' ? 'bg-sky-50 text-sky-700' : 'bg-orange-50 text-orange-700')}>
                      {item.delivery_mode === 'online' ? <Video className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}
                      {item.delivery_mode === 'online' ? 'Online' : 'Offline'}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400">Tạo ngày {formatCreatedDate(item.created_at)}</span>
                  </div>

                  <div className="mt-3 min-w-0">
                    <Link href={'/gs/lop/' + item.id} className="block truncate text-sm font-bold text-slate-800 transition hover:text-emerald-800 sm:text-base">{item.name}</Link>
                    <p className="mt-1 text-[11px] text-slate-500">Khối {item.grade}</p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                        <CalendarDays className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span className="truncate">{scheduleText}</span>
                        {item.scheduleTime && <span className="shrink-0 text-slate-400">({formatTime(item.scheduleTime)})</span>}
                      </p>
                      {item.nextSession && <p className="mt-1 truncate pl-5 text-[10px] text-slate-400">Buổi tới: {formatSessionDate(item.nextSession.session_date)}{item.nextSession.start_time ? ' · ' + formatTime(item.nextSession.start_time) : ''}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="flex -space-x-2">
                        {item.studentInitials.map((initial, index) => <span key={item.id + '-' + index} className="grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-emerald-100 text-[9px] font-bold text-emerald-800">{initial}</span>)}
                      </div>
                      <span className="text-[10px] text-slate-500">{item.studentCount} học sinh</span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-semibold text-slate-600">Tiến độ bài giảng</span>
                      <span className="font-semibold text-emerald-700">{item.completedSessions}/{item.totalSessions} buổi ({progress}%)</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-emerald-100">
                      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: progress + '%' }} />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => void handleToggleArchive(item)} disabled={loadingClassId === item.id} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-[10px] font-semibold text-slate-500 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50">
                        <Archive className="h-3 w-3" />
                        {loadingClassId === item.id ? 'Đang lưu...' : item.is_archived ? 'Khôi phục' : 'Lưu trữ'}
                      </button>
                      <button type="button" onClick={() => setDeletingClass(item)} disabled={loadingClassId === item.id} className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 px-3 py-1.5 text-[10px] font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50">
                        <Trash2 className="h-3 w-3" />
                        Xóa lớp
                      </button>
                    </div>
                    <Link href={'/gs/lop/' + item.id} className="inline-flex items-center gap-1.5 rounded-full bg-[#14532d] px-3.5 py-1.5 text-[10px] font-bold text-white shadow-sm transition hover:bg-emerald-800">
                      Mở chi tiết lớp <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>

          {!showArchived && <Link href="/gs/lop/tao-moi" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-dashed border-emerald-200 bg-emerald-50/45 px-4 py-3 transition hover:bg-emerald-50/75 sm:px-5">
            <span className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Sprout className="h-5 w-5" /></span>
              <span><span className="block text-xs font-bold text-[#14532d]">Thêm lớp học mới</span><span className="mt-0.5 block text-[10px] text-slate-500">Mở rộng không gian tri thức, tạo lớp học mới chỉ trong vài bước đơn giản.</span></span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/80 bg-emerald-100 px-3 py-1.5 text-[10px] font-bold text-emerald-900"><Plus className="h-3 w-3" />Tạo lớp ngay</span>
          </Link>}
        </>
      )}
      {deletingClass && (
        <div role="dialog" aria-modal="true" aria-labelledby="delete-class-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-rose-100 bg-white p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-100 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h2 id="delete-class-title" className="text-base font-extrabold text-slate-900">Xóa vĩnh viễn lớp học?</h2>
                <p className="text-xs text-slate-500">Hành động này không thể hoàn tác.</p>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Bạn có chắc chắn muốn xóa lớp <span className="font-bold text-slate-900">{deletingClass.name}</span>? Toàn bộ buổi học, điểm danh, tài liệu, học phí và đề kiểm tra thuộc lớp này sẽ bị xóa vĩnh viễn.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingClass(null)}
                disabled={deletingInProgress}
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deletingInProgress}
                className="rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingInProgress ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
