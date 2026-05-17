export function parseSpotifyUrl(url: string): { type: 'playlist' | 'album'; id: string } | null {
  const urlMatch = url.match(/open\.spotify\.com\/(playlist|album)\/([A-Za-z0-9]+)/)
  if (urlMatch) return { type: urlMatch[1] as 'playlist' | 'album', id: urlMatch[2] }
  const uriMatch = url.match(/^spotify:(playlist|album):([A-Za-z0-9]+)$/)
  if (uriMatch) return { type: uriMatch[1] as 'playlist' | 'album', id: uriMatch[2] }
  return null
}
