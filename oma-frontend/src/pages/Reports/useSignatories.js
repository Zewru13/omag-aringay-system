import { useEffect, useMemo, useState } from 'react'
import api from '../../api/axiosInstance.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { editSigner, isOtherSigner, newSignersToSave, pickSavedSigner, signatureParams, signerRows } from '../../utils/signatories.js'

// What the Signatories block on a report page holds: the saved list (loaded once), one { name, position } per signing role, and the query
// parameters those rows make for the PDF. Prepared by starts as the logged-in user with the position of their kind of account (Administrator,
// Focal Person); the other three start empty; every box can be edited in the Signatories window. The picks themselves are not kept between
// visits, but a signer typed under "Other" is saved to the list (commitOthers, when the window is closed) so it is in the dropdown next time.
export function useSignatories() {
  const { user } = useAuth()
  const [list, setList] = useState([])
  const [edits, setEdits] = useState({})

  useEffect(() => {
    let alive = true
    api.get('/reports/signatories/')
      .then((r) => { if (alive) setList(Array.isArray(r.data) ? r.data : (r.data.results || [])) })
      .catch(() => { /* the window still works with typed names */ })
    return () => { alive = false }
  }, [])

  const rows = useMemo(() => signerRows(user, edits), [user, edits])
  const setField = (role, field, value) => setEdits((e) => editSigner(e, role, field, value))
  const pickSaved = (role, value) => setEdits((e) => pickSavedSigner(e, role, list, value))
  const params = useMemo(() => signatureParams(rows), [rows])
  const isOther = (role) => isOtherSigner(edits, role)

  // Saves the signers typed under Other (one request each) and then shows them as saved picks. A signer the server refuses (for example one
  // with the same name that was switched off in Manage Signatories) simply stays as typed. Returns how many were saved.
  const commitOthers = async () => {
    const wanted = newSignersToSave(edits, rows, list)
    const made = []
    for (const body of wanted) {
      try {
        const { data } = await api.post('/reports/signatories/', body)
        made.push(data)
      } catch { /* kept as typed for this printout */ }
    }
    if (made.length) setList((l) => [...l, ...made])
    // Every line that was Other is now a normal line (a saved pick if it was saved, typed text otherwise).
    setEdits((e) => Object.fromEntries(Object.entries(e).map(([role, edit]) => [role, { name: edit.name, position: edit.position }])))
    return made.length
  }

  return { list, user, rows, setField, pickSaved, params, isOther, commitOthers }
}
