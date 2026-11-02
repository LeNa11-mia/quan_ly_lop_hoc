import { Suspense } from 'react'
import StudentSidebar from '@/components/StudentSidebar' // Kiểm tra lại đường dẫn import đúng với dự án

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen flex bg-slate-50">
      <Suspense fallback={<div className="w-64 bg-white border-r" />}>
        <StudentSidebar />
      </Suspense>
      <main className="flex-1 p-6">{children}</main>
    </div>
  )
}