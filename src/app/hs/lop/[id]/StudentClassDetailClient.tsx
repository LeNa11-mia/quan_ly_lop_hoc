'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

interface Session {
  id: string
  title: string
  session_date: string
}

interface ClassData {
  id: string
  name: string
  grade: string
  fee_per_session: number
  delivery_mode: 'online' | 'offline'
  meet_link: string | null
  lessons_unlocked: boolean
}

interface Lesson {
  id: string
  title: string
  file_name: string
  file_path: string
  file_size: number
  created_at: string
}

export default function StudentClassDetailClient({ classId }: { classId: string }) {
  const supabase = createClient()

  const [classData, setClassData] = useState<ClassData | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [attendanceMap, setAttendanceMap] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [downloadingLessonId, setDownloadingLessonId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const fetchClassAndAttendance = useCallback(async () => {
    if (!classId) return
    try {
      setLoading(true)
      setErrorMessage(null)

      const { data: cls, error: classError } = await supabase
        .from('classes')
        .select('id, name, grade, fee_per_session, delivery_mode, meet_link, lessons_unlocked')
        .eq('id', classId)
        .single()
      if (classError) throw classError
      setClassData(cls)

      const { data: sessData } = await supabase
        .from('sessions')
        .select('*')
        .eq('class_id', classId)
        .order('session_date', { ascending: false })

      setSessions(sessData || [])

      if (cls.lessons_unlocked) {
        const { data: lessonData, error: lessonsError } = await supabase
          .from('class_lessons')
          .select('id, title, file_name, file_path, file_size, created_at')
          .eq('class_id', classId)
          .order('created_at', { ascending: false })
        if (lessonsError) throw lessonsError
        setLessons(lessonData || [])
      } else {
        setLessons([])
      }

      const { data: { user } } = await supabase.auth.getUser()
      if (user && sessData && sessData.length > 0) {
        const sessionIds = sessData.map((s) => s.id)
        const { data: attData } = await supabase
          .from('attendance')
          .select('session_id, status')
          .eq('student_id', user.id)
          .in('session_id', sessionIds)

        const map: Record<string, string> = {}
        attData?.forEach((item: any) => {
          map[item.session_id] = item.status
        })
        setAttendanceMap(map)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      console.error('Lỗi tải dữ liệu:', message)
      setErrorMessage(`Không thể tải dữ liệu lớp học: ${message}`)
    } finally {
      setLoading(false)
    }
  }, [classId, supabase])

  useEffect(() => {
    fetchClassAndAttendance()
  }, [fetchClassAndAttendance])

  const handleDownloadLesson = async (lesson: Lesson) => {
    setDownloadingLessonId(lesson.id)
    setErrorMessage(null)

    try {
      const { data, error } = await supabase.storage
        .from('class-lessons')
        .download(lesson.file_path)
      if (error) throw error

      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = lesson.file_name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setErrorMessage(`Không thể tải tài liệu: ${message}`)
    } finally {
      setDownloadingLessonId(null)
    }
  }

  const renderStatusBadge = (status?: string) => {
    switch (status) {
      case 'present':
        return <span className="px-2.5 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full">✅ Có mặt</span>
      case 'absent':
        return <span className="px-2.5 py-1 bg-red-100 text-red-700 text-xs font-bold rounded-full">❌ Vắng</span>
      case 'late':
        return <span className="px-2.5 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full">⚠️ Đi muộn</span>
      default:
        return <span className="px-2.5 py-1 bg-slate-100 text-slate-500 text-xs font-medium rounded-full">Chưa điểm danh</span>
    }
  }

  if (loading) return <div className="p-6 text-slate-500">Đang tải lịch học...</div>
  if (!classData) return <div className="p-6 text-red-500">Không tìm thấy thông tin lớp học.</div>

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-6">
      <div className="flex justify-between items-start bg-white p-6 rounded-xl border shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{classData.name}</h1>
          <p className="text-sm text-slate-500 mt-1">Lớp {classData.grade} • Học phí: {Number(classData.fee_per_session).toLocaleString('vi-VN')} đ/buổi</p>
          <p className="text-sm text-slate-600 mt-2">
            Hình thức học: <span className="font-medium">{classData.delivery_mode === 'offline' ? 'Offline' : 'Online'}</span>
          </p>
          {classData.delivery_mode === 'online' && classData.meet_link && (
            <a
              href={classData.meet_link}
              target="_blank"
              rel="noreferrer"
              className="inline-block mt-1 text-sm text-blue-600 hover:underline"
            >
              Tham gia Google Meet
            </a>
          )}
        </div>
        <Link href="/hs/trang-chu" className="text-sm text-slate-600 hover:text-slate-900 underline">
          ← Danh sách lớp
        </Link>
      </div>

      {errorMessage && (
        <div role="alert" className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
          {errorMessage}
        </div>
      )}

      <div className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
        <div>
          <h2 className="font-bold text-slate-800 text-lg">Tài liệu và bài giảng</h2>
          <p className="text-sm text-slate-500">
            {classData.lessons_unlocked
              ? 'Tài liệu dành riêng cho lớp học này.'
              : 'Gia sư chưa mở khóa tài liệu cho lớp này.'}
          </p>
        </div>
        {!classData.lessons_unlocked ? (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
            Bài giảng đang được khóa. Bạn sẽ thấy tài liệu tại đây khi gia sư mở khóa.
          </p>
        ) : lessons.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có tài liệu nào được đăng cho lớp.</p>
        ) : (
          <ul className="divide-y">
            {lessons.map((lesson) => (
              <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 break-words">{lesson.title}</p>
                  <p className="text-xs text-slate-500">
                    {lesson.file_name} · {(lesson.file_size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadLesson(lesson)}
                  disabled={downloadingLessonId === lesson.id}
                  className="px-3 py-1.5 border text-sm rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  {downloadingLessonId === lesson.id ? 'Đang tải...' : 'Tải tài liệu'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
        <h2 className="font-bold text-slate-800 text-lg">Danh sách buổi học & Điểm danh</h2>
        {sessions.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">Lớp học chưa có buổi học nào.</p>
        ) : (
          <div className="space-y-3">
            {sessions.map((s) => (
              <div key={s.id} className="p-4 border rounded-lg flex justify-between items-center bg-slate-50">
                <div>
                  <h3 className="font-semibold text-slate-800 text-sm">{s.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">📅 Ngày: {s.session_date}</p>
                </div>
                <div>{renderStatusBadge(attendanceMap[s.id])}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}