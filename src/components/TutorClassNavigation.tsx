'use client'

import Link from 'next/link'

export type TutorClassNavigationKey =
  | 'overview'
  | 'students'
  | 'sessions'
  | 'attendance'
  | 'homework'
  | 'curriculum'
  | 'tuition'
  | 'report'

const navItems: { key: TutorClassNavigationKey; label: string; href: (classId: string) => string }[] = [
  { key: 'overview', label: 'Tổng quan', href: (id) => `/gs/lop/${id}` },
  { key: 'students', label: 'Học sinh', href: (id) => `/gs/lop/${id}#students` },
  { key: 'sessions', label: 'Buổi học & Giáo trình', href: (id) => `/gs/lop/${id}#curriculum` },
  { key: 'attendance', label: 'Lịch & Điểm danh', href: (id) => `/gs/lop/${id}/lich-diem-danh` },
  { key: 'homework', label: 'BTVN & Đề thi', href: (id) => `/gs/lop/${id}/btvn` },
  { key: 'curriculum', label: 'Chương trình', href: (id) => `/gs/lop/${id}/chuong-trinh` },
  { key: 'tuition', label: 'Học phí', href: (id) => `/gs/lop/${id}/hoc-phi` },
  { key: 'report', label: 'Báo cáo', href: (id) => `/gs/lop/${id}/bao-cao` },
]

const localTabKeys = new Set<TutorClassNavigationKey>(['overview', 'students', 'sessions'])

export function TutorClassNavigation({
  classId,
  active,
  onSelect,
}: {
  classId: string
  active: TutorClassNavigationKey
  onSelect?: (key: TutorClassNavigationKey) => void
}) {
  return (
    <nav aria-label="Điều hướng lớp học" className="flex gap-1.5 overflow-x-auto rounded-2xl border border-emerald-100 bg-white/80 p-2 shadow-sm backdrop-blur-md">
      {navItems.map((item) => {
        const href = item.href(classId)
        const isLocalTab = Boolean(onSelect && localTabKeys.has(item.key))
        return (
          <Link
            key={item.key}
            href={href}
            onClick={
              isLocalTab
                ? (event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
                    event.preventDefault()
                    window.history.replaceState(null, '', href)
                    onSelect?.(item.key)
                  }
                : undefined
            }
            aria-current={active === item.key ? 'page' : undefined}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition sm:px-4 ${
              active === item.key
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
            }`}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}

export function TutorClassBackLink({ classId }: { classId: string }) {
  return (
    <Link
      href={`/gs/lop/${classId}`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-50"
    >
      ← Quay lại lớp
    </Link>
  )
}
