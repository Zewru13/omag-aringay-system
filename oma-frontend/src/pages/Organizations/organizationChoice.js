// The organizations chosen while registering a person: `{ main, others }`, ids only. Whenever any is chosen, exactly one is the main one.
// No screen and no network: tested alone.
export const chosenIds = ({ main, others }) => (main == null ? [] : [main, ...(others || [])])

const fromIds = ([main = null, ...others]) => ({ main, others })

export function addOrganization(choice, id) {
  const ids = chosenIds(choice)
  return fromIds(ids.includes(id) ? ids : [...ids, id])
}

// Removing the main one passes Main to the next.
export const removeOrganization = (choice, id) => fromIds(chosenIds(choice).filter((x) => x !== id))

export const makeMain = (choice, id) => fromIds([id, ...chosenIds(choice).filter((x) => x !== id)])
