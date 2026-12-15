import { FormSection } from '../../components/UI/FormTable.jsx'
import { reviewDetails, reviewEquipment, reviewMembers } from './organizationWizard.js'

// Step 4 of Add Cooperative: everything that is about to be saved. Attached files are not read here: their Import window opens, with
// its own preview, once the cooperative exists.

const NONE = 'px-3 py-2.5 text-[13px] text-[#7A8E7A]'
const ITEM = 'px-3 py-2 text-[13px] text-[#1A2B1A]'

function FileNote({ file, window: opens }) {
  if (!file) return null
  return (
    <p className="border-t border-[#F0F4F0] bg-[#F9FAF9] px-3 py-2 text-[12.5px] text-[#4A5E4A]">
      Attached file: <span className="break-all font-medium text-[#1A2B1A]">{file.name}</span>. Once the organization is saved, the {opens}{' '}
      window opens with it, so you can check it before it is imported.
    </p>
  )
}

export default function CooperativeReviewStep({ form, agencyOptions, equipment, members, equipmentFile, membersFile, today }) {
  const people = reviewMembers(members, form.date_registered, today)
  return (
    <div className="space-y-3" data-testid="cooperative-review">
      <p className="text-[13px] text-[#1A2B1A]">Check everything, then press <span className="font-semibold">Add Organization</span>. Nothing has been saved yet.</p>

      <FormSection title="Details">
        <dl className="grid gap-x-4 gap-y-2 p-3 md:grid-cols-2">
          {reviewDetails(form, agencyOptions).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#7A8E7A]">{label}</dt>
              <dd className="break-words text-[13px] text-[#1A2B1A]">{value}</dd>
            </div>
          ))}
        </dl>
      </FormSection>

      <FormSection title={`Equipment (${equipment.length})`}>
        {equipment.length === 0 ? <p className={NONE}>No equipment typed in.</p> : (
          <ul className="divide-y divide-[#F0F4F0]">{reviewEquipment(equipment).map((line, i) => <li key={equipment[i]._uid} className={ITEM}>{line}</li>)}</ul>
        )}
        <FileNote file={equipmentFile} window="Import Equipment" />
      </FormSection>

      <FormSection title={`Members (${people.length})`}>
        {people.length === 0 ? <p className={NONE}>No members picked.</p> : (
          <ul className="divide-y divide-[#F0F4F0]">
            {people.map((m) => (
              <li key={m.key} className={`${ITEM} flex flex-wrap items-baseline justify-between gap-x-3`}>
                <span><span className="font-medium">{m.name}</span> <span className="text-[11.5px] text-[#7A8E7A]">{m.rsbsa}</span></span>
                <span className="text-[#4A5E4A]">{m.position} · joined {m.joined}</span>
              </li>
            ))}
          </ul>
        )}
        <FileNote file={membersFile} window="Import Members" />
      </FormSection>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[12px] text-[#7A8E7A]">
        Officers can be assigned after this organization is created and has members — from the organization's detail page.
      </p>
    </div>
  )
}
