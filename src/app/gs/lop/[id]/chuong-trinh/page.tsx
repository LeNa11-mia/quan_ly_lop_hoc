import { Suspense } from 'react'
import CurriculumClient from './CurriculumClient'

interface PageProps {
  params: Promise<{ id: string }>
}

async function CurriculumPageContent({ params }: PageProps) {
  const { id } = await params
  return <CurriculumClient classId={id} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải chương trình...</div>}>
      <CurriculumPageContent params={params} />
    </Suspense>
  )
}
