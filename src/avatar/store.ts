/**
 * This device's avatar. Kept on the iPad for now; it moves to the kid's profile on the
 * server when QR logins per kid arrive (decision 0004).
 */
import { cleanAvatar, DEFAULT_AVATAR, type Avatar } from './avatar';

const KEY = 'dh.avatar';

export function loadAvatar(): Avatar {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return cleanAvatar(JSON.parse(saved));
  } catch { /* fall through */ }
  // First time: borrow the name typed in the Design Studio, if any.
  let name = '';
  try { name = JSON.parse(localStorage.getItem('studio.designer') ?? '""'); } catch { /* none */ }
  return cleanAvatar({ ...DEFAULT_AVATAR, name });
}

export function saveAvatar(a: Avatar) {
  localStorage.setItem(KEY, JSON.stringify(cleanAvatar(a)));
}
