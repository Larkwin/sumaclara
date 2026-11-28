// The five evidence grades, strongest first. Grades describe how well something
// is known, never whether it is good or bad, and are never shown by colour.
export const GRADES = ['documented', 'disclosed', 'typical', 'modelled', 'unknown'] as const
export type Grade = (typeof GRADES)[number]

export type LineStyle = 'solid' | 'dashed' | 'cut'

/** Drawings and maps use three line styles: proven, not proven, unknown. */
export function lineStyle(grade: Grade): LineStyle {
  if (grade === 'documented') return 'solid'
  if (grade === 'unknown') return 'cut'
  return 'dashed'
}

/** The weakest grade in a list. An empty list is unknown. */
export function weakest(grades: readonly Grade[]): Grade {
  if (grades.length === 0) return 'unknown'
  let worst = 0
  for (const g of grades) worst = Math.max(worst, GRADES.indexOf(g))
  return GRADES[worst]
}
