import L00 from './L00.js';

// Only levels that are fully built are registered. Anything else is reported honestly as "not built yet".
export const LEVELS = [L00];
export const BY_ID = new Map(LEVELS.map((l) => [l.id, l]));
export const levelId = (n) => `L${String(n).padStart(2, '0')}`;
export const levelNumber = (id) => (/^L\d\d$/.test(id) ? Number(id.slice(1)) : null);
export const ROADMAP_NOTE = 'Levels 1–32, the official ending, E01–E12 and the capstone are planned for later milestones and are not built yet.';
