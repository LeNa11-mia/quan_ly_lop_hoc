'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

interface ClassForm {
  name: string
  grade: string
  feePerSession: string
  meetLink: string
}

function generateInviteCode(className: string) {
  const prefix = className
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'CLASS'

  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
  return `${prefix}-${suffix}`
}

export default function CreateClassPage() {
  const router = useRouter()
  const supabase = createClient()
  const [form, setForm] = useState<ClassForm>({
    name: '',
    grade: '',
    feePerSession: '150000',
    meetLink: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')

      const { data: createdClass, error: insertError } = await supabase
        .from('classes')
        .insert({
          tutor_id: userData.user.id,
          name: form.name.trim(),
          grade: form.grade.trim(),
          fee_per_session: Number(form.feePerSession),
          fee_type: 'Theo buổi có mặt',
          start_date: new Date().toISOString().slice(0, 10),
          is_online: true,
          meet_link: form.meetLink.trim() || null,
          invite_code: generateInviteCode(form.name),
        })
        .select('id')
        .single()

      if (insertError) throw insertError
      if (!createdClass) throw new Error('Lớp chưa được tạo. Vui lòng thử lại.')

      router.push(`/gs/lop/${createdClass.id}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định'
      setError(`Không thể tạo lớp: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Tạo lớp học mới</h1>
          <p className="text-sm text-slate-500">Điền thông tin lớp để bắt đầu quản lý học sinh.</p>
        </div>
        <Link href="/gs/lop" className="shrink-0 text-sm text-slate-600 hover:text-slate-900 underline">
          ← Danh sách lớp
        </Link>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl border shadow-sm space-y-4">
        <div>
          <label htmlFor="class-name" className="block text-sm font-medium text-slate-700 mb-1">
            Tên lớp học
          </label>
          <input
            id="class-name"
            type="text"
            required
            maxLength={100}
            value={form.name}
            onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))}
            placeholder="Ví dụ: Toán 7A"
            className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="class-grade" className="block text-sm font-medium text-slate-700 mb-1">
              Khối / Lớp
            </label>
            <input
              id="class-grade"
              type="text"
              required
              maxLength={50}
              value={form.grade}
              onChange={(e) => setForm((current) => ({ ...current, grade: e.target.value }))}
              placeholder="Ví dụ: Lớp 7"
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div>
            <label htmlFor="class-fee" className="block text-sm font-medium text-slate-700 mb-1">
              Học phí / buổi (đ)
            </label>
            <input
              id="class-fee"
              type="number"
              required
              min="0"
              step="1000"
              value={form.feePerSession}
              onChange={(e) => setForm((current) => ({ ...current, feePerSession: e.target.value }))}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="class-meet-link" className="block text-sm font-medium text-slate-700 mb-1">
            Link Google Meet (không bắt buộc)
          </label>
          <input
            id="class-meet-link"
            type="url"
            value={form.meetLink}
            onChange={(e) => setForm((current) => ({ ...current, meetLink: e.target.value }))}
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
    </div>
  )
}
