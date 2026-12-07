import { Suspense } from 'react'
import LessonDetailClient from './LessonDetailClient'

interface PageProps {
  params: Promise<{ id: string; lessonId: string }>
}


async function LessonDetailWrapper({ params }: PageProps) {
  const { id: classId, lessonId } = await params
  return <LessonDetailClient classId={classId} lessonId={lessonId} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải thông tin buổi học...</div>}>
      <LessonDetailWrapper params={params} />
    </Suspense>
  )
}