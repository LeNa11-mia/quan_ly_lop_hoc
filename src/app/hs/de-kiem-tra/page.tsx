'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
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
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <header className="border-b pb-4">
        <h1 className="text-2xl font-bold text-slate-800">Đề kiểm tra online</h1>
        <p className="mt-1 text-sm text-slate-500">Các đề đã được gia sư phát hành cho lớp của bạn.</p>
      </header>

      {errorMessage && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorMessage}</div>}
      {loading ? (
        <p className="text-sm text-slate-500">Đang tải đề kiểm tra...</p>
      ) : exams.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-slate-50 p-8 text-center text-sm text-slate-500">Hiện chưa có đề kiểm tra được mở cho các lớp của bạn.</p>
      ) : (
        <ul className="space-y-4">
          {exams.map((exam) => {
            const submission = submissionByExam.get(exam.id)
            const opensAt = exam.opens_at ? new Date(exam.opens_at).getTime() : 0
            const deadlineAt = exam.deadline_at ? new Date(exam.deadline_at).getTime() : 0
            const isOpen = now !== null && now >= opensAt && now <= deadlineAt
            const hasAttempt = Boolean(submission)
            return (
              <li key={exam.id} className="space-y-3 rounded-xl border bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">{exam.title}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {(() => {
                        const cls = Array.isArray(exam.classes) ? exam.classes[0] : exam.classes
                        return cls?.name ? `Lớp: ${cls.name}` : `Mã lớp: ${exam.class_id.slice(0, 8)}`
                      })()} · {exam.duration_minutes} phút
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Mở: {formatDate(exam.opens_at)} · Hạn nộp: {formatDate(exam.deadline_at)}</p>
                  </div>
                  {submission?.status === 'graded' && (
                    <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800">
                      Điểm: {Number(submission.score ?? 0).toFixed(2)}/10
                    </span>
                  )}
                </div>
                {submission?.status === 'graded' ? (
                  <Link href={`/hs/lop/${exam.class_id}/kiem-tra/${exam.id}`} className="inline-block text-sm font-semibold text-blue-700 underline">
                    Xem kết quả
                  </Link>
                ) : hasAttempt ? (
                  <Link href={`/hs/lop/${exam.class_id}/kiem-tra/${exam.id}`} className="inline-block rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
                    {isOpen ? 'Tiếp tục làm bài' : 'Hoàn tất bài đang làm'}
                  </Link>
                ) : isOpen ? (
                  <Link href={`/hs/lop/${exam.class_id}/kiem-tra/${exam.id}`} className="inline-block rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
                    Bắt đầu làm bài
                  </Link>
                ) : (
                  <p className="text-sm font-medium text-slate-500">
                    {now === null || now < opensAt ? 'Đề chưa mở.' : 'Đã hết hạn làm bài.'}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
