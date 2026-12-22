const encode = (text: string) => btoa(String.fromCodePoint(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const decode = (text: string) => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.codePointAt(0) ?? 0))

export const programHash = (source: string) => `#program=${encode(source)}`

export function readProgram(hash: string): string | null {
  const match = /^#program=([\w-]+)$/.exec(hash)
  if (!match) return null
  try {
    return decode(match[1])
  } catch {
    return null
  }
}
