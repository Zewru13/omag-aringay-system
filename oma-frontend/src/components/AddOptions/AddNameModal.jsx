import { useId, useState } from 'react'
import { Plus } from 'lucide-react'
import api from '../../api/axiosInstance.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { announceAddedName } from '../../hooks/useRememberedChoices.js'
import { canAddOptions, nameProblem, titleOf } from '../../utils/addOptions.js'
import { tidySpaces } from '../../pages/Monitoring/cycleAddOptions.js'
import { baseInputClasses } from '../UI/FormField.jsx'
import { SettingsField, SettingsFields } from '../UI/SettingsFormTable.jsx'
import AddWindow from './AddWindow.jsx'

// The window of "+ Add <thing>" for a list that is only names. With a `listKey` (a list the server keeps, see core/remembered_choices.py) an
// Admin or Focal Person adds the name to that list at once. For the other accounts, or with no list, the name is used in this form only.
export default function AddNameModal({ thing, listKey = null, existing = [], note = '', onClose, onSaved }) {
  const { user } = useAuth()
  const formId = `add-name-${useId()}`
  const [name, setName] = useState('')
  const keeps = Boolean(listKey) && canAddOptions(user?.role)

  const save = async () => {
    if (!keeps) { onSaved(tidySpaces(name)); return '' }
    const { data } = await api.post(`/remembered-choices/${listKey}/`, { name: tidySpaces(name) })
    announceAddedName(listKey, data.name)
    onSaved(data.name)
    return `"${data.name}" added to the list.`
  }

  return (
    <AddWindow title={`Add ${titleOf(thing)}`} subtitle={keeps ? 'It is saved to the list and chosen in your form.' : (note || 'It is chosen in your form.')}
      icon={Plus} formId={formId} saveLabel="Add" onClose={onClose} check={() => nameProblem(name, existing, thing)} save={save}>
      <SettingsFields title={titleOf(thing)}>
        <SettingsField label="Name *">
          <input className={baseInputClasses} aria-label={`${titleOf(thing)} name`} value={name} maxLength={100} autoFocus onChange={(e) => setName(e.target.value)} />
        </SettingsField>
      </SettingsFields>
    </AddWindow>
  )
}
