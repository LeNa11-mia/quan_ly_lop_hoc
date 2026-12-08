'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookOpen, CalendarDays, ExternalLink, LockKeyhole, UnlockKeyhole } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { TutorClassBackLink, TutorClassNavigation } from '@/components/TutorClassNavigation'

interface Session {
  id: string
  title: string
  session_date: string
  start_time: string | null
  end_time: string | null
  homework_deadline: string | null
  homework_title: string | null
  is_unlocked: boolean
  session_status: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
}

interface ClassInfo {
  name: string
  grade: string
}

interface AppliedCurriculum {
  curriculum_id: string
}

interface Curriculum {
  id: string
  title: string
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) return String(error.message)
  return String(error)
}

function formatDate(value: string | null) {
  if (!value) return '—'
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(new Date(year, month - 1, day))
}

function formatStatus(status: Session['session_status']) {
  if (status === 'completed') return 'Đã diễn ra'
  if (status === 'cancelled') return 'Đã hủy'
  if (status === 'rescheduled') return 'Đã dời'
  return 'Dự kiến'
}

export default function CurriculumClient({ classId }: { classId: string }) {
  const supabase = useMemo(() => createClient(), [])
  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [curriculumTitles, setCurriculumTitles] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const [{ data: classRow, error: classError }, { data: sessionRows, error: sessionsError }, { data: applicationRows, error: applicationsError }] = await Promise.all([
      supabase.from('classes').select('name, grade').eq('id', classId).maybeSingle(),
      supabase.from('sessions').select('id, title, session_date, start_time, end_time, homework_deadline, homework_title, is_unlocked, session_status').eq('class_id', classId).order('session_date', { ascending: true }),
      supabase.from('class_curriculum_applications').select('curriculum_id').eq('class_id', classId),
    ])
    if (classError) throw classError
    if (sessionsError) throw sessionsError
    if (applicationsError) throw applicationsError
    if (!classRow) throw new Error('Không tìm thấy lớp học.')

    const curriculumIds = ((applicationRows ?? []) as AppliedCurriculum[]).map((application) => application.curriculum_id)
    if (curriculumIds.length) {
      const { data: curricula, error: curriculaError } = await supabase
        .from('curricula')
        .select('id, title')
        .in('id', curriculumIds)
      if (curriculaError) throw curriculaError
      setCurriculumTitles(((curricula ?? []) as Curriculum[]).map((curriculum) => curriculum.title))
    } else {
      setCurriculumTitles([])
    }

    setClassInfo(classRow as ClassInfo)
    setSessions((sessionRows ?? []) as Session[])
  }, [classId, supabase])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        await loadData()
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải chương trình: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [loadData])

  const handleToggleUnlock = async (session: Session) => {
    setSavingId(session.id)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error } = await supabase.rpc('update_class_session', {
        p_session_id: session.id,
        p_title: session.title,
        p_session_date: session.session_date,
        p_start_time: session.start_time,
        p_end_time: session.end_time,
        p_session_status: session.session_status,
        p_is_unlocked: !session.is_unlocked,
      })
      if (error) throw error
      setSessions((current) => current.map((item) => item.id === session.id ? { ...item, is_unlocked: !session.is_unlocked } : item))
      setSuccessMessage(session.is_unlocked ? 'Đã khóa buổi học.' : 'Đã mở khóa buổi học cho học sinh.')
    } catch (error) {
      setErrorMessage(`Không thể thay đổi quyền truy cập buổi học: ${getErrorMessage(error)}`)
    } finally {
      setSavingId(null)
    }
  }

  const unlockedCount = useMemo(() => sessions.filter((session) => session.is_unlocked).length, [sessions])

  if (loading) return <div className="p-6 text-slate-500">Đang tải chương trình...</div>
  if (!classInfo) return <div role="alert" className="p-6 text-red-700">{errorMessage ?? 'Không tìm thấy lớp học.'}</div>

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-6">
      <header className="flex items-center gap-3">
        <TutorClassBackLink classId={classId} />
        <div>
          <p className="text-sm text-slate-500">{classInfo.name} · Khối {classInfo.grade}</p>
          <h1 className="text-2xl font-bold text-slate-900">Chương trình</h1>
          <p className="text-sm text-slate-500">{curriculumTitles.length ? `${curriculumTitles.join(', ')} · ` : ''}{unlockedCount} / {sessions.length} buổi đã mở khóa</p>
        </div>
      </header>

      <TutorClassNavigation classId={classId} active="curriculum" />

      {errorMessage && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorMessage}</div>}
      {successMessage && <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{successMessage}</div>}

      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b p-4 sm:p-5">
          <div className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-blue-600" /><div><h2 className="font-bold text-slate-900">Các buổi học</h2><p className="text-xs text-slate-500">Mở từng buổi để học sinh truy cập tài liệu và bài tập.</p></div></div>
          <Link href={`/gs/lop/${classId}#curriculum`} className="hidden text-sm font-semibold text-blue-700 hover:underline sm:inline-flex">Áp dụng giáo trình</Link>
        </div>
        {sessions.length === 0 ? (
          <div className="space-y-3 p-8 text-center">
            <CalendarDays className="mx-auto h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-600">Lớp chưa có buổi học trong chương trình.</p>
            <Link href={`/gs/lop/${classId}#session-management`} className="inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Tạo buổi học</Link>
          </div>
        ) : (
          <div>
            <div className="hidden grid-cols-[52px_minmax(0,1fr)_112px_130px_112px] items-center gap-3 bg-slate-50 px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 md:grid">
              <span>Buổi</span><span>Tên bài</span><span>Trạng thái</span><span>Hạn nộp</span><span className="text-right">Thao tác</span>
            </div>
            {sessions.map((session, index) => (
              <article key={session.id} className="grid gap-3 border-t px-4 py-4 first:border-t-0 sm:px-5 md:grid-cols-[52px_minmax(0,1fr)_112px_130px_112px] md:items-center md:gap-3">
                <span className="text-sm font-bold text-slate-800">{index + 1}</span>
                <div className="min-w-0">
                  <Link href={`/gs/lop/${classId}/buoi-hoc/${session.id}`} className="block truncate text-sm font-semibold text-slate-800 hover:text-blue-700">{session.title}</Link>
                  <p className="mt-1 text-xs text-slate-500">{formatDate(session.session_date)}{session.start_time ? ` · ${session.start_time.slice(0, 5)}` : ''} · {formatStatus(session.session_status)}</p>
                </div>
                <span className={`w-fit rounded-full px-2.5 py-1 text-[11px] font-semibold ${session.is_unlocked ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{session.is_unlocked ? 'Đã mở' : 'Chưa mở'}</span>
                <span className="text-xs text-slate-600"><span className="mr-1 md:hidden">Hạn nộp:</span>{session.homework_title ? formatDate(session.homework_deadline) : '—'}</span>
                <div className="flex items-center gap-2 md:justify-end">
                  <button type="button" onClick={() => void handleToggleUnlock(session)} disabled={savingId === session.id} className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold md:flex-none ${session.is_unlocked ? 'border-slate-200 text-slate-700 hover:bg-slate-50' : 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'} disabled:opacity-50`}>
                    {session.is_unlocked ? <LockKeyhole className="h-3.5 w-3.5" /> : <UnlockKeyhole className="h-3.5 w-3.5" />}
                    {savingId === session.id ? 'Đang lưu...' : session.is_unlocked ? 'Khóa lại' : 'Mở khóa'}
                  </button>
                  <Link href={`/gs/lop/${classId}/buoi-hoc/${session.id}`} aria-label="Mở chi tiết buổi học" className="rounded-lg border p-2 text-slate-500 hover:bg-slate-50"><ExternalLink className="h-4 w-4" /></Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
