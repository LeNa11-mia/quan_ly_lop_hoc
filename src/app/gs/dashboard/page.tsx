'use client'

import Link from 'next/link'
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Sprout,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { TutorGarden, TutorWelcomeDecor } from '../TutorDecor'

interface TutorClass {
  id: string
  name: string
  grade: string
  delivery_mode: 'online' | 'offline' | null
}

interface TutorSession {
  id: string
  class_id: string
  title: string
  session_date: string
  start_time: string | null
  end_time: string | null
}

interface ClassStudent {
  class_id: string
  id: string
  full_name: string | null
  email: string | null
}

interface HomeworkSubmission {
  id: string
  class_id: string
  lesson_id: string
  student_id: string
  submitted_at: string
  is_late: boolean
}

interface HomeworkGrade {
  submission_id: string
}

interface TutorTask { id: string; title: string; is_done: boolean }

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) return String(error.message)
  return String(error)
}

function isAbortError(error: unknown) {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
}

function getLocalDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatSessionDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })
    .format(new Date(year, month - 1, day))
}

function formatTime(value: string | null) {
  return value ? value.slice(0, 5) : 'Chưa đặt giờ'
}

export default function TutorDashboardPage() {
  const supabase = useMemo(() => createClient(), [])
  const [classes, setClasses] = useState<TutorClass[]>([])
  const [sessions, setSessions] = useState<TutorSession[]>([])
  const [studentNames, setStudentNames] = useState<Map<string, string>>(new Map())
  const [submissions, setSubmissions] = useState<HomeworkSubmission[]>([])
  const [gradedSubmissionIds, setGradedSubmissionIds] = useState<Set<string>>(new Set())
  const [pendingTuitionCount, setPendingTuitionCount] = useState(0)
  const [tasks, setTasks] = useState<TutorTask[]>([])
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [taskError, setTaskError] = useState('')
  const [savingTask, setSavingTask] = useState(false)
  const [today, setToday] = useState('')
  const [hour, setHour] = useState<number | null>(null)
  const [tutorName, setTutorName] = useState('Thầy/Cô')
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError) throw userError
    if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', userData.user.id)
      .maybeSingle()
    const profileName = profile?.full_name || userData.user.user_metadata?.full_name
    const nameParts = typeof profileName === 'string' ? profileName.trim().split(/\s+/).filter(Boolean) : []
    setTutorName(nameParts.at(-1) || userData.user.email?.split('@')[0] || 'Thầy/Cô')

    const { data: taskData, error: taskLoadError } = await supabase
      .from('tutor_tasks').select('id, title, is_done').eq('tutor_id', userData.user.id)
      .order('created_at', { ascending: false }).limit(20)
    if (taskLoadError) throw taskLoadError
    setTasks((taskData ?? []) as TutorTask[])

    const { data: classData, error: classesError } = await supabase
      .from('classes')
      .select('id, name, grade, delivery_mode')
      .eq('tutor_id', userData.user.id)
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
    if (classesError) throw classesError

    const classList = (classData ?? []) as TutorClass[]
    setClasses(classList)
    if (classList.length === 0) {
      setSessions([])
      setStudentNames(new Map())
      setSubmissions([])
      setGradedSubmissionIds(new Set())
      setPendingTuitionCount(0)
      return
    }

    const classIds = classList.map((item) => item.id)
    const [sessionResult, submissionResult, tuitionResult, studentsResult] = await Promise.all([
      supabase.from('sessions')
        .select('id, class_id, title, session_date, start_time, end_time')
        .in('class_id', classIds)
        .order('session_date', { ascending: true }),
      supabase.from('student_submissions')
        .select('id, class_id, lesson_id, student_id, submitted_at, is_late')
        .in('class_id', classIds)
        .order('submitted_at', { ascending: false }),
      supabase.from('tuition_fees')
        .select('id', { count: 'exact', head: true })
        .in('class_id', classIds)
        .eq('status', 'pending'),
      supabase.rpc('get_tutor_students_for_classes', { p_class_ids: classIds }),
    ])

    if (sessionResult.error) throw sessionResult.error
    if (submissionResult.error) throw submissionResult.error
    if (tuitionResult.error && !isAbortError(tuitionResult.error)) throw tuitionResult.error
    if (studentsResult.error) throw studentsResult.error

    const studentMap = new Map<string, string>()
    for (const student of (studentsResult.data ?? []) as ClassStudent[]) {
      studentMap.set(student.id, student.full_name || student.email || 'Học sinh')
    }

    const submissionList = (submissionResult.data ?? []) as HomeworkSubmission[]
    let gradedIds = new Set<string>()
    if (submissionList.length > 0) {
      const { data: gradeData, error: gradeError } = await supabase
        .from('homework_grades')
        .select('submission_id')
        .in('submission_id', submissionList.map((submission) => submission.id))
      if (gradeError) throw gradeError
      gradedIds = new Set(((gradeData ?? []) as HomeworkGrade[]).map((grade) => grade.submission_id))
    }

    setSessions((sessionResult.data ?? []) as TutorSession[])
    setStudentNames(studentMap)
    setSubmissions(submissionList)
    setGradedSubmissionIds(gradedIds)
    setPendingTuitionCount(tuitionResult.error ? 0 : tuitionResult.count ?? 0)
  }, [supabase])

  const addTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = newTaskTitle.trim()
    if (!title || savingTask) return
    setSavingTask(true); setTaskError('')
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) { setTaskError('Vui lòng đăng nhập lại.'); setSavingTask(false); return }
    const { data, error } = await supabase.from('tutor_tasks').insert({ tutor_id: userData.user.id, title }).select('id, title, is_done').single()
    if (error) setTaskError(error.message)
    else { setTasks((current) => [data as TutorTask, ...current]); setNewTaskTitle('') }
    setSavingTask(false)
  }

  const toggleTask = async (task: TutorTask) => {
    const { error } = await supabase.from('tutor_tasks').update({ is_done: !task.is_done }).eq('id', task.id)
    if (error) setTaskError(error.message)
    else setTasks((current) => current.map((item) => item.id === task.id ? { ...item, is_done: !item.is_done } : item))
  }

  const removeTask = async (task: TutorTask) => {
    const { error } = await supabase.from('tutor_tasks').delete().eq('id', task.id)
    if (error) setTaskError(error.message)
    else setTasks((current) => current.filter((item) => item.id !== task.id))
  }

  useEffect(() => {
    const clockTimeout = window.setTimeout(() => {
      const now = new Date()
      setToday(getLocalDateString(now))
      setHour(now.getHours())
    }, 0)

    let cancelled = false
    const load = async () => {
      try {
        await loadDashboard()
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải dữ liệu tổng quan: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      window.clearTimeout(clockTimeout)
      cancelled = true
    }
  }, [loadDashboard])

  const classesById = useMemo(() => new Map(classes.map((item) => [item.id, item])), [classes])
  const upcomingSessions = useMemo(() => {
    if (!today) return []
    const endDate = new Date(`${today}T12:00:00`)
    endDate.setDate(endDate.getDate() + 7)
    const endDateString = getLocalDateString(endDate)
    return sessions
      .filter((session) => session.session_date >= today && session.session_date <= endDateString)
      .sort((a, b) => `${a.session_date} ${a.start_time ?? ''}`.localeCompare(`${b.session_date} ${b.start_time ?? ''}`))
  }, [sessions, today])
  const todaysSessions = upcomingSessions.filter((session) => session.session_date === today)
  const pendingSubmissions = submissions.filter((submission) => !gradedSubmissionIds.has(submission.id))

  if (loading) {
    return <div className="mx-auto w-full animate-pulse space-y-4">
      <div className="h-36 rounded-3xl bg-emerald-100/70" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="h-32 rounded-3xl bg-white" />)}</div>
      <div className="h-64 rounded-3xl bg-white" />
    </div>
  }

  return (
    <>
      <TutorGarden />
      <div className="tutor-dashboard-content relative z-10 mx-auto w-full space-y-6">
        <header className="tutor-welcome-banner relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-3xl border border-white/70 bg-white/75 p-4 shadow-sm backdrop-blur-md sm:p-5">
          <TutorWelcomeDecor />
          <div className="relative z-10 max-w-3xl space-y-2">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-white/80 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-emerald-800 backdrop-blur"><span className="tutor-sprout-dot" />Góc yên bình</p>
            <h1 className="tutor-display-heading text-lg font-bold leading-tight tracking-tight text-[#14532d] sm:text-xl lg:text-2xl">
              {hour === null ? 'Góc quản lý giảng dạy' : `Chào ${tutorName}, ngày mới an lành ✨`}
            </h1>
            <p className="text-xs italic text-slate-500">Mỗi giờ dạy là một mầm xanh gieo vào tương lai.</p>
          </div>
          <div className="relative z-10 flex w-full flex-wrap items-center justify-between gap-2.5 sm:w-auto sm:justify-end">
            <span className="inline-flex items-center gap-2 rounded-full border border-stone-200/70 bg-white/80 px-3.5 py-1.5 text-xs font-semibold capitalize text-stone-600 shadow-sm backdrop-blur">
              <CalendarDays className="h-3.5 w-3.5 text-emerald-700" />
              {new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())}
            </span>
            <Link href="/gs/lop/tao-moi" className="tutor-create-button group inline-flex items-center gap-2 rounded-full bg-[#14532d] px-4 py-2.5 text-sm font-bold text-white shadow-md transition-all duration-200 hover:bg-[#064e3b] hover:shadow-lg active:scale-95">
              <span className="transition-transform duration-200 group-hover:rotate-90">+</span> Tạo lớp mới
            </Link>
          </div>
        </header>

        {errorMessage && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{errorMessage}</div>}

        <section aria-label="Thống kê nhanh" className="tutor-metrics-grid grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Link href="/gs/lop" className="tutor-metric-card flex flex-col justify-between rounded-3xl border border-emerald-100 bg-gradient-to-br from-white/95 to-emerald-50/65 p-3.5 shadow-sm backdrop-blur-md transition hover:-translate-y-1 hover:shadow-md">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">Lớp đang hoạt động <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-700"><BookOpen className="h-4 w-4" /></span></div>
            <p className="tutor-stat-number text-3xl font-bold tracking-tight text-emerald-900">{classes.length}</p>
            <p className="mt-1 truncate text-xs text-slate-500">Lớp đang quản lý</p>
          </Link>
          <article className="tutor-metric-card flex flex-col justify-between rounded-3xl border border-orange-100 bg-gradient-to-br from-white/95 to-orange-50/65 p-3.5 shadow-sm backdrop-blur-md transition hover:-translate-y-1 hover:shadow-md">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">Buổi học hôm nay <span className="grid h-9 w-9 place-items-center rounded-full bg-orange-100 text-orange-700"><CalendarDays className="h-4 w-4" /></span></div>
            <p className="tutor-stat-number text-3xl font-bold tracking-tight text-sky-700">{todaysSessions.length}</p>
            <p className="mt-1 truncate text-xs text-slate-500">{todaysSessions[0] ? `${formatTime(todaysSessions[0].start_time)}${todaysSessions[0].end_time ? ` – ${formatTime(todaysSessions[0].end_time)}` : ''} · ${classesById.get(todaysSessions[0].class_id)?.name ?? ''}` : 'Không có lịch hôm nay'}</p>
          </article>
          <article className="tutor-metric-card flex flex-col justify-between rounded-3xl border border-amber-100 bg-gradient-to-br from-white/95 to-amber-50/70 p-3.5 shadow-sm backdrop-blur-md transition hover:-translate-y-1 hover:shadow-md">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">Bài nộp chờ chấm <span className="grid h-9 w-9 place-items-center rounded-full bg-amber-100 text-amber-700"><ClipboardCheck className="h-4 w-4" /></span></div>
            <p className="tutor-stat-number text-3xl font-bold tracking-tight text-orange-700">{pendingSubmissions.length}</p>
            <p className="mt-1 truncate text-xs text-slate-500">Bài tập đã nộp chưa chấm</p>
          </article>
          <article className="tutor-metric-card flex flex-col justify-between rounded-3xl border border-rose-100 bg-gradient-to-br from-white/95 to-rose-50/65 p-3.5 shadow-sm backdrop-blur-md transition hover:-translate-y-1 hover:shadow-md">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">Học phí chưa thu <span className="grid h-9 w-9 place-items-center rounded-full bg-rose-100 text-rose-700"><Coins className="h-4 w-4" /></span></div>
            <p className="tutor-stat-number text-3xl font-bold tracking-tight text-rose-700">{pendingTuitionCount}</p>
            <p className="mt-1 truncate text-xs text-slate-500">Khoản học phí đang chờ thu</p>
          </article>
        </section>

        <section className="grid items-stretch gap-4 lg:grid-cols-[1.2fr_.8fr]">
          <div className="space-y-3 rounded-3xl border border-white/70 bg-white/75 p-4 shadow-sm backdrop-blur-md sm:p-5">
            <div className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2.5"><span className="h-3 w-3 rounded-full bg-emerald-500 shadow-sm" /><div><h2 className="font-bold text-[#14532d]">Lịch dạy 7 ngày tới</h2><p className="mt-1 text-xs text-slate-500">Các buổi đã lên lịch trong tuần</p></div></div>
              <span className="hidden rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 sm:inline-flex">{upcomingSessions.length} buổi sắp diễn ra</span>
            </div>
            {upcomingSessions.length === 0 ? (
              <div className="flex min-h-36 flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white p-4 text-center">
                <span className="mb-2 grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Sprout className="h-5 w-5" /></span>
                <p className="text-sm text-slate-600">Chưa có buổi học trong 7 ngày tới.</p>
                <Link href="/gs/lop" className="mt-2 rounded-full border border-emerald-100 bg-white px-3 py-1 text-xs font-semibold text-emerald-800 shadow-sm hover:bg-emerald-50">Mở lớp để tạo lịch học <ArrowRight className="ml-1 inline h-3 w-3" /></Link>
              </div>
            ) : (
              <ul className="space-y-2">
                {upcomingSessions.slice(0, 3).map((session) => {
                  const classInfo = classesById.get(session.class_id)
                  const isToday = session.session_date === today
                  return <li key={session.id} className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/60 to-white p-2.5 transition hover:shadow-sm sm:p-3">
                    <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-100 text-emerald-900"><span className="text-[9px] font-semibold uppercase">{isToday ? 'Hôm nay' : formatSessionDate(session.session_date).split(' ')[0]}</span><span className="text-sm font-bold">{session.session_date.slice(8, 10)}</span></div>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{classInfo?.name ?? 'Lớp học'}</p><p className="mt-0.5 truncate text-xs text-slate-500">{isToday ? 'Hôm nay' : formatSessionDate(session.session_date)} · {formatTime(session.start_time)}{session.end_time ? ` – ${formatTime(session.end_time)}` : ''}</p><p className="mt-1 text-[11px] font-semibold text-emerald-700">{classInfo?.delivery_mode === 'online' ? 'Google Meet' : 'Tại nhà'}</p></div>
                    <Link href={`/gs/lop/${session.class_id}/buoi-hoc/${session.id}`} className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50">Mở lớp <ArrowRight className="ml-1 inline h-3 w-3" /></Link>
                  </li>
                })}
              </ul>
            )}
          </div>

          <div className="space-y-3 rounded-3xl border border-white/70 bg-white/75 p-4 shadow-sm backdrop-blur-md sm:p-5">
            <div className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2.5"><span className="h-3 w-3 rounded-full bg-amber-500 shadow-sm" /><div><h2 className="font-bold text-[#14532d]">Bài nộp chờ chấm</h2><p className="mt-1 text-xs text-slate-500">Bài tập mới nhất từ học sinh</p></div></div>
              {pendingSubmissions.length > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">{pendingSubmissions.length}</span>}
            </div>
            {pendingSubmissions.length === 0 ? (
              <div className="flex min-h-36 items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900"><CheckCircle2 className="h-5 w-5 shrink-0" /><p>Không có bài tập nào đang chờ chấm.</p></div>
            ) : (
              <div className="space-y-2">
                {pendingSubmissions.slice(0, 3).map((submission) => {
                  const classInfo = classesById.get(submission.class_id)
                  const session = sessions.find((item) => item.id === submission.lesson_id)
                  const studentName = studentNames.get(submission.student_id) ?? 'Học sinh'
                  return <div key={submission.id} className="rounded-2xl border border-amber-100 bg-gradient-to-r from-amber-50/50 to-white p-3">
                    <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-rose-100 text-xs font-bold uppercase text-rose-700">{studentName.slice(0, 1)}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{studentName}</p><p className="truncate text-xs text-slate-500">{classInfo?.name ?? 'Lớp học'} · {session?.title ?? 'Bài tập'}</p></div></div>
                    <div className="mt-2 flex items-center justify-between gap-2"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${submission.is_late ? 'bg-red-100 text-red-700' : 'bg-amber-50 text-amber-800'}`}>{submission.is_late ? 'Nộp muộn' : 'Chờ chấm'}</span><Link href={`/gs/lop/${submission.class_id}/buoi/${submission.lesson_id}`} className="text-xs font-bold text-emerald-800 hover:underline">Chấm bài ngay <ArrowRight className="ml-1 inline h-3 w-3" /></Link></div>
                  </div>
                })}
              </div>
            )}
          </div>
        </section>
        <section id="tasks" className="scroll-mt-6 rounded-3xl border border-white/70 bg-white/75 p-4 shadow-sm backdrop-blur-md sm:p-5">
          <div className="mb-3 flex items-center gap-2 border-b border-stone-100 pb-3"><Sprout className="h-5 w-5 text-emerald-700" /><div><h2 className="font-bold text-[#14532d]">Việc cần làm</h2><p className="text-xs text-slate-500">Checklist được lưu cho tài khoản của bạn</p></div></div>
          <form onSubmit={addTask} className="flex gap-2"><input value={newTaskTitle} onChange={(event) => setNewTaskTitle(event.target.value)} maxLength={160} placeholder="Thêm việc cần làm..." className="min-w-0 flex-1 rounded-xl border border-emerald-100 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-400" /><button disabled={savingTask || !newTaskTitle.trim()} className="rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Thêm</button></form>
          {taskError && <p role="alert" className="mt-2 text-xs text-rose-700">{taskError}</p>}
          <ul className="mt-3 space-y-2">{tasks.map((task) => <li key={task.id} className="flex items-center gap-3 rounded-xl border border-emerald-50 bg-white/80 px-3 py-2"><input type="checkbox" checked={task.is_done} onChange={() => void toggleTask(task)} aria-label={`Đánh dấu ${task.title}`} className="h-4 w-4 accent-emerald-700" /><span className={`min-w-0 flex-1 break-words text-sm ${task.is_done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{task.title}</span><button type="button" onClick={() => void removeTask(task)} className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50" aria-label={`Xóa ${task.title}`}>Xóa</button></li>)}</ul>
          {tasks.length === 0 && <p className="mt-3 text-sm text-slate-500">Chưa có việc nào. Thêm việc đầu tiên của bạn.</p>}
        </section>
      </div>
    </>
  )
}
