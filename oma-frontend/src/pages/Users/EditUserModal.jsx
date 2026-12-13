import { useState } from 'react'
import { Pencil } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import Button from '../../components/UI/Button.jsx'
import ConfirmDialog from '../../components/UI/ConfirmDialog.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import useDraftForm, { useDraftField } from '../../hooks/useDraftForm.js'
import { tidyPhone } from '../../utils/inputGuards.js'
import { useToast } from '../../context/ToastContext.jsx'
import { describeRole } from './userRoleHelpers.js'
import { assignmentToSave } from './focalBarangays.js'
import { composeFullName, splitFullName, validateUserForm } from './userForm.js'
import UserFormSections from './UserFormSections.jsx'

export default function EditUserModal({ user, onClose, onSuccess }) {
  // Farmer/Fisherfolk/Organization all share role=CITIZEN on the raw
  // account — their real type is fixed by how the account was created
  // (which record it's linked to), never something staff pick here, so
  // ADMIN/FOCAL PERSON never applies and role is never sent for them.
  const isCitizen = user.role === 'CITIZEN'
  // A new account whose e-mail link has not been clicked yet can be edited too: it already holds its barangays.
  const isWaiting = Boolean(user.is_waiting)
  const { showToast } = useToast()

  const { lastName: originalLast, firstName: originalFirst } = splitFullName(user.full_name, user.suffix)
  const originalData = {
    email:     user.email || '',
    lastName:  originalLast,
    firstName: originalFirst,
    suffix:    user.suffix || '',
    contact:   tidyPhone(user.contact_number || ''),   // an older number with dashes opens in the plain format
    role:      user.role || 'EVALUATOR',
    isActive:  user.is_active || isWaiting,
    barangays: user.barangays || [],
    sector:    user.monitoring_sector || '',
  }

  // What is typed is a draft: still here when the form is opened again (see hooks/useDraftForm.js).
  const draft = useDraftForm(`edit-user:${user.id}`)
  const [email,     setEmail]     = useDraftField(draft, 'email', originalData.email)
  const [lastName,  setLastName]  = useDraftField(draft, 'lastName', originalData.lastName)
  const [firstName, setFirstName] = useDraftField(draft, 'firstName', originalData.firstName)
  const [suffix,    setSuffix]    = useDraftField(draft, 'suffix', originalData.suffix)
  const [contact,   setContact]   = useDraftField(draft, 'contact', originalData.contact)
  const [role,      setRole]      = useDraftField(draft, 'role', originalData.role)
  const [isActive,  setIsActive]  = useDraftField(draft, 'isActive', originalData.isActive)
  const [barangays, setBarangays] = useDraftField(draft, 'barangays', originalData.barangays)
  const [sector,    setSector]    = useDraftField(draft, 'sector', originalData.sector)
  const [refused,   setRefused]   = useState(0)   // saves the server refused: the barangay list is asked again
  const [errors,       setErrors]       = useState({})
  const [error,        setError]        = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showConfirm,  setShowConfirm]  = useState(false)

  const values = { email, lastName, firstName, suffix, contact, role, isActive, barangays, sector }
  const hasChanges = JSON.stringify(values) !== JSON.stringify(originalData)

  const setters = { email: setEmail, lastName: setLastName, firstName: setFirstName, suffix: setSuffix, contact: setContact, role: setRole, isActive: setIsActive, barangays: setBarangays, sector: setSector }
  const set = (field, value) => {
    setters[field](value)
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }))
  }

  const askToSave = () => {
    const found = validateUserForm(isCitizen ? { ...values, role: 'CITIZEN' } : values)
    setErrors(found)
    if (Object.keys(found).length) return
    setShowConfirm(true)
  }

  const handleSave = async () => {
    setShowConfirm(false)
    setError('')
    setIsSubmitting(true)
    try {
      const { data } = await api.patch(`/accounts/users/${user.id}/`, {
        email,
        full_name:      composeFullName(lastName, firstName, suffix),
        suffix,
        contact_number: contact,
        // Never send role or status for a citizen account — neither is editable
        // here, and the role must never be overwritten to ADMIN/EVALUATOR.
        // The status is sent only when it was changed: saving an account still waiting to activate must not switch it off.
        ...(isCitizen ? {} : { role, ...(isActive !== originalData.isActive ? { is_active: isActive } : {}), ...assignmentToSave(role, barangays, sector) }),
      })
      // A new address for a waiting account: its new link and password go there.
      if (data?.email_sent === false) showToast('The new verification link could not be e-mailed. Use Resend verification email on this account.', 'error')
      draft.clear()
      onSuccess()
      onClose()
    } catch (err) {
      const d = err.response?.data
      setErrors((current) => ({ ...current, barangays: d?.barangays?.join(' '), sector: d?.monitoring_sector?.join(' ') }))
      setRefused((count) => count + 1)
      setError(d?.email?.[0] || d?.barangays?.join(' ') || d?.monitoring_sector?.join(' ') || d?.non_field_errors?.[0] || d?.detail || 'Unable to update user.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <ModalShell
        title="Edit User"
        subtitle={user.full_name}
        icon={Pencil}
        onClose={onClose}
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" isLoading={isSubmitting} disabled={!hasChanges} onClick={askToSave}>Save Changes</Button>
          </>
        }
      >
        <div className="space-y-3">
          <DraftBanner draft={draft} />
          <UserFormSections mode="edit" values={values} set={set} errors={errors} accountType={isCitizen ? describeRole(user).label : ''}
            accountId={user.id} waiting={isWaiting} refreshKey={refused} />
          {error && (
            <p className="rounded-lg bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-[13px] font-medium text-[#991B1B]">
              {error}
            </p>
          )}
        </div>
      </ModalShell>

      {showConfirm && (
        <ConfirmDialog variant="primary"
          title="Confirm Action"
          message={`Save changes to "${user.full_name}"?`}
          confirmLabel="Confirm"
          onConfirm={handleSave}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </>
  )
}
