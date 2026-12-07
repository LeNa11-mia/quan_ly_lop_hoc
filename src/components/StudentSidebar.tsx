'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { BookOpenCheck, CalendarDays, GraduationCap, House, LogOut, Sparkles } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

const items = [
  { label: 'Trang chủ', href: '/hs/trang-chu', Icon: House },
  { label: 'Đề kiểm tra', href: '/hs/de-kiem-tra', Icon: BookOpenCheck },
  { label: 'Lịch học & Khóa học', href: '/hs/trang-chu#classes', Icon: CalendarDays },
]

export default function StudentSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [displayName, setDisplayName] = useState('Học sinh')

  useEffect(() => {
    let cancelled = false
    void supabase.auth.getUser().then(async ({ data }) => {
      const user = data.user
      if (!user) return

      let profileName: string | null = null
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .maybeSingle()
      profileName = profile?.full_name ?? null

      const metadataName = user.user_metadata?.full_name
      const name = profileName?.trim() || (typeof metadataName === 'string' ? metadataName.trim() : '') || user.email?.split('@')[0] || 'Học sinh'
      if (!cancelled) setDisplayName(name)
    })
    return () => { cancelled = true }
  }, [supabase])

  const initials = displayName.trim().split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi') || 'HS'

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/dang-nhap')
  }

  return (
    <aside className="student-sidebar">
      <div>
        <div className="student-brand">
          <div className="student-brand-icon"><GraduationCap size={21} /></div>
          <div><strong>Góc Học Sinh <span>✿</span></strong><small>Student Portal · Không gian học tập</small></div>
        </div>
        <nav className="student-nav" aria-label="Điều hướng học sinh">
          {items.map(({ label, href, Icon }, index) => {
            const active = index === 0 ? pathname === href : index === 1 ? pathname.startsWith(href) : false
            return <Link key={label} href={href} aria-current={active ? 'page' : undefined} className={active ? 'is-active' : ''}><Icon size={15} /><span>{label}</span>{active && <span className="student-nav-sprout">⌁</span>}</Link>
          })}
        </nav>
        <section className="student-study-note">
          <h3><Sparkles size={13} /> Góc học tập hôm nay <span>Ghi chú</span></h3>
          <p>✓ Hoàn thành bài tập Toán 10A</p>
          <p>· Buổi học trực tuyến lúc 18:00</p>
          <p>· Uống đủ 2L nước &amp; nghỉ ngơi 🌿</p>
        </section>
      </div>
      <div className="student-profile">
        <div className="student-avatar">{initials}</div>
        <div className="student-profile-copy"><strong title={displayName}>{displayName} <i /></strong><small>Học sinh</small></div>
        <button onClick={handleLogout} aria-label="Đăng xuất"><LogOut size={15} /><span>Đăng<br />xuất</span></button>
      </div>
    </aside>
  )
}
