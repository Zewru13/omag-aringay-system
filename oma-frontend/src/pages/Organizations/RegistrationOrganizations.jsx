import { X } from 'lucide-react'
import SearchSelect from '../../components/UI/SearchSelect.jsx'
import { addOrganization, chosenIds, makeMain, removeOrganization } from './organizationChoice.js'

// The organization box of Register Farmer and Register Fisherfolk: the ones chosen so far (one of them Main), a box to search for one more, and
// "+ Add organization" at the end of its list (the window that opens it belongs to the registration window: see onAdd).
//   organizations  [{ id, name }] to choose from
//   choice         { main, others } ids
export default function RegistrationOrganizations({ id, ariaLabel, organizations, choice, onChange, onAdd }) {
  const chosen = chosenIds(choice)
  const nameOf = (orgId) => organizations.find((o) => o.id === orgId)?.name || 'Organization'

  return (
    <div className="space-y-1.5">
      {chosen.length > 0 && (
        <ul className="space-y-1.5" aria-label={`Chosen: ${ariaLabel}`}>
          {chosen.map((orgId) => (
            <li key={orgId} className="flex items-center gap-2 rounded-lg border border-[#E2E8E2] bg-[#F7FAF7] py-1 pl-3 pr-1">
              <span className="min-w-0 flex-1 truncate text-[13px] text-[#1A2B1A]">{nameOf(orgId)}</span>
              {chosen.length > 1 && (
                <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-[#4A5E4A] max-md:min-h-[44px]">
                  <input type="radio" name={`${id}-main`} className="accent-[#1B4D2E]" checked={orgId === choice.main}
                    onChange={() => onChange(makeMain(choice, orgId))} />
                  Main
                </label>
              )}
              <button type="button" onClick={() => onChange(removeOrganization(choice, orgId))} aria-label={`Remove ${nameOf(orgId)}`} title="Remove"
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded text-[#7A8E7A] hover:bg-[#EBF5EE] hover:text-[#1A2B1A] max-md:h-11 max-md:w-11">
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <SearchSelect
        id={id}
        ariaLabel={ariaLabel}
        options={organizations.filter((o) => !chosen.includes(o.id)).map((o) => ({ value: o.id, label: o.name }))}
        value={null}
        onChange={(value) => { if (value !== null) onChange(addOrganization(choice, value)) }}
        placeholder={chosen.length ? 'Add another: type the organization name' : 'Type the organization name'}
        actionLabel="+ Add organization"
        onAction={onAdd}
      />
    </div>
  )
}
