// The ids of the on-screen messages. A count, not the clock: two messages shown in the same millisecond need different ids.
let last = 0
export const nextToastId = () => (last += 1)
