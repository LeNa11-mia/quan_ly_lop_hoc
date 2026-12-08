'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { BookOpen, ClipboardList, Home, LogOut, PanelsTopLeft, Sprout } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

const navItems = [
  { label: 'Tổng quan', shortLabel: 'Tổng quan', href: '/gs/dashboard', icon: Home },
  { label: 'Lớp học', shortLabel: 'Lớp học', href: '/gs/lop', icon: PanelsTopLeft },
  { label: 'Giáo trình mẫu', shortLabel: 'Giáo trình', href: '/gs/giao-trinh', icon: BookOpen },
  { label: 'Đề kiểm tra', shortLabel: 'Đề thi', href: '/gs/de-kiem-tra', icon: ClipboardList },
]

export default function TutorSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [displayName, setDisplayName] = useState('Gia sư')

  useEffect(() => {
    let cancelled = false
    void supabase.auth.getUser().then(({ data }) => {
      if (cancelled || !data.user) return
      const fullName = data.user.user_metadata?.full_name
      setDisplayName(
        typeof fullName === 'string' && fullName.trim()
          ? fullName.trim()
          : data.user.email?.split('@')[0] || 'Gia sư',
      )
    })
    return () => { cancelled = true }
  }, [supabase])

  const nameParts = displayName.trim().split(/\s+/).filter(Boolean)
  const initials = (nameParts.length > 1
    ? nameParts.slice(-2).map((part) => part[0]).join('')
    : displayName.slice(0, 2)).toUpperCase()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/dang-nhap')
  }

  const isActive = (href: string) => pathname === href || (href !== '/gs/dashboard' && pathname.startsWith(href))

  return (
    <>
      <aside className="tutor-sidebar-card relative z-10 hidden min-h-[500px] flex-col justify-between overflow-hidden px-4 py-5 lg:flex">
        <svg className="pointer-events-none absolute right-1 top-0 z-0 h-24 w-24 opacity-75" viewBox="0 0 110 110" fill="none" aria-hidden="true">
          <path d="M108 2C86 18 67 22 52 43S39 81 17 105" stroke="#4e8463" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="82" cy="18" rx="8" ry="4" transform="rotate(35 82 18)" fill="#8bb59c" />
          <ellipse cx="62" cy="32" rx="7" ry="3.5" transform="rotate(-38 62 32)" fill="#a2cbb2" />
          <ellipse cx="43" cy="51" rx="8" ry="3.5" transform="rotate(42 43 51)" fill="#8bb59c" />
          <g transform="translate(55 35)" fill="#fbcfe8"><circle cx="-4" r="4" /><circle cx="4" r="4" /><circle cy="-4" r="4" /><circle cy="4" r="4" /><circle r="2" fill="#fbbf24" /></g>
        </svg>

        <div className="relative z-10 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-emerald-100/80 px-1 pb-4">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Sprout className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="whitespace-nowrap text-sm font-bold text-emerald-950">Cửa Sổ Tri Thức</h2>
              <p className="text-[11px] text-emerald-700/70">Không gian của bạn</p>
            </div>
          </div>

          <nav aria-label="Điều hướng gia sư" className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = isActive(item.href)
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  title={item.title}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2.5 rounded-full px-3 py-2.5 text-[13px] font-medium transition ${active ? 'bg-emerald-100 text-emerald-900 font-bold shadow-sm' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-900'}`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <Link href="/gs/dashboard#tasks" className="tutor-sidebar-note block rounded-2xl border border-emerald-100/80 bg-white/65 px-3 py-3 backdrop-blur-md transition hover:bg-emerald-50" aria-label="Mở danh sách việc cần làm">
            <div className="flex items-center justify-between gap-1">
              <p className="text-[11px] font-bold text-emerald-800">🌱 Ươm mầm hôm nay</p>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-semibold text-emerald-700">Ghi chú</span>
            </div>
            <ul className="mt-2 space-y-1 text-[10px] leading-4 text-slate-600">
              <li><span className="mr-1 text-emerald-500">✓</span>Chuẩn bị đề thi Toán 12</li>
              <li><span className="mr-1 text-amber-500">•</span>Nhắc học sinh nộp bài tập</li>
              <li><span className="mr-1 text-sky-500">•</span>Uống đủ nước và nghỉ ngơi 🌿</li>
            </ul>
          </Link>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 rounded-2xl border border-emerald-100/80 bg-white/65 p-2.5 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-emerald-200 bg-emerald-100 text-sm font-bold text-emerald-900">{initials || 'GS'}</span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-slate-800">{displayName}</span>
              <span className="mt-1 block text-[11px] font-medium text-slate-500">Gia sư chuyên môn</span>
            </span>
          </div>
          <button onClick={handleLogout} aria-label="Đăng xuất" title="Đăng xuất" className="shrink-0 rounded-full p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      <header className="relative z-30 flex items-center justify-between rounded-2xl border border-white/70 bg-white/75 px-4 py-3 shadow-sm backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Sprout className="h-5 w-5" /></span>
          <div><h2 className="text-sm font-bold text-emerald-950">Cửa Sổ Tri Thức</h2><p className="text-[11px] text-emerald-700/70">Không gian gia sư</p></div>
        </div>
        <button onClick={handleLogout} aria-label="Đăng xuất" className="rounded-full p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><LogOut className="h-5 w-5" /></button>
      </header>

      <nav aria-label="Điều hướng chính" className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-4 rounded-2xl border border-white/70 bg-white/85 p-1 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] shadow-[0_8px_28px_rgba(15,23,42,0.1)] backdrop-blur-md lg:hidden">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = isActive(item.href)
          return <Link key={item.label} href={item.href} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-full px-1 py-2 text-[10px] font-medium transition-colors ${active ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500 hover:bg-emerald-50'}`}>
            <Icon className={`h-5 w-5 ${active ? 'fill-emerald-100' : ''}`} />{item.shortLabel}
          </Link>
        })}
      </nav>
    </>
  )
}
