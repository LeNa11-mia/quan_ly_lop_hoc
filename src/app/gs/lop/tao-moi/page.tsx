'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function CreateClassPage() {
  const router = useRouter()
  const supabase = createClient()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inviteCode, setInviteCode] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    name: 'Toán 7A',
    grade: 'Lớp 7',
    fee_per_session: 150000,
    fee_type: 'Theo buổi có mặt',
    start_date: new Date().toISOString().split('T')[0],
    is_online: true,
    meet_link: '',
  })

  // Hàm sinh mã mời lớp ngẫu nhiên (dạng TOAN7A-X9K2)
  const generateInviteCode = (className: string) => {
    const cleanName = className.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)
    const randomStr = Math.random().toString(36).substring(2, 6).toUpperCase()
    return `${cleanName || 'CLASS'}-${randomStr}`
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) throw new Error('Chưa đăng nhập')

      const code = generateInviteCode(formData.name)

      // Chèn thông tin lớp vào Supabase
      const { data: newClass, error: insertError } = await supabase
        .from('classes')
        .insert({
          tutor_id: userData.user.id,
          name: formData.name,
          grade: formData.grade,
          fee_per_session: formData.fee_per_session,
          fee_type: formData.fee_type,
          start_date: formData.start_date,
          is_online: formData.is_online,
          meet_link: formData.meet_link,
          invite_code: code,
        })
        .select()
        .single()

      if (insertError) throw insertError

      setInviteCode(code)
    } catch (err: any) {
      setError(err.message || 'Lỗi khi tạo lớp học')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-800">Tạo lớp mới</h1>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-600 rounded-lg text-sm border border-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Form nhập thông tin */}
        <form onSubmit={handleSubmit} className="md:col-span-2 bg-white p-6 rounded-xl border shadow-sm space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tên lớp</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="VD: Toán 7A"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Khối</label>
              <select
                value={formData.grade}
                onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="Lớp 6">Lớp 6</option>
                <option value="Lớp 7">Lớp 7</option>
                <option value="Lớp 8">Lớp 8</option>
                <option value="Lớp 9">Lớp 9</option>
                <option value="Lớp 10">Lớp 10</option>
                <option value="Lớp 11">Lớp 11</option>
                <option value="Lớp 12">Lớp 12</option>
              </select>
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

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Ngày bắt đầu</label>
              <input
                type="date"
                required
                value={formData.start_date}
                onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Cách tính học phí</label>
              <select
                value={formData.fee_type}
                onChange={(e) => setFormData({ ...formData, fee_type: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="Theo buổi có mặt">Theo buổi có mặt</option>
                <option value="Cố định theo tháng">Cố định theo tháng</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Link Google Meet</label>
            <input
              type="url"
              value={formData.meet_link}
              onChange={(e) => setFormData({ ...formData, meet_link: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="https://meet.google.com/abc-defg-hij"
            />
          </div>

          <div className="pt-4 flex justify-end space-x-3">
            <button
              type="button"
              onClick={() => router.push('/gs/lop')}
              className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Đang tạo...' : 'Tạo lớp'}
            </button>
          </div>
        </form>

        {/* Panel hiển thị mã mời sau khi tạo */}
        <div className="bg-white p-6 rounded-xl border shadow-sm h-fit space-y-4">
          <h2 className="font-bold text-slate-800">Mã mời lớp học</h2>
          {inviteCode ? (
            <div className="space-y-3">
              <div className="p-4 bg-blue-50 text-blue-800 font-mono font-bold text-center text-xl rounded-lg border border-blue-200">
                {inviteCode}
              </div>
              <p className="text-xs text-slate-500 text-center">Gửi mã này cho học sinh để nhập vào lớp</p>
              <button
                onClick={() => router.push('/gs/lop')}
                className="w-full py-2 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                Về danh sách lớp
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Mã mời ngẫu nhiên sẽ tự động khởi tạo sau khi bạn bấm nút "Tạo lớp".</p>
          )}
        </div>
      </div>
    </div>
  )
}