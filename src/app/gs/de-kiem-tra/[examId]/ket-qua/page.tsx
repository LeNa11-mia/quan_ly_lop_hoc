import { Suspense } from 'react'
import ExamResultsClient from './ExamResultsClient'

interface PageProps {
  params: Promise<{ examId: string }>
}

async function ExamResultsPageContent({ params }: PageProps) {
  const { examId } = await params
  return <ExamResultsClient examId={examId} />
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-slate-500">Đang tải kết quả bài làm...</p>}>
      <ExamResultsPageContent params={params} />
    </Suspense>
  )
}
