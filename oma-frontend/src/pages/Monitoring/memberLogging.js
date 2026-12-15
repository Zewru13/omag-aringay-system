// A cooperative logging for its members: where the two multi-log windows get their lists in that
// case, and the words they use. No screen and no network. The server decides who appears (associations/member_logging.py).
export const MEMBER_CROPS_URL = '/production/monitoring/member-crops/'
export const MEMBER_CYCLES_URL = '/monitoring/aquaculture-cycles/member-cycles/'

// Short on purpose: a phone shows two lines under a window's title.
export const WHO_APPEARS = 'Your current members are listed.'

// Several members can have a cycle of the same name, so the member is part of the name wherever the window shows it.
export const asMemberCycles = (records) => (records || []).map((cycle) => ({ ...cycle, cycle_name: `${cycle.member_name}, ${cycle.cycle_name}` }))

// Why the window has nothing to tick. `memberCount` is how many members the cooperative may log for; `what` names what they lack.
export const nothingToLogText = (memberCount, what) => (memberCount === 0
  ? 'Your organization has no current members yet.'
  : `None of your members has ${what} right now.`)
