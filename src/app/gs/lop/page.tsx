'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export default function ClassListPage() {
  const [classes, setClasses] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  useEffect(() => {
    async function fetchClasses() {
      const { data: userData } = await supabase.auth.getUser()
      if (userData.user) {
        const { data } = await supabase
          .from('classes')
          .select('*')
          .eq('tutor_id', userData.user.id)
          .order('created_at', { ascending: false })

        if (data) setClasses(data)
      }
      setLoading(false)
    }
    fetchClasses()
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Quản lý lớp học</h1>
          <p className="text-sm text-slate-500">Danh sách các lớp học hiện tại của bạn</p>
        </div>
        <Link
          href="/gs/lop/tao-moi"
          className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition"
        >
          + Tạo lớp mới
        </Link>
      </div>

      {loading ? (
        <div className="text-slate-500 text-sm">Đang tải danh sách lớp...</div>
      ) : classes.length === 0 ? (
        <div className="bg-white p-8 rounded-xl border text-center space-y-3">
          <p className="text-slate-500">Bạn chưa có lớp học nào.</p>
          <Link
            href="/gs/lop/tao-moi"
            className="inline-block px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg"
          >
            Tạo lớp đầu tiên ngay
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((item) => (
            <div key={item.id} className="bg-white p-5 rounded-xl border shadow-sm space-y-3">
              <div className="flex justify-between items-start">
                <h3 className="font-bold text-lg text-slate-800">{item.name}</h3>
                <span className="text-xs bg-blue-50 text-blue-600 font-semibold px-2.5 py-1 rounded-md">
                  {item.grade}
                </span>
              </div>
              <div className="text-xs text-slate-500 space-y-1">
                <p>Mã mời: <strong className="font-mono text-slate-700">{item.invite_code}</strong></p>
                <p>Học phí: {item.fee_per_session.toLocaleString('vi-VN')} đ/buổi</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}