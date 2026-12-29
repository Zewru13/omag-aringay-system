import { useEffect, useRef, useState } from 'react'
import DraftBanner from '../../components/UI/DraftBanner.jsx'
import useDraftState from '../../hooks/useDraftState.js'
import { ArrowLeft, ArrowRight, Building2, Copy, KeyRound } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import { useToast } from '../../context/ToastContext.jsx'
import ModalShell from '../../components/UI/ModalShell.jsx'
import Button from '../../components/UI/Button.jsx'
import { FormSection } from '../../components/UI/FormTable.jsx'
import OrganizationFormSections from './OrganizationFormSections.jsx'
import { EMPTY_ORGANIZATION, changeOrganization, organizationBody } from './organizationForm.js'
import { localToday } from '../../utils/inputGuards.js'
import { agencyOptionsFor } from './agencyOptions.js'
import EquipmentLinesEditor from './EquipmentLinesEditor.jsx'
import { equipmentLinePayload } from './registrationEquipment.js'
import MembersEditor from './MembersEditor.jsx'
import ImportFileAttach from './ImportFileAttach.jsx'
import { memberOutcome, memberPayload, memberRefusal } from './registrationMembers.js'
import StepIndicator from '../../components/UI/StepIndicator.jsx'
import CooperativeReviewStep from './CooperativeReviewStep.jsx'
import { CREATE_STEPS, firstStepProblem, serverRefusal, stepProblem } from './organizationWizard.js'

// Add Cooperative, in four steps: 1. Details. 2. Equipment (optional). 3. Members (optional). 4. Review and Save. Nothing is saved
// before the last step.
// A second click that lands on Add Cooperative this soon after the review appears is the tail of a double click on Next.
const DOUBLE_CLICK_MS = 600

export default function CreateOrganizationModal({ type: assocType = 'farmers', noImports = false, onClose, onSuccess }) {
  const { showToast } = useToast()
  // What is typed is a draft: it is still here when the window is opened again (see hooks/useDraftState.js). One per kind of organization.
  const [work, setWork, draft] = useDraftState(`create-organization:${assocType}`, () => ({ form: EMPTY_ORGANIZATION, equipment: [], members: [] }))
  const { form, equipment, members = [] } = work   // equipment: what the organization has; members: registered people to add to it. Both are saved with it
  const setForm = (next) => setWork((w) => ({ ...w, form: typeof next === 'function' ? next(w.form) : next }))
  const setEquipment = (next) => setWork((w) => ({ ...w, equipment: typeof next === 'function' ? next(w.equipment) : next }))
  const setMembers = (next) => setWork((w) => ({ ...w, members: typeof next === 'function' ? next(w.members || []) : next }))
  const [importFile,    setImportFile]    = useState(null)   // a members file to import once the organization is saved (a file cannot be kept in the draft)
  const [equipmentFile,  setEquipmentFile]  = useState(null)   // an equipment file to import once the organization is saved
  const [createdOrg,    setCreatedOrg]    = useState(null)
  const [error,        setError]        = useState('')
  const [formErrors,   setFormErrors]   = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [step,         setStep]         = useState('details')
  const reviewShownAt = useRef(0)
  const bodyRef = useRef(null)
  // A new step starts at its top. (The window's scrolling area is the box around this content.) The review notes when it appeared.
  useEffect(() => {
    bodyRef.current?.parentElement?.scrollTo({ top: 0 })
    if (step === 'review') reviewShownAt.current = Date.now()
  }, [step])
  const [handover,     setHandover]     = useState(null)

  const typeLabel = assocType === 'farmers' ? "Farmers' Organization" : 'Fisherfolk Organization'

  const set = (field, value) => {
    setForm(changeOrganization(form, field, value))
    setFormErrors((e) => { const n = { ...e }; delete n[field]; if (field === 'date_organized') delete n.date_registered; return n })
  }

  const stepIndex = CREATE_STEPS.findIndex((s) => s.key === step)
  const goTo = (next) => {
    setError('')
    setStep(next)
  }
  const showProblem = (at, problem) => {
    setStep(at)
    setError(problem.message)
    if (problem.fields) setFormErrors(problem.fields)
  }

  // "Next" (and Enter in a box) only ever goes forward; saving is the review's own button.
  const handleNext = (e) => {
    e.preventDefault()
    if (step === 'review') return
    const problem = stepProblem(step, work, localToday())
    if (problem) showProblem(step, problem)
    else goTo(CREATE_STEPS[stepIndex + 1].key)
  }

  // "Discard draft": a blank form again, from step 1.
  const startOver = () => {
    draft.discard()
    setImportFile(null)
    setEquipmentFile(null)
    setFormErrors({})
    goTo('details')
  }

  const handleSave = async () => {
    if (isSubmitting || Date.now() - reviewShownAt.current < DOUBLE_CLICK_MS) return
    const found = firstStepProblem(work, localToday())
    if (found) { showProblem(found.step, found); return }
    setError('')
    setIsSubmitting(true)
    try {
      const { data: created } = await api.post(`/organizations/${assocType}/`, {
        ...organizationBody(form),
        new_equipment: equipment.map((line) => equipmentLinePayload(line, assocType)),
      })
      draft.clear()
      // The organization exists now: add its members one by one, through the same rules as the Add Member window of its page.
      const failures = []
      for (const line of members) {
        try {
          await api.post(`/organizations/${assocType}/${created.id}/members/`, memberPayload(line, assocType, form.date_registered, localToday()))
        } catch (err) {
          failures.push({ name: line.name, reason: memberRefusal(err.response?.data) })
        }
      }
      const outcome = memberOutcome(members.length, failures)
      if (outcome.kind !== 'none') showToast(outcome.text, outcome.kind === 'ok' ? 'success' : 'error')
      setCreatedOrg(created)
      const done = () => onSuccess({ importFile, equipmentFile, organization: created })
      const activation = created?.activation
      if (activation?.activated && activation.email_sent) {
        showToast(`Account activated. The login details were emailed to ${form.email_address}.`, 'success')
        done()
      } else if (activation?.activated) {
        // The email could not be sent: show the temporary password once so staff can hand it over.
        setHandover(activation)
      } else {
        showToast(`${typeLabel} created successfully.`, 'success')
        done()
      }
    } catch (err) {
      const refusal = serverRefusal(err.response?.data)
      showProblem(refusal.step, refusal)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (handover) {
    const expires = handover.expires_at ? new Date(handover.expires_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' }) : ''
    const copyPassword = () => { try { navigator.clipboard.writeText(handover.default_password) } catch { /* the password is on screen */ } }
    return (
      <ModalShell
        title="Account activated: hand over the password"
        subtitle={`${typeLabel} created.`}
        icon={KeyRound}
        onClose={() => onSuccess({ importFile, equipmentFile, organization: createdOrg })}
        footer={<Button type="button" onClick={() => onSuccess({ importFile, equipmentFile, organization: createdOrg })}>Done</Button>}
      >
        <div className="space-y-3 text-[13px] text-[#4A5E4A]">
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-800">
            The email could not be sent{handover.reason ? ` (${handover.reason.replace(/\.$/, '')})` : ''}. Give the organization this password
            yourself. It is shown only now.
          </p>
          <div>
            <span className="block text-[12px] text-[#7A8E7A]">Login</span>
            <span className="font-medium text-[#1B2B1B]">{handover.login}</span>
          </div>
          <div>
            <span className="block text-[12px] text-[#7A8E7A]">Temporary password</span>
            <span className="flex items-center gap-2">
              <code className="rounded bg-[#F1F6F1] px-2 py-1 text-[15px] font-semibold tracking-wide text-[#1B2B1B]">{handover.default_password}</code>
              <Button type="button" size="sm" variant="outline" icon={Copy} onClick={copyPassword}>Copy</Button>
            </span>
          </div>
          {expires && <p className="text-[12px] text-[#7A8E7A]">It must be changed at first login and stops working on {expires}.</p>}
        </div>
      </ModalShell>
    )
  }

  const back = (to) => (
    <Button key="back" type="button" variant="outline" disabled={isSubmitting} onClick={() => goTo(to)}>
      <ArrowLeft size={14} aria-hidden="true" /> Back
    </Button>
  )
  const nextButton = (key, label) => (
    <Button key={key} type="submit" form="create-organization-form">{label} <ArrowRight size={14} aria-hidden="true" /></Button>
  )
  const footer = (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      {step === 'details' ? <Button key="cancel" onClick={onClose} type="button" variant="outline">Cancel</Button> : back(CREATE_STEPS[stepIndex - 1].key)}
      {step === 'details' && nextButton('next-details', 'Next: Equipment')}
      {step === 'equipment' && nextButton('next-equipment', 'Next: Members')}
      {step === 'members' && nextButton('next-members', 'Next: Review and Save')}
      {step === 'review' && (
        <Button key="save" type="button" isLoading={isSubmitting} disabled={isSubmitting} onClick={handleSave}>Add Organization</Button>
      )}
    </div>
  )

  return (
    <ModalShell
      title="Add New Organization"
      subtitle={`Create a new ${assocType === 'farmers' ? "farmers' organization" : 'fisherfolk organization'} in Aringay.`}
      icon={Building2}
      onClose={() => { if (!isSubmitting) onClose() }}
      maxWidth="max-w-4xl"
      footer={footer}
    >
      <div ref={bodyRef} className="space-y-3" data-testid="add-cooperative-window">
        <StepIndicator steps={CREATE_STEPS} currentIndex={stepIndex} />
        <DraftBanner draft={{ ...draft, discard: startOver }} />
        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">
            {error}
          </p>
        )}

        <form id="create-organization-form" className="space-y-3" onSubmit={handleNext}>
          {step === 'details' && <OrganizationFormSections form={form} onChange={set} errors={formErrors} agencyOptions={agencyOptionsFor(assocType)} />}

          {/* Equipment the cooperative has: saved with it */}
          {step === 'equipment' && (
            <FormSection title="Equipment">
              <div className="space-y-3 p-3">
                <p className="text-[12px] text-[#7A8E7A]">Optional. The equipment the organization has now; it can also be added later from the organization's page.</p>
                <EquipmentLinesEditor type={assocType} lines={equipment} onChange={setEquipment} />
                {!noImports && (
                  <div className="mt-3 rounded-xl border border-[#E2E8E2] bg-[#F9FAF9] p-3">
                    <p className="mb-1 text-[12px] font-semibold text-[#1A2B1A]">Import equipment from a file</p>
                    <p className="mb-2 text-[12px] text-[#7A8E7A]">Attach the equipment file. Once the organization is saved, the Import Equipment window opens with the file so you can check it before it is imported.</p>
                    <ImportFileAttach chooseLabel="Import equipment" templateUrl={`/organizations/${assocType}/equipment/import/template/`}
                      templateFilename={`${assocType}_organization_equipment_import_template.xlsx`} file={equipmentFile} onFile={setEquipmentFile} />
                  </div>
                )}
              </div>
            </FormSection>
          )}

          {/* Members: registered farmers / fisherfolk added once the cooperative is saved, or a members file imported */}
          {step === 'members' && (
            <FormSection title="Members">
              <div className="space-y-3 p-3">
                <p className="text-[12px] text-[#7A8E7A]">Optional. Pick registered {assocType === 'farmers' ? 'farmers' : 'fisherfolk'}{noImports ? '' : ' or import a members file'}. They are added when the organization is saved; more can be added later from its page.</p>
                <MembersEditor type={assocType} lines={members} onChange={setMembers} registered={form.date_registered}
                  importFile={importFile} onImportFile={noImports ? null : setImportFile} />
              </div>
            </FormSection>
          )}

          {step === 'review' && (
            <CooperativeReviewStep form={form} agencyOptions={agencyOptionsFor(assocType)} equipment={equipment} members={members}
              equipmentFile={equipmentFile} membersFile={importFile} today={localToday()} />
          )}
        </form>
      </div>
    </ModalShell>
  )
}
