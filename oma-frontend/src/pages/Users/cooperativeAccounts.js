// The small rules of the Cooperative Accounts page (the status and sign-in texts are the Citizen Accounts ones). No screen and no network.

export const cooperativePath = (row) => `/organizations/${row.record_type === 'FISHERFOLK_ORG' ? 'fisherfolk' : 'farmers'}/${row.record_id}`
