// Display names for units whose code (the data file name, also used in saved progress keys)
// is not what the learner should read.
const unitNames: Record<string, string> = {
  'R1-2': 'Revise and Check 1-2',
  'FOTOCOPIAS': 'Fotocopias',
}

export function unitLabel(code: string, prefix = 'Unidad') {
  return unitNames[code] ?? `${prefix} ${code}`
}

// Sort position of a unit code: lessons ("3A") sort by number then letter, and a
// revision unit ("R1-2") sits right after the last lesson it covers (after 2B, before 3A).
function unitSortKey(code: string): [number, number, string] {
  const revision = code.match(/^R(\d+)-(\d+)$/i)
  if (revision) return [Number(revision[2]), 1, code]

  const lesson = code.match(/^(\d+)(.*)$/)
  if (lesson) return [Number(lesson[1]), 0, lesson[2] ?? '']

  return [Number.POSITIVE_INFINITY, 0, code]
}

export function compareUnitCodes(a: string, b: string) {
  const [numberA, groupA, restA] = unitSortKey(a)
  const [numberB, groupB, restB] = unitSortKey(b)

  if (numberA !== numberB) return numberA < numberB ? -1 : 1
  if (groupA !== groupB) return groupA - groupB
  return restA.localeCompare(restB, undefined, { numeric: true })
}
