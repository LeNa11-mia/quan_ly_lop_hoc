'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, BookOpen, Clock3, DoorOpen, KeyRound, Laptop, LockKeyhole, PencilLine } from 'lucide-react'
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
    <div className="student-dashboard">
      <section className="student-join-card">
        <div className="student-join-heading"><span className="student-join-icon"><DoorOpen size={19} /></span><div><h1>Tham gia lớp học mới</h1><p>Nhập mã mời lớp</p></div><span className="student-join-tip"><PencilLine size={11} /> Nhập mã lớp</span></div>
        {message && <div role="status" className={`student-feedback ${message.type}`}>{message.text}</div>}
        <form onSubmit={handleJoinClass} className="student-join-form">
          <label className="student-code-field"><LockKeyhole size={15} /><input type="text" required value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} placeholder="NHẬP MÃ MỜI (VÍ DỤ: TOAN7A-X9K2)..." /></label>
          <button type="submit" disabled={loading}><ArrowRight size={15} />{loading ? 'Đang xử lý...' : 'Tham gia'}</button>
        </form>
      </section>

      <section id="classes" className="student-classes-section">
        <div className="student-section-heading"><h2>Lớp học của tôi <span>{joinedClasses.length} lớp học</span></h2><small>Năm học 2026 - 2027</small></div>
        {fetching ? <div className="student-state-card">Đang tải danh sách lớp...</div> : classFetchError ? <div role="alert" className="student-state-card student-error"><p>{classFetchError}</p><button type="button" onClick={fetchMyClasses}>Thử tải lại</button></div> : joinedClasses.length === 0 ? <div className="student-state-card"><BookOpen size={22} /><p>Bạn chưa tham gia lớp học nào.</p><small>Nhập mã mời của gia sư ở phía trên để bắt đầu nhé.</small></div> : (
          <div className="student-classes-grid">{joinedClasses.map((cls, index) => <article key={cls.id} className={`student-class-card tone-${index % 2}`}>
            <div className="student-class-top"><div><h3>{cls.name}</h3><p className="student-grade">Khối/Lớp: {cls.grade}</p></div><span className="student-enrolled">Đã tham gia</span></div>
            <div className="student-class-meta"><div><span>Hình thức</span><b className="student-meta-pill"><i />{cls.delivery_mode === 'offline' ? 'Offline' : 'Online (Google Meet)'}</b></div>{cls.delivery_mode === 'online' && cls.meet_link && <div><span>Phòng học Meet</span><a href={cls.meet_link} target="_blank" rel="noreferrer">{cls.meet_link}<ArrowUpRight size={12} /></a></div>}<div><span>Học phí / buổi</span><b>{Number(cls.fee_per_session).toLocaleString('vi-VN')} đ</b></div><div><span>Buổi học tiếp theo</span><b className="student-meta-pill"><Clock3 size={12} />Xem lịch học</b></div></div>
            <div className="student-class-actions"><Link href={`/hs/lop/${cls.id}`}>{cls.lessons_unlocked ? 'Xem bài giảng và buổi học' : 'Xem lớp học'} <ArrowRight size={13} /></Link>{cls.delivery_mode === 'online' && cls.meet_link && <a className="student-meet-button" href={cls.meet_link} target="_blank" rel="noreferrer"><Laptop size={13} /> Vào học Meet</a>}</div>
          </article>)}</div>
        )}
      </section>
    </div>
  )
}
