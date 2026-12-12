// Which member a cooperative's request is for: the one whose screens are open (/member-records/<id>...). axiosInstance reads it from the
// address as each request is sent and adds the X-Acting-Member header, so it is right from the page's first request to its last, with nothing
// to set or to clear. The server checks every time that they are a current member.
export function actingMemberFrom(pathname) {
  const match = /^\/member-records\/(\d+)(\/|$)/.exec(pathname || '')
  return match ? Number(match[1]) : null
}

export const actingMember = () => actingMemberFrom(globalThis.location?.pathname)
