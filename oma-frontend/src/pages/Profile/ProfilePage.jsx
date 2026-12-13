import { useEffect, useState } from "react"
import { Edit, Pencil } from "lucide-react"
import { useNavigate } from "react-router-dom"
import PageLayout from "../../components/Layout/PageLayout.jsx"
import Button from "../../components/UI/Button.jsx"
import ConfirmDialog from "../../components/UI/ConfirmDialog.jsx"
import ModalShell from "../../components/UI/ModalShell.jsx"
import PasswordRequirementChecklist from "../../components/UI/PasswordRequirementChecklist.jsx"
import { passwordMeetsRules } from "../../utils/passwordRules.js"
import { AvatarBox } from "../../components/Profile/ProfileKit.jsx"
import { avatarKeyForUser } from "../../components/Avatar/avatarArt.js"
import { profileRows, profileWarnings, roleLabel as staffRoleLabel } from "./staffProfile.js"
import { baseInputClasses } from "../../components/UI/FormField.jsx"
import { FormCell, FormRow, FormRows, FormSection, FormValue } from "../../components/UI/FormTable.jsx"
import PhoneInput from "../../components/UI/PhoneInput.jsx"
import { formatDate } from "../../utils/dateFormat.js"
import EmailInput from "../../components/UI/EmailInput.jsx"
import api from "../../api/axiosInstance.js"
import { useAuth } from "../../context/AuthContext.jsx"
import { SECTOR_LABEL } from "../../utils/sectorAccess.js"
import { useToast } from "../../context/ToastContext.jsx"

// The staff's own profile: the avatar, name and role with a plain pencil button (no fill, no circle), then one plain table of the account's details (staffProfile.js
// decides the rows and the warnings). Every change (name, email, username, password) is made in the one Edit Profile window.
//
// Email and username are separate sign-in names here (accounts/serializers.py, MeUpdateSerializer), and changing either asks for the current
// password (accounts/views.py, MeView.patch), because the email is part of the account's verification and reset.

function ProfilePage() {
  const { updateUser, logout } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [profile, setProfile] = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  // Single edit modal — full name, email, username, and password, all
  // together, replacing the previous inline full-name pencil and the
  // separate Change Password card.
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [form, setForm] = useState({ full_name: "", email: "", username: "", contact_number: "" })
  const [passwords, setPasswords] = useState({ current_password: "", new_password: "", confirm_new_password: "" })
  const [formError, setFormError] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [showPwConfirm, setShowPwConfirm] = useState(false)
  const [pendingPasswordChange, setPendingPasswordChange] = useState(null)

  const fetchProfile = async () => {
    try {
      const res = await api.get("/accounts/me/")
      setProfile(res.data)
    } catch {
      // profile remains null
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { fetchProfile() }, [])

  const roleLabel = staffRoleLabel(profile?.role)

  const openEditModal = () => {
    setForm({
      full_name: profile?.full_name || "",
      email: profile?.email || "",
      username: profile?.username || "",
      contact_number: profile?.contact_number || "",
    })
    setPasswords({ current_password: "", new_password: "", confirm_new_password: "" })
    setFormError("")
    setIsEditOpen(true)
  }

  const closeEditModal = () => {
    setIsEditOpen(false)
    setFormError("")
  }

  const applyProfileChanges = async (changedFields, currentPasswordIfNeeded) => {
    const payload = { ...changedFields }
    if (currentPasswordIfNeeded) payload.current_password = currentPasswordIfNeeded
    const res = await api.patch("/accounts/me/", payload)
    setProfile(res.data)
    updateUser(res.data)
  }

  const doChangePassword = async () => {
    if (!pendingPasswordChange) return
    setShowPwConfirm(false)
    setIsSaving(true)
    try {
      await api.post("/accounts/change-password/", pendingPasswordChange)
      showToast("Profile updated. Signing you out to log in with your new password…", "success")
      setTimeout(() => { logout(); navigate("/login") }, 800)
    } catch (err) {
      const data = err.response?.data
      setFormError(data?.new_password?.[0] || data?.non_field_errors?.[0] || data?.detail || "Unable to update password.")
      setIsSaving(false)
      setIsEditOpen(true)
    } finally {
      setPendingPasswordChange(null)
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError("")

    const changedFields = {}
    if (form.full_name !== (profile?.full_name || "")) changedFields.full_name = form.full_name
    if (form.email !== (profile?.email || "")) changedFields.email = form.email
    if (form.username !== (profile?.username || "")) changedFields.username = form.username
    if (form.contact_number !== (profile?.contact_number || "")) changedFields.contact_number = form.contact_number
    const identityChanged = "email" in changedFields || "username" in changedFields

    const wantsPasswordChange = Boolean(passwords.new_password || passwords.confirm_new_password)

    if (wantsPasswordChange) {
      if (passwords.new_password !== passwords.confirm_new_password) {
        setFormError("New passwords do not match.")
        return
      }
      if (!passwordMeetsRules(passwords.new_password)) {
        setFormError("New password must have at least 8 characters, 1 capital letter, 1 special character and 3 numbers.")
        return
      }
    }

    const needsCurrentPassword = identityChanged || wantsPasswordChange
    if (needsCurrentPassword && !passwords.current_password) {
      setFormError("Current password is required to change your email, username, or password.")
      return
    }

    if (Object.keys(changedFields).length === 0 && !wantsPasswordChange) {
      closeEditModal()
      return
    }

    setIsSaving(true)
    try {
      if (Object.keys(changedFields).length > 0) {
        await applyProfileChanges(changedFields, identityChanged ? passwords.current_password : undefined)
      }

      if (wantsPasswordChange) {
        setPendingPasswordChange(passwords)
        setIsEditOpen(false)
        setShowPwConfirm(true)
        setIsSaving(false)
        return
      }

      showToast("Profile updated successfully.", "success")
      closeEditModal()
    } catch (err) {
      const data = err.response?.data
      setFormError(
        data?.email?.[0] || data?.username?.[0] || data?.full_name?.[0]
        || data?.contact_number?.[0] || data?.current_password?.[0] || data?.detail || "Unable to save profile. Please try again."
      )
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <PageLayout title="My Profile" subtitle="View and update your account information">
        <div className="flex min-h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#E2E8E2] border-t-[#1B4D2E]" />
        </div>
      </PageLayout>
    )
  }

  return (
    <>
      <PageLayout title="My Profile" subtitle="View and update your account information">
        <div className="space-y-3">
          {profileWarnings(profile).map((warning) => (
            <p key={warning} role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-800">{warning}</p>
          ))}

          <section aria-label="My profile" className="overflow-hidden rounded-xl border border-[#E2E8E2] bg-white">
            <div className="flex flex-wrap items-center gap-3 border-b border-[#E2E8E2] px-5 py-4">
              <AvatarBox avatarKey={avatarKeyForUser(profile)} />
              <div className="min-w-0 flex-1">
                <h1 className="break-words text-[20px] font-semibold leading-tight text-[#1A2B1A]">{profile?.full_name || profile?.username || "—"}</h1>
                <p className="mt-1 text-[13px] text-[#4A5E4A]">{roleLabel}</p>
              </div>
              <Button icon={Pencil} onClick={openEditModal} variant="ghost" iconOnly className="shrink-0 hover:!bg-transparent hover:opacity-70 focus-visible:!ring-0 focus-visible:!ring-offset-0 focus-visible:[&>svg]:scale-125">Edit profile</Button>
            </div>

            <dl className="divide-y divide-[#E2E8E2]">
              {profileRows(profile, formatDate).map((row) => (
                <div key={row.key} className="grid gap-x-4 gap-y-0.5 px-5 py-3 sm:grid-cols-[200px_minmax(0,1fr)]">
                  <dt className="text-[13px] text-[#5F735F]">{row.label}</dt>
                  <dd className={`break-words text-[14px] ${row.value ? "text-[#1A2B1A]" : "text-[#8AA08A]"}`}>{row.value || "—"}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </PageLayout>

      {isEditOpen && (
        <ModalShell
          title="Edit Profile"
          subtitle="Update your account details or password"
          icon={Edit}
          onClose={closeEditModal}
          maxWidth="max-w-3xl"
          footer={(
            <>
              <Button onClick={closeEditModal} type="button" variant="outline">Cancel</Button>
              <Button type="submit" form="edit-profile-form" isLoading={isSaving}>Save Changes</Button>
            </>
          )}
        >
          <form id="edit-profile-form" onSubmit={handleSave} className="space-y-3">
            <FormSection title="Account">
              <FormRows label="Account">
                <FormRow>
                  <FormCell label="Full Name" wide>
                    <input
                      className={baseInputClasses}
                      type="text"
                      value={form.full_name}
                      onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                    />
                  </FormCell>
                </FormRow>
                <FormRow>
                  <FormCell label="Email Address">
                    <EmailInput
                      className={baseInputClasses}
                      value={form.email}
                      onChange={(v) => setForm((f) => ({ ...f, email: v }))}
                    />
                  </FormCell>
                  <FormCell label="Username">
                    <input
                      className={baseInputClasses}
                      type="text"
                      value={form.username}
                      onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    />
                  </FormCell>
                </FormRow>
                <FormRow>
                  <FormCell label="Contact Number">
                    <PhoneInput
                      className={baseInputClasses}
                      value={form.contact_number}
                      onChange={(v) => setForm((f) => ({ ...f, contact_number: v }))}
                    />
                  </FormCell>
                  <FormCell label="Role"><FormValue>{roleLabel}</FormValue></FormCell>
                </FormRow>
                {/* Only shown: a Focal Person who could change these would be choosing what they may see. */}
                {profile?.role === "EVALUATOR" && (
                  <FormRow>
                    <FormCell label="Monitoring" wide><FormValue>{SECTOR_LABEL[profile.monitoring_sector] || "Not set yet"}</FormValue></FormCell>
                  </FormRow>
                )}
                {profile?.role === "EVALUATOR" && (
                  <FormRow>
                    <FormCell label="Assigned Barangays" wide
                      hint={<p className="mt-1 text-[11.5px] leading-[1.5] text-[#7A8E7A]">Only the Admin can change these.</p>}>
                      <FormValue>{profile.barangays?.length ? profile.barangays.join(", ") : "None yet"}</FormValue>
                    </FormCell>
                  </FormRow>
                )}
                <FormRow>
                  <FormCell label="Date Joined" wide><FormValue>{profile?.date_joined ? formatDate(profile.date_joined) : "—"}</FormValue></FormCell>
                </FormRow>
              </FormRows>
            </FormSection>

            <FormSection title="Change Password">
              <FormRows label="Change Password">
                <FormRow>
                  <FormCell label="New Password">
                    <input
                      autoComplete="new-password"
                      className={baseInputClasses}
                      type="password"
                      value={passwords.new_password}
                      onChange={(e) => setPasswords((p) => ({ ...p, new_password: e.target.value }))}
                    />
                  </FormCell>
                  <FormCell label="Confirm New Password">
                    <input
                      autoComplete="new-password"
                      className={baseInputClasses}
                      type="password"
                      value={passwords.confirm_new_password}
                      onChange={(e) => setPasswords((p) => ({ ...p, confirm_new_password: e.target.value }))}
                    />
                  </FormCell>
                </FormRow>
                {passwords.new_password && (
                  <FormRow>
                    <FormCell label="Requirements" wide>
                      <PasswordRequirementChecklist password={passwords.new_password} />
                    </FormCell>
                  </FormRow>
                )}
              </FormRows>
              <p className="border-t border-[#F0F4F0] px-3 py-2 text-[11.5px] text-[#7A8E7A]">Leave both empty to keep your password.</p>
            </FormSection>

            <FormSection title="Confirm It Is You">
              <FormRows label="Confirm it is you">
                <FormRow>
                  <FormCell label="Current Password" wide
                    hint={<p className="mt-1 text-[11.5px] leading-[1.5] text-[#7A8E7A]">Required only if you change your email, username, or password above.</p>}>
                    <input
                      autoComplete="current-password"
                      className={baseInputClasses}
                      type="password"
                      value={passwords.current_password}
                      onChange={(e) => setPasswords((p) => ({ ...p, current_password: e.target.value }))}
                    />
                  </FormCell>
                </FormRow>
              </FormRows>
            </FormSection>

            {formError && (
              <p className="rounded-lg bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-[13px] font-medium text-[#991B1B]">
                {formError}
              </p>
            )}
          </form>
        </ModalShell>
      )}

      {showPwConfirm && (
        <ConfirmDialog variant="primary"
          title="Change Password"
          message="Your other profile changes have been saved. Your current session will end after the password is changed and you will need to log in again."
          confirmLabel="Change Password"
          onConfirm={doChangePassword}
          onCancel={() => { setShowPwConfirm(false); setPendingPasswordChange(null) }}
        />
      )}
    </>
  )
}

export default ProfilePage
