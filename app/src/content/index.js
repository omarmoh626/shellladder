import L00 from './L00.js';
import L01 from './L01.js';
import L02 from './L02.js';
import L03 from './L03.js';
import L04 from './L04.js';
import L05 from './L05.js';
import L06 from './L06.js';
import L07 from './L07.js';
import L08 from './L08.js';
import L09 from './L09.js';
import L10 from './L10.js';
import L11 from './L11.js';
import L12 from './L12.js';
import L13 from './L13.js';
import L14 from './L14.js';
import L15 from './L15.js';
import L16 from './L16.js';

// Only levels that are fully built are registered. Anything else is reported honestly as "not built yet".
export const LEVELS = [L00, L01, L02, L03, L04, L05, L06, L07, L08, L09, L10, L11, L12, L13, L14, L15, L16];
export const BY_ID = new Map(LEVELS.map((l) => [l.id, l]));
export const levelId = (n) => `L${String(n).padStart(2, '0')}`;
export const levelNumber = (id) => (/^L\d\d$/.test(id) ? Number(id.slice(1)) : null);
export const ROADMAP_NOTE = 'Levels beyond the last one listed, the official ending, E01–E12 and the capstone are planned for later batches and are not built yet.';
