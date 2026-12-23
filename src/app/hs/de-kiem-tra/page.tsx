'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, CheckCircle2, ClipboardList, Clock3, Play, Sparkles } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface PublishedExam {
  id: string
  title: string
  class_id: string
  duration_minutes: number
  opens_at: string | null
  deadline_at: string | null
  classes?: { name: string | null } | { name: string | null }[] | null
}

interface SubmissionSummary {
  exam_id: string
  status: string
  score: number | null
  ends_at: string
}

function formatDate(value: string | null) {
  if (!value) return 'Chưa đặt'
  return new Date(value).toLocaleString('vi-VN')
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

export default function StudentExamsPage() {
  const supabase = createClient()
  const [exams, setExams] = useState<PublishedExam[]>([])
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [now, setNow] = useState<number | null>(null)

  const loadExams = useCallback(async () => {
    const [
      { data: examData, error: examError },
      { data: submissionData, error: submissionError },
    ] = await Promise.all([
      supabase
        .from('exams')
        .select('id, title, class_id, duration_minutes, opens_at, deadline_at, classes(name)')
        .eq('status', 'published')
        .order('opens_at', { ascending: false }),
      supabase
        .from('exam_submissions')
        .select('exam_id, status, score, ends_at'),
    ])
    if (examError) throw examError
    if (submissionError) throw submissionError
    setExams((examData ?? []) as PublishedExam[])
    setSubmissions((submissionData ?? []) as SubmissionSummary[])
  }, [supabase])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setNow(Date.now()), 0)
    const intervalId = window.setInterval(() => setNow(Date.now()), 60000)
    return () => {
      window.clearTimeout(timeoutId)
      window.clearInterval(intervalId)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        await loadExams()
        if (!cancelled) setErrorMessage(null)
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải đề kiểm tra: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [loadExams])

  const submissionByExam = new Map(submissions.map((submission) => [submission.exam_id, submission]))

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-2 pb-12 pt-2 sm:px-4">
      <header className="relative overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/85 via-white/95 to-teal-50/75 p-5 shadow-sm backdrop-blur-md">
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
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-white/90 px-3 py-0.5 text-[11px] font-extrabold tracking-wide text-emerald-700 shadow-xs">
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              ĐỀ KIỂM TRA · HỌC SINH
            </span>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Đề kiểm tra online
            </h1>
            <p className="mt-1 text-sm text-slate-500">Các đề đã được gia sư phát hành cho lớp của bạn.</p>
          </div>
          {!loading && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-white/90 px-4 py-2 text-xs font-extrabold text-emerald-800 shadow-xs">
              <ClipboardList className="h-4 w-4 text-emerald-600" />
              {exams.length} đề đã phát hành
            </span>
          )}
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

      {loading ? (
        <div className="rounded-3xl border border-emerald-200/80 bg-white/85 p-8 text-center text-sm font-medium text-slate-500 shadow-sm backdrop-blur-md">
          Đang tải đề kiểm tra...
        </div>
      ) : exams.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-emerald-200 bg-white/80 p-10 text-center text-sm font-medium text-slate-500 backdrop-blur-md">
          Hiện chưa có đề kiểm tra được mở cho các lớp của bạn.
        </div>
      ) : (
        <ul className="space-y-4">
          {exams.map((exam) => {
            const submission = submissionByExam.get(exam.id)
            const opensAt = exam.opens_at ? new Date(exam.opens_at).getTime() : 0
            const deadlineAt = exam.deadline_at ? new Date(exam.deadline_at).getTime() : 0
            const isOpen = now !== null && now >= opensAt && now <= deadlineAt
            const hasAttempt = Boolean(submission)
            const isGraded = submission?.status === 'graded'
            const cardClass = isGraded
              ? 'rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/65 via-white/95 to-teal-50/55 p-5 shadow-sm backdrop-blur-md transition hover:shadow-md'
              : hasAttempt || isOpen
                ? 'rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/65 via-white/95 to-sky-50/55 p-5 shadow-sm backdrop-blur-md transition hover:shadow-md'
                : 'rounded-3xl border border-slate-200/80 bg-white/85 p-5 shadow-sm backdrop-blur-md'
            const iconBoxClass = isGraded
              ? 'bg-emerald-100 text-emerald-700'
              : hasAttempt || isOpen
                ? 'bg-teal-100 text-teal-700'
                : 'bg-slate-100 text-slate-500'
            return (
              <li key={exam.id} className={`space-y-4 ${cardClass}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${iconBoxClass}`}>
                      {isGraded ? <CheckCircle2 className="h-5 w-5" /> : <ClipboardList className="h-5 w-5" />}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-lg font-extrabold text-slate-900">{exam.title}</h2>
                      <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Clock3 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>
                          {(() => {
                            const cls = Array.isArray(exam.classes) ? exam.classes[0] : exam.classes
                            return cls?.name ? `Lớp: ${cls.name}` : `Mã lớp: ${exam.class_id.slice(0, 8)}`
                          })()} · {exam.duration_minutes} phút
                        </span>
                      </p>
                      <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
                        <CalendarDays className="h-3.5 w-3.5 text-teal-600" />
                        <span>Mở: {formatDate(exam.opens_at)} · Hạn nộp: {formatDate(exam.deadline_at)}</span>
                      </p>
                    </div>
                  </div>
                  {isGraded ? (
                    <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-100 px-3.5 py-1 text-xs font-extrabold text-emerald-800">
                      Điểm: {Number(submission.score ?? 0).toFixed(2)}/10
                    </span>
                  ) : hasAttempt ? (
                    <span className="shrink-0 rounded-full border border-amber-200 bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      Đang làm dở
                    </span>
                  ) : isOpen ? (
                    <span className="shrink-0 rounded-full border border-teal-200 bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                      Đang mở
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                      {now === null || now < opensAt ? 'Chưa mở' : 'Hết hạn'}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/60 pt-3.5">
                  {isGraded ? (
                    <Link
                      href={`/hs/lop/${exam.class_id}/kiem-tra/${exam.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Xem kết quả
                    </Link>
                  ) : hasAttempt ? (
                    <Link
                      href={`/hs/lop/${exam.class_id}/kiem-tra/${exam.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {isOpen ? 'Tiếp tục làm bài' : 'Hoàn tất bài đang làm'}
                    </Link>
                  ) : isOpen ? (
                    <Link
                      href={`/hs/lop/${exam.class_id}/kiem-tra/${exam.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Bắt đầu làm bài
                    </Link>
                  ) : (
                    <span className="rounded-full bg-slate-100/90 px-3.5 py-1.5 text-xs font-semibold text-slate-500">
                      {now === null || now < opensAt ? 'Đề chưa mở.' : 'Đã hết hạn làm bài.'}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
