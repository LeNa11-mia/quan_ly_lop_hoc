import { Suspense } from 'react'
import StudentExamClient from './StudentExamClient'

interface PageProps {
  params: Promise<{ examId: string }>
}

async function StudentExamPageContent({ params }: PageProps) {
  const { examId } = await params
  return <StudentExamClient examId={examId} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-slate-500">Đang mở đề kiểm tra...</p>}>
      <StudentExamPageContent params={params} />
    </Suspense>
  )
}
