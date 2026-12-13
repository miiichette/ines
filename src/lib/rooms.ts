import type { ROOMS as ROOM_IDS } from './core/schemas';

export type RoomId = (typeof ROOM_IDS)[number];

export interface Room {
  id: RoomId;
  name: string;
  sub: string;
  /** SVG path data (24x24 grid) for the room's line icon. */
  icon: string;
  tint: number;
  /** Honest status: which release brings the full room. */
  planned: string;
  blurb: string;
}

export const ROOM_LIST: Room[] = [
  { id: 'writing', name: 'Writing Room', sub: 'Stories and story bible', icon: 'M4 20l4-1 11-11-3-3L5 16z M14 6l3 3', tint: 0, planned: 'Open now', blurb: 'Projects, chapters on a board, a reference shelf of links to your documents, and word counts. Characters, scenes, plot threads and foreshadowing come next.' },
  { id: 'study', name: 'Study', sub: 'Admin cases', icon: 'M6 3h9l3 3v15H6z M9 11h6 M9 15h6', tint: 1, planned: 'Open now', blurb: 'Administrative cases: what needs you, and what you are waiting on someone else for. Budgets and bills come later.' },
  { id: 'stars', name: 'Celestial Room', sub: 'Readings, dreams and charts', icon: 'M12 3l2.2 6.3L21 12l-6.8 2.7L12 21l-2.2-6.3L3 12l6.8-2.7z', tint: 2, planned: 'Open now', blurb: 'A log for the readings you do with your own cards, a dream journal, and birth charts worked out in your browser. Symbolic and reflective, never predictive.' },
  { id: 'friends', name: 'My People', sub: 'Friendship journal', icon: 'M3 6h18v12H3z M3 6l9 7 9-7', tint: 3, planned: 'Open now', blurb: 'A page for each friend: birthdays and other yearly dates, a timeline of what is happening in their life, gift ideas, and days you chose to ask how something went.' },
  { id: 'library', name: 'Library', sub: 'Books and screens', icon: 'M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4z M20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z', tint: 4, planned: 'Open now', blurb: 'Books, manga, anime, series and films on a bookshelf, as spines, covers, tapes or posters.' },
  { id: 'kitchen', name: 'Kitchen', sub: 'Cookbook and groceries', icon: 'M5 10h14v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z M3 10h18 M9 6c0-2 3-2 3 0', tint: 5, planned: 'Open now', blurb: 'Your recipes, a week of meals, a grocery list built from the plan, and a pantry.' },
  { id: 'dressing', name: 'Dressing Room', sub: 'Beauty and style', icon: 'M12 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12z M12 15v6 M8 21h8', tint: 6, planned: 'Open now', blurb: 'Routines by energy level, a product shelf with opened dates, a wishlist and looks.' },
  { id: 'garden', name: 'Private Garden', sub: 'Journal and growth', icon: 'M5 19c0-8 5-14 14-14 0 9-6 14-14 14z M5 19l8-8', tint: 7, planned: 'Open now', blurb: 'A page for each day, small good things and intentions. Seeds, letters to your future self and looking back come next.' },
  { id: 'home', name: 'Home', sub: 'Apartment and decor', icon: 'M3 11l9-7 9 7 M5 10v10h14V10 M10 20v-6h4v6', tint: 4, planned: 'Open now', blurb: 'Your rooms with their sizes, colours and budgets, projects with tasks, things you have or want, an inspiration board per room and a care routine for the apartment.' }
];

export const roomById = (id: string | null | undefined) => ROOM_LIST.find((r) => r.id === id) ?? null;

export const SHELF_TITLES: Record<string, { title: string; hint: string }> = {
  holds: { title: 'Today holds', hint: 'fixed, will happen' },
  like: { title: 'I’d like to', hint: 'chosen, no pressure' },
  wait: { title: 'Can wait', hint: 'parked, not lost' },
  forward: { title: 'Looking forward to', hint: 'something to hold on to' }
};
export const SHELF_ORDER = ['holds', 'like', 'wait', 'forward'] as const;
