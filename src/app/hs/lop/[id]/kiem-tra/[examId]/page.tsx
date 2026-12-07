import { Suspense } from 'react'
import StudentExamClient from '@/app/hs/de-kiem-tra/[examId]/StudentExamClient'

interface PageProps {
  params: Promise<{ id: string; examId: string }>
}

async function ClassStudentExamPageContent({ params }: PageProps) {
  const { id: classId, examId } = await params
  return <StudentExamClient examId={examId} classId={classId} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-slate-500">Đang mở đề kiểm tra...</p>}>
      <ClassStudentExamPageContent params={params} />
    </Suspense>
  )
}
