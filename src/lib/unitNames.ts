// Display names for units whose code (the data file name, also used in saved progress keys)
// is not what the learner should read.
const unitNames: Record<string, string> = {
  'R1-2': 'Revise and Check unit 1-2',
}

export function unitLabel(code: string, prefix = 'Unit') {
  return unitNames[code] ?? `${prefix} ${code}`
}
