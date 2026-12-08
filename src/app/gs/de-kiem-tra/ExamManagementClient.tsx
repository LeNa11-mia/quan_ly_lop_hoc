'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createClient } from '@/lib/supabase/client'
import { extractPdfQuestions, type ParsedPdfQuestion } from '@/lib/exam-pdf-parser'

type QuestionType = 'multiple_choice' | 'true_false' | 'short_answer'
type QuestionSection = 'I' | 'II' | 'III'
type ExamStatus = 'draft' | 'approved' | 'published'

interface ClassOption {
  id: string
  name: string
  grade: string
  is_archived?: boolean
}

interface SessionOption {
  id: string
  title: string
  session_date: string
}

interface ExamQuestion {
  id?: string
  question_no: number
  section: QuestionSection
  question_type: QuestionType
  content: string
  options: string[] | null
  correct_answer: string
  explanation: string | null
}

interface ExamItem {
  id: string
  class_id: string
  source_session_id: string | null
  pdf_path: string | null
  title: string
  duration_minutes: number
  status: ExamStatus
  opens_at: string | null
  deadline_at: string | null
  created_at: string
}

interface ExamStudentResult {
  id: string
  student_id: string
  score: number | null
  answers: Record<string, string>
  submitted_at: string | null
  started_at: string
  ends_at: string
  status: 'in_progress' | 'graded'
}

interface ExamRosterStudent {
  id: string
  full_name: string | null
  email: string | null
}

type ExamListFilter = 'all' | 'open' | 'closed' | 'draft'
type SubmissionListFilter = 'all' | 'graded' | 'in_progress' | 'missing' | 'late'

interface QuestionDraft {
  section: QuestionSection
  question_type: QuestionType
  content: string
  options: string
  correct_answer: string
  explanation: string
}

interface PdfQuestionDraft extends ParsedPdfQuestion {
  question_no: number
}

const emptyQuestion: QuestionDraft = {
  section: 'I',
  question_type: 'multiple_choice',
  content: '',
  options: '',
  correct_answer: '',
  explanation: '',
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

function formatDate(value: string | null) {
  if (!value) return 'Chưa đặt'
  return new Date(value).toLocaleString('vi-VN')
}

function parseAnswerKey(value: string, count: number) {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  let answers: string[]

  if (lines.length === count) {
    answers = lines.map((line, index) => line
      .replace(new RegExp(`^${index + 1}[.)-]\\s*`), '')
      .replace(new RegExp(`^${index + 1}([A-D])$`, 'i'), '$1')
      .trim())
  } else {
    const tokens = value.trim().split(/[\s,;]+/).filter(Boolean)
    if (tokens.length === 1 && count > 1 && /^[A-D]+$/i.test(tokens[0]) && tokens[0].length === count) {
      answers = [...tokens[0].toUpperCase()]
    } else {
      answers = []
      for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index]
        const numberedAnswer = /^\d+[.)-]?([A-D])$/i.exec(token)
        if (numberedAnswer) {
          answers.push(numberedAnswer[1].toUpperCase())
        } else if (/^\d+[.)-]?$/.test(token)) {
          const nextToken = tokens[index + 1]
          if (!nextToken) return null
          answers.push(nextToken.replace(/^[A-D]$/i, (answer) => answer.toUpperCase()))
          index += 1
        } else {
          answers.push(token)
        }
      }
    }
  }

  return answers.length === count && answers.every(Boolean) ? answers : null
}

function parseTrueFalseAnswerKey(value: string, count: number) {
  const compact = value.toLocaleUpperCase('vi-VN').replace(/[\s,;|/]+/g, '')
  const tokens = compact.match(/ĐÚNG|SAI|Đ|S/g) ?? []
  if (tokens.join('') !== compact || tokens.length !== count) return null
  return tokens.map((token) => token === 'S' || token === 'SAI' ? 'Sai' : 'Đúng')
}

function parseLineAnswers(value: string, count: number) {
  const lines = value.split(/\r?\n/).map((line, index) => line
    .replace(new RegExp(`^${index + 1}[.)-]\\s*`), '')
    .trim())
  return lines.length === count && lines.every(Boolean) ? lines : null
}

function createPdfQuestionDrafts(extractedQuestions: ParsedPdfQuestion[]): PdfQuestionDraft[] {
  return Array.from({ length: 34 }, (_, index) => {
    const questionNo = index + 1
    const extracted = extractedQuestions[index]
    const questionType = questionNo <= 12
      ? 'multiple_choice'
      : questionNo <= 28
        ? 'true_false'
        : 'short_answer'
    return {
      question_no: questionNo,
      section: questionNo <= 12 ? 'I' : questionNo <= 28 ? 'II' : 'III',
      question_type: questionType,
      content: extracted?.content ?? '',
      options: questionType === 'multiple_choice'
        ? extracted?.question_type === 'multiple_choice' ? extracted.options : ['', '', '', '']
        : questionType === 'true_false'
          ? ['Đúng', 'Sai']
          : null,
    }
  })
}

export default function ExamManagementClient() {
  const supabase = createClient()
  const [classes, setClasses] = useState<ClassOption[]>([])
  const [sessions, setSessions] = useState<SessionOption[]>([])
  const [exams, setExams] = useState<ExamItem[]>([])
  const [questions, setQuestions] = useState<ExamQuestion[]>([])
  const [pdfQuestionDrafts, setPdfQuestionDrafts] = useState<PdfQuestionDraft[]>([])
  const [publishSessions, setPublishSessions] = useState<SessionOption[]>([])
  const [selectedExamId, setSelectedExamId] = useState('')
  const [showExamBuilder, setShowExamBuilder] = useState(false)
  const [showCreatedExams, setShowCreatedExams] = useState(false)
  const [currentTime, setCurrentTime] = useState<number | null>(null)
  const [examListFilter, setExamListFilter] = useState<ExamListFilter>('all')
  const [submissionListFilter, setSubmissionListFilter] = useState<SubmissionListFilter>('all')
  const [examSearch, setExamSearch] = useState('')
  const [studentSearch, setStudentSearch] = useState('')
  const [examRoster, setExamRoster] = useState<ExamRosterStudent[]>([])
  const [examSubmissions, setExamSubmissions] = useState<ExamStudentResult[]>([])
  const [loadingExamReport, setLoadingExamReport] = useState(false)
  const [selectedClassId, setSelectedClassId] = useState('')
  const [selectedSessionId, setSelectedSessionId] = useState('')
  const [publishClassId, setPublishClassId] = useState('')
  const [publishSessionId, setPublishSessionId] = useState('')
  const [title, setTitle] = useState('')
  const [duration, setDuration] = useState('45')
  const [multipleChoiceAnswers, setMultipleChoiceAnswers] = useState('')
  const [trueFalseAnswers, setTrueFalseAnswers] = useState('')
  const [shortAnswers, setShortAnswers] = useState('')
  const [answerSolutions, setAnswerSolutions] = useState('')
  const [questionDraft, setQuestionDraft] = useState<QuestionDraft>(emptyQuestion)
  const [editingQuestionNo, setEditingQuestionNo] = useState<number | null>(null)
  const [opensAt, setOpensAt] = useState('')
  const [deadlineAt, setDeadlineAt] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingQuestions, setLoadingQuestions] = useState(false)
  const [questionChangesPending, setQuestionChangesPending] = useState(false)
  const [pdfQuestionChangesPending, setPdfQuestionChangesPending] = useState(false)
  const [saving, setSaving] = useState(false)
  const [extractingPdf, setExtractingPdf] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const skipNextPdfQuestionReload = useRef(false)

  const selectedExam = useMemo(
    () => exams.find((exam) => exam.id === selectedExamId) ?? null,
    [exams, selectedExamId],
  )

  const loadExams = useCallback(async () => {
    const { data, error } = await supabase
      .from('exams')
      .select('id, class_id, source_session_id, pdf_path, title, duration_minutes, status, opens_at, deadline_at, created_at')
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as ExamItem[]
  }, [supabase])

  const loadQuestions = useCallback(async (examId: string) => {
    const { data, error } = await supabase
      .from('exam_questions')
      .select('id, question_no, section, question_type, content, options, correct_answer, explanation')
      .eq('exam_id', examId)
      .order('question_no', { ascending: true })
    if (error) throw error
    return (data ?? []) as ExamQuestion[]
  }, [supabase])

  const refreshExams = useCallback(async () => {
    const data = await loadExams()
    setExams(data)
    if (!data.some((exam) => exam.id === selectedExamId)) {
      setSelectedExamId(data[0]?.id ?? '')
    }
  }, [loadExams, selectedExamId])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const { data: userData, error: userError } = await supabase.auth.getUser()
        if (userError) throw userError
        if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

        const [classResult, examData] = await Promise.all([
          supabase
            .from('classes')
            .select('id, name, grade, is_archived')
            .eq('tutor_id', userData.user.id)
            .order('created_at', { ascending: false }),
          loadExams(),
        ])
        if (classResult.error) throw classResult.error
        if (cancelled) return

        const classOptions = (classResult.data ?? []) as ClassOption[]
        setClasses(classOptions)
        setSelectedClassId(classOptions.find((item) => !item.is_archived)?.id ?? '')
        setExams(examData)
        setSelectedExamId(examData[0]?.id ?? '')
        if (examData[0]?.status === 'approved') {
          setPublishClassId(examData[0].class_id)
          setPublishSessionId(examData[0].source_session_id ?? '')
        }
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải dữ liệu đề kiểm tra: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [loadExams, supabase])

  useEffect(() => {
    setCurrentTime(Date.now())
  }, [])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setSelectedSessionId('')
      if (!selectedClassId) {
        setSessions([])
        return
      }
      const { data, error } = await supabase
        .from('sessions')
        .select('id, title, session_date')
        .eq('class_id', selectedClassId)
        .order('session_date', { ascending: false })
      if (error) {
        if (!cancelled) setErrorMessage(`Không thể tải buổi học: ${error.message}`)
        return
      }
      if (!cancelled) setSessions((data ?? []) as SessionOption[])
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [selectedClassId, supabase])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      if (!publishClassId) {
        setPublishSessions([])
        return
      }
      const { data, error } = await supabase
        .from('sessions')
        .select('id, title, session_date')
        .eq('class_id', publishClassId)
        .order('session_date', { ascending: false })
      if (error) {
        if (!cancelled) setErrorMessage(`Không thể tải buổi học của lớp: ${error.message}`)
        return
      }
      if (!cancelled) setPublishSessions((data ?? []) as SessionOption[])
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [publishClassId, supabase])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setQuestionChangesPending(false)
      if (!selectedExamId) {
        setQuestions([])
        return
      }
      if (selectedExam?.pdf_path && skipNextPdfQuestionReload.current) {
        skipNextPdfQuestionReload.current = false
        return
      }
      setLoadingQuestions(true)
      try {
        const data = await loadQuestions(selectedExamId)
        if (!cancelled) {
          setQuestions(data)
          if (selectedExam?.pdf_path) {
            if (data.length === 34) {
              setPdfQuestionDrafts(data.map((question) => ({
                question_no: question.question_no,
                section: question.section,
                question_type: question.question_type,
                content: question.content.replace(/^PDF:\s*/, ''),
                options: question.options,
              })))
              setPdfQuestionChangesPending(false)
              setMultipleChoiceAnswers(data
                .filter((question) => question.question_type === 'multiple_choice')
                .map((question) => question.correct_answer)
                .join('\n'))
              setTrueFalseAnswers(data
                .filter((question) => question.question_type === 'true_false')
                .map((question) => question.correct_answer === 'Đúng' ? 'Đ' : question.correct_answer === 'Sai' ? 'S' : question.correct_answer)
                .join('\n'))
              setShortAnswers(data
                .filter((question) => question.question_type === 'short_answer')
                .map((question) => question.correct_answer)
                .join('\n'))
              setAnswerSolutions(data.map((question) => question.explanation ?? '').join('\n'))
            } else {
              const { data: pdfFile, error: pdfError } = await supabase.storage
                .from('exam-pdfs')
                .download(selectedExam.pdf_path)
              if (pdfError) throw pdfError
              const extractedQuestions = await extractPdfQuestions(
                new File([pdfFile], 'exam.pdf', { type: 'application/pdf' }),
              )
              if (!cancelled) {
                setPdfQuestionDrafts(createPdfQuestionDrafts(extractedQuestions))
                setPdfQuestionChangesPending(true)
                setMultipleChoiceAnswers('')
                setTrueFalseAnswers('')
                setShortAnswers('')
                setAnswerSolutions('')
                const extractedContentCount = extractedQuestions.filter((question) => question.content.trim()).length
                setSuccessMessage(`Đã nhận diện nội dung ${extractedContentCount}/34 ô từ PDF. Hãy rà nội dung và nhập lại đáp án theo từng nhóm.`)
              }
            }
          } else {
            setPdfQuestionDrafts([])
            setPdfQuestionChangesPending(false)
          }
          setQuestionChangesPending(false)
        }
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải câu hỏi: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoadingQuestions(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [loadQuestions, selectedExam?.pdf_path, selectedExamId, supabase])

  useEffect(() => {
    let cancelled = false
    const loadReport = async () => {
      if (!showCreatedExams || !selectedExam) {
        setLoadingExamReport(false)
        setExamRoster([])
        setExamSubmissions([])
        return
      }
      setLoadingExamReport(true)
      try {
        const [rosterResult, submissionResult] = await Promise.all([
          supabase.rpc('get_tutor_class_students', { p_class_id: selectedExam.class_id }),
          supabase
            .from('exam_submissions')
            .select('id, student_id, answers, score, submitted_at, started_at, ends_at, status')
            .eq('exam_id', selectedExam.id)
            .order('submitted_at', { ascending: false }),
        ])
        if (rosterResult.error) throw rosterResult.error
        if (submissionResult.error) throw submissionResult.error
        if (!cancelled) {
          setExamRoster((rosterResult.data ?? []) as ExamRosterStudent[])
          setExamSubmissions((submissionResult.data ?? []) as ExamStudentResult[])
        }
      } catch (error) {
        if (!cancelled) setErrorMessage(`Kh\u00f4ng th\u1ec3 t\u1ea3i b\u00e1o c\u00e1o b\u00e0i l\u00e0m: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoadingExamReport(false)
      }
    }
    void loadReport()
    return () => { cancelled = true }
  }, [selectedExam?.class_id, selectedExam?.id, showCreatedExams, supabase])

  const handleCreateExam = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (deadlineAt && new Date(deadlineAt).getTime() <= Date.now()) {
      setErrorMessage('Hạn nộp phải nằm trong tương lai.')
      return
    }
    if (!selectedClassId) {
      setErrorMessage('Hãy tạo lớp học trước khi tạo đề kiểm tra.')
      return
    }
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

      const { data, error } = await supabase
        .from('exams')
        .insert({
          class_id: selectedClassId,
          source_session_id: selectedSessionId || null,
          created_by: userData.user.id,
          title: title.trim(),
          duration_minutes: Number(duration),
          deadline_at: deadlineAt ? new Date(deadlineAt).toISOString() : null,
          status: 'draft',
        })
        .select('id')
        .single()
      if (error) throw error

      setTitle('')
      setSelectedExamId(data.id)
      await refreshExams()
      setSelectedExamId(data.id)
      setShowExamBuilder(true)
      setShowCreatedExams(false)
      requestAnimationFrame(() => document.getElementById('existing-exams')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
      setSuccessMessage('Đã tạo đề nháp. Hãy thêm câu hỏi, lưu đề rồi duyệt và phát hành cho học sinh.')
    } catch (error) {
      setErrorMessage(`Không thể tạo đề: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleSaveQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!questionDraft.content.trim() || !questionDraft.correct_answer.trim()) {
      setErrorMessage('Vui lòng nhập nội dung câu hỏi và đáp án.')
      return
    }
    if (editingQuestionNo === null && questions.length >= 22) {
      setErrorMessage('Đề có thể có tối đa 22 câu hỏi.')
      return
    }
    const options = questionDraft.question_type === 'short_answer'
      ? null
      : questionDraft.options.split('\n').map((option) => option.trim()).filter(Boolean)

    if (questionDraft.question_type === 'multiple_choice' && (
      options?.length !== 4
      || new Set(options).size !== 4
      || !options.includes(questionDraft.correct_answer.trim())
    )) {
      setErrorMessage('Trắc nghiệm cần 4 lựa chọn khác nhau, và đáp án phải trùng một lựa chọn.')
      return
    }
    if (questionDraft.question_type === 'true_false' && !['Đúng', 'Sai'].includes(questionDraft.correct_answer.trim())) {
      setErrorMessage('Câu đúng/sai có đáp án là Đúng hoặc Sai.')
      return
    }

    const updatedQuestion: ExamQuestion = {
      ...(editingQuestionNo !== null ? { id: questions.find((item) => item.question_no === editingQuestionNo)?.id } : {}),
      question_no: editingQuestionNo ?? questions.length + 1,
      section: questionDraft.section,
      question_type: questionDraft.question_type,
      content: questionDraft.content.trim(),
      options,
      correct_answer: questionDraft.correct_answer.trim(),
      explanation: questionDraft.explanation.trim() || null,
    }
    setQuestions((current) => editingQuestionNo === null
      ? [...current, updatedQuestion].sort((a, b) => a.question_no - b.question_no)
      : current.map((item) => item.question_no === editingQuestionNo ? updatedQuestion : item))
    setQuestionChangesPending(true)
    setQuestionDraft(emptyQuestion)
    setEditingQuestionNo(null)
    setErrorMessage(null)
    setSuccessMessage('Đã cập nhật câu hỏi trong bản nháp. Nhấn “Lưu câu hỏi” để ghi thay đổi lên máy chủ.')
  }

  const handleUploadPdf = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    if (!file || !selectedExam) return
    event.currentTarget.value = ''

    if (
      questionChangesPending
      || pdfQuestionChangesPending
      || editingQuestionNo !== null
      || questionDraft.content.trim()
      || questionDraft.correct_answer.trim()
      || (selectedExam.pdf_path && multipleChoiceAnswers !== questions
        .filter((question) => question.question_type === 'multiple_choice')
        .map((question) => question.correct_answer)
        .join('\n'))
      || (selectedExam.pdf_path && trueFalseAnswers !== questions
        .filter((question) => question.question_type === 'true_false')
        .map((question) => question.correct_answer === 'Đúng' ? 'Đ' : question.correct_answer === 'Sai' ? 'S' : question.correct_answer)
        .join('\n'))
      || (selectedExam.pdf_path && shortAnswers !== questions
        .filter((question) => question.question_type === 'short_answer')
        .map((question) => question.correct_answer)
        .join('\n'))
      || (selectedExam.pdf_path && answerSolutions !== questions.map((question) => question.explanation ?? '').join('\n'))
    ) {
      setErrorMessage('Hãy lưu hoặc hủy các thay đổi câu hỏi/đáp án trước khi tải hoặc thay PDF.')
      return
    }

    if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf')) {
      setErrorMessage('Chỉ chấp nhận tệp PDF.')
      return
    }
    if (file.size === 0 || file.size > 20 * 1024 * 1024) {
      setErrorMessage('PDF phải có dung lượng từ 1 byte đến 20 MB.')
      return
    }

    setSaving(true)
    setExtractingPdf(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    const path = `${selectedExam.id}/${crypto.randomUUID()}.pdf`
    try {
      const extractedQuestions = await extractPdfQuestions(file)
      const pdfQuestionDrafts = createPdfQuestionDrafts(extractedQuestions)

      const { error: uploadError } = await supabase.storage
        .from('exam-pdfs')
        .upload(path, file, { contentType: 'application/pdf', upsert: false })
      if (uploadError) throw uploadError

      const { data: updatedExam, error: updateError } = await supabase
        .from('exams')
        .update({ pdf_path: path })
        .eq('id', selectedExam.id)
        .eq('status', 'draft')
        .select('id')
        .maybeSingle()
      if (updateError || !updatedExam) {
        const { error: cleanupError } = await supabase.storage.from('exam-pdfs').remove([path])
        if (cleanupError) {
          throw new Error(`${updateError?.message ?? 'Đề không còn ở trạng thái nháp.'} Tệp tải lên chưa được liên kết và cần được dọn khỏi kho lưu trữ: ${cleanupError.message}`)
        }
        if (updateError) throw updateError
        throw new Error('Đề không còn ở trạng thái nháp nên không thể cập nhật PDF.')
      }

      setExams((current) => current.map((exam) => exam.id === selectedExam.id ? { ...exam, pdf_path: path } : exam))
      skipNextPdfQuestionReload.current = true
      setQuestions([])
      setQuestionChangesPending(false)
      setPdfQuestionDrafts(pdfQuestionDrafts)
      setPdfQuestionChangesPending(true)
      setMultipleChoiceAnswers('')
      setTrueFalseAnswers('')
      setShortAnswers('')
      setAnswerSolutions('')
      let cleanupWarning: string | null = null
      if (selectedExam.pdf_path) {
        const { error: removeError } = await supabase.storage
          .from('exam-pdfs')
          .remove([selectedExam.pdf_path])
        if (removeError) {
          cleanupWarning = `PDF mới đã được lưu, nhưng không thể xóa tệp cũ: ${removeError.message}`
        }
      }
      if (cleanupWarning) {
        setErrorMessage(cleanupWarning)
      } else {
        const extractedContentCount = extractedQuestions.filter((question) => question.content.trim()).length
        setSuccessMessage(
          `Đã tải PDF và nhận diện nội dung ${extractedContentCount}/34 ô. Hãy rà/sửa nội dung câu hỏi, lựa chọn và đáp án trước khi lưu.`,
        )
      }
    } catch (error) {
      setErrorMessage(`Không thể tải PDF lên: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
      setExtractingPdf(false)
    }
  }

  const updatePdfQuestionDraft = (
    questionNo: number,
    update: (question: PdfQuestionDraft) => PdfQuestionDraft,
  ) => {
    setPdfQuestionDrafts((current) => current.map((question) =>
      question.question_no === questionNo ? update(question) : question
    ))
    setPdfQuestionChangesPending(true)
  }

  const handleCreatePdfAnswerKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedExam?.pdf_path) {
      setErrorMessage('Hãy tải PDF đề lên trước.')
      return
    }
    const incompleteQuestion = pdfQuestionDrafts.find((question) => {
      const options = (question.options ?? []).map((option) => option.trim()).filter(Boolean)
      return !question.content.trim()
        || (question.question_type === 'multiple_choice' && options.length !== 4)
    })
    if (pdfQuestionDrafts.length !== 34 || incompleteQuestion) {
      if (incompleteQuestion) {
        const label = incompleteQuestion.question_no <= 12
          ? `Trắc nghiệm ${incompleteQuestion.question_no}`
          : incompleteQuestion.question_no <= 28
            ? `Đúng/Sai · câu ${13 + Math.floor((incompleteQuestion.question_no - 13) / 4)} · ý ${String.fromCharCode(97 + ((incompleteQuestion.question_no - 13) % 4))}`
            : `Trả lời ngắn ${incompleteQuestion.question_no - 28}`
        setErrorMessage(`Chưa đủ nội dung ở ${label}. PDF chưa trích được câu hỏi, hãy nhập nội dung và đủ lựa chọn A–D trước khi lưu.`)
      } else {
        setErrorMessage('Thiếu cấu trúc 34 ô trả lời. Hãy tải lại PDF hoặc tạo lại bản nháp.')
      }
      return
    }
    const multipleChoiceKey = parseAnswerKey(multipleChoiceAnswers, 12)
    if (!multipleChoiceKey || multipleChoiceKey.some((answer) => !['A', 'B', 'C', 'D'].includes(answer.toUpperCase()))) {
      setErrorMessage('Nhập đúng 12 đáp án trắc nghiệm A/B/C/D, có thể cách nhau bằng dấu cách hoặc mỗi câu một dòng.')
      return
    }
    const trueFalseKey = parseTrueFalseAnswerKey(trueFalseAnswers, 16)
    if (!trueFalseKey) {
      setErrorMessage('Nhập đúng 16 đáp án Đúng/Sai (4 ý cho mỗi câu), ví dụ: Đ S S Đ ...')
      return
    }
    const shortAnswerKey = parseLineAnswers(shortAnswers, 6)
    if (!shortAnswerKey) {
      setErrorMessage('Nhập đủ 6 đáp án trả lời ngắn, mỗi câu một dòng.')
      return
    }
    const answerSlots = [
      ...multipleChoiceKey.map((correct_answer, index) => ({
        question_no: index + 1,
        section: 'I',
        question_type: 'multiple_choice',
        content: `PDF: ${pdfQuestionDrafts[index].content.trim()}`,
        options: pdfQuestionDrafts[index].options?.map((option) => option.trim()).filter(Boolean),
        correct_answer: correct_answer.toUpperCase(),
      })),
      ...trueFalseKey.map((correct_answer, index) => ({
        question_no: index + 13,
        section: 'II',
        question_type: 'true_false',
        content: `PDF: ${pdfQuestionDrafts[index + 12].content.trim()}`,
        options: ['Đúng', 'Sai'],
        correct_answer,
      })),
      ...shortAnswerKey.map((correct_answer, index) => ({
        question_no: index + 29,
        section: 'III',
        question_type: 'short_answer',
        content: `PDF: ${pdfQuestionDrafts[index + 28].content.trim()}`,
        options: null,
        correct_answer,
      })),
    ]
    const solutionLines = answerSolutions.split(/\r?\n/)
    const explanations = answerSolutions.trim()
      ? solutionLines.length === 34
        ? solutionLines.map((solution) => solution.trim() || null)
        : null
      : answerSlots.map(() => null)
    if (!explanations) {
      setErrorMessage('Nếu nhập lời giải, cần có đúng 34 dòng theo thứ tự ô trả lời; có thể để trống dòng không có lời giải.')
      return
    }

    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error } = await supabase.rpc('replace_pdf_exam_questions', {
        p_exam_id: selectedExam.id,
        p_questions: answerSlots.map((question, index) => ({
          ...question,
          explanation: explanations[index],
        })),
      })
      if (error) throw error
      setQuestions(await loadQuestions(selectedExam.id))
      setQuestionChangesPending(false)
      setPdfQuestionChangesPending(false)
      setEditingQuestionNo(null)
      setQuestionDraft(emptyQuestion)
      setSuccessMessage('Đã lưu 34 ô trả lời (12 trắc nghiệm, 16 ý đúng/sai, 6 trả lời ngắn). Hãy xem lại đáp án rồi duyệt đề.')
    } catch (error) {
      setErrorMessage(`Không thể lưu đáp án: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleEditQuestion = (question: ExamQuestion) => {
    setEditingQuestionNo(question.question_no)
    setQuestionDraft({
      section: question.section,
      question_type: question.question_type,
      content: question.content,
      options: (question.options ?? []).join('\n'),
      correct_answer: question.correct_answer,
      explanation: question.explanation ?? '',
    })
  }

  const handleDeleteQuestion = (questionNo: number) => {
    setQuestions((current) => current
      .filter((question) => question.question_no !== questionNo)
      .map((question, index) => ({ ...question, question_no: index + 1 })))
    setQuestionChangesPending(true)
    if (editingQuestionNo === questionNo) {
      setEditingQuestionNo(null)
      setQuestionDraft(emptyQuestion)
    }
    setErrorMessage(null)
    setSuccessMessage('Đã xóa câu khỏi bản nháp. Nhấn “Lưu câu hỏi” để ghi thay đổi lên máy chủ.')
  }

  const handleSaveQuestions = async () => {
    if (!selectedExam || selectedExam.status !== 'draft') return
    if (questions.length === 0) {
      setErrorMessage('Đề cần có ít nhất một câu hỏi.')
      return
    }
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error } = await supabase.rpc('replace_draft_exam_questions', {
        p_exam_id: selectedExam.id,
        p_questions: questions.map(({ question_no, section, question_type, content, options, correct_answer, explanation }) => ({
          question_no,
          section,
          question_type,
          content,
          options,
          correct_answer,
          explanation,
        })),
      })
      if (error) throw error
      setQuestions(await loadQuestions(selectedExam.id))
      setQuestionChangesPending(false)
      setSuccessMessage('Đã lưu câu hỏi của đề.')
    } catch (error) {
      setErrorMessage(`Không thể lưu câu hỏi: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleApprove = async () => {
    if (!selectedExam) return
    if (questionChangesPending || pdfQuestionChangesPending) {
      setErrorMessage('Hãy lưu các thay đổi câu hỏi và đáp án trước khi duyệt đề.')
      return
    }
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error } = await supabase.rpc('approve_exam', { p_exam_id: selectedExam.id })
      if (error) throw error
      await refreshExams()
      setPublishClassId(selectedExam.class_id)
      setPublishSessionId(selectedExam.source_session_id ?? '')
      setSuccessMessage('Đã duyệt đề. Tiếp theo, đặt thời gian mở và hạn nộp để phát hành cho lớp.')
    } catch (error) {
      setErrorMessage(`Không thể duyệt đề: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handlePublish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedExam || !publishClassId || !opensAt || !deadlineAt) return
    if (new Date(deadlineAt).getTime() <= Date.now()) {
      setErrorMessage('Hạn nộp phải nằm trong tương lai.')
      return
    }
    if (new Date(deadlineAt).getTime() <= new Date(opensAt).getTime()) {
      setErrorMessage('Hạn nộp phải sau thời gian mở đề.')
      return
    }
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const { error } = await supabase.rpc('publish_exam', {
        p_exam_id: selectedExam.id,
        p_class_id: publishClassId,
        p_source_session_id: publishSessionId || null,
        p_opens_at: new Date(opensAt).toISOString(),
        p_deadline_at: new Date(deadlineAt).toISOString(),
      })
      if (error) throw error
      await refreshExams()
      setSuccessMessage('Đã gắn đề vào lớp/buổi học và phát hành theo thời gian đã đặt.')
    } catch (error) {
      setErrorMessage(`Không thể mở đề: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const className = (classId: string) => {
    const classInfo = classes.find((item) => item.id === classId)
    return classInfo ? `${classInfo.name} · Khối ${classInfo.grade}` : 'Lớp đã lưu trữ'
  }

  const now = currentTime ?? 0
  const minDateTime = currentTime
    ? (() => {
        const d = new Date(currentTime)
        const pad = (n: number) => String(n).padStart(2, '0')
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
      })()
    : undefined
  const isExamClosed = (exam: ExamItem) => exam.status === 'published' && Boolean(exam.deadline_at) && new Date(exam.deadline_at as string).getTime() < now
  const isExamOpen = (exam: ExamItem) => exam.status === 'published' && !isExamClosed(exam)
  const filteredCreatedExams = exams.filter((exam) => (
    (examListFilter === 'all'
      || (examListFilter === 'draft' && exam.status === 'draft')
      || (examListFilter === 'closed' && isExamClosed(exam))
      || (examListFilter === 'open' && isExamOpen(exam)))
    && `${exam.title} ${className(exam.class_id)}`.toLocaleLowerCase('vi').includes(examSearch.trim().toLocaleLowerCase('vi'))
  ))
  useEffect(() => {
    if (showCreatedExams && filteredCreatedExams.length && !filteredCreatedExams.some((exam) => exam.id === selectedExamId)) {
      setSelectedExamId(filteredCreatedExams[0].id)
    }
  }, [examListFilter, examSearch, exams, filteredCreatedExams, selectedExamId, showCreatedExams])

  const submissionByStudent = new Map(examSubmissions.map((submission) => [submission.student_id, submission]))
  const isLateSubmission = (submission: ExamStudentResult | undefined) => Boolean(
    submission?.submitted_at && selectedExam?.deadline_at
    && new Date(submission.submitted_at).getTime() > new Date(selectedExam.deadline_at).getTime(),
  )
  const gradedCount = examSubmissions.filter((submission) => submission.status === 'graded').length
  const submittedCount = examSubmissions.filter((submission) => submission.status === 'graded' || Boolean(submission.submitted_at)).length
  const inProgressCount = examSubmissions.filter((submission) => submission.status === 'in_progress').length
  const missingCount = Math.max(0, examRoster.length - examSubmissions.length)
  const lateCount = examSubmissions.filter(isLateSubmission).length
  const scored = examSubmissions.filter((submission) => submission.status === 'graded' && submission.score !== null)
  const averageScore = scored.length ? scored.reduce((total, submission) => total + Number(submission.score), 0) / scored.length : null
  const reportRows = examRoster.map((student) => ({ student, submission: submissionByStudent.get(student.id) })).filter(({ student, submission }) => {
    const query = studentSearch.trim().toLocaleLowerCase('vi')
    const matchesQuery = !query || `${student.full_name ?? ''} ${student.email ?? ''}`.toLocaleLowerCase('vi').includes(query)
    const late = isLateSubmission(submission)
    const matchesFilter = submissionListFilter === 'all'
      || (submissionListFilter === 'graded' && submission?.status === 'graded')
      || (submissionListFilter === 'in_progress' && submission?.status === 'in_progress')
      || (submissionListFilter === 'missing' && !submission)
      || (submissionListFilter === 'late' && late)
    return matchesQuery && matchesFilter
  })
  const examFilterCounts = {
    all: exams.length,
    open: exams.filter(isExamOpen).length,
    closed: exams.filter(isExamClosed).length,
    draft: exams.filter((exam) => exam.status === 'draft').length,
  }
  const scoreBands = [
    { label: 'Xuất sắc (9–10)', count: scored.filter((item) => Number(item.score) >= 9).length, color: 'bg-emerald-500' },
    { label: 'Giỏi (8–8.9)', count: scored.filter((item) => Number(item.score) >= 8 && Number(item.score) < 9).length, color: 'bg-teal-500' },
    { label: 'Khá (6.5–7.9)', count: scored.filter((item) => Number(item.score) >= 6.5 && Number(item.score) < 8).length, color: 'bg-amber-400' },
    { label: 'Trung bình (5–6.4)', count: scored.filter((item) => Number(item.score) >= 5 && Number(item.score) < 6.5).length, color: 'bg-orange-400' },
    { label: 'Dưới trung bình', count: scored.filter((item) => Number(item.score) < 5).length, color: 'bg-rose-400' },
  ]
  const downloadExamReport = () => {
    if (!selectedExam) return
    const rows = [
      ['Họ và tên', 'Email', 'Bắt đầu', 'Điểm', 'Trạng thái'],
      ...reportRows.map(({ student, submission }) => [student.full_name ?? '', student.email ?? '', submission?.started_at ? new Date(submission.started_at).toLocaleString('vi-VN') : '', submission?.score == null ? '' : Number(submission.score).toFixed(2), !submission ? 'Chưa làm' : submission.status === 'graded' ? 'Đã chấm' : 'Đang làm']),
    ]
    const csv = '\uFEFF' + rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${selectedExam.title.replace(/[^a-z0-9À-ỹ]+/gi, '-')}-bang-diem.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (loading) return <p className="text-sm text-slate-500">Đang tải đề kiểm tra...</p>

  return (
    <div className="mx-auto max-w-7xl space-y-4 pb-6">
      {!showExamBuilder && (
      <header className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-sm backdrop-blur-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50/80 px-3 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-emerald-800">&#127793; &#272;&#7873; ki&#7875;m tra &#183; Gia s&#432;</span>
            <h1 className="mt-2 font-[var(--font-tutor-head)] text-2xl font-bold tracking-tight text-[#14532d] sm:text-3xl">&#272;&#7873; ki&#7875;m tra online <span aria-hidden="true">&#10024;</span></h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">T&#7921; so&#7841;n &#273;&#7873; ho&#7863;c t&#7843;i PDF &#273;&#7875; tr&#237;ch c&#226;u h&#7887;i, sau &#273;&#243; ph&#225;t h&#224;nh cho l&#7899;p v&#224; theo d&#245;i b&#224;i l&#224;m.</p>
          </div>
          <Link href="/gs/lop" className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 px-4 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100">Danh s&#225;ch l&#7899;p <span aria-hidden="true">&#8594;</span></Link>
        </div>
        <nav aria-label="Khu v&#7921;c &#273;&#7873; ki&#7875;m tra" className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-2">
          <button type="button" onClick={() => { setShowCreatedExams(false); setShowExamBuilder(false) }} aria-pressed={!showCreatedExams} className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold shadow-sm ${showCreatedExams ? 'border-transparent text-slate-600 hover:bg-white' : 'border-emerald-200 bg-white text-emerald-900'}`}>&#127793; &#10024; T&#7841;o &#273;&#7873; ki&#7875;m tra m&#7899;i</button>
          <button type="button" onClick={() => { setShowCreatedExams(true); setShowExamBuilder(false) }} aria-pressed={showCreatedExams} className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${showCreatedExams ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:bg-white hover:text-emerald-800'}`}>&#128203; &#272;&#7873; ki&#7875;m tra &#273;&#227; t&#7841;o <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-800">{exams.length}</span></button>
          <span className="ml-auto hidden items-center gap-1.5 px-2 text-[10px] text-slate-500 lg:inline-flex">&#128161; H&#7895; tr&#7907; tr&#237;ch xu&#7845;t nhanh t&#7915; t&#224;i li&#7879;u PDF</span>
        </nav>
      </header>
      )}

      {errorMessage && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-sm text-rose-800">{errorMessage}</div>}
      {successMessage && <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3 text-sm text-emerald-800">{successMessage}</div>}

      {!showExamBuilder && !showCreatedExams && (
      <form id="create-exam" onSubmit={handleCreateExam} className="grid scroll-mt-6 gap-x-3 gap-y-3 rounded-3xl border border-white/80 bg-white/75 p-4 shadow-sm backdrop-blur-md sm:grid-cols-2 sm:p-5 lg:grid-cols-12">
        <div className="sm:col-span-2 lg:col-span-12">
          <label htmlFor="new-exam-title" className="mb-1.5 block text-[11px] font-bold text-slate-700">&#128221; T&#234;n b&#224;i ki&#7875;m tra <span className="text-rose-500">*</span></label>
          <input id="new-exam-title" required value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="Ki&#7875;m tra 15 ph&#250;t - M&#7879;nh &#273;&#7873; & T&#7853;p h&#7907;p" className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2.5 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 sm:text-sm" />
        </div>
        <div className="sm:col-span-1 lg:col-span-4">
          <label htmlFor="new-exam-class" className="mb-1.5 block text-[11px] font-bold text-slate-700">&#127979; L&#7899;p h&#7885;c <span className="text-rose-500">*</span></label>
          <select id="new-exam-class" required value={selectedClassId} onChange={(event) => setSelectedClassId(event.target.value)} className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2.5 text-xs text-slate-700 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 sm:text-sm">
            <option value="">Ch&#7885;n l&#7899;p</option>
            {classes.filter((item) => !item.is_archived).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <div className="sm:col-span-1 lg:col-span-4">
          <label htmlFor="new-exam-session" className="mb-1.5 block text-[11px] font-bold text-slate-700">&#128218; G&#7855;n bu&#7893;i h&#7885;c <span className="font-normal text-slate-400">(t&#249;y ch&#7885;n)</span></label>
          <select id="new-exam-session" value={selectedSessionId} onChange={(event) => setSelectedSessionId(event.target.value)} className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2.5 text-xs text-slate-700 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 sm:text-sm">
            <option value="">Kh&#244;ng g&#7855;n bu&#7893;i h&#7885;c</option>
            {sessions.map((item) => <option key={item.id} value={item.id}>{item.title} &#183; {item.session_date}</option>)}
          </select>
        </div>
        <div className="sm:col-span-1 lg:col-span-2">
          <label htmlFor="new-exam-deadline" className="mb-1.5 block text-[11px] font-bold text-slate-700">&#128336; H&#7841;n ch&#7889;t n&#7897;p b&#224;i</label>
          <input id="new-exam-deadline" type="datetime-local" min={minDateTime} value={deadlineAt} onChange={(event) => setDeadlineAt(event.target.value)} className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2.5 text-xs text-slate-700 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 sm:text-sm" />
        </div>
        <div className="sm:col-span-1 lg:col-span-2">
          <label htmlFor="new-exam-duration" className="mb-1.5 block text-[11px] font-bold text-slate-700">&#9201; Th&#7901;i gian l&#224;m b&#224;i</label>
          <div className="relative"><input id="new-exam-duration" required type="number" min="1" max="300" value={duration} onChange={(event) => setDuration(event.target.value)} aria-label="Th&#7901;i gian l&#224;m b&#224;i, ph&#250;t" className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2.5 pr-14 text-xs text-slate-700 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 sm:text-sm" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">ph&#250;t</span></div>
        </div>
        <div className="flex items-end sm:col-span-1 lg:col-span-2">
          <button type="submit" disabled={saving || classes.length === 0} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm">{saving ? '\u0110ang t\u1ea1o...' : '+ T\u1ea1o \u0111\u1ec1 m\u1edbi'}</button>
        </div>
        {classes.length === 0 && <p className="text-xs text-amber-700 sm:col-span-2 lg:col-span-12">B&#7841;n c&#7847;n t&#7841;o l&#7899;p tr&#432;&#7899;c khi so&#7841;n &#273;&#7873;.</p>}
      </form>
      )}

      {showCreatedExams && (
        <section className="space-y-4 rounded-3xl border border-white/80 bg-white/75 p-4 shadow-sm backdrop-blur-md sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {([
                ['all', 'Tất cả đề'], ['open', 'Đang mở nộp bài'], ['closed', 'Đã đóng & Hoàn tất'], ['draft', 'Bản nháp đang soạn'],
              ] as Array<[ExamListFilter, string]>).map(([filter, label]) => <button key={filter} type="button" onClick={() => setExamListFilter(filter)} aria-pressed={examListFilter === filter} className={`rounded-full border px-3 py-1.5 text-[10px] font-bold transition ${examListFilter === filter ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm' : 'border-slate-100 bg-slate-50 text-slate-600 hover:bg-emerald-50'}`}>{label} ({examFilterCounts[filter]})</button>)}
            </div>
            <input value={examSearch} onChange={(event) => setExamSearch(event.target.value)} placeholder="Tìm kiếm tên đề kiểm tra, lớp..." aria-label="Tìm kiếm đề kiểm tra" className="w-full rounded-full border border-emerald-100 bg-white px-4 py-2 text-[10px] outline-none focus:border-emerald-300 sm:w-64" />
          </div>
          {filteredCreatedExams.length > 0 && <div className="flex flex-wrap gap-2 border-t border-emerald-50 pt-3">{filteredCreatedExams.map((exam) => <button key={exam.id} type="button" onClick={() => setSelectedExamId(exam.id)} aria-pressed={selectedExamId === exam.id} className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold ${selectedExamId === exam.id ? 'border-emerald-200 bg-emerald-100 text-emerald-900' : 'border-slate-100 bg-white text-slate-600 hover:bg-emerald-50'}`}>{exam.title}</button>)}</div>}
          {!filteredCreatedExams.length ? <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/30 p-10 text-center text-sm text-slate-500">Không tìm thấy đề kiểm tra phù hợp.</div> : selectedExam && <div className="space-y-4 rounded-3xl border border-emerald-200 bg-white/80 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-emerald-100 pb-4">
              <div className="flex min-w-0 items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-100 font-bold text-emerald-800">{(selectedExam.title.replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 1) || 'Đ').toLocaleUpperCase('vi')}</span><div className="min-w-0"><h2 className="font-[var(--font-tutor-head)] text-lg font-bold text-slate-800">{selectedExam.title}</h2><div className="mt-1 flex flex-wrap items-center gap-1.5"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${selectedExam.status === 'published' ? isExamClosed(selectedExam) ? 'bg-slate-100 text-slate-600' : 'bg-emerald-100 text-emerald-800' : selectedExam.status === 'approved' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}`}>{selectedExam.status === 'draft' ? 'Bản nháp' : selectedExam.status === 'approved' ? 'Đã duyệt' : isExamClosed(selectedExam) ? 'Đã đóng' : 'Đang mở nộp bài'}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">{className(selectedExam.class_id)}</span></div><p className="mt-1 text-[10px] text-slate-500">Thời gian {selectedExam.duration_minutes} phút · {questions.length} câu hỏi{selectedExam.deadline_at ? ` · Hạn nộp ${formatDate(selectedExam.deadline_at)}` : ''}</p></div></div>
              <div className="flex flex-wrap gap-2"><button type="button" onClick={downloadExamReport} className="rounded-full bg-emerald-700 px-3.5 py-2 text-[10px] font-bold text-white hover:bg-emerald-800">Tải bảng điểm CSV</button><button type="button" onClick={() => { void navigator.clipboard.writeText(`${window.location.origin}/hs/de-kiem-tra/${selectedExam.id}`).then(() => setSuccessMessage('Đã sao chép liên kết bài làm.')).catch(() => setErrorMessage('Không thể sao chép liên kết.')) }} className="rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-[10px] font-bold text-emerald-800">Sao chép link bài làm</button><button type="button" onClick={() => { setShowCreatedExams(false); setShowExamBuilder(false) }} className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[10px] font-semibold text-slate-600">Chỉnh sửa đề</button></div>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <article className="rounded-2xl border border-emerald-100 bg-emerald-50/55 p-4"><div className="flex justify-between text-[10px] font-semibold text-emerald-800"><span>Tiến độ nộp bài</span><span>{examRoster.length ? Math.round((submittedCount / examRoster.length) * 100) : 0}%</span></div><p className="mt-2 text-2xl font-bold tabular-nums text-slate-800">{submittedCount} / {examRoster.length}<span className="ml-1 text-xs font-medium text-slate-500">học sinh</span></p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-emerald-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${examRoster.length ? Math.min(100, (submittedCount / examRoster.length) * 100) : 0}%` }} /></div><p className="mt-2 text-[10px] text-slate-500">Đang làm {inProgressCount} · Chưa nộp {missingCount} · Nộp muộn {lateCount}</p></article>
              <article className="rounded-2xl border border-emerald-100 bg-white p-4"><div className="flex justify-between text-[10px] font-semibold text-slate-600"><span>Điểm trung bình lớp</span><span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-800">{scored.length ? 'Đã có điểm' : 'Chưa có điểm'}</span></div><p className="mt-2 text-2xl font-bold tabular-nums text-slate-800">{averageScore === null ? '—' : averageScore.toFixed(2)}<span className="ml-1 text-xs font-medium text-slate-500">/ 10</span></p><p className="mt-2 text-[10px] text-slate-500">{scored.length} bài đã chấm</p></article>
              <article className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4"><div className="flex justify-between text-[10px] font-semibold text-slate-600"><span>Phổ điểm học sinh</span><span>{scored.length} bài làm</span></div><div className="mt-3 space-y-2">{scoreBands.map((band) => <div key={band.label} className="grid grid-cols-[minmax(0,1fr)_2fr_auto] items-center gap-2 text-[9px] text-slate-500"><span className="truncate">{band.label}</span><span className="h-1.5 overflow-hidden rounded-full bg-slate-200"><span className={`block h-full rounded-full ${band.color}`} style={{ width: `${scored.length ? (band.count / scored.length) * 100 : 0}%` }} /></span><span>{band.count}</span></div>)}</div></article>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-50 pt-4"><div className="flex flex-wrap gap-1.5">{([
              ['all', 'Tất cả bài nộp', examSubmissions.length], ['graded', 'Đã chấm', gradedCount], ['in_progress', 'Chưa chấm', inProgressCount], ['missing', 'Chưa nộp', missingCount], ['late', 'Nộp muộn', lateCount],
            ] as Array<[SubmissionListFilter, string, number]>).map(([filter, label, count]) => <button key={filter} type="button" onClick={() => setSubmissionListFilter(filter)} aria-pressed={submissionListFilter === filter} className={`rounded-full border px-2.5 py-1 text-[9px] font-semibold ${submissionListFilter === filter ? 'border-emerald-200 bg-emerald-100 text-emerald-900' : 'border-slate-100 bg-white text-slate-500 hover:bg-emerald-50'}`}>{label} ({count})</button>)}</div><input value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Tìm kiếm theo tên học sinh..." aria-label="Tìm học sinh" className="w-full rounded-full border border-emerald-100 bg-white px-3 py-2 text-[10px] outline-none focus:border-emerald-300 sm:w-56" /></div>
            <div className="overflow-x-auto rounded-2xl border border-emerald-100"><table className="w-full min-w-[720px] border-collapse text-left text-[10px]"><thead className="bg-emerald-50/80 text-slate-600"><tr><th className="px-3 py-3 font-bold">Họ và tên học sinh</th><th className="px-3 py-3 font-bold">Thời gian nộp</th><th className="px-3 py-3 font-bold">Thời gian làm</th><th className="px-3 py-3 font-bold">Số câu đúng</th><th className="px-3 py-3 font-bold">Điểm số</th><th className="px-3 py-3 font-bold">Trạng thái</th><th className="px-3 py-3 font-bold">Thao tác</th></tr></thead><tbody className="divide-y divide-emerald-50 bg-white/80">{loadingExamReport ? <tr><td colSpan={7} className="p-8 text-center text-slate-500">Đang tải danh sách bài làm...</td></tr> : reportRows.length ? reportRows.map(({ student, submission }) => {
              const elapsed = submission ? Math.max(0, Math.round(((submission.submitted_at ? new Date(submission.submitted_at).getTime() : (currentTime ?? new Date(submission.started_at).getTime())) - new Date(submission.started_at).getTime()) / 60000)) : null
              const late = isLateSubmission(submission)
              return <tr key={student.id} className="hover:bg-emerald-50/35"><td className="px-3 py-3"><span className="flex items-center gap-2"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-100 text-[9px] font-bold text-emerald-800">{(student.full_name || student.email || '?').slice(0, 1).toLocaleUpperCase('vi')}</span><span><span className="block font-semibold text-slate-700">{student.full_name || student.email || 'Học sinh'}</span><span className="block text-[9px] text-slate-400">{student.email}</span></span></span></td><td className="px-3 py-3 text-slate-500">{submission?.submitted_at ? new Date(submission.submitted_at).toLocaleString('vi-VN') : '—'}</td><td className="px-3 py-3 text-slate-500">{elapsed === null ? '—' : elapsed >= 60 ? `${Math.floor(elapsed / 60)} giờ ${elapsed % 60} phút` : `${elapsed} phút`}</td><td className="px-3 py-3 text-slate-500">{submission ? `${Object.keys(submission.answers ?? {}).length}/${questions.length}` : '—'}</td><td className="px-3 py-3"><span className="rounded-full bg-emerald-50 px-2 py-1 font-bold text-emerald-800">{submission?.score == null ? '—' : `${Number(submission.score).toFixed(2)} / 10`}</span></td><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${!submission ? 'bg-rose-50 text-rose-700' : late ? 'bg-amber-50 text-amber-800' : submission.status === 'graded' ? 'bg-emerald-50 text-emerald-800' : 'bg-sky-50 text-sky-800'}`}>{!submission ? 'Chưa làm' : late ? 'Nộp muộn' : submission.status === 'graded' ? 'Đã chấm' : 'Đang làm'}</span></td><td className="px-3 py-3"><Link href={`/gs/de-kiem-tra/${selectedExam.id}/ket-qua`} className="whitespace-nowrap rounded-full bg-emerald-700 px-3 py-1.5 font-bold text-white hover:bg-emerald-800">{submission?.status === 'graded' ? 'Xem bài làm' : 'Chấm ngay'}</Link></td></tr>
            }) : <tr><td colSpan={7} className="p-8 text-center text-slate-500">Không có học sinh phù hợp.</td></tr>}</tbody></table></div>
          </div>}
        </section>
      )}

      {!showCreatedExams && <div id="existing-exams" className={`grid scroll-mt-6 items-start gap-4 ${showExamBuilder ? 'lg:grid-cols-1' : 'lg:grid-cols-3'}`}>
        <section className={`space-y-3 rounded-3xl border border-white/80 bg-white/75 p-4 shadow-sm backdrop-blur-md ${showExamBuilder ? 'hidden' : ''}`}>
          <h2 className="font-semibold text-slate-800">Danh sách đề ({exams.length})</h2>
          {exams.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có đề kiểm tra.</p>
          ) : exams.map((exam) => (
            <button
              key={exam.id}
              type="button"
              onClick={() => {
                setSelectedExamId(exam.id)
                setShowExamBuilder(false)
                setShowCreatedExams(false)
                if (exam.status === 'approved') {
                  setPublishClassId(exam.class_id)
                  setPublishSessionId(exam.source_session_id ?? '')
                }
                setQuestionChangesPending(false)
                setQuestionDraft(emptyQuestion)
                setEditingQuestionNo(null)
                setErrorMessage(null)
                setSuccessMessage(null)
              }}
              aria-pressed={selectedExamId === exam.id}
              className={`w-full rounded-2xl border p-3 text-left ${selectedExamId === exam.id ? 'border-emerald-300 bg-emerald-50' : 'hover:bg-slate-50'}`}
            >
              <span className="block font-semibold text-slate-800">{exam.title}</span>
              <span className="mt-1 block text-xs text-slate-500">{className(exam.class_id)} · {exam.duration_minutes} phút</span>
              <span className={`mt-2 inline-block rounded px-2 py-0.5 text-xs ${
                exam.status === 'published' ? 'bg-blue-100 text-emerald-800'
                  : exam.status === 'approved' ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
              }`}>
                {exam.status === 'published' ? 'Đang mở / đã phát hành' : exam.status === 'approved' ? 'Đã duyệt' : 'Bản nháp'}
              </span>
            </button>
          ))}
        </section>

        {selectedExam ? (
          <section className={`space-y-5 rounded-3xl border border-white/80 bg-white/75 p-4 shadow-sm backdrop-blur-md ${showExamBuilder ? 'lg:col-span-1' : 'lg:col-span-2'}`}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
              <div>
                {showExamBuilder && <p className="mb-1 text-[10px] font-bold uppercase tracking-[.12em] text-emerald-700">Thi&#7871;t l&#7853;p th&#244;ng tin &#273;&#7873; ki&#7875;m tra</p>}
                <h2 className="text-xl font-bold text-slate-800">{selectedExam.title}</h2>
                <p className="text-sm text-slate-500">{className(selectedExam.class_id)} · {selectedExam.duration_minutes} phút · {selectedExam.pdf_path ? pdfQuestionDrafts.length : questions.length}/{selectedExam.pdf_path ? 34 : 22} {selectedExam.pdf_path ? 'ô trả lời' : 'câu'}{selectedExam.source_session_id ? ` · ${sessions.find((session) => session.id === selectedExam.source_session_id)?.title ?? ''}` : ''}{selectedExam.deadline_at ? ` · Hạn nộp: ${formatDate(selectedExam.deadline_at)}` : ''}</p>
                {selectedExam.status === 'published' && (
                  <p className="mt-1 text-xs text-slate-500">Mở: {formatDate(selectedExam.opens_at)} · Hạn: {formatDate(selectedExam.deadline_at)}</p>
                )}
              </div>
              {showExamBuilder && <div className="flex flex-col items-end gap-2"><span className="rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-[10px] font-semibold text-emerald-800">Ch&#7871; &#273;&#7897;: &#272;&#7873; m&#7899;i</span><button type="button" onClick={() => setShowExamBuilder(false)} className="text-xs font-semibold text-emerald-700 underline">&#8592; Danh s&#225;ch &#273;&#7873; &#273;&#227; t&#7841;o</button></div>}
              {selectedExam.status === 'published' && (
                <Link href={`/gs/de-kiem-tra/${selectedExam.id}/ket-qua`} className="text-sm font-semibold text-emerald-700 underline">
                  Xem bài làm
                </Link>
              )}
            </div>

            {selectedExam.status === 'draft' && (
              <>
                <section className="space-y-3 rounded-lg border border-emerald-100 bg-emerald-50/70 p-4">
                  <div>
                    <h3 className="font-semibold text-emerald-900">Đề PDF</h3>
                    <p className="mt-1 text-sm text-emerald-800">
                      Tải PDF đề lên để học sinh xem khi làm bài. Không đưa đáp án vào PDF; đáp án cần nhập riêng để hệ thống chấm tự động. Tối đa 20 MB.
                    </p>
                  </div>
                  {selectedExam.pdf_path && (
                    <p className="text-sm font-medium text-green-800">
                      Đã tải lên: {selectedExam.pdf_path.split('/').pop()}
                    </p>
                  )}
                  <label className="flex min-h-36 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/35 px-4 py-5 text-center transition hover:border-emerald-400 hover:bg-emerald-50">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl border border-emerald-100 bg-white text-lg shadow-sm">&#128196;</span>
                    {extractingPdf ? 'Đang đọc và trích câu hỏi...' : saving ? 'Đang tải lên...' : selectedExam.pdf_path ? 'Thay PDF đề' : 'Chọn PDF đề'}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      disabled={saving}
                      onChange={(event) => void handleUploadPdf(event)}
                      className="sr-only"
                    />
                  </label>
                </section>

                {selectedExam.pdf_path ? (
                  <form onSubmit={handleCreatePdfAnswerKey} className="space-y-3 rounded-lg border p-4">
                    <h3 className="font-semibold text-slate-800">Đáp án để chấm online</h3>
                    <label className="block text-sm font-medium text-slate-700">
                      12 câu trắc nghiệm (A/B/C/D)
                      <textarea
                        rows={4}
                        value={multipleChoiceAnswers}
                        onChange={(event) => {
                          setMultipleChoiceAnswers(event.target.value)
                          setPdfQuestionChangesPending(true)
                        }}
                        placeholder="Ví dụ: A C B D ... (đủ 12 đáp án)"
                        className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      4 câu đúng/sai — 4 ý mỗi câu (16 đáp án)
                      <textarea
                        rows={4}
                        value={trueFalseAnswers}
                        onChange={(event) => {
                          setTrueFalseAnswers(event.target.value)
                          setPdfQuestionChangesPending(true)
                        }}
                        placeholder="Ví dụ: Đ S S Đ ... (đủ 16 đáp án; theo thứ tự a, b, c, d)"
                        className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      6 câu trả lời ngắn (mỗi câu một dòng)
                      <textarea
                        rows={6}
                        value={shortAnswers}
                        onChange={(event) => {
                          setShortAnswers(event.target.value)
                          setPdfQuestionChangesPending(true)
                        }}
                        placeholder={'Đáp án câu 17\nĐáp án câu 18\n...'}
                        className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      Lời giải (không bắt buộc, 34 dòng theo thứ tự các ô trả lời)
                      <textarea
                        rows={6}
                        value={answerSolutions}
                        onChange={(event) => {
                          setAnswerSolutions(event.target.value)
                          setPdfQuestionChangesPending(true)
                        }}
                        placeholder="Để trống nếu không cần hiển thị lời giải; mỗi dòng tương ứng một ô trả lời"
                        className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                      />
                    </label>
                    <p className="text-xs text-slate-500">
                      Tổng cộng 34 ô chấm: 12 chọn A/B/C/D, 16 ý Đúng/Sai (4 ý cho mỗi câu trong PDF), và 6 trả lời ngắn. Có thể phân cách đáp án bằng dấu cách hoặc xuống dòng. Không cần AI; lời giải là tùy chọn.
                    </p>
                    <details open={pdfQuestionChangesPending} className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
                      <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                        Rà soát nội dung đã trích ({pdfQuestionDrafts.filter((question) => question.content.trim()).length}/34 ô có nội dung)
                      </summary>
                      <p className="mt-2 text-xs text-amber-800">
                        PDF có công thức hoặc bố cục nhiều cột có thể bị trích sai. Hãy kiểm tra từng câu và phương án trước khi lưu.
                      </p>
                      <div className="mt-3 space-y-3">
                        {pdfQuestionDrafts.map((question) => (
                          <div key={question.question_no} className="space-y-2 rounded-md border bg-white p-3">
                            <p className="text-xs font-semibold text-violet-700">
                              {question.question_no <= 12
                                ? `Trắc nghiệm ${question.question_no}`
                                : question.question_no <= 28
                                  ? `Đúng/Sai · câu ${13 + Math.floor((question.question_no - 13) / 4)} · ý ${String.fromCharCode(97 + ((question.question_no - 13) % 4))}`
                                  : `Trả lời ngắn ${question.question_no - 12}`}
                            </p>
                            <textarea
                              rows={3}
                              value={question.content}
                              onChange={(event) => updatePdfQuestionDraft(question.question_no, (current) => ({
                                ...current,
                                content: event.target.value,
                              }))}
                              aria-label={`Nội dung ô trả lời ${question.question_no}`}
                              placeholder="Chưa trích được nội dung. Nhập câu hỏi hoặc ý cần trả lời."
                              className="w-full rounded-md border px-3 py-2 text-sm"
                            />
                            {question.question_type === 'multiple_choice' && (
                              <textarea
                                rows={4}
                                value={(question.options ?? []).join('\n')}
                                onChange={(event) => updatePdfQuestionDraft(question.question_no, (current) => ({
                                  ...current,
                                  options: event.target.value.split(/\r?\n/).map((option) => option.trim()).filter(Boolean),
                                }))}
                                aria-label={`Bốn lựa chọn câu ${question.question_no}`}
                                placeholder="Mỗi lựa chọn A/B/C/D trên một dòng"
                                className="w-full rounded-md border px-3 py-2 text-sm"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    </details>
                    <button type="submit" disabled={saving} className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                      {saving ? 'Đang lưu đáp án...' : 'Tạo / cập nhật đáp án'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleSaveQuestion} className="space-y-3 rounded-lg border p-4">
                    <h3 className="font-semibold text-slate-800">{editingQuestionNo ? `Sửa câu ${editingQuestionNo}` : 'Thêm câu hỏi thủ công'}</h3>
                    <div>
                      <label htmlFor="question-type" className="mb-1 block text-xs font-medium text-slate-600">Loại câu hỏi</label>
                      <select id="question-type" value={questionDraft.question_type} onChange={(event) => {
                        const question_type = event.target.value as QuestionType
                        const section: QuestionSection = question_type === 'multiple_choice' ? 'I' : question_type === 'true_false' ? 'II' : 'III'
                        setQuestionDraft((current) => ({
                          ...current,
                          section,
                          question_type,
                          options: question_type === 'true_false' ? 'Đúng\nSai' : question_type === 'short_answer' ? '' : current.options,
                          correct_answer: question_type === 'true_false' ? 'Đúng' : current.correct_answer,
                        }))
                      }} className="rounded-md border px-3 py-2 text-sm">
                        <option value="multiple_choice">Trắc nghiệm 4 lựa chọn</option>
                        <option value="true_false">Đúng / Sai</option>
                        <option value="short_answer">Trả lời ngắn</option>
                      </select>
                    </div>
                    <textarea required rows={2} value={questionDraft.content} onChange={(event) => setQuestionDraft((current) => ({ ...current, content: event.target.value }))} placeholder="Nội dung câu hỏi" className="w-full rounded-md border px-3 py-2 text-sm" />
                    {questionDraft.question_type !== 'short_answer' && (
                      <textarea rows={4} value={questionDraft.options} onChange={(event) => setQuestionDraft((current) => ({ ...current, options: event.target.value }))} placeholder="Mỗi lựa chọn một dòng (trắc nghiệm cần đúng 4 lựa chọn)" className="w-full rounded-md border px-3 py-2 text-sm" />
                    )}
                    <input required value={questionDraft.correct_answer} onChange={(event) => setQuestionDraft((current) => ({ ...current, correct_answer: event.target.value }))} placeholder="Đáp án chính xác" className="w-full rounded-md border px-3 py-2 text-sm" />
                    <textarea rows={2} value={questionDraft.explanation} onChange={(event) => setQuestionDraft((current) => ({ ...current, explanation: event.target.value }))} placeholder="Lời giải / giải thích (không bắt buộc)" className="w-full rounded-md border px-3 py-2 text-sm" />
                    <div className="flex gap-2">
                      <button type="submit" disabled={saving || (editingQuestionNo === null && questions.length >= 22)} className="rounded-md border px-3 py-2 text-sm font-medium disabled:opacity-50">{editingQuestionNo ? 'Cập nhật trong bản nháp' : 'Thêm vào bản nháp'}</button>
                      {(editingQuestionNo !== null || questionDraft.content || questionDraft.correct_answer) && <button type="button" onClick={() => { setEditingQuestionNo(null); setQuestionDraft(emptyQuestion) }} className="rounded-md border px-3 py-2 text-sm">Hủy nhập</button>}
                    </div>
                  </form>
                )}
              </>
            )}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-800">Nội dung đề</h3>
                {selectedExam.status === 'draft' && (
                  <button type="button" onClick={() => void handleSaveQuestions()} disabled={saving || questions.length === 0} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                    {saving ? 'Đang lưu...' : `Lưu ${questions.length} câu`}
                  </button>
                )}
              </div>
              {loadingQuestions ? <p className="text-sm text-slate-500">Đang tải câu hỏi...</p> : questions.length === 0 ? (
                <p className="rounded-md bg-slate-50 p-4 text-sm text-slate-500">
                  {selectedExam.pdf_path ? 'Chưa có đáp án để chấm. Nhập đáp án theo PDF ở biểu mẫu phía trên.' : 'Chưa có câu hỏi. Dùng biểu mẫu ở trên để soạn đề.'}
                </p>
              ) : (
                <ol className="space-y-3">
                  {questions.map((question) => (
                    <li key={question.id ?? question.question_no} className="rounded-2xl border border-emerald-100 bg-white/80 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-violet-700">Phần {question.section} · Câu {question.question_no}</p>
                          <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-slate-800">{question.content}</p>
                        </div>
                        {selectedExam.status === 'draft' && (
                          <div className="flex shrink-0 gap-2">
                            <button type="button" onClick={() => handleEditQuestion(question)} className="text-xs text-emerald-700 underline">Sửa</button>
                            <button type="button" onClick={() => handleDeleteQuestion(question.question_no)} className="text-xs text-red-700 underline">Xóa</button>
                          </div>
                        )}
                      </div>
                      {question.options && <ul className="mt-2 space-y-1 text-sm text-slate-600">{question.options.map((option, index) => <li key={`${question.question_no}-${index}`}>{String.fromCharCode(65 + index)}. {option}</li>)}</ul>}
                      <p className="mt-2 text-xs text-emerald-800">Đáp án: {question.correct_answer}</p>
                      {question.explanation && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-500">Lời giải: {question.explanation}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {selectedExam.status === 'draft' && (
              <button type="button" onClick={() => void handleApprove()} disabled={saving || questions.length === 0 || questionChangesPending || pdfQuestionChangesPending || editingQuestionNo !== null || Boolean(questionDraft.content.trim() || questionDraft.correct_answer.trim())} className="rounded-full bg-emerald-800 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-900 disabled:opacity-50">
                {saving ? 'Đang xử lý...' : 'Duyệt đề'}
              </button>
            )}

            {selectedExam.status === 'approved' && (
              <form onSubmit={handlePublish} className="grid gap-3 rounded-lg bg-green-50 p-4 sm:grid-cols-2 lg:grid-cols-5">
                <label className="text-xs font-semibold text-slate-700">
                  Lớp nhận đề
                  <select
                    required
                    value={publishClassId}
                    onChange={(event) => {
                      setPublishClassId(event.target.value)
                      setPublishSessionId('')
                    }}
                    className="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Chọn lớp</option>
                    {classes.filter((item) => !item.is_archived).map((item) => <option key={item.id} value={item.id}>{item.name} · Khối {item.grade}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Gắn vào buổi học (không bắt buộc)
                  <select
                    value={publishSessionId}
                    onChange={(event) => setPublishSessionId(event.target.value)}
                    disabled={!publishClassId}
                    className="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Không gắn buổi học</option>
                    {publishSessions.map((session) => <option key={session.id} value={session.id}>{session.title} · {session.session_date}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Thời điểm mở đề
                  <input required type="datetime-local" min={minDateTime} value={opensAt} onChange={(event) => setOpensAt(event.target.value)} className="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Hạn nộp
                  <input required type="datetime-local" min={opensAt || minDateTime} value={deadlineAt} onChange={(event) => setDeadlineAt(event.target.value)} className="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm" />
                </label>
                <button type="submit" disabled={saving || !publishClassId || !opensAt || !deadlineAt} className="self-end rounded-md bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  {saving ? 'Đang mở...' : 'Mở đề cho lớp'}
                </button>
              </form>
            )}
          </section>
        ) : (
          <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500 lg:col-span-2">Tạo hoặc chọn một đề ở danh sách bên trái.</div>
        )}
      </div>}
    </div>
  )
}
