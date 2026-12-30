import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, LogOut, Pencil } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import RoleAvatar from '../../components/Avatar/RoleAvatar.jsx'
import { avatarKeyForUser } from '../../components/Avatar/avatarArt.js'
import Button from '../../components/UI/Button.jsx'
import ConfirmDialog from '../../components/UI/ConfirmDialog.jsx'
import EmailInput from '../../components/UI/EmailInput.jsx'
import { baseInputClasses } from '../../components/UI/FormField.jsx'
import { FormCell, FormRow, FormRows, FormSection } from '../../components/UI/FormTable.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import PasswordRequirementChecklist from '../../components/UI/PasswordRequirementChecklist.jsx'
import PhoneInput from '../../components/UI/PhoneInput.jsx'
import useConfirm from '../../components/UI/useConfirm.jsx'
import { ARINGAY_BARANGAYS } from '../../constants/barangays.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { summaryLines } from '../../utils/confirmGate.js'
import { passwordMeetsRules } from '../../utils/passwordRules.js'
import AccountPage from './AccountPage.jsx'
import { accountKind } from './accountNav.js'
import { changedDetails, draftOf, editFields, editProblems, nextEditText, profileHeader, profileRows, serverProblems } from './profileFields.js'

// The one profile page of farmer, fisherfolk and organization accounts (/my-profile): one plain table, like the staff's own profile.
// The pencil opens one window with everything they may change (profileFields.js). It is saved at once, and they can edit again after
// 30 days; until then the day is shown instead of the pencil. Change password and Log out are always there.

export default function AccountProfilePage() {
  const [confirm, confirmDialog] = useConfirm()
  const auth = useAuth()
  const { user, updateUser, logout } = auth
  const { showToast } = useToast()
  const navigate = useNavigate()
  const kind = accountKind(auth)
  const isOrg = kind === 'orgFarm' || kind === 'orgFish'
  const record = user?.linked_record

  // { can_edit, next_edit_date }; null until it is known. When it cannot be read the pencil shows and the server decides.
  const [editState, setEditState] = useState(null)
  const [open, setOpen] = useState(null)        // 'edit' | 'password' | 'logout'
  const [busy, setBusy] = useState(false)
  const [start, setStart] = useState({})
  const [draft, setDraft] = useState({})
  const [currentPassword, setCurrentPassword] = useState('')
  const [problems, setProblems] = useState({ fields: {}, general: '' })
  const [password, setPassword] = useState({ current: '', next: '', confirm: '' })
  const [passwordError, setPasswordError] = useState('')

  const loadEditState = useCallback(() => api.get('/profile/edit/')
    .then((res) => setEditState(res.data)).catch(() => setEditState({ can_edit: true, next_edit_date: null })), [])
  // Read again on open (the office may have corrected the record) and after a save, so the header, the menu and this page stay in step.
  const refreshUser = useCallback(() => api.get('/accounts/me/').then((res) => updateUser(res.data)).catch(() => {}), [updateUser])
  useEffect(() => { loadEditState(); refreshUser() }, [loadEditState, refreshUser])

  const header = profileHeader(kind, record)
  const changed = open === 'edit' ? changedDetails(start, draft) : {}
  const close = () => setOpen(null)

  const openEdit = () => {
    const first = draftOf(kind, record)
    setStart(first)
    setDraft(first)
    setCurrentPassword('')
    setProblems({ fields: {}, general: '' })
    setOpen('edit')
  }

  const saveProfile = async (e) => {
    e.preventDefault()
    if (busy) return
    if (Object.keys(changed).length === 0) { setProblems({ fields: {}, general: 'Change something first, or press Cancel.' }); return }
    const wrong = editProblems(kind, changed, currentPassword)
    setProblems({ fields: wrong, general: '' })
    if (Object.keys(wrong).length > 0) return
    if (!(await confirm({
      title: 'Save your profile?',
      message: 'You can edit it again after 30 days.',
      lines: summaryLines(editFields(kind).filter(({ field }) => field in changed).map(({ field, label }) => [label, changed[field] || '(empty)'])),
    }))) return
    setBusy(true)
    try {
      const res = await api.patch('/profile/edit/', 'email_address' in changed ? { ...changed, current_password: currentPassword } : changed)
      setEditState(res.data)
      showToast('Profile saved.', 'success')
      await refreshUser()
      close()
    } catch (err) {
      setProblems(serverProblems(err))
      // Edited already, for example on another phone: the page behind now shows the day.
      if (err?.response?.data?.next_edit_date) setEditState(err.response.data)
    } finally {
      setBusy(false)
    }
  }

  const changePassword = async () => {
    setPasswordError('')
    if (password.next !== password.confirm) { setPasswordError('The new passwords do not match.'); return }
    if (!passwordMeetsRules(password.next)) { setPasswordError('The new password needs at least 8 characters, 1 capital letter, 1 special character and 3 numbers.'); return }
    setBusy(true)
    try {
      await api.post('/accounts/change-password/', { current_password: password.current, new_password: password.next, confirm_new_password: password.confirm })
      showToast('Password changed. Sign in again with the new one.', 'success')
      // The server just ended every session of this account, so the next step is a new sign-in.
      setTimeout(() => { logout(); navigate('/login') }, 800)
    } catch (err) {
      const d = err?.response?.data
      setPasswordError(d?.new_password?.[0] || d?.non_field_errors?.[0] || d?.detail || 'The password could not be changed.')
    } finally {
      setBusy(false)
    }
  }

  const editInput = ({ field, label, max }) => {
    const common = { 'aria-label': label, className: baseInputClasses, value: draft[field] || '' }
    const set = (value) => setDraft((d) => ({ ...d, [field]: value }))
    if (field === 'barangay') {
      return (
        <select {...common} onChange={(e) => set(e.target.value)}>
          <option value="">Choose a barangay</option>
          {ARINGAY_BARANGAYS.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      )
    }
    if (field === 'contact_number') return <PhoneInput {...common} onChange={set} />
    if (field === 'email_address') return <EmailInput {...common} onChange={set} />
    return <input {...common} maxLength={max} onChange={(e) => set(e.target.value)} />
  }

  const fields = editFields(kind)
  const pairs = Array.from({ length: Math.ceil(fields.length / 2) }, (_, i) => fields.slice(i * 2, i * 2 + 2))

  return (
    <AccountPage title={isOrg ? 'Organization profile' : 'My profile'} helper={isOrg ? 'Your organization’s details and account.' : 'What the office has on record about you.'}>
      <section aria-label={isOrg ? 'Organization profile' : 'My profile'} className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-border px-5 py-4 sm:flex-nowrap">
          <RoleAvatar avatarKey={avatarKeyForUser(user)} size={64} />
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-[20px] font-semibold leading-tight text-text-primary">{header.name}</h2>
            <p className="mt-1 text-[13px] text-text-secondary">{header.kind}</p>
          </div>
          {editState?.can_edit && (
            <Button icon={Pencil} onClick={openEdit} variant="ghost" iconOnly className="min-h-[44px] shrink-0 hover:!bg-transparent hover:opacity-70 focus-visible:!ring-0 focus-visible:!ring-offset-0 focus-visible:[&>svg]:scale-125">Edit profile</Button>
          )}
          {nextEditText(editState) && <p className="w-full shrink-0 text-[13px] leading-snug text-text-secondary sm:w-auto sm:max-w-[9.5rem] sm:text-right">{nextEditText(editState)}</p>}
        </div>

        <dl className="divide-y divide-border">
          {profileRows(kind, record).map((row) => (
            <div key={row.label} className="grid gap-x-4 gap-y-0.5 px-5 py-3 sm:grid-cols-[200px_minmax(0,1fr)]">
              <dt className="text-[13px] text-text-secondary">{row.label}</dt>
              <dd className={`break-words text-[14px] ${row.value ? 'text-text-primary' : 'text-text-muted'}`}>{row.value || '—'}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-2 border-t border-border px-5 py-4 sm:flex-row">
          <Button variant="outline" icon={KeyRound} className="min-h-[44px]" onClick={() => { setPassword({ current: '', next: '', confirm: '' }); setPasswordError(''); setOpen('password') }}>Change password</Button>
          <Button variant="outline" icon={LogOut} className="min-h-[44px] !text-[#A32D2D]" onClick={() => setOpen('logout')}>Log out</Button>
        </div>
      </section>

      {open === 'edit' && (
        <ModalShell title="Edit profile" subtitle="After you save, you can edit again in 30 days. Check everything first." icon={Pencil} onClose={close} maxWidth="max-w-3xl"
          footer={<><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="own-profile-form" isLoading={busy}>Save</Button></>}>
          <form id="own-profile-form" onSubmit={saveProfile} noValidate className="space-y-3">
            {problems.general && <p role="alert" className="rounded-[var(--radius-md)] border border-[#F5C6C6] bg-[#FCEBEB] px-4 py-3 text-[14px] text-[#791F1F]">{problems.general}</p>}
            <FormSection title={isOrg ? 'Organization details' : 'About you'}>
              <FormRows label={isOrg ? 'Organization details' : 'About you'}>
                {pairs.map((pair) => (
                  <FormRow key={pair[0].field}>
                    {pair.map((item) => (
                      <FormCell key={item.field} label={item.label} required={item.required} wide={pair.length === 1} error={problems.fields[item.field]}>{editInput(item)}</FormCell>
                    ))}
                  </FormRow>
                ))}
                {'email_address' in changed && (
                  <FormRow>
                    <FormCell label="Current password" required wide error={problems.fields.current_password}
                      hint={<p className="mt-1 text-[12px] leading-snug text-text-secondary">Your organization signs in with this email. After saving, sign in with the new one.</p>}>
                      <input type="password" autoComplete="current-password" aria-label="Current password" className={baseInputClasses} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                    </FormCell>
                  </FormRow>
                )}
              </FormRows>
            </FormSection>
            <p className="text-[13px] text-text-secondary">Anything else on your record is corrected by the Office of the Municipal Agriculturist.</p>
          </form>
        </ModalShell>
      )}
      {open === 'password' && (
        <ModalShell title="Change password" subtitle={isOrg ? 'This is a shared organization account: tell your officers first. You will sign in again.' : 'You will sign in again with the new password.'} onClose={close} maxWidth="max-w-sm"
          footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button isLoading={busy} onClick={changePassword}>Change password</Button></>}>
          <div className="space-y-3">
            {[['current', 'Current password', 'current-password'], ['next', 'New password', 'new-password'], ['confirm', 'New password again', 'new-password']].map(([key, label, auto]) => (
              <label key={key} className="block">
                <span className="mb-1 block text-[13px] text-text-secondary">{label}</span>
                <input type="password" autoComplete={auto} aria-label={label} className={baseInputClasses} value={password[key]} onChange={(e) => setPassword((p) => ({ ...p, [key]: e.target.value }))} />
              </label>
            ))}
            {password.next && <PasswordRequirementChecklist password={password.next} />}
            {passwordError && <p role="alert" className="text-[13px] text-[#791F1F]">{passwordError}</p>}
          </div>
        </ModalShell>
      )}
      {open === 'logout' && (
        <ConfirmDialog title="Log out" message="Are you sure you want to log out?" confirmLabel="Log out" onCancel={close}
          onConfirm={async () => { close(); await logout(); navigate('/login', { replace: true }) }} />
      )}
      {confirmDialog}
    </AccountPage>
  )
}
