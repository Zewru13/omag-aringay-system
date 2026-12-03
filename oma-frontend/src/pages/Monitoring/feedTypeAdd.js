// "+ Add Feed Type" at the end of the Feeding Log's Feed Type box: who may use it, what the window needs, what counts as a repeat or a taken
// Feeding Order, what is sent and how the list looks afterwards. The server has the final say (it is the same Fisheries Settings > Feed Types
// list and the same checks); these rules only let the window say so before anything is sent. No screen and no network.
import { sameSource, tidySpaces } from './cycleAddOptions.js'

// The value of the extra choice at the end of the dropdown. No real feed name can equal it.
export const ADD_FEED_TYPE = '__add_feed_type__'

// Only an Admin adds a feed type (Fisheries Settings is Admin-only; the server refuses anyone else too).
export const canAddFeedType = (role) => role === 'ADMIN'

// The growth stages Fisheries Settings > Feed Types offers (the server's FeedType.GROWTH_STAGE_CHOICES). Blank means "any stage".
export const GROWTH_STAGE_OPTIONS = ['Fry', 'Fingerling', 'Juvenile', 'Adult']

export const EMPTY_FEED_TYPE = { name: '', stage_order: '', duration_days: '', growth_stage: '' }

const isWhole = (text) => /^\d+$/.test(String(text).trim())

// What stops a new feed type from being saved ('' when nothing does). A name repeats an existing one by the rule every settings list has:
// capitals, extra spaces and punctuation do not make a new name. Feeding Order and Duration go together: both set make the feed a stage of
// the cycle's feeding, both blank make it a feed usable at any age.
export function feedTypeProblem(form, existing = []) {
  const name = tidySpaces(form.name)
  if (!name) return 'Enter the feed type name.'
  if (name.length > 100) return 'The feed type name can be at most 100 characters.'
  const repeat = sameSource(name, existing.map((f) => f.name))
  if (repeat) return `A feed type named '${repeat}' already exists. Pick it from the list.`

  const order = String(form.stage_order ?? '').trim()
  const duration = String(form.duration_days ?? '').trim()
  if (Boolean(order) !== Boolean(duration)) return 'Enter both the Feeding Order and the Duration (days), or leave both blank for a feed that can be used at any age.'
  if (order) {
    if (!isWhole(order) || Number(order) < 1 || Number(order) > 32000) return 'Feeding Order must be a whole number from 1 to 32000.'
    const taken = existing.find((f) => Number(f.stage_order) === Number(order))
    if (taken) return `Feeding order ${Number(order)} is already used by '${taken.name}'. Pick another number.`
    if (!isWhole(duration) || Number(duration) < 1 || Number(duration) > 3650) return 'Duration must be a whole number of days from 1 to 3650.'
  }
  if (form.growth_stage && !GROWTH_STAGE_OPTIONS.includes(form.growth_stage)) return 'Choose one of the growth stages in the list.'
  return ''
}

// The body of POST /fisheries/feed-types/, the one Fisheries Settings > Feed Types sends.
export const feedTypePayload = (form) => ({
  name: tidySpaces(form.name),
  description: '',
  growth_stage: form.growth_stage || '',
  stage_order: String(form.stage_order ?? '').trim() ? parseInt(form.stage_order, 10) : null,
  duration_days: String(form.duration_days ?? '').trim() ? parseInt(form.duration_days, 10) : null,
})

// The list with the new feed in it; the old list is not changed and the same feed is never in it twice.
export const withFeedType = (list, added) => [...list.filter((f) => f.id !== added.id), added]
