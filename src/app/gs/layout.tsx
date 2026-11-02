import { Suspense } from 'react'
import TutorSidebar from '@/components/TutorSidebar'

export default function TutorLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen flex bg-slate-50">
      <Suspense fallback={<div className="w-64 bg-white border-r min-h-screen" />}>
        <TutorSidebar />
      </Suspense>
      <main className="flex-1 p-6">{children}</main>
    </div>
  )
}