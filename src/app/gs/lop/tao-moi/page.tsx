'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export default function CreateClassPage() {
  const router = useRouter()
  const supabase = createClient()

  const [formData, setFormData] = useState({
    name: '',
    grade: '',
    fee_per_session: 150000,
    fee_type: 'Theo buổi có mặt',
    start_date: '', // Đặt chuỗi rỗng để tránh lỗi Prerender mismatch
    is_online: true,
    meet_link: '',
  })

  const [loading, setLoading] = useState(false)
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Cập nhật ngày bắt đầu trên Client sau khi Component mount
  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      start_date: new Date().toISOString().split('T')[0],
    }))
  }, [])

  // Hàm sinh mã mời ngẫu nhiên
  const generateInviteCode = (className: string) => {
    const prefix = className
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 6) || 'CLASS'
    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase()
    return `${prefix}-${randomSuffix}`
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Vui lòng đăng nhập lại')

      const inviteCode = generateInviteCode(formData.name)

      const { error: insertError } = await supabase.from('classes').insert({
        tutor_id: user.id,
        name: formData.name,
        grade: formData.grade,
        fee_per_session: Number(formData.fee_per_session),
        fee_type: formData.fee_type,
        start_date: formData.start_date || new Date().toISOString().split('T')[0],
        is_online: formData.is_online,
        meet_link: formData.meet_link,
        invite_code: inviteCode,
      })

      if (insertError) throw insertError

      setCreatedInviteCode(inviteCode)
    } catch (err: any) {
      setError(err.message || 'Đã có lỗi xảy ra khi tạo lớp')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Tạo lớp học mới</h1>
          <p className="text-sm text-slate-500">Tạo lớp và nhận mã mời dành cho học sinh</p>
        </div>
        <Link
          href="/gs/lop"
          className="text-sm text-slate-600 hover:text-slate-900 underline"
        >
          ← Quay lại danh sách
        </Link>
      </div>

      {error && (
        <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-200">
          {error}
        </div>
      )}

      {createdInviteCode ? (
        <div className="bg-green-50 border border-green-200 p-6 rounded-xl text-center space-y-4">
          <div className="text-4xl">🎉</div>
          <h2 className="text-xl font-bold text-green-800">Tạo lớp học thành công!</h2>
          <p className="text-sm text-green-700">Hãy gửi mã mời này cho học sinh để tham gia lớp:</p>
          <div className="inline-block bg-white px-6 py-3 rounded-lg border-2 border-green-500 font-mono text-2xl font-bold tracking-wider text-green-800 select-all">
            {createdInviteCode}
          </div>
          <div className="pt-2 flex justify-center gap-3">
            <button
              onClick={() => {
                setCreatedInviteCode(null)
                setFormData({
                  name: '',
                  grade: '',
                  fee_per_session: 150000,
                  fee_type: 'Theo buổi có mặt',
                  start_date: new Date().toISOString().split('T')[0],
                  is_online: true,
                  meet_link: '',
                })
              }}
              className="px-4 py-2 bg-white text-slate-700 text-sm font-medium rounded-lg border hover:bg-slate-50"
            >
              Tạo lớp khác
            </button>
            <Link
              href="/gs/lop"
              className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition"
            >
              Xem danh sách lớp
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl border shadow-sm space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tên lớp học</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Ví dụ: Toán 7A"
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Khối / Lớp</label>
              <input
                type="text"
                required
                value={formData.grade}
                onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                placeholder="Ví dụ: Lớp 7"
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Học phí / buổi (đ)</label>
              <input
                type="number"
                required
                value={formData.fee_per_session}
                onChange={(e) => setFormData({ ...formData, fee_per_session: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Link Google Meet (nếu có)</label>
            <input
              type="url"
              value={formData.meet_link}
              onChange={(e) => setFormData({ ...formData, meet_link: e.target.value })}
              placeholder="https://meet.google.com/xyz-abc-def"
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
          >
            {loading ? 'Đang tạo lớp...' : 'Tạo lớp ngay'}
          </button>
        </form>
      )}
    </div>
  )
}