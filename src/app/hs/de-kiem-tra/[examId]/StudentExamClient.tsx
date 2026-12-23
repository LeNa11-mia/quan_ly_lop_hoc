'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  Send,
  XCircle,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface ExamQuestion {
  id: string
  question_no: number
  section: 'I' | 'II' | 'III'
  question_type: 'multiple_choice' | 'true_false' | 'short_answer'
  content: string
  options: string[] | null
}

interface ExamStart {
  exam: {
    id: string
    title: string
    duration_minutes: number
    deadline_at: string
  }
  submission: {
    answers: Record<string, string>
    ends_at: string
    status: 'in_progress' | 'graded'
  }
  questions: ExamQuestion[]
}

interface ResultQuestion extends ExamQuestion {
  correct_answer: string
  student_answer: string | null
  is_correct: boolean
  explanation: string | null
}

interface ExamResult {
  score: number
  submitted_at: string
  questions: ResultQuestion[]
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
}

export default function StudentExamPage({ examId, classId }: { examId: string; classId?: string }) {
  const supabase = createClient()
  const [examData, setExamData] = useState<ExamStart | null>(null)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<ExamResult | null>(null)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState('')
  const latestAnswers = useRef<Record<string, string>>({})
  const autosaveQueue = useRef<Promise<void>>(Promise.resolve())
  const submissionStarted = useRef(false)

  const loadResult = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_student_exam_result', { p_exam_id: examId })
    if (error) throw error
    setResult(data as ExamResult)
  }, [examId, supabase])

  const submitExam = useCallback(async (answersToSubmit: Record<string, string>) => {
    if (submissionStarted.current) return
    submissionStarted.current = true
    setSubmitting(true)
    setErrorMessage(null)
    try {
      const { error } = await supabase.rpc('submit_student_exam', {
        p_exam_id: examId,
        p_answers: answersToSubmit,
      })
      if (error) throw error
      await loadResult()
      setStatusMessage('Bài làm đã được nộp và chấm tự động.')
    } catch (error) {
      submissionStarted.current = false
      setErrorMessage(`Không thể nộp bài: ${getErrorMessage(error)}`)
    } finally {
      setSubmitting(false)
    }
  }, [examId, loadResult, supabase])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const { data: examFile, error: examFileError } = await supabase
          .from('exams')
          .select('class_id, pdf_path')
          .eq('id', examId)
          .maybeSingle()
        if (examFileError) throw examFileError
        if (!examFile) throw new Error('Không tìm thấy đề hoặc đề chưa được mở cho lớp của bạn.')
        if (classId && examFile.class_id !== classId) {
          throw new Error('Đề kiểm tra này không thuộc lớp đang chọn.')
        }

        const { data, error } = await supabase.rpc('start_student_exam', { p_exam_id: examId })
        if (error) throw error
        const startData = data as ExamStart
        if (examFile?.pdf_path) {
          const { data: signedFile, error: signedFileError } = await supabase.storage
            .from('exam-pdfs')
            .createSignedUrl(examFile.pdf_path, 21600)
          if (signedFileError) throw signedFileError
          if (!cancelled) setPdfUrl(signedFile.signedUrl)
        }
        if (cancelled) return
        setExamData(startData)
        const savedAnswers = startData.submission.answers ?? {}
        setAnswers(savedAnswers)
        latestAnswers.current = savedAnswers
        if (startData.submission.status === 'graded') {
          await loadResult()
        }
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể mở đề: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [classId, examId, loadResult, supabase])

  useEffect(() => {
    if (!examData || result || examData.submission.status !== 'in_progress') return
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((new Date(examData.submission.ends_at).getTime() - Date.now()) / 1000))
      setRemainingSeconds(remaining)
      if (remaining === 0) {
        setStatusMessage('Hết giờ. Đang tự động nộp các câu trả lời đã lưu.')
        void submitExam(latestAnswers.current)
      }
    }
    updateRemaining()
    const intervalId = window.setInterval(updateRemaining, 1000)
    return () => window.clearInterval(intervalId)
  }, [examData, result, submitExam])

  useEffect(() => {
    if (!examData || result || examData.submission.status !== 'in_progress' || submitting) return
    const timeoutId = window.setTimeout(async () => {
      const answersSnapshot = { ...latestAnswers.current }
      const save = async () => {
        const { error } = await supabase.rpc('save_student_exam_answers', {
          p_exam_id: examId,
          p_answers: answersSnapshot,
        })
        if (error) throw error
      }
      const queuedSave = autosaveQueue.current.catch(() => undefined).then(save)
      autosaveQueue.current = queuedSave
      try {
        await queuedSave
        setStatusMessage('Đã tự lưu bài làm.')
      } catch (error) {
        setErrorMessage(`Không thể tự lưu bài làm: ${getErrorMessage(error)}`)
      }
    }, 700)
    return () => window.clearTimeout(timeoutId)
  }, [answers, examData, examId, result, submitting, supabase])

  const updateAnswer = (questionId: string, value: string) => {
    const next = { ...latestAnswers.current, [questionId]: value }
    latestAnswers.current = next
    setAnswers(next)
    setErrorMessage(null)
  }

  const handleSubmit = () => {
    if (!window.confirm('Bạn có chắc chắn muốn nộp bài? Sau khi nộp sẽ không thể chỉnh sửa.')) return
    void submitExam(latestAnswers.current)
  }

  const questionLabel = (question: ExamQuestion) => {
    if (examData?.questions.length !== 34) return `Câu ${question.question_no}`
    if (question.question_no <= 12) return `Câu ${question.question_no}`
    if (question.question_no <= 28) {
      const questionNumber = 13 + Math.floor((question.question_no - 13) / 4)
      const subItem = String.fromCharCode(97 + ((question.question_no - 13) % 4))
      return `Câu ${questionNumber} · ý ${subItem}`
    }
    return `Câu ${question.question_no - 12}`
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-2 py-6 sm:px-4">
        <div className="rounded-3xl border border-emerald-200/80 bg-white/85 p-8 text-center text-sm font-medium text-slate-500 shadow-sm backdrop-blur-md">
          Đang mở đề kiểm tra...
        </div>
      </div>
    )
  }

  if (!examData) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-2 py-6 sm:px-4">
        <p role="alert" className="rounded-3xl border border-rose-200 bg-rose-50/90 p-5 text-sm font-medium text-rose-700 shadow-sm backdrop-blur-sm">
          {errorMessage ?? 'Không thể tải đề kiểm tra.'}
        </p>
        <Link
          href={classId ? `/hs/lop/${classId}` : '/hs/de-kiem-tra'}
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {classId ? 'Quay lại lớp học' : 'Quay lại danh sách đề'}
        </Link>
      </div>
    )
  }

  if (result) {
    return (
      <main className="mx-auto max-w-5xl space-y-5 px-2 pb-12 pt-2 sm:px-4">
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
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                {examData.exam.title}
              </h1>
              <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-100/90 px-4 py-1 text-base font-extrabold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                Điểm: {Number(result.score).toFixed(2)}/10
              </p>
              <p className="mt-2 text-xs font-medium text-slate-500">
                Đã nộp: {new Date(result.submitted_at).toLocaleString('vi-VN')}
              </p>
            </div>
            <Link
              href={classId ? `/hs/lop/${classId}` : '/hs/de-kiem-tra'}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {classId ? 'Quay lại lớp học' : 'Danh sách đề'}
            </Link>
          </div>
        </header>

        <div className="space-y-4">
          {result.questions.map((question) => (
            <article
              key={question.id}
              className={`space-y-3 rounded-3xl border p-5 shadow-sm backdrop-blur-md ${
                question.is_correct
                  ? 'border-emerald-200/85 bg-gradient-to-br from-emerald-50/70 via-white/95 to-teal-50/55'
                  : 'border-rose-200/85 bg-gradient-to-br from-rose-50/70 via-white/95 to-pink-50/55'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <h2 className="min-w-0 flex-1 text-base font-bold text-slate-900">
                  {question.content.startsWith('PDF: ')
                    ? question.content.slice(5)
                    : `Câu ${question.question_no}. ${question.content}`}
                </h2>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                    question.is_correct
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {question.is_correct ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  {question.is_correct ? 'Chính xác' : 'Chưa chính xác'}
                </span>
              </div>
              <p className={`text-sm font-medium ${question.is_correct ? 'text-emerald-800' : 'text-rose-700'}`}>
                Bạn trả lời: {question.student_answer || 'Chưa trả lời'} {question.is_correct ? '· Chính xác' : '· Chưa chính xác'}
              </p>
              <p className="text-sm text-slate-700">
                Đáp án: <strong className="font-extrabold text-slate-900">{question.correct_answer}</strong>
              </p>
              {question.explanation && (
                <p className="whitespace-pre-wrap rounded-2xl border border-slate-200/70 bg-white/85 p-3 text-sm text-slate-600">
                  Lời giải: {question.explanation}
                </p>
              )}
            </article>
          ))}
        </div>
      </main>
    )
  }

  const activeQuestion = examData.questions[currentQuestionIndex]
  const answeredCount = examData.questions.filter((question) => Boolean(answers[question.id]?.trim())).length
  const questionGroups = examData.questions.length === 34
    ? [
      { title: 'Trắc nghiệm', questions: examData.questions.slice(0, 12), offset: 0 },
      { title: 'Đúng / Sai · từng ý', questions: examData.questions.slice(12, 28), offset: 12 },
      { title: 'Trả lời ngắn', questions: examData.questions.slice(28), offset: 28 },
    ]
    : [{ title: 'Câu hỏi', questions: examData.questions, offset: 0 }]

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-2 pb-12 pt-2 sm:px-4">
      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-3xl border border-emerald-200/85 bg-gradient-to-r from-emerald-50/90 via-white/95 to-teal-50/85 p-4 shadow-sm backdrop-blur-md sm:p-5">
        <svg
          viewBox="0 0 64 56"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-0.5 h-11 w-12 select-none opacity-75"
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
        <div className="relative z-10 min-w-0 flex-1">
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
            {examData.exam.title}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {examData.questions.length === 34 ? `${answeredCount}/34 ô đã làm` : `${answeredCount}/${examData.questions.length} câu đã làm`}
            {' · '}{examData.exam.duration_minutes} phút
          </p>
        </div>
        <div
          aria-live="polite"
          className={`relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 font-mono text-base font-extrabold shadow-xs sm:text-lg ${
            remainingSeconds <= 60
              ? 'border-rose-200 bg-rose-100 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <Clock3 className="h-4 w-4 shrink-0" />
          {formatTime(remainingSeconds)}
        </div>
      </header>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm font-medium text-rose-700 shadow-xs backdrop-blur-sm"
        >
          {errorMessage}
        </p>
      )}
      {statusMessage && (
        <div>
          <p
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-white/85 px-3.5 py-1 text-xs font-semibold text-emerald-800 shadow-xs backdrop-blur-sm"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            {statusMessage}
          </p>
        </div>
      )}

      {pdfUrl && (
        <details className="rounded-3xl border border-sky-200/80 bg-gradient-to-r from-sky-50/75 via-white/95 to-blue-50/60 p-4 shadow-sm backdrop-blur-md">
          <summary className="flex cursor-pointer list-none items-center gap-2.5 text-sm font-extrabold text-slate-800">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700">
              <FileText className="h-4 w-4" />
            </span>
            <span>Đề PDF gốc (mở để đối chiếu nếu cần)</span>
          </summary>
          <div className="mt-3.5 space-y-3 border-t border-sky-100 pt-3.5">
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-4 py-1.5 text-xs font-bold text-sky-800 shadow-xs transition hover:bg-sky-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Mở PDF trong tab mới
            </a>
            <iframe
              title={`Đề thi PDF: ${examData.exam.title}`}
              src={pdfUrl}
              className="h-[45vh] min-h-80 w-full rounded-2xl border border-sky-200/80 bg-white"
            />
            <p className="text-xs font-medium text-slate-500">Nội dung từng câu và lựa chọn đã được tách riêng bên dưới.</p>
          </div>
        </details>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
        <aside className="order-first rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/70 via-white/95 to-emerald-50/55 p-5 shadow-sm backdrop-blur-md lg:sticky lg:top-28 lg:order-last">
          <div className="flex items-center justify-between gap-2 border-b border-teal-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900">Điều hướng câu</h2>
            <span className="rounded-full border border-emerald-200 bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              {answeredCount}/{examData.questions.length} đã làm
            </span>
          </div>
          <div className="mt-3.5 space-y-3.5">
            {questionGroups.map((group) => (
              <section key={group.title}>
                <h3 className="mb-2 text-xs font-bold text-slate-500">{group.title}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {group.questions.map((question, groupIndex) => {
                    const index = group.offset + groupIndex
                    const isAnswered = Boolean(answers[question.id]?.trim())
                    const navigationLabel = examData.questions.length === 34 && question.question_no > 12 && question.question_no <= 28
                      ? `${13 + Math.floor((question.question_no - 13) / 4)}${String.fromCharCode(97 + ((question.question_no - 13) % 4))}`
                      : examData.questions.length === 34 && question.question_no > 28
                        ? String(question.question_no - 12)
                        : String(question.question_no)
                    return (
                      <button
                        key={question.id}
                        type="button"
                        onClick={() => setCurrentQuestionIndex(index)}
                        aria-current={currentQuestionIndex === index ? 'step' : undefined}
                        aria-label={`${questionLabel(question)}${isAnswered ? ', đã làm' : ', chưa làm'}`}
                        title={`${questionLabel(question)} · ${isAnswered ? 'Đã làm' : 'Chưa làm'}`}
                        className={`h-9 min-w-9 rounded-xl border px-2 text-xs font-bold transition ${
                          currentQuestionIndex === index
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                            : isAnswered
                              ? 'border-emerald-300 bg-emerald-100/80 text-emerald-900 hover:bg-emerald-100'
                              : 'border-slate-200/90 bg-white/90 text-slate-600 hover:border-emerald-200 hover:bg-emerald-50/50'
                        }`}
                      >
                        {navigationLabel}
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-3 border-t border-teal-100 pt-3 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-300" />
              Đã làm
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full border border-slate-300 bg-white" />
              Chưa làm
            </span>
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {submitting ? 'Đang nộp bài...' : 'Nộp bài'}
          </button>
          <Link
            href={classId ? `/hs/lop/${classId}` : '/hs/de-kiem-tra'}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-emerald-200/80 bg-white/90 px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {classId ? 'Trở về lớp học' : 'Thoát về danh sách'}
          </Link>
        </aside>

        <section className="space-y-4">
          {activeQuestion && (
            <article
              key={activeQuestion.id}
              className="min-h-72 space-y-5 rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-white/95 via-white/95 to-emerald-50/50 p-5 shadow-sm backdrop-blur-md sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-3.5">
                <h2 className="text-base font-extrabold text-emerald-900">{questionLabel(activeQuestion)}</h2>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                  answers[activeQuestion.id]?.trim()
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {answers[activeQuestion.id]?.trim() ? 'Đã trả lời' : 'Chưa trả lời'}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-base leading-7 text-slate-800">
                {activeQuestion.content.startsWith('PDF: ')
                  ? activeQuestion.content.slice(5)
                  : activeQuestion.content}
              </p>
              {activeQuestion.question_type === 'short_answer' ? (
                <input
                  type="text"
                  maxLength={500}
                  value={answers[activeQuestion.id] ?? ''}
                  onChange={(event) => updateAnswer(activeQuestion.id, event.target.value)}
                  disabled={submitting}
                  aria-label={`Câu trả lời ${questionLabel(activeQuestion)}`}
                  className="w-full rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:opacity-60"
                  placeholder="Nhập câu trả lời"
                />
              ) : (
                <div className="space-y-2.5">
                  {(activeQuestion.options ?? []).map((option, optionIndex) => {
                    const isPdfMultipleChoice = activeQuestion.content.startsWith('PDF: ')
                      && activeQuestion.question_type === 'multiple_choice'
                    const answerValue = isPdfMultipleChoice ? String.fromCharCode(65 + optionIndex) : option
                    const optionLabel = isPdfMultipleChoice
                      ? `${answerValue}. ${option}`
                      : option
                    const isSelected = answers[activeQuestion.id] === answerValue
                    return (
                      <label
                        key={`${activeQuestion.id}-${optionIndex}`}
                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-sm font-medium transition ${
                          isSelected
                            ? 'border-emerald-400 bg-emerald-50/85 text-emerald-950 shadow-xs ring-1 ring-emerald-200'
                            : 'border-slate-200/90 bg-white/90 text-slate-700 hover:border-emerald-200 hover:bg-emerald-50/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name={activeQuestion.id}
                          value={answerValue}
                          checked={isSelected}
                          onChange={() => updateAnswer(activeQuestion.id, answerValue)}
                          disabled={submitting}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <span>{optionLabel}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            </article>
          )}
          <div className="flex flex-wrap justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentQuestionIndex((index) => Math.max(0, index - 1))}
              disabled={currentQuestionIndex === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-5 py-2.5 text-sm font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50 disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Câu trước
            </button>
            <button
              type="button"
              onClick={() => setCurrentQuestionIndex((index) => Math.min(examData.questions.length - 1, index + 1))}
              disabled={currentQuestionIndex >= examData.questions.length - 1}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-40"
            >
              Câu tiếp theo
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}
