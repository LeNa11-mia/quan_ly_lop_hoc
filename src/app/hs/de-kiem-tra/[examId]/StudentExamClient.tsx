'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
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

  if (loading) return <p className="p-6 text-sm text-slate-500">Đang mở đề kiểm tra...</p>

  if (!examData) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{errorMessage ?? 'Không thể tải đề kiểm tra.'}</p>
        <Link href={classId ? `/hs/lop/${classId}` : '/hs/de-kiem-tra'} className="text-sm font-semibold text-blue-700 underline">
          {classId ? 'Quay lại lớp học' : 'Quay lại danh sách đề'}
        </Link>
      </div>
    )
  }

  if (result) {
    return (
      <main className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
        <Link href={classId ? `/hs/lop/${classId}` : '/hs/de-kiem-tra'} className="text-sm font-semibold text-blue-700 underline">
          {classId ? '← Quay lại lớp học' : '← Danh sách đề'}
        </Link>
        <header className="rounded-xl border bg-white p-5 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-800">{examData.exam.title}</h1>
          <p className="mt-2 text-lg font-bold text-green-700">Điểm: {Number(result.score).toFixed(2)}/10</p>
          <p className="text-xs text-slate-500">Đã nộp: {new Date(result.submitted_at).toLocaleString('vi-VN')}</p>
        </header>
        {result.questions.map((question) => (
          <article key={question.id} className="space-y-2 rounded-xl border bg-white p-4">
            <h2 className="font-semibold text-slate-800">
              {question.content.startsWith('PDF: ')
                ? question.content.slice(5)
                : `Câu ${question.question_no}. ${question.content}`}
            </h2>
            <p className={`text-sm ${question.is_correct ? 'text-green-700' : 'text-red-700'}`}>
              Bạn trả lời: {question.student_answer || 'Chưa trả lời'} {question.is_correct ? '· Chính xác' : '· Chưa chính xác'}
            </p>
            <p className="text-sm text-slate-700">Đáp án: <strong>{question.correct_answer}</strong></p>
            {question.explanation && <p className="whitespace-pre-wrap text-sm text-slate-600">Lời giải: {question.explanation}</p>}
          </article>
        ))}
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
    <main className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white/95 p-4 shadow-sm backdrop-blur">
        <div>
          <h1 className="text-xl font-bold text-slate-800">{examData.exam.title}</h1>
          <p className="text-xs text-slate-500">
            {examData.questions.length === 34 ? `${answeredCount}/34 ô đã làm` : `${answeredCount}/${examData.questions.length} câu đã làm`}
            {' · '}{examData.exam.duration_minutes} phút
          </p>
        </div>
        <div aria-live="polite" className={`rounded-lg px-4 py-2 font-mono text-lg font-bold ${remainingSeconds <= 60 ? 'bg-red-100 text-red-800' : 'bg-blue-50 text-blue-800'}`}>
          {formatTime(remainingSeconds)}
        </div>
      </header>

      {errorMessage && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorMessage}</p>}
      {statusMessage && <p aria-live="polite" className="text-xs text-slate-500">{statusMessage}</p>}

      {pdfUrl && (
        <details className="rounded-xl border bg-white p-3 shadow-sm">
          <summary className="cursor-pointer font-semibold text-slate-800">Đề PDF gốc (mở để đối chiếu nếu cần)</summary>
          <div className="mt-3 space-y-2">
            <a href={pdfUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-blue-700 underline">
              Mở PDF trong tab mới
            </a>
            <iframe
              title={`Đề thi PDF: ${examData.exam.title}`}
              src={pdfUrl}
              className="h-[45vh] min-h-80 w-full rounded-md border"
            />
            <p className="text-xs text-slate-500">Nội dung từng câu và lựa chọn đã được tách riêng bên dưới.</p>
          </div>
        </details>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
        <aside className="order-first rounded-xl border bg-white p-4 shadow-sm lg:sticky lg:top-24 lg:order-last">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-800">Điều hướng câu</h2>
            <span className="text-xs text-slate-500">{answeredCount}/{examData.questions.length} đã làm</span>
          </div>
          <div className="mt-3 space-y-3">
            {questionGroups.map((group) => (
              <section key={group.title}>
                <h3 className="mb-1.5 text-xs font-semibold text-slate-500">{group.title}</h3>
                <div className="flex flex-wrap gap-2">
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
                        className={`h-10 min-w-10 rounded-lg border px-2 text-sm font-semibold ${
                          currentQuestionIndex === index
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : isAnswered
                              ? 'border-green-300 bg-green-50 text-green-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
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
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
            <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-green-200" />Đã làm</span>
            <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-slate-300" />Chưa làm</span>
          </div>
          <button type="button" onClick={handleSubmit} disabled={submitting} className="mt-4 w-full rounded-md bg-green-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
            {submitting ? 'Đang nộp bài...' : 'Nộp bài'}
          </button>
          <Link href={classId ? `/hs/lop/${classId}` : '/hs/de-kiem-tra'} className="mt-3 block text-center text-xs text-slate-500 underline">
            {classId ? 'Trở về lớp học' : 'Thoát về danh sách'}
          </Link>
        </aside>

        <section className="space-y-4">
          {activeQuestion && (
            <article key={activeQuestion.id} className="min-h-64 space-y-5 rounded-xl border bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b pb-3">
                <h2 className="font-semibold text-blue-800">{questionLabel(activeQuestion)}</h2>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  answers[activeQuestion.id]?.trim() ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'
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
                  className="w-full rounded-md border px-3 py-2.5 text-sm"
                  placeholder="Nhập câu trả lời"
                />
              ) : (
                <div className="space-y-2">
                  {(activeQuestion.options ?? []).map((option, optionIndex) => {
                    const isPdfMultipleChoice = activeQuestion.content.startsWith('PDF: ')
                      && activeQuestion.question_type === 'multiple_choice'
                    const answerValue = isPdfMultipleChoice ? String.fromCharCode(65 + optionIndex) : option
                    const optionLabel = isPdfMultipleChoice
                      ? `${answerValue}. ${option}`
                      : option
                    return (
                      <label key={`${activeQuestion.id}-${optionIndex}`} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm hover:bg-slate-50">
                        <input
                          type="radio"
                          name={activeQuestion.id}
                          value={answerValue}
                          checked={answers[activeQuestion.id] === answerValue}
                          onChange={() => updateAnswer(activeQuestion.id, answerValue)}
                          disabled={submitting}
                          className="mt-0.5"
                        />
                        <span>{optionLabel}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            </article>
          )}
          <div className="flex justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentQuestionIndex((index) => Math.max(0, index - 1))}
              disabled={currentQuestionIndex === 0}
              className="rounded-md border px-4 py-2 text-sm font-medium disabled:opacity-40"
            >
              Câu trước
            </button>
            <button
              type="button"
              onClick={() => setCurrentQuestionIndex((index) => Math.min(examData.questions.length - 1, index + 1))}
              disabled={currentQuestionIndex >= examData.questions.length - 1}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              Câu tiếp theo
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}
