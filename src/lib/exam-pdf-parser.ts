import type { TextItem } from 'pdfjs-dist/types/src/display/api'

export type ParsedPdfQuestion = {
  section: 'I' | 'II' | 'III'
  question_type: 'multiple_choice' | 'true_false' | 'short_answer'
  content: string
  options: string[] | null
}

function normalizeText(value: string) {
  return value
    .replace(/\u00a0/g, ' ')
    .replace(/^\s*#{1,6}\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?%)\]])/g, '$1')
    .replace(/([(])\s+/g, '$1')
    .trim()
}

function linesFromItems(items: TextItem[]) {
  const rows: Array<{ y: number; items: Array<{ x: number; text: string }> }> = []

  for (const item of items) {
    const text = item.str.trim()
    if (!text) continue
    const x = item.transform[4]
    const y = item.transform[5]
    let row = rows.find((candidate) => Math.abs(candidate.y - y) < 2.5)
    if (!row) {
      row = { y, items: [] }
      rows.push(row)
    }
    row.items.push({ x, text })
  }

  return rows
    .sort((left, right) => right.y - left.y)
    .map((row) => normalizeText(row.items
      .sort((left, right) => left.x - right.x)
      .map((item) => item.text)
      .join(' ')))
    .filter(Boolean)
}

function findLabeledParts(text: string, pattern: RegExp) {
  const matches = [...text.matchAll(pattern)]
  if (!matches.length) return null

  const parts: Array<{ label: string; text: string }> = []
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index]
    const start = match.index ?? 0
    const marker = match[0]
    const contentStart = start + marker.length
    const end = matches[index + 1]?.index ?? text.length
    parts.push({
      label: match[1].toUpperCase(),
      text: normalizeText(text.slice(contentStart, end)),
    })
  }
  return parts
}

type QuestionBlock = {
  number: number
  lines: string[]
}

function parseQuestionBlocks(lines: string[]) {
  const blocks: QuestionBlock[] = []
  const heading = /^(?:bài|câu(?:\s+hỏi)?|bài\s+tập)\s*(\d+)\s*(?:\([^)]*\)\s*)?[.):\-]?\s*/iu
  let readingSolution = false

  for (const line of lines) {
    const cleanLine = normalizeText(line)
    const headingMatch = heading.exec(cleanLine)
    if (headingMatch) {
      readingSolution = false
      blocks.push({
        number: Number(headingMatch[1]),
        lines: [cleanLine.slice(headingMatch[0].length).trim()],
      })
    } else if (/^lời giải\b/i.test(cleanLine)) {
      readingSolution = true
    } else if (!readingSolution && blocks.length && cleanLine) {
      blocks[blocks.length - 1].lines.push(cleanLine)
    }
  }

  return blocks
    .map((block) => ({
      number: block.number,
      content: normalizeText(block.lines.join(' ')),
    }))
}

export function parsePdfQuestionLines(lines: string[]): ParsedPdfQuestion[] {
  const blocksByNumber = new Map(
    parseQuestionBlocks(lines).map((block) => [block.number, block.content]),
  )
  const parsed: ParsedPdfQuestion[] = []
  const optionPattern = /(?:^|\s)([A-D])[.)]\s*/g
  const trueFalsePattern = /(?:^|\s)([a-d])[.)]\s*/gi

  for (let questionNumber = 1; questionNumber <= 12; questionNumber += 1) {
    const block = blocksByNumber.get(questionNumber) ?? ''
    const optionParts = findLabeledParts(block, optionPattern)
    const hasFourOptions = optionParts?.length === 4
      && optionParts.every((part, index) => part.label === 'ABCD'[index] && part.text)
    const firstOption = block.search(/(?:^|\s)A[.)]\s*/)
    parsed.push({
      section: 'I',
      question_type: 'multiple_choice',
      content: firstOption >= 0 ? normalizeText(block.slice(0, firstOption)) : block,
      options: hasFourOptions ? optionParts.map((part) => part.text) : ['', '', '', ''],
    })
  }

  for (let questionNumber = 13; questionNumber <= 16; questionNumber += 1) {
    const block = blocksByNumber.get(questionNumber) ?? ''
    const trueFalseParts = findLabeledParts(block, trueFalsePattern)
    const hasFourStatements = trueFalseParts?.length === 4
      && trueFalseParts.every((part, index) => part.label === 'ABCD'[index])
    const partMap = new Map(trueFalseParts?.map((part) => [part.label.toLowerCase(), part.text]) ?? [])
    const firstPart = block.search(/(?:^|\s)a[.)]\s*/i)
    const stem = firstPart >= 0 ? normalizeText(block.slice(0, firstPart)) : block

    for (let partIndex = 0; partIndex < 4; partIndex += 1) {
      const label = String.fromCharCode(97 + partIndex)
      const statement = hasFourStatements ? partMap.get(label) ?? '' : ''
      parsed.push({
        section: 'II',
        question_type: 'true_false',
        content: statement ? normalizeText(`${stem} ${label}) ${statement}`) : '',
        options: ['Đúng', 'Sai'],
      })
    }
  }

  for (let questionNumber = 17; questionNumber <= 22; questionNumber += 1) {
    parsed.push({
      section: 'III',
      question_type: 'short_answer',
      content: blocksByNumber.get(questionNumber) ?? '',
      options: null,
    })
  }

  return parsed
}

export async function extractPdfQuestions(file: File): Promise<ParsedPdfQuestion[]> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString()

  const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() })
  const document = await loadingTask.promise
  const lines: string[] = []
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const textContent = await page.getTextContent()
      lines.push(...linesFromItems(textContent.items.filter(
        (item): item is TextItem => 'str' in item && 'transform' in item,
      )))
    }
  } finally {
    await loadingTask.destroy()
  }

  return parsePdfQuestionLines(lines)
}
