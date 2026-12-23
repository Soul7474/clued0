// Datos del juego: reparto, armas, estancias y plano de la villa.
export const CHARS = [
  { id: 'noriega', name: 'Capitana Brisa Noriega', short: 'Noriega', color: '#3f74e0', bio: 'Mandó un carguero hasta que Umbría le embargó el barco.' },
  { id: 'salvatierra', name: 'Doctor Teo Salvatierra', short: 'Salvatierra', color: '#e8cf9f', bio: 'Médico de la familia. Firmaba recetas que nadie había pedido.' },
  { id: 'candil', name: 'Lola Candil', short: 'Candil', color: '#ff6a3d', bio: 'Voz de la radio nocturna. Sabe secretos de medio país.' },
  { id: 'quiroga', name: 'Inés Quiroga', short: 'Quiroga', color: '#f5bd2b', bio: 'Mecánica. El reloj del patio lo diseñó ella, no la víctima.' },
  { id: 'rey', name: 'Baltasar Rey', short: 'Rey', color: '#a65cf0', bio: 'Ilusionista arruinado. Hace desaparecer cosas, y deudas.' },
  { id: 'sol', name: 'Oriana Sol', short: 'Sol', color: '#2fbf7f', bio: 'Astróloga. Predijo esta muerte con demasiada exactitud.' },
];
export const VICTIM = { id: 'umbria', name: 'Don Anselmo Umbría' };
export const WEAPONS = [
  { id: 'abrecartas', name: 'Abrecartas', the: 'el abrecartas' },
  { id: 'veneno', name: 'Frasco de veneno', the: 'el frasco de veneno' },
  { id: 'atizador', name: 'Atizador', the: 'el atizador' },
  { id: 'pendulo', name: 'Péndulo', the: 'el péndulo' },
  { id: 'ballesta', name: 'Ballesta', the: 'la ballesta' },
  { id: 'busto', name: 'Busto de mármol', the: 'el busto de mármol' },
];
export const W = 27, H = 21;
// x,y,w,h en casillas. doors: [casilla de pasillo x, y, casilla interior x, y]
export const ROOMS = [
  { id: 'observatorio', name: 'Observatorio', in: 'el Observatorio', x: 0, y: 0, w: 8, h: 6, doors: [[6, 6, 6, 5], [8, 3, 7, 3]], passage: 'capilla' },
  { id: 'musica', name: 'Sala de Música', in: 'la Sala de Música', x: 10, y: 0, w: 7, h: 6, doors: [[9, 4, 10, 4], [17, 4, 16, 4], [13, 6, 13, 5]] },
  { id: 'dormitorio', name: 'Dormitorio', in: 'el Dormitorio', x: 19, y: 0, w: 8, h: 6, doors: [[18, 3, 19, 3], [20, 6, 20, 5]], passage: 'bodega' },
  { id: 'archivo', name: 'Archivo', in: 'el Archivo', x: 0, y: 8, w: 7, h: 5, doors: [[7, 10, 6, 10], [3, 7, 3, 8]] },
  { id: 'taller', name: 'Taller de Relojes', in: 'el Taller de Relojes', x: 20, y: 8, w: 7, h: 5, doors: [[19, 10, 20, 10], [23, 13, 23, 12]] },
  { id: 'bodega', name: 'Bodega', in: 'la Bodega', x: 0, y: 15, w: 6, h: 6, doors: [[4, 14, 4, 15]], passage: 'dormitorio' },
  { id: 'cocina', name: 'Cocina', in: 'la Cocina', x: 7, y: 15, w: 6, h: 6, doors: [[9, 14, 9, 15], [13, 17, 12, 17]] },
  { id: 'termas', name: 'Termas', in: 'las Termas', x: 14, y: 15, w: 6, h: 6, doors: [[17, 14, 17, 15], [13, 18, 14, 18]] },
  { id: 'capilla', name: 'Capilla', in: 'la Capilla', x: 21, y: 15, w: 6, h: 6, doors: [[22, 14, 22, 15], [20, 18, 21, 18]], passage: 'observatorio' },
];
export const PATIO = { x: 10, y: 8, w: 7, h: 5 };
export const STARTS = { noriega: [8, 0], salvatierra: [18, 0], candil: [26, 7], quiroga: [20, 20], rey: [6, 20], sol: [0, 7] };
export const byId = Object.fromEntries([...CHARS, ...WEAPONS, ...ROOMS].map(c => [c.id, c]));
export const kindOf = id => CHARS.some(c => c.id === id) ? 'char' : WEAPONS.some(c => c.id === id) ? 'weapon' : 'room';
const inR = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
export const roomAt = (x, y) => ROOMS.find(r => inR(r, x, y));
export const isHall = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !roomAt(x, y) && !inR(PATIO, x, y);
export const key = (x, y) => x + ',' + y;
