// One "Are you sure?" at a time: `ask` shows it and resolves with the answer. A second ask while it is open (Enter pressed again on the
// button behind it) is answered no, so nothing is saved twice. `show` receives the question, then null when it is answered.
export function createConfirmGate(show) {
  let pending = null
  return {
    ask(options) {
      if (pending) return Promise.resolve(false)
      return new Promise((resolve) => { pending = resolve; show(options) })
    },
    answer(ok) {
      const resolve = pending
      if (!resolve) return
      pending = null
      show(null)
      resolve(ok)
    },
  }
}

// ["Label", value] pairs -> the lines of the question's summary; empty values are left out.
export const summaryLines = (pairs) => pairs
  .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
  .map(([label, value]) => `${label}: ${value}`)
