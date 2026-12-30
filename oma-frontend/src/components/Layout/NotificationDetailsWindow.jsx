import { Bell } from 'lucide-react'
import { formatDateTime } from '../../utils/dateFormat.js'
import ModalShell from '../UI/ModalShell.jsx'
import { noticeNames, notificationTitle } from './notificationDetails.js'

// The window every notification opens: what happened and when, and a button to the page it is about.

const BUTTON = 'press-scale min-h-[40px] cursor-pointer rounded-[var(--radius-sm)] px-4 text-[13px] font-semibold transition-colors'
const PRIMARY = `${BUTTON} bg-primary text-white hover:opacity-90`
const PLAIN = `${BUTTON} border border-border-strong text-text-secondary hover:bg-surface-2`

function NotificationDetailsWindow({ notification, action, onAction, onClose }) {
  const { actor, label } = noticeNames(notification)
  const footer = (
    <div className="flex w-full flex-wrap justify-end gap-2">
      {action && <button type="button" className={PRIMARY} onClick={() => onAction(action.to)}>{action.label}</button>}
      <button type="button" className={PLAIN} onClick={onClose}>Close</button>
    </div>
  )
  return (
    <ModalShell title={notificationTitle(notification)} icon={Bell} onClose={onClose} footer={footer} maxWidth="max-w-lg">
      <p className="break-words text-[14px] leading-relaxed text-text-primary">
        {actor && <><span className="font-semibold">{actor}</span>{' '}</>}
        {notification.verb}{' '}
        <span className="font-medium">{label}</span>
      </p>
      {notification.detail && <p className="mt-1 break-words text-[13.5px] text-text-secondary">{notification.detail}</p>}
      <p className="mt-2 text-[12.5px] text-text-muted">{formatDateTime(notification.created_at)}</p>
    </ModalShell>
  )
}

export default NotificationDetailsWindow
