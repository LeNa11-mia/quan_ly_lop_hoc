import { Suspense } from 'react'
import TutorTuitionClient from './TutorTuitionClient'

interface PageProps {
  params: Promise<{ id: string }>
}

async function TutorTuitionPageContent({ params }: PageProps) {
  const { id } = await params
  return <TutorTuitionClient classId={id} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải học phí...</div>}>
      <TutorTuitionPageContent params={params} />
    </Suspense>
  )
}
