import { Suspense } from 'react'
import AssignmentClient from './AssignmentClient'

interface PageProps {
  params: Promise<{ id: string }>
}

async function AssignmentPageContent({ params }: PageProps) {
  const { id } = await params
  return <AssignmentClient classId={id} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải bài tập...</div>}>
      <AssignmentPageContent params={params} />
    </Suspense>
  )
}
