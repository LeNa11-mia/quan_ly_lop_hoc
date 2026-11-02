'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

interface ClassData {
  id: string
  name: string
  grade: string
  invite_code: string
  fee_per_session: number
  delivery_mode: 'online' | 'offline'
  meet_link: string | null
  lessons_unlocked: boolean
}

interface Student {
  id: string
  full_name: string
  email: string
}

interface Lesson {
  id: string
  title: string
  file_name: string
  file_path: string
  file_size: number
  created_at: string
}

interface Session {
  id: string
  title: string
  session_date: string
  start_time: string | null
  note: string | null
}

export default function ClassDetailClient({ classId }: { classId: string }) {
  const supabase = createClient()

  const [classData, setClassData] = useState<ClassData | null>(null)
  const [students, setStudents] = useState<Student[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [loading, setLoading] = useState(true)
  const [deliveryMode, setDeliveryMode] = useState<'online' | 'offline'>('online')
  const [meetLink, setMeetLink] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)
  const [savingUnlock, setSavingUnlock] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [lessonTitle, setLessonTitle] = useState('')
  const [uploadingLesson, setUploadingLesson] = useState(false)
  const [deletingLessonId, setDeletingLessonId] = useState<string | null>(null)
  const [downloadingLessonId, setDownloadingLessonId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Form tạo buổi học
  const [newSessionTitle, setNewSessionTitle] = useState('')
  const [newSessionDate, setNewSessionDate] = useState('')
  const [creatingSession, setCreatingSession] = useState(false)

  // Điểm danh
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [attendanceData, setAttendanceData] = useState<Record<string, 'present' | 'absent' | 'late'>>({})
  const [savingAttendance, setSavingAttendance] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    setNewSessionDate(new Date().toISOString().split('T')[0])
  }, [])

  // Tải thông tin lớp, danh sách học sinh và danh sách buổi học
  const fetchClassInfo = useCallback(async () => {
    if (!classId) return
    try {
      setLoading(true)

      const { data: cls, error: classError } = await supabase
        .from('classes')
        .select('*')
        .eq('id', classId)
        .single()
      if (classError) throw classError
      setClassData(cls)
      setDeliveryMode(cls.delivery_mode ?? 'online')
      setMeetLink(cls.meet_link ?? '')

      const { data: lessonData, error: lessonError } = await supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
      if (lessonError) throw lessonError
      setLessons(lessonData || [])

      const { data: stdData } = await supabase
        .from('class_students')
        .select('student_id, profiles:student_id (id, full_name, email)')
        .eq('class_id', classId)

      if (stdData) {
        const stdList = stdData.map((item: any) => ({
          id: item.profiles?.id || item.student_id,
          full_name: item.profiles?.full_name || 'Học sinh',
          email: item.profiles?.email || '',
        }))
        setStudents(stdList)
      }

      const { data: sessData } = await supabase
        .from('sessions')
        .select('*')
        .eq('class_id', classId)
        .order('session_date', { ascending: false })

      setSessions(sessData || [])
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      console.error('Lỗi tải thông tin lớp:', message)
      setMsg(`Lỗi tải dữ liệu lớp học: ${message}`)
    } finally {
      setLoading(false)
    }
  }, [classId, supabase])

  useEffect(() => {
    fetchClassInfo()
  }, [fetchClassInfo])

  const handleSaveClassSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSettings(true)
    setMsg(null)

    try {
      const { data, error } = await supabase
        .from('classes')
        .update({
          delivery_mode: deliveryMode,
          meet_link: meetLink.trim() || null,
        })
        .eq('id', classId)
        .select('*')
        .single()

      if (error) throw error
      setClassData(data)
      setMsg('Đã cập nhật hình thức học và link Google Meet.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setMsg(`Lỗi cập nhật thông tin lớp: ${message}`)
    } finally {
      setSavingSettings(false)
    }
  }

  const handleToggleLessons = async () => {
    if (!classData) return
    const nextUnlocked = !classData.lessons_unlocked
    setSavingUnlock(true)
    setMsg(null)

    try {
      const { error } = await supabase
        .from('classes')
        .update({ lessons_unlocked: nextUnlocked })
        .eq('id', classId)

      if (error) throw error
      setClassData({ ...classData, lessons_unlocked: nextUnlocked })
      setMsg(nextUnlocked ? 'Đã mở khóa bài giảng cho học sinh trong lớp.' : 'Đã khóa bài giảng.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setMsg(`Lỗi thay đổi trạng thái mở khóa: ${message}`)
    } finally {
      setSavingUnlock(false)
    }
  }

  const handleUploadLesson = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile) {
      setMsg('Vui lòng chọn tài liệu cần tải lên.')
      return
    }
    if (selectedFile.size > 25 * 1024 * 1024) {
      setMsg('Mỗi tài liệu không được vượt quá 25 MB.')
      return
    }

    setUploadingLesson(true)
    setMsg(null)
    const filePath = `${classId}/${crypto.randomUUID()}-${selectedFile.name.replace(/[^\w.-]+/g, '-')}`

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Vui lòng đăng nhập lại.')

      const { error: uploadError } = await supabase.storage
        .from('class-lessons')
        .upload(filePath, selectedFile, { contentType: selectedFile.type || undefined })
      if (uploadError) throw uploadError

      const { error: lessonError } = await supabase.from('class_lessons').insert({
        class_id: classId,
        title: lessonTitle.trim() || selectedFile.name,
        file_name: selectedFile.name,
        file_path: filePath,
        content_type: selectedFile.type || null,
        file_size: selectedFile.size,
        uploaded_by: userData.user.id,
      })

      if (lessonError) {
        const { error: cleanupError } = await supabase.storage
          .from('class-lessons')
          .remove([filePath])
        if (cleanupError) {
          console.error('Không thể dọn tệp tải lên chưa được lưu:', cleanupError.message)
        }
        throw lessonError
      }

      const { data, error: refreshError } = await supabase
        .from('class_lessons')
        .select('id, title, file_name, file_path, file_size, created_at')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })
      if (refreshError) throw refreshError

      setLessons(data || [])
      setSelectedFile(null)
      setLessonTitle('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      setMsg('Đã tải tài liệu lên lớp học.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setMsg(`Lỗi tải tài liệu: ${message}`)
    } finally {
      setUploadingLesson(false)
    }
  }

  const handleDownloadLesson = async (lesson: Lesson) => {
    setDownloadingLessonId(lesson.id)
    setMsg(null)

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
      setMsg(`Lỗi tải tài liệu về: ${message}`)
    } finally {
      setDownloadingLessonId(null)
    }
  }

  const handleDeleteLesson = async (lesson: Lesson) => {
    setDeletingLessonId(lesson.id)
    setMsg(null)

    try {
      const { error: fileError } = await supabase.storage
        .from('class-lessons')
        .remove([lesson.file_path])
      if (fileError) throw fileError

      const { error: lessonError } = await supabase
        .from('class_lessons')
        .delete()
        .eq('id', lesson.id)
      if (lessonError) throw lessonError

      setLessons((current) => current.filter((item) => item.id !== lesson.id))
      setMsg('Đã xóa tài liệu khỏi lớp.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setMsg(`Lỗi xóa tài liệu: ${message}`)
    } finally {
      setDeletingLessonId(null)
    }
  }

  // Tạo buổi học mới
  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSessionTitle.trim() || !classId) return

    setCreatingSession(true)
    setMsg(null)

    try {
      const { error } = await supabase.from('sessions').insert({
        class_id: classId,
        title: newSessionTitle,
        session_date: newSessionDate,
      })

      if (error) throw error

      setNewSessionTitle('')
      setMsg('Đã tạo buổi học thành công!')
      fetchClassInfo()
    } catch (err: any) {
      setMsg(`Lỗi: ${err.message}`)
    } finally {
      setCreatingSession(false)
    }
  }

  // Mở bảng điểm danh
  const handleOpenAttendance = async (sessionId: string) => {
    setActiveSessionId(sessionId)
    setMsg(null)

    const { data } = await supabase
      .from('attendance')
      .select('student_id, status')
      .eq('session_id', sessionId)

    const initialMap: Record<string, 'present' | 'absent' | 'late'> = {}
    students.forEach((s) => {
      initialMap[s.id] = 'present'
    })

    if (data) {
      data.forEach((item: any) => {
        initialMap[item.student_id] = item.status
      })
    }

    setAttendanceData(initialMap)
  }

  // Lưu kết quả điểm danh
  const handleSaveAttendance = async () => {
    if (!activeSessionId) return
    setSavingAttendance(true)
    setMsg(null)

    try {
      const records = Object.entries(attendanceData).map(([student_id, status]) => ({
        session_id: activeSessionId,
        student_id,
        status,
      }))

      const { error } = await supabase
        .from('attendance')
        .upsert(records, { onConflict: 'session_id,student_id' })

      if (error) throw error

      setMsg('Đã lưu dữ liệu điểm danh thành công!')
      setActiveSessionId(null)
    } catch (err: any) {
      setMsg(`Lỗi lưu điểm danh: ${err.message}`)
    } finally {
      setSavingAttendance(false)
    }
  }

  if (loading) {
    return <div className="p-6 text-slate-500">Đang tải dữ liệu lớp học...</div>
  }

  if (!classData) {
    return <div className="p-6 text-red-500">Lớp học không tồn tại hoặc bạn không có quyền truy cập.</div>
  }

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-6">
      <div className="flex justify-between items-start bg-white p-6 rounded-xl border shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-800">{classData.name}</h1>
            <span className="px-3 py-1 bg-blue-100 text-blue-700 font-semibold text-xs rounded-full">
              Khối {classData.grade}
            </span>
          </div>
          <p className="text-sm text-slate-500">
            Mã mời học sinh: <code className="font-mono font-bold text-blue-600 bg-slate-100 px-2 py-0.5 rounded">{classData.invite_code}</code>
          </p>
          <p className="text-sm text-slate-600">
            💰 Học phí: {Number(classData.fee_per_session).toLocaleString('vi-VN')} đ/buổi
          </p>
        </div>
        <Link href="/gs/lop" className="text-sm text-slate-600 hover:text-slate-900 underline">
          ← Danh sách lớp
        </Link>
      </div>

      {msg && (
        <div className="p-3 bg-blue-50 text-blue-700 text-sm rounded-lg border border-blue-200">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div id="lesson-materials" className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-slate-800 text-lg">Mở khóa bài giảng</h2>
                <p className="text-sm text-slate-500">
                  Học sinh trong lớp {classData.lessons_unlocked ? 'đang xem được' : 'chưa xem được'} tài liệu.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleLessons}
                disabled={savingUnlock}
                aria-pressed={classData.lessons_unlocked}
                className={`shrink-0 px-4 py-2 text-sm font-semibold rounded-lg transition disabled:opacity-50 ${
                  classData.lessons_unlocked
                    ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                    : 'bg-green-600 text-white hover:bg-green-700'
                }`}
              >
                {savingUnlock
                  ? 'Đang lưu...'
                  : classData.lessons_unlocked
                  ? '🔒 Khóa lại'
                  : '🔓 Mở khóa'}
              </button>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
            <h2 className="font-bold text-slate-800 text-lg">Hình thức học</h2>
            <form onSubmit={handleSaveClassSettings} className="space-y-3">
              <div className="flex flex-wrap gap-3">
                {(['online', 'offline'] as const).map((mode) => (
                  <label
                    key={mode}
                    className={`flex items-center gap-2 px-4 py-2 border rounded-lg cursor-pointer ${
                      deliveryMode === mode
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryMode"
                      value={mode}
                      checked={deliveryMode === mode}
                      onChange={() => setDeliveryMode(mode)}
                    />
                    {mode === 'online' ? 'Online' : 'Offline'}
                  </label>
                ))}
              </div>
              <label className="block space-y-1">
                <span className="text-sm font-medium text-slate-700">Link Google Meet</span>
                <input
                  type="url"
                  value={meetLink}
                  onChange={(e) => setMeetLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
              >
                {savingSettings ? 'Đang lưu...' : 'Lưu thông tin lớp'}
              </button>
            </form>
          </div>

          <div className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
            <div>
              <h2 className="font-bold text-slate-800 text-lg">Tài liệu và bài giảng</h2>
              <p className="text-sm text-slate-500">
                Tài liệu chỉ thuộc lớp này, tối đa 25 MB mỗi tệp.
              </p>
            </div>
            <form onSubmit={handleUploadLesson} className="space-y-3">
              <input
                type="text"
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Tên bài giảng (không bắt buộc)"
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <input
                ref={fileInputRef}
                type="file"
                required
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="w-full text-sm text-slate-600 file:mr-3 file:px-3 file:py-2 file:border file:rounded-lg file:bg-slate-50"
              />
              <button
                type="submit"
                disabled={uploadingLesson || !selectedFile}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
              >
                {uploadingLesson ? 'Đang tải lên...' : 'Tải tài liệu lên'}
              </button>
            </form>
            {lessons.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có tài liệu nào trong lớp.</p>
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
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadLesson(lesson)}
                        disabled={downloadingLessonId === lesson.id}
                        className="px-3 py-1.5 border text-sm rounded-lg hover:bg-slate-50 disabled:opacity-50"
                      >
                        {downloadingLessonId === lesson.id ? 'Đang tải...' : 'Tải xuống'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLesson(lesson)}
                        disabled={deletingLessonId === lesson.id}
                        className="px-3 py-1.5 border border-red-200 text-red-600 text-sm rounded-lg hover:bg-red-50 disabled:opacity-50"
                      >
                        {deletingLessonId === lesson.id ? 'Đang xóa...' : 'Xóa'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
            <h2 className="font-bold text-slate-800 text-lg">Tạo buổi học mới</h2>
            <form onSubmit={handleCreateSession} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Tên/Nội dung (Ví dụ: Buổi 1 - Hàm số)"
                value={newSessionTitle}
                onChange={(e) => setNewSessionTitle(e.target.value)}
                className="md:col-span-2 px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <input
                type="date"
                required
                value={newSessionDate}
                onChange={(e) => setNewSessionDate(e.target.value)}
                className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <button
                type="submit"
                disabled={creatingSession}
                className="md:col-span-3 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
              >
                {creatingSession ? 'Đang lưu...' : '+ Thêm buổi học'}
              </button>
            </form>
          </div>

          <div className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
            <h2 className="font-bold text-slate-800 text-lg">Lịch sử các buổi học ({sessions.length})</h2>
            {sessions.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">Chưa có buổi học nào được tạo.</p>
            ) : (
              <div className="space-y-3">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 border rounded-lg flex justify-between items-center bg-slate-50 hover:bg-white transition"
                  >
                    <div>
                      <h3 className="font-bold text-slate-800">{s.title}</h3>
                      <p className="text-xs text-slate-500">📅 Ngày dạy: {s.session_date}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/gs/lop/${classId}/buoi-hoc/${s.id}`}
                        className="px-3 py-1.5 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-white transition"
                      >
                        Mở buổi học
                      </Link>
                      <button
                        onClick={() => handleOpenAttendance(s.id)}
                        className="px-4 py-1.5 bg-green-600 text-white text-xs font-semibold rounded-lg hover:bg-green-700 transition"
                      >
                        {activeSessionId === s.id ? 'Đang mở' : 'Điểm danh'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          {activeSessionId ? (
            <div className="bg-white p-5 rounded-xl border-2 border-green-500 shadow-md space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="font-bold text-slate-800 text-lg">Điểm danh buổi học</h2>
                <button
                  onClick={() => setActiveSessionId(null)}
                  className="text-xs text-slate-400 hover:text-slate-600"
                >
                  ✕ Đóng
                </button>
              </div>

              {students.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có học sinh nào trong lớp.</p>
              ) : (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {students.map((std) => (
                    <div key={std.id} className="p-3 border rounded-lg space-y-2 bg-slate-50">
                      <p className="font-semibold text-slate-800 text-sm">{std.full_name}</p>
                      <div className="flex gap-2">
                        {(['present', 'absent', 'late'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              setAttendanceData((prev) => ({ ...prev, [std.id]: st }))
                            }
                            className={`flex-1 py-1 text-xs font-medium rounded border transition ${
                              attendanceData[std.id] === st
                                ? st === 'present'
                                  ? 'bg-green-600 text-white border-green-600'
                                  : st === 'absent'
                                  ? 'bg-red-600 text-white border-red-600'
                                  : 'bg-amber-500 text-white border-amber-500'
                                : 'bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {st === 'present' ? 'Có mặt' : st === 'absent' ? 'Vắng' : 'Đi muộn'}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={handleSaveAttendance}
                disabled={savingAttendance || students.length === 0}
                className="w-full py-2.5 bg-green-600 text-white font-medium text-sm rounded-lg hover:bg-green-700 transition disabled:opacity-50"
              >
                {savingAttendance ? 'Đang lưu...' : 'Lưu kết quả điểm danh'}
              </button>
            </div>
          ) : (
            <div className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
              <h2 className="font-bold text-slate-800 text-lg">
                Học sinh trong lớp ({students.length})
              </h2>
              {students.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có học sinh nào nhập mã mời vào lớp.</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {students.map((std, idx) => (
                    <div key={std.id} className="p-2.5 border rounded-lg flex items-center gap-3">
                      <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center">
                        {idx + 1}
                      </div>
                      <div className="truncate">
                        <p className="font-medium text-slate-800 text-sm truncate">{std.full_name}</p>
                        <p className="text-xs text-slate-400 truncate">{std.email}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}