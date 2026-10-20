'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function StudentNav() {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/dang-nhap')
  }

  const navItems = [
    { label: 'Trang chủ', href: '/hs/trang-chu', icon: '🏠' },
    { label: 'Vào lớp', href: '/hs/vao-lop', icon: '➕' },
  ]

  return (
    <>
      <header className="bg-white border-b px-4 py-3 flex justify-between items-center sticky top-0 z-10 shadow-sm">
        <h1 className="font-bold text-lg text-green-700">Học Sinh</h1>
        <button
          onClick={handleLogout}
          className="text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition"
        >
          Đăng xuất
        </button>
      </header>

      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t flex justify-around py-2 z-10 shadow-lg">
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center text-xs font-medium py-1 px-4 rounded-lg transition ${
                isActive ? 'text-green-600' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </>
  )
}