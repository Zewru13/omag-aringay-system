// The small rules of "Parcels on file" in Add Farm Parcels and of the window it opens. No screen and no network.
import { formatDate } from '../../utils/dateFormat.js'

// How many parcels the farmer has; '…' while they are being read.
export const onFileText = (list) => (list === null ? '…' : list.length === 0 ? 'None yet' : String(list.length))

export function registeredText(parcel) {
  if (!parcel.date_registered) return 'Not recorded'
  const day = formatDate(parcel.date_registered)
  return parcel.registered_by ? `${day} by ${parcel.registered_by}` : day
}

export const reportAddress = (farmerId, parcelId) => `/farmers/${farmerId}/parcels/overview/report/?format=pdf${parcelId ? `&parcel=${parcelId}` : ''}`
