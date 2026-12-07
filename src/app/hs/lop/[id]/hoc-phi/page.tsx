import { Suspense } from 'react'
import StudentTuitionClient from './StudentTuitionClient'

interface PageProps {
  params: Promise<{ id: string }>
}

async function StudentTuitionPageContent({ params }: PageProps) {
  const { id } = await params
  return <StudentTuitionClient classId={id} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-center text-slate-500">Đang tải thông tin học phí...</div>}>
      <StudentTuitionPageContent params={params} />
    </Suspense>
  )
}
