'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function TutorSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/dang-nhap')
  }

  const navItems = [
    { label: 'Trang chủ', href: '/gs/dashboard' },
    { label: 'Lớp học', href: '/gs/lop' },
  ]

  return (
    <aside className="w-64 bg-white border-r min-h-screen p-4 flex flex-col justify-between">
      <div className="space-y-6">
        <div className="px-2">
          <h2 className="font-bold text-lg text-slate-800">Quản lý Gia sư</h2>
          <p className="text-xs text-slate-400">Tutor Management</p>
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/gs/dashboard' && pathname.startsWith(item.href))
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block px-3 py-2 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-50 text-blue-600 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
      </div>
      <button
        onClick={handleLogout}
        className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition"
      >
        🚪 Đăng xuất
      </button>
    </aside>
  )
}