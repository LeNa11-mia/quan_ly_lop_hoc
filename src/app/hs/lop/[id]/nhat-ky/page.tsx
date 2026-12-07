import { Suspense } from 'react'
import StudentLogsClient from './StudentLogsClient'

interface PageProps {
  params: Promise<{ id: string }>
}

async function StudentLogsPageContent({ params }: PageProps) {
  const { id: classId } = await params
  return <StudentLogsClient classId={classId} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải nhật ký...</div>}>
      <StudentLogsPageContent params={params} />
    </Suspense>
  )
}
