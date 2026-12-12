import { useAuth } from '../context/AuthContext.jsx'
import { barangayChoices } from '../constants/barangayChoices.js'

// The barangays the signed-in account may choose from (see constants/barangayChoices.js).
export default function useBarangayChoices(current) {
  const { user } = useAuth()
  return barangayChoices(user?.barangay_limit, current)
}
