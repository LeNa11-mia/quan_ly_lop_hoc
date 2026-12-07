'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getHomeworkStoragePath } from '@/lib/homework-storage'

interface HomeworkGrade {
  score: number
  feedback: string | null
}

interface SubmissionItem {
  id: string
  student_id: string
  image_urls: string[]
  submitted_at: string
  is_late: boolean
  status: string
  profiles?: { full_name: string | null; email: string | null } | null
  homework_grades?: HomeworkGrade[] | null
}

interface SubmissionRow {
  id: string
  student_id: string
  image_urls: string[] | null
  submitted_at: string
  is_late: boolean
  status: string
}

interface StudentProfile {
  id: string
  full_name: string | null
  email: string | null
}

interface GradeRow extends HomeworkGrade {
  submission_id: string
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

export default function GradeHomeworkClient({
  classId,
  lessonId,
}: {
  classId: string
  lessonId: string
}) {
  const supabase = createClient()
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedSub, setSelectedSub] = useState<SubmissionItem | null>(null)
  const [scoreInput, setScoreInput] = useState('')
  const [feedbackInput, setFeedbackInput] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const fetchSubmissions = useCallback(async (): Promise<SubmissionItem[]> => {
    const { data, error } = await supabase
      .from('student_submissions')
      .select(`
        id,
        student_id,
        image_urls,
        submitted_at,
        is_late,
          status
      `)
      .eq('class_id', classId)
      .eq('lesson_id', lessonId)
      .order('submitted_at', { ascending: false })

    if (error) throw error
      const submissionRows = (data ?? []) as SubmissionRow[]
      if (submissionRows.length === 0) return []

      const submissionIds = submissionRows.map((submission) => submission.id)
      const [
        { data: students, error: studentsError },
        { data: grades, error: gradesError },
        { data: session, error: sessionError },
      ] = await Promise.all([
        supabase.rpc('get_tutor_class_students', { p_class_id: classId }),
        supabase
          .from('homework_grades')
          .select('submission_id, score, feedback')
          .in('submission_id', submissionIds),
        supabase
          .from('sessions')
          .select('homework_deadline')
          .eq('id', lessonId)
          .eq('class_id', classId)
          .maybeSingle(),
      ])

      if (studentsError) throw studentsError
      if (gradesError) throw gradesError
      if (sessionError) throw sessionError

      const studentsById = new Map(
        ((students ?? []) as StudentProfile[]).map((student) => [student.id, student])
      )
      const gradesBySubmissionId = new Map<string, HomeworkGrade[]>()
      ;((grades ?? []) as GradeRow[]).forEach((grade) => {
        const submissionGrades = gradesBySubmissionId.get(grade.submission_id) ?? []
        submissionGrades.push({ score: grade.score, feedback: grade.feedback })
        gradesBySubmissionId.set(grade.submission_id, submissionGrades)
      })

      return Promise.all(submissionRows.map(async (submission) => ({
        ...submission,
        is_late: Boolean(submission.is_late) || Boolean(
          session?.homework_deadline &&
          new Date(submission.submitted_at) > new Date(session.homework_deadline)
        ),
        image_urls: await Promise.all((submission.image_urls ?? []).map(async (storedPath) => {
          const { data: signedFile, error: signedUrlError } = await supabase.storage
            .from('homework_submissions')
            .createSignedUrl(getHomeworkStoragePath(storedPath), 3600)
          if (signedUrlError) throw signedUrlError
          return signedFile.signedUrl
        })),
        profiles: studentsById.get(submission.student_id) ?? null,
        homework_grades: gradesBySubmissionId.get(submission.id) ?? [],
      })))
  }, [classId, lessonId, supabase])

  useEffect(() => {
    let cancelled = false
    const loadSubmissions = async () => {
      try {
        const data = await fetchSubmissions()
        if (cancelled) return
        setSubmissions(data)
        setErrorMessage(null)
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải bài nộp: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadSubmissions()
    return () => {
      cancelled = true
    }
  }, [fetchSubmissions])

  const handleSelectSubmission = (submission: SubmissionItem) => {
    setSelectedSub(submission)
    const grade = submission.homework_grades?.[0]
    setScoreInput(grade ? String(grade.score) : '')
    setFeedbackInput(grade?.feedback || '')
    setSuccessMessage(null)
  }

  const handleSaveGrade = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedSub) return

    const score = Number(scoreInput)
    if (!Number.isFinite(score) || score < 0 || score > 10) {
      setErrorMessage('Vui lòng nhập điểm hợp lệ từ 0 đến 10.')
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const { error } = await supabase.rpc('grade_student_submission', {
        p_submission_id: selectedSub.id,
        p_score: score,
        p_feedback: feedbackInput.trim(),
      })
      if (error) throw error

      setSuccessMessage('Đã lưu điểm và nhận xét thành công.')
      const refreshedSubmissions = await fetchSubmissions()
      setSubmissions(refreshedSubmissions)
      setSelectedSub((current) => current
        ? refreshedSubmissions.find((submission) => submission.id === current.id) ?? current
        : null
      )
    } catch (error) {
      setErrorMessage(`Lỗi chấm điểm: ${getErrorMessage(error)}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-2 pb-12 pt-2 sm:px-4">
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
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              Chấm bài tập về nhà
            </h1>
          </div>
          <Link
            href={`/gs/lop/${classId}/buoi-hoc/${lessonId}`}
            className="rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50"
          >
            Quay lại buổi học
          </Link>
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

      {loading ? (
        <p className="px-2 text-sm text-emerald-800/70">Đang tải danh sách bài nộp...</p>
      ) : errorMessage ? null : submissions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-emerald-200 bg-white/80 p-8 text-center backdrop-blur-md">
          <p className="text-sm text-slate-500">Chưa có học sinh nào nộp bài tập cho buổi này.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <section className="space-y-3 rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/70 via-white/95 to-blue-50/60 p-4 shadow-sm backdrop-blur-md md:col-span-1">
            <h2 className="text-base font-extrabold text-slate-800">
              Danh sách học sinh ({submissions.length})
            </h2>
            <div className="space-y-2.5">
              {submissions.map((submission) => {
                const grade = submission.homework_grades?.[0]
                const isSelected = selectedSub?.id === submission.id

                return (
                  <button
                    key={submission.id}
                    type="button"
                    onClick={() => handleSelectSubmission(submission)}
                    aria-pressed={isSelected}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-sky-400 bg-sky-50/90 shadow-xs'
                        : 'border-emerald-100 bg-white/90 hover:border-sky-200 hover:bg-white'
                    }`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {submission.profiles?.full_name || submission.profiles?.email || 'Học sinh'}
                      </span>
                      {submission.is_late && (
                        <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                          Nộp muộn
                        </span>
                      )}
                    </span>
                    <span className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>{new Date(submission.submitted_at).toLocaleTimeString('vi-VN')}</span>
                      {grade ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700">
                          Đã chấm: {grade.score}/10
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-700">
                          Chưa chấm
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="space-y-4 md:col-span-2">
            {selectedSub ? (
              <div className="space-y-5 rounded-3xl border border-emerald-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3.5">
                  <h2 className="text-lg font-extrabold text-slate-800">
                    Bài làm của: {selectedSub.profiles?.full_name || 'Học sinh'}
                  </h2>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                    Nộp lúc: {new Date(selectedSub.submitted_at).toLocaleString('vi-VN')}
                  </span>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-slate-700">Ảnh bài làm</h3>
                  {selectedSub.image_urls.length === 0 ? (
                    <p className="text-sm text-slate-500">Bài nộp không có ảnh đính kèm.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {selectedSub.image_urls.map((url, index) => (
                        <a
                          key={`${selectedSub.id}-${index}`}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="relative block aspect-[4/3] overflow-hidden rounded-2xl border border-emerald-100 bg-white hover:opacity-90"
                        >
                          <Image
                            src={url}
                            alt={`Ảnh bài làm ${index + 1}`}
                            fill
                            unoptimized
                            sizes="(max-width: 640px) 100vw, 50vw"
                            className="object-contain"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <form onSubmit={handleSaveGrade} className="space-y-4 border-t border-emerald-100 pt-4">
                  <div>
                    <label htmlFor="homework-score" className="mb-1.5 block text-sm font-bold text-slate-700">
                      Điểm số (0-10)
                    </label>
                    <input
                      id="homework-score"
                      type="number"
                      min="0"
                      max="10"
                      step="0.5"
                      required
                      value={scoreInput}
                      onChange={(event) => setScoreInput(event.target.value)}
                      placeholder="Ví dụ: 8.5"
                      className="w-full rounded-full border border-emerald-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="homework-feedback" className="mb-1.5 block text-sm font-bold text-slate-700">
                      Nhận xét của gia sư
                    </label>
                    <textarea
                      id="homework-feedback"
                      rows={3}
                      value={feedbackInput}
                      onChange={(event) => setFeedbackInput(event.target.value)}
                      placeholder="Nhập nhận xét chi tiết bài làm..."
                      className="w-full rounded-2xl border border-emerald-200 bg-white p-3.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-full bg-emerald-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isSubmitting ? 'Đang lưu điểm...' : 'Lưu điểm & Nhận xét'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-emerald-200 bg-white/80 p-12 text-center backdrop-blur-md">
                <p className="text-sm text-slate-500">
                  Vui lòng chọn một bài nộp ở danh sách bên trái để xem và chấm điểm.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}