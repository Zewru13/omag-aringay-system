import { useId } from 'react'
import { avatarLabel, avatarMarkup } from './avatarArt.js'

// One default avatar (see avatarArt.js), as a round image `size` pixels across. `avatarKey` comes from avatarKeyFor() /
// avatarKeyForUser(). Decorative next to a name: pass `decorative` and it is hidden from screen readers.
export default function RoleAvatar({ avatarKey, size = 40, className = '', decorative = false }) {
  const clip = `avatar-${useId().replace(/:/g, '')}`
  return (
    <svg
      viewBox="0 0 120 120" width={size} height={size} className={`flex-none ${className}`}
      role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : `${avatarLabel(avatarKey)} avatar`} aria-hidden={decorative || undefined}
      dangerouslySetInnerHTML={{ __html: avatarMarkup(avatarKey, clip) }}
    />
  )
}
