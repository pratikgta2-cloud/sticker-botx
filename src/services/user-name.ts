interface User {
  id: number
  first_name: string
  last_name?: string
}

function formatUserName(user: User, url: boolean = false): string {
  let name: string = user.first_name
  if (user.last_name) name += ` ${user.last_name}`
  name = name.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  if (url) return `<a href="tg://user?id=${user.id}">${name}</a>`
  return name
}

export default formatUserName
