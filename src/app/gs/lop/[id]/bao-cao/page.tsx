import { Suspense } from 'react'
import ClassPerformanceReportClient from './ClassPerformanceReportClient'

interface PageProps {
  params: Promise<{ id: string }>
}

async function ClassPerformanceReportContent({ params }: PageProps) {
  const { id } = await params
  return <ClassPerformanceReportClient classId={id} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-center text-slate-500">Đang tải báo cáo...</div>}>
      <ClassPerformanceReportContent params={params} />
    </Suspense>
  )
}
