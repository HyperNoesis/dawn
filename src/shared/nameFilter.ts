/** Blocks plainly abusive or impersonating display names. A first line of defence, not moderation. */
const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'porn', 'rapist', 'hitler', 'nazi', 'admin', 'moderator'];
export function isNameAllowed(name: string): boolean {
  const flat = name.toLowerCase().replace(/[013457@$]/g, (c) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' })[c] ?? c).replace(/[^a-z]/g, '');
  return !BLOCKED.some((word) => flat.includes(word));
}
