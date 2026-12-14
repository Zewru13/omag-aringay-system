// The staff menu's groups for the signed-in person. A Focal Person works with their own barangays, so Registration and Cooperatives are
// replaced by one Barangay Management entry (the lists themselves stay reachable from it). The Admin's menu is unchanged.
// `barangays` is that entry; it keeps the key 'registration' so the phone menu puts it under the same tab. No screen here.
const REPLACED = ['registration', 'organization-management']

export function staffGroups(groups, { isFocal, barangays }) {
  if (!isFocal) return groups
  return [barangays, ...groups.filter((group) => !REPLACED.includes(group.key))]
}
