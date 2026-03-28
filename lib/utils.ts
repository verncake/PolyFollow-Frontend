import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatTimeAgo(timestamp: string | number | Date): string {
  let date: Date;
  if (typeof timestamp === 'object') {
    if (timestamp instanceof Date) {
      date = timestamp;
    } else {
      // Handle invalid object
      return 'Invalid date';
    }
  } else if (typeof timestamp === 'string') {
    // ISO date string - parse directly
    date = new Date(timestamp);
    if (isNaN(date.getTime())) {
      return 'Invalid date';
    }
  } else {
    // Unix timestamp - could be in seconds or milliseconds
    // Detect by magnitude: if >= 10^12, assume milliseconds; otherwise seconds
    const ms = timestamp >= 10 ** 12 ? timestamp : timestamp * 1000;
    date = new Date(ms);
    if (isNaN(date.getTime())) {
      return 'Invalid date';
    }
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  // Handle future dates or invalid dates
  if (diffMs < 0 || isNaN(diffMs)) {
    return 'Just now';
  }

  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays >= 1) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const mins = String(date.getMinutes()).padStart(2, '0');
    const secs = String(date.getSeconds()).padStart(2, '0');
    return `${year}/${month}/${day}, ${hours}:${mins}:${secs}`;
  }

  if (diffHours >= 1) {
    return `${diffHours}h ago`;
  }

  if (diffMins >= 1) {
    return `${diffMins}m ago`;
  }

  return 'Just now';
}
