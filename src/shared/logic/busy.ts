const MIN_BUSY_MS = 600

/** The result of `work`, held for a moment so even a quick answer shows that something ran. */
export async function visiblyBusy<T>(work: Promise<T>): Promise<T> {
  const [result] = await Promise.all([
    work,
    new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS)),
  ])
  return result
}
