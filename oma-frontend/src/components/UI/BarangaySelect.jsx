import FormField, { baseInputClasses } from './FormField.jsx'
import useBarangayChoices from '../../hooks/useBarangayChoices.js'

function BarangaySelect({
  id,
  label,
  value,
  onChange,
  required = false,
  includeAllOption = false,
  error,
}) {
  const myBarangays = useBarangayChoices(value)
  return (
    <FormField label={label} required={required} error={error}>
      <select
        id={id}
        className={baseInputClasses}
        value={value}
        onChange={onChange}
        required={required}
      >
        {includeAllOption ? (
          <option value="">All Barangays</option>
        ) : (
          <option value="" disabled>
            Select barangay...
          </option>
        )}
        {myBarangays.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>
    </FormField>
  )
}

export default BarangaySelect
