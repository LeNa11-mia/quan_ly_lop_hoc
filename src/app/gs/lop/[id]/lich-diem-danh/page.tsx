import { Suspense } from 'react'
import AttendanceCalendarClient from './AttendanceCalendarClient'

interface PageProps {
  params: Promise<{ id: string }>
}

async function AttendancePageContent({ params }: PageProps) {
  const { id } = await params
  return <AttendanceCalendarClient classId={id} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải lịch và điểm danh...</div>}>
      <AttendancePageContent params={params} />
    </Suspense>
  )
}
