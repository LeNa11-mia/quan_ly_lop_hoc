'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

interface ClassItem {
  id: string
  name: string
  grade: string
  fee_per_session: number
  meet_link: string | null
  delivery_mode: 'online' | 'offline'
  lessons_unlocked: boolean
  invite_code: string
}

export default function StudentHomePage() {
  const supabase = createClient()
  const [inviteCode, setInviteCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [joinedClasses, setJoinedClasses] = useState<ClassItem[]>([])
  const [fetching, setFetching] = useState(true)
  const [classFetchError, setClassFetchError] = useState<string | null>(null)

  // Tải danh sách các lớp học sinh đã tham gia
  const fetchMyClasses = async () => {
    try {
      setFetching(true)
      setClassFetchError(null)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: memberships, error: membershipError } = await supabase
        .from('class_students')
        .select('class_id')
        .eq('student_id', user.id)

      if (membershipError) throw membershipError

      const classIds = (memberships ?? []).map((membership: { class_id: string }) => membership.class_id)
      if (classIds.length === 0) {
        setJoinedClasses([])
        return
      }

      const { data: classes, error: classesError } = await supabase
        .from('classes')
        .select('id, name, grade, fee_per_session, meet_link, delivery_mode, lessons_unlocked, invite_code')
        .in('id', classIds)

      if (classesError) throw classesError
      setJoinedClasses(classes ?? [])
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String(err.message)
            : String(err)
      setClassFetchError(`Không thể tải danh sách lớp học: ${errorMessage}`)
    } finally {
      setFetching(false)
    }
  }

  useEffect(() => {
    fetchMyClasses()
  }, [])

  // Xử lý khi Học sinh bấm "Tham gia lớp"
  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteCode.trim()) return

    setLoading(true)
    setMessage(null)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Vui lòng đăng nhập lại')

      // 1. Kiểm tra mã mời có tồn tại không
      const { data: classData, error: classError } = await supabase
        .from('classes')
        .select('id, name, grade, fee_per_session, meet_link, delivery_mode, lessons_unlocked, invite_code')
        .eq('invite_code', inviteCode.trim().toUpperCase())
        .single()

      if (classError || !classData) {
        throw new Error('Mã mời không chính xác hoặc lớp học không tồn tại')
      }

      // 2. Thêm Học sinh vào bảng class_students
      const { error: joinError } = await supabase
        .from('class_students')
        .insert({
          class_id: classData.id,
          student_id: user.id,
        })

      if (joinError) {
        if (joinError.code === '23505') {
          setClassFetchError(null)
          setJoinedClasses((current) =>
            current.some((joinedClass) => joinedClass.id === classData.id)
              ? current
              : [classData, ...current]
          )
          setInviteCode('')
          setMessage({ type: 'success', text: `Lớp "${classData.name}" đã có trong danh sách của bạn.` })
          return
        }
        throw joinError
      }

      setMessage({ type: 'success', text: `Tham gia thành công lớp "${classData.name}"!` })
      setInviteCode('')
      fetchMyClasses() // Cập nhật lại danh sách lớp
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Đã có lỗi xảy ra' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 p-4">
      {/* Khối Nhập mã mời */}
      <div className="bg-white p-6 rounded-xl border shadow-sm space-y-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Tham gia lớp học mới</h1>
          <p className="text-sm text-slate-500">
            Nhập mã mời được gia sư cung cấp (Ví dụ: TOAN7A-X9K2)
          </p>
        </div>

        {message && (
          <div
            className={`p-3 rounded-lg text-sm border ${
              message.type === 'success'
                ? 'bg-green-50 text-green-700 border-green-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleJoinClass} className="flex gap-3">
          <input
            type="text"
            required
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="Nhập mã mời..."
            className="flex-1 px-4 py-2.5 border rounded-lg focus:ring-2 focus:ring-green-500 outline-none uppercase font-mono tracking-wider"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition disabled:opacity-50"
          >
            {loading ? 'Đang xử lý...' : 'Tham gia'}
          </button>
        </form>
      </div>

      {/* Danh sách lớp đã tham gia */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-800">Lớp học của tôi</h2>

        {fetching ? (
          <p className="text-sm text-slate-500">Đang tải danh sách lớp...</p>
        ) : classFetchError ? (
          <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p>{classFetchError}</p>
            <button
              type="button"
              onClick={fetchMyClasses}
              className="font-medium underline underline-offset-2"
            >
              Thử tải lại
            </button>
          </div>
        ) : joinedClasses.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-300">
            <p className="text-slate-500 text-sm">Bạn chưa tham gia lớp học nào.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {joinedClasses.map((cls) => (
              <div key={cls.id} className="bg-white p-5 rounded-xl border shadow-sm space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-slate-800 text-lg">{cls.name}</h3>
                    <p className="text-xs text-slate-500">Khối/Lớp: {cls.grade}</p>
                  </div>
                  <span className="px-2.5 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded-full">
                    Đã tham gia
                  </span>
                </div>

                <div className="text-sm text-slate-600 space-y-1">
                  <p>💰 Học phí: {Number(cls.fee_per_session).toLocaleString('vi-VN')} đ/buổi</p>
                  <p>Hình thức: {cls.delivery_mode === 'offline' ? 'Offline' : 'Online'}</p>
                  {cls.delivery_mode === 'online' && cls.meet_link && (
                    <p className="truncate">
                      🔗 Meet:{' '}
                      <a
                        href={cls.meet_link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        {cls.meet_link}
                      </a>
                    </p>
                  )}
                </div>
                <Link
                  href={`/hs/lop/${cls.id}`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
                >
                  {cls.lessons_unlocked ? 'Xem bài giảng và buổi học' : 'Xem lớp học'}
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}