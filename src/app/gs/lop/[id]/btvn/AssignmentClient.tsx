'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, FileText } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface HomeworkSession {
  id: string
  title: string
  session_date: string
  homework_title: string | null
  homework_description: string | null
  homework_deadline: string | null
  submissionsCount: number
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

function HeaderBlossom() {
  return (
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
  )
}

export default function AssignmentClient({ classId }: { classId: string }) {
  const supabase = createClient()
  const [sessions, setSessions] = useState<HomeworkSession[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const fetchHomeworkSessions = useCallback(async () => {
    const { data, error } = await supabase
      .from('sessions')
      .select('id, title, session_date, homework_title, homework_description, homework_deadline')
      .eq('class_id', classId)
      .order('session_date', { ascending: false })

    if (error) throw error

    const homeworkSessions = await Promise.all(
      (data ?? []).map(async (session) => {
        const { count, error: countError } = await supabase
          .from('student_submissions')
          .select('id', { count: 'exact', head: true })
          .eq('class_id', classId)
          .eq('lesson_id', session.id)

        if (countError) throw countError

        return { ...session, submissionsCount: count ?? 0 }
      })
    )

    return homeworkSessions as HomeworkSession[]
  }, [classId, supabase])

  useEffect(() => {
    let cancelled = false

    const loadSessions = async () => {
      try {
        const result = await fetchHomeworkSessions()
        if (!cancelled) {
          setSessions(result)
          setErrorMessage(null)
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(`Không thể tải danh sách bài tập: ${getErrorMessage(error)}`)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadSessions()
    return () => {
      cancelled = true
    }
  }, [fetchHomeworkSessions])

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-2 pb-14 pt-2 sm:px-4">
      {/* Header Card */}
      <header className="relative overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/75 via-white/95 to-teal-50/70 p-5 shadow-sm backdrop-blur-md">
        <HeaderBlossom />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-emerald-200/80 bg-emerald-100/80 text-emerald-700">
              <FileText className="h-5 w-5" />
            </span>
            <h1 className="text-xl font-extrabold tracking-tight text-emerald-950 sm:text-2xl">
              Quản lý bài tập về nhà
            </h1>
          </div>

          <Link
            href={`/gs/lop/${classId}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Quay lại lớp học
          </Link>
        </div>
      </header>

      {errorMessage && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <p className="px-2 text-sm text-emerald-800/70">Đang tải danh sách buổi học...</p>
      ) : sessions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-emerald-200 bg-white/80 p-8 text-center backdrop-blur-md">
          <p className="text-sm font-semibold text-slate-700">Lớp chưa có buổi học nào để giao bài.</p>
          <p className="mt-1 text-xs text-slate-500">
            Tạo buổi học trước, sau đó mở buổi học để đặt yêu cầu và deadline.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sessions.map((session, index) => {
            const hasHomework = Boolean(
              session.homework_title || session.homework_description || session.homework_deadline
            )
            const isViolet = index % 2 === 1
            const numberLabel = String(index + 1).padStart(2, '0')

            return (
              <article
                key={session.id}
                style={{
                  backgroundImage:
                    'radial-gradient(rgb(148 163 184 / 0.16) 1px, transparent 1px)',
                  backgroundSize: '14px 14px',
                }}
                className={`rounded-3xl border p-5 shadow-sm backdrop-blur-md transition ${
                  isViolet
                    ? 'border-violet-200/85 bg-gradient-to-r from-violet-50/85 via-white/95 to-purple-50/75'
                    : 'border-sky-200/85 bg-gradient-to-r from-sky-50/85 via-white/95 to-blue-50/75'
                }`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  {/* Left Info */}
                  <div className="flex min-w-0 items-start gap-4">
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-sm font-extrabold shadow-xs ${
                        isViolet
                          ? 'bg-violet-600 text-white'
                          : 'border border-sky-200/80 bg-sky-100/90 text-sky-700'
                      }`}
                    >
                      {numberLabel}
                    </span>

                    <div className="min-w-0 space-y-2">
                      <h2
                        className={`truncate text-base font-extrabold ${
                          isViolet ? 'text-violet-950' : 'text-slate-800'
                        }`}
                      >
                        {session.homework_title || session.title}
                      </h2>

                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                        <span>{session.session_date}</span>
                        {session.homework_deadline && (
                          <span className="text-slate-400">
                            · Hạn nộp: {new Date(session.homework_deadline).toLocaleString('vi-VN')}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                            hasHomework
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              hasHomework ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          {hasHomework ? 'Đã giao bài tập' : 'Chưa giao bài tập'}
                        </span>

                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${
                            isViolet
                              ? 'border-violet-200/80 bg-violet-100/80 text-violet-700'
                              : 'border-sky-200/80 bg-sky-100/80 text-sky-700'
                          }`}
                        >
                          {session.submissionsCount} bài đã nộp
                        </span>
                      </div>

                      {session.homework_description && (
                        <p className="line-clamp-2 whitespace-pre-wrap text-xs text-slate-600">
                          {session.homework_description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2.5 lg:pl-4">
                    <Link
                      href={`/gs/lop/${classId}/buoi-hoc/${session.id}`}
                      className={`rounded-full border bg-white px-4 py-2 text-xs font-bold shadow-xs transition ${
                        isViolet
                          ? 'border-violet-200 text-violet-700 hover:bg-violet-50'
                          : 'border-sky-200 text-sky-700 hover:bg-sky-50'
                      }`}
                    >
                      {hasHomework ? 'Sửa bài tập / deadline' : 'Giao bài tập & đặt deadline'}
                    </Link>

                    <Link
                      href={`/gs/lop/${classId}/buoi/${session.id}`}
                      className="rounded-full border border-emerald-200 bg-emerald-50/90 px-4 py-2 text-xs font-bold text-emerald-700 shadow-xs transition hover:bg-emerald-100"
                    >
                      Xem bài nộp &amp; chấm điểm →
                    </Link>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
