/** Joins the truthy class names; consumers pass additive classes only, so no merging is needed. */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}
