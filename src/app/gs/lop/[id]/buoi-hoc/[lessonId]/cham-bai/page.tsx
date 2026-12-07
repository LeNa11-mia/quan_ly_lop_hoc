import { Suspense } from 'react'
import GradeHomeworkClient from '../../../buoi/[lessonId]/GradeHomeworkClient'

interface PageProps {
  params: Promise<{ id: string; lessonId: string }>
}

async function GradeHomeworkPageContent({ params }: PageProps) {
  const { id: classId, lessonId } = await params
  return <GradeHomeworkClient classId={classId} lessonId={lessonId} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải danh sách bài nộp...</div>}>
      <GradeHomeworkPageContent params={params} />
    </Suspense>
  )
}
