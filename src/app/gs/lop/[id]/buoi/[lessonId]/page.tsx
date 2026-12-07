import { Suspense } from 'react'
import GradeHomeworkClient from './GradeHomeworkClient'

interface PageProps {
  params: Promise<{ id: string; lessonId: string }>
}

async function GradeHomeworkPageContent({ params }: PageProps) {
  const { id, lessonId } = await params
  return <GradeHomeworkClient classId={id} lessonId={lessonId} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải bài nộp...</div>}>
      <GradeHomeworkPageContent params={params} />
    </Suspense>
  )
}