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
import L17 from './L17.js';
import L18 from './L18.js';
import L19 from './L19.js';
import L20 from './L20.js';
import L21 from './L21.js';
import L22 from './L22.js';
import L23 from './L23.js';
import L24 from './L24.js';
import L25 from './L25.js';
import L26 from './L26.js';
import L27 from './L27.js';
import L28 from './L28.js';
import L29 from './L29.js';
import L30 from './L30.js';
import L31 from './L31.js';
import L32 from './L32.js';
import L33 from './L33.js';
import P00 from './P00.js';
import P01 from './P01.js';
import P02 from './P02.js';
import P03 from './P03.js';
import P04 from './P04.js';
import P05 from './P05.js';
import P06 from './P06.js';
import P07 from './P07.js';
import P08 from './P08.js';

// Only missions that are fully built are registered. Anything else is reported honestly as "not built yet".
// LEVELS is the official-style ladder (L00..L33). SIDE holds the optional missions: practice exercises (P00..P08),
// topic variations (V01..V06, milestone C) and the original practical missions (E01..E12 and the capstone, milestone D).
export const LEVELS = [L00, L01, L02, L03, L04, L05, L06, L07, L08, L09, L10, L11, L12, L13, L14, L15, L16, L17, L18, L19, L20, L21, L22, L23, L24, L25, L26, L27, L28, L29, L30, L31, L32, L33];
export const SIDE = [P00, P01, P02, P03, P04, P05, P06, P07, P08];
export const ALL = [...LEVELS, ...SIDE];
export const BY_ID = new Map(ALL.map((l) => [l.id, l]));
export const levelId = (n) => `L${String(n).padStart(2, '0')}`;
export const levelNumber = (id) => (/^L\d\d$/.test(id) ? Number(id.slice(1)) : null);
export const isLadder = (id) => /^L\d\d$/.test(id);
const pad2 = (n) => String(n).padStart(2, '0');
/** Number the lab uses for a mission: 0-33 ladder, 100+k practice Pk, 200+k variation Vk. null when the id is unknown. */
export const missionNumber = (id) => {
  let m;
  if ((m = /^L(\d\d)$/.exec(id))) return Number(m[1]);
  if ((m = /^P(\d\d)$/.exec(id))) return 100 + Number(m[1]);
  if ((m = /^V(\d\d)$/.exec(id))) return 200 + Number(m[1]);
  return null;
};
export const missionId = (n) => (n < 100 ? levelId(n) : n < 200 ? `P${pad2(n - 100)}` : `V${pad2(n - 200)}`);
export const ROADMAP_NOTE = 'Levels beyond the last one listed, the official ending, E01–E12 and the capstone are planned for later batches and are not built yet.';
