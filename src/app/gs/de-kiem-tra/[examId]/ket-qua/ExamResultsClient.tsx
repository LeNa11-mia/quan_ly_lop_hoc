'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

interface ExamInfo {
  id: string
  title: string
  class_id: string
}

interface Student {
  id: string
  full_name: string
  email: string
}

interface Submission {
  id: string
  student_id: string
  answers: Record<string, string>
  score: number | null
  submitted_at: string | null
  status: string
}

interface Question {
  id: string
  question_no: number
  content: string
  question_type: 'multiple_choice' | 'true_false' | 'short_answer'
  correct_answer: string
  explanation: string | null
}

interface ManualGrade {
  submission_id: string
  question_id: string
  is_correct: boolean
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

export default function TutorExamResultsPage({ examId }: { examId: string }) {
  const supabase = createClient()
  const [exam, setExam] = useState<ExamInfo | null>(null)
  const [students, setStudents] = useState<Student[]>([])
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [questions, setQuestions] = useState<Question[]>([])
  const [manualGrades, setManualGrades] = useState<Record<string, boolean>>({})
  const [gradingKey, setGradingKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const { data: examData, error: examError } = await supabase
      .from('exams')
      .select('id, title, class_id')
      .eq('id', examId)
      .single()
    if (examError) throw examError

    const [studentResult, submissionResult, questionResult, keyResult] = await Promise.all([
      supabase.rpc('get_tutor_class_students', { p_class_id: examData.class_id }),
      supabase
        .from('exam_submissions')
        .select('id, student_id, answers, score, submitted_at, status')
        .eq('exam_id', examId)
        .order('submitted_at', { ascending: false }),
      supabase
        .from('exam_questions')
        .select('id, question_no, content, question_type')
        .eq('exam_id', examId)
        .order('question_no', { ascending: true }),
      supabase
        .from('exam_keys')
        .select('question_id, answer, explanation')
        .eq('exam_id', examId),
    ])
    if (studentResult.error) throw studentResult.error
    if (submissionResult.error) throw submissionResult.error
    if (questionResult.error) throw questionResult.error
    if (keyResult.error) throw keyResult.error

    const submissionRows = (submissionResult.data ?? []) as Submission[]
    const { data: overrideData, error: overrideError } = submissionRows.length > 0
      ? await supabase
        .from('exam_submission_question_overrides')
        .select('submission_id, question_id, is_correct')
        .in('submission_id', submissionRows.map((submission) => submission.id))
      : { data: [], error: null }
    if (overrideError) throw overrideError

    const keysByQuestion = new Map((keyResult.data ?? []).map((key) => [key.question_id, key]))

    setExam(examData as ExamInfo)
    setStudents((studentResult.data ?? []) as Student[])
    setSubmissions(submissionRows)
    setQuestions(((questionResult.data ?? []) as Array<Omit<Question, 'correct_answer' | 'explanation'>>).map((question) => {
      const key = keysByQuestion.get(question.id)
      return {
        ...question,
        correct_answer: key?.answer ?? '',
        explanation: key?.explanation ?? null,
      }
    }))
    setManualGrades(Object.fromEntries(
      ((overrideData ?? []) as ManualGrade[]).map((grade) => [
        `${grade.submission_id}:${grade.question_id}`,
        grade.is_correct,
      ]),
    ))
  }, [examId, supabase])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        await loadData()
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải kết quả: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [loadData])

  const submissionByStudent = new Map(submissions.map((submission) => [submission.student_id, submission]))

  const handleGradeShortAnswer = async (
    submission: Submission,
    question: Question,
    isCorrect: boolean,
  ) => {
    const key = `${submission.id}:${question.id}`
    setGradingKey(key)
    setErrorMessage(null)
    try {
      const { data, error } = await supabase.rpc('grade_exam_short_answer', {
        p_submission_id: submission.id,
        p_question_id: question.id,
        p_is_correct: isCorrect,
      })
      if (error) throw error
      setManualGrades((current) => ({ ...current, [key]: isCorrect }))
      setSubmissions((current) => current.map((item) => item.id === submission.id
        ? { ...item, score: Number(data) }
        : item))
    } catch (error) {
      setErrorMessage(`Không thể chấm lại câu trả lời: ${getErrorMessage(error)}`)
    } finally {
      setGradingKey(null)
    }
  }

  if (loading) return <p className="p-6 text-sm text-slate-500">Đang tải kết quả bài làm...</p>

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      <Link href="/gs/de-kiem-tra" className="text-sm font-semibold text-blue-700 underline">← Quản lý đề kiểm tra</Link>
      {errorMessage && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMessage}</p>}
      {exam && (
        <header className="border-b pb-4">
          <h1 className="text-2xl font-bold text-slate-800">{exam.title}</h1>
          <p className="mt-1 text-sm text-slate-500">Danh sách học sinh và bài làm đã nộp.</p>
        </header>
      )}
      <section className="space-y-3">
        {students.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">Lớp hiện chưa có học sinh.</p>
        ) : students.map((student) => {
          const submission = submissionByStudent.get(student.id)
          return (
            <article key={student.id} className="rounded-xl border bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-800">{student.full_name}</h2>
                  <p className="text-xs text-slate-500">{student.email}</p>
                </div>
                {submission ? (
                  <div className="text-right">
                    <p className="font-bold text-slate-800">
                      {submission.status === 'graded' ? `${Number(submission.score ?? 0).toFixed(2)}/10` : 'Đang làm'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {submission.submitted_at ? new Date(submission.submitted_at).toLocaleString('vi-VN') : 'Chưa nộp'}
                    </p>
                  </div>
                ) : <span className="text-sm text-slate-500">Chưa bắt đầu</span>}
              </div>
              {submission?.status === 'graded' && (
                <details className="mt-3 border-t pt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-blue-700">Xem câu trả lời</summary>
                  <ol className="mt-3 space-y-3">
                    {questions.map((question) => {
                      const gradeKey = `${submission.id}:${question.id}`
                      const manualGrade = manualGrades[gradeKey]
                      const isShortAnswer = question.question_type === 'short_answer'
                      return (
                      <li key={question.id} className="space-y-1 text-sm">
                    <p className="font-medium text-slate-800">
                      {question.content.startsWith('PDF: ')
                        ? question.content.slice(5)
                        : `Câu ${question.question_no}. ${question.content}`}
                    </p>
                    <p className="text-slate-600">Học sinh: {submission.answers[question.id] || 'Chưa trả lời'} · Đáp án: {question.correct_answer}</p>
                    {question.explanation && <p className="text-xs text-slate-500">Giải thích: {question.explanation}</p>}
                    {isShortAnswer && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="text-xs text-slate-500">
                          {manualGrade === undefined ? 'Chưa chấm lại thủ công' : manualGrade ? 'Gia sư chấm: đúng' : 'Gia sư chấm: sai'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleGradeShortAnswer(submission, question, true)}
                          disabled={gradingKey === gradeKey}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${manualGrade === true ? 'bg-green-700 text-white' : 'border border-green-300 text-green-800 hover:bg-green-50'}`}
                        >
                          Đánh dấu đúng
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleGradeShortAnswer(submission, question, false)}
                          disabled={gradingKey === gradeKey}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${manualGrade === false ? 'bg-red-700 text-white' : 'border border-red-300 text-red-800 hover:bg-red-50'}`}
                        >
                          Đánh dấu sai
                        </button>
                      </div>
                    )}
                      </li>
                    )})}
                  </ol>
                </details>
              )}
            </article>
          )
        })}
      </section>
    </main>
  )
}
