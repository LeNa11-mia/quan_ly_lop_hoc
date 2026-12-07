import { Suspense } from 'react'
import StudentLessonClient from './StudentLessonClient'

interface PageProps {
  params: Promise<{ id: string; lessonId: string }>
}

async function StudentLessonPageContent({ params }: PageProps) {
  const { id, lessonId } = await params
  return <StudentLessonClient classId={id} lessonId={lessonId} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="p-6 text-center text-slate-500">Đang tải thông tin buổi học...</div>}>
      <StudentLessonPageContent params={params} />
    </Suspense>
  )
}
