// Every control people can change, in one list. The page builds its sliders and menus from it, and the preview, the
// finished video and the live camera all read the same values.
const range = (id, label, value, min, max, help) => ({ id, label, value, min, max, help });
const pick = (id, label, value, options, help) => ({ id, label, value, options: Object.entries(options), help });
const colour = (id, label, value) => ({ id, label, value, colour: true });

export const GROUPS = {
  people: [
    range('size', 'Size', 100, 40, 200), range('x', 'Left and right', 0, -50, 50), range('y', 'Up and down', 0, -50, 50),
    pick('copies', 'Copies behind you', 0, { 0: 'None', 1: 'Two', 2: 'Four', 3: 'Six' }),
    pick('outline', 'Outline', 'none', { none: 'None', glow: 'Neon glow', line: 'Neon line', sticker: 'Sticker edge' }), colour('outlineColour', 'Outline colour', '#ff4fa3'),
    range('light', 'Light from the room', 60, 0, 100), range('shadow', 'Shadow', 60, 0, 100), range('mirror', 'Shine on the floor', 45, 0, 100), range('soft', 'Soft edges', 35, 0, 100),
  ],
  room: [
    pick('keep', 'The room you filmed in', 'auto', { auto: 'Whatever suits the clip', mine: 'Keep it and change it to that time', new: 'Swap it for the new place' }),
    range('blur', 'Blur the background', 12, 0, 100), range('roomLight', 'Room brightness', 100, 30, 170), range('swap', 'Lights change on the beat', 100, 0, 100),
    pick('framing', 'Camera distance', 'mixed', { mixed: 'Wide, medium and close', wide: 'Always wide', close: 'Mostly close' }),
    pick('move', 'Camera move', 'push', { none: 'Still', push: 'Slow push in', drift: 'Drift side to side', sway: 'Sway like handheld' }),
  ],
  film: [
    pick('look', 'Film look', 'scene', { scene: 'From this time', silent: 'Black and white film', technicolor: 'Technicolor', sixties: 'Sixties film', seventies: 'Seventies film', vhs: 'VHS tape', camcorder: 'Camcorder', digicam: 'Early digital', filtered: 'Phone filter', clean: 'Clean' }),
    pick('drawn', 'Drawn as', 'film', { film: 'As filmed', comic: 'Comic book', worlds: 'Colliding comic worlds' }), range('strength', 'Look strength', 100, 0, 100), range('bright', 'Brightness', 0, -50, 50), range('contrast', 'Contrast', 0, -50, 50), range('colour', 'Colour', 0, -100, 100), range('warm', 'Warmth', 0, -50, 50), range('grain', 'Grain', 100, 0, 300), range('edge', 'Dark corners', 100, 0, 250),
  ],
  extra: [
    pick('beat', 'On every beat', 'zoom', { none: 'Nothing', zoom: 'Zoom', shake: 'Shake', split: 'Colour split', flash: 'Flash', strobe: 'Mirror flip' }), range('beatPower', 'Beat strength', 45, 0, 100),
    pick('extra', 'In the air', 'none', { none: 'Nothing', confetti: 'Confetti', bokeh: 'Soft lights', smoke: 'Smoke', sparkle: 'Sparkles', leaks: 'Light leaks', scratches: 'Old film scratches', rain: 'Rain', snow: 'Snow' }), range('extraPower', 'How much', 55, 5, 100),
    pick('frame', 'Frame', 'none', { none: 'None', film: 'Film strip', tv: 'Old television', camera: 'Camcorder screen', cinema: 'Cinema bars', polaroid: 'Instant photo' }),
    pick('cutStyle', 'Between shots', 'mix', { mix: 'Mixed', cut: 'Straight cut', zoom: 'Zoom', whip: 'Whip', spin: 'Spin', flash: 'Flash', glitch: 'Glitch' }),
  ],
  title: [
    pick('titleKind', 'Title', 'year', { year: 'The year', song: 'The year and the song', own: 'My own words', none: 'No title' }), { id: 'titleText', label: 'Your words', value: '', text: true },
    pick('titleFont', 'Lettering', 'scene', { scene: 'Suits the scene', Limelight: 'Twenties cinema', 'Bungee Inline': 'Theatre sign', Pacifico: 'Fifties script', Rye: 'Western', Shrikhand: 'Sixties swing', Righteous: 'Soul record', Monoton: 'Disco neon', VT323: 'Video tape', 'Press Start 2P': 'Arcade', 'Permanent Marker': 'Marker pen', 'Archivo Black': 'Bold' }), colour('titleColour', 'Colour', '#fff8e7'),
    range('titleSize', 'Size', 100, 40, 200), pick('titleAt', 'Where', 'auto', { auto: 'Best spot', behind: 'Behind the people', sides: 'On both sides', top: 'Top', middle: 'Middle', low: 'Lower down' }), pick('titleStay', 'How long', 'short', { short: 'A few seconds', always: 'The whole video' }),
  ],
  words: [
    { id: 'words', label: 'Your words, one line at a time', value: '', text: true, lines: true, max: 1500, hint: 'Type a line, press Enter, type the next' },
    pick('wordsStyle', 'Style', 'karaoke', { karaoke: 'Karaoke', box: 'Subtitles', type: 'Typed on tape', big: 'One big word at a time' }), pick('wordsEvery', 'Each line lasts', 0, { 0: 'Share out the video', 4: '4 beats', 8: '8 beats', 16: '16 beats' }),
    pick('wordsAt', 'Where', 'low', { low: 'Bottom', middle: 'Middle', top: 'Top' }), colour('wordsColour', 'Colour', '#ffe14d'), range('wordsSize', 'Size', 100, 60, 200),
  ],
  // These five are for the live camera.
  hero: [pick('hero', 'What you turn into', 'scene', { scene: 'Suits the place', rock: 'Rock giant', ice: 'Ice', gold: 'Gold statue', light: 'Made of light', stars: 'Night sky', suit: 'Comic suit' })],
  mine: [pick('way', 'Your surroundings', 'mine', { mine: 'My own room changes', new: 'A new room behind me' }), range('change', 'How much my room changes', 100, 20, 100)],
  you: [range('reach', 'How much of you to keep', 60, 0, 100), range('sharp', 'Keep me sharp', 100, 0, 100)],
  hands: [
    pick('palette', 'Colours', 'neon', { neon: 'Neon', scene: 'From the scene', rainbow: 'Moving rainbow', gold: 'Gold', ice: 'Ice', fire: 'Fire', white: 'White light' }),
    range('thick', 'Thickness', 100, 30, 300), range('amount', 'How much', 100, 20, 300), range('glow', 'Glow', 100, 0, 200), pick('fade', 'Drawings stay', 'keep', { keep: 'Until I make a fist', slow: 'Ten seconds', fast: 'Two seconds' }),
    pick('hearts', 'Heart sign', 'on', { on: 'Send hearts', off: 'Off' }),
  ],
  face: [
    pick('face', 'On your face', 'none', { none: 'Nothing', mesh: 'Face lines', mirror: 'Mirror ball', neon: 'Neon features', glitter: 'Glitter' }), range('facePower', 'Strength', 80, 20, 100),
    pick('mouth', 'When you open your mouth', 'notes', { notes: 'Music notes', hearts: 'Hearts', fire: 'Sparks', none: 'Nothing' }),
  ],
};
const ALL = Object.values(GROUPS).flat();
export const DEFAULTS = Object.freeze(Object.fromEntries(ALL.map((c) => [c.id, c.value])));

// One tap sets several controls. Anything a preset doesn't name goes back to its normal value.
const LOOK_IDS = ['copies', 'outline', 'outlineColour', 'blur', 'move', ...['film', 'extra'].flatMap((g) => GROUPS[g].map((c) => c.id))];
export const PRESETS = {
  'True to the time': {},
  'Music video': { beat: 'zoom', beatPower: 70, cutStyle: 'whip', move: 'drift', extra: 'smoke', extraPower: 45, contrast: 12 },
  'Old home film': { look: 'seventies', extra: 'scratches', extraPower: 60, frame: 'film', beat: 'none', move: 'sway', grain: 170 },
  'Late-night TV': { look: 'vhs', frame: 'camera', beat: 'split', beatPower: 60, cutStyle: 'cut' },
  'Dance crew': { copies: 2, beat: 'zoom', beatPower: 60, extra: 'confetti', cutStyle: 'spin' },
  'Neon night': { outline: 'glow', outlineColour: '#22d8ff', beat: 'flash', beatPower: 35, extra: 'bokeh', contrast: 15, colour: 25 },
  Dreamy: { blur: 45, extra: 'leaks', extraPower: 60, warm: 14, contrast: -12, beat: 'none', move: 'push', cutStyle: 'flash' },
  'Silent cinema': { look: 'silent', frame: 'tv', extra: 'scratches', extraPower: 80, beat: 'none', move: 'none', cutStyle: 'cut' },
  'Club night': { outline: 'none', beat: 'flash', beatPower: 30, extra: 'smoke', extraPower: 60, cutStyle: 'glitch', move: 'sway', colour: 20, contrast: 14 },
  Postcard: { frame: 'polaroid', beat: 'none', extra: 'leaks', extraPower: 40, cutStyle: 'flash', move: 'push', warm: 12 },
};
export const usePreset = (now, name) => ({ ...now, ...Object.fromEntries(LOOK_IDS.map((id) => [id, DEFAULTS[id]])), ...PRESETS[name] });

// Values saved by an older version of the page, or typed into storage by hand, may be missing or wrong.
export function tidy(saved) {
  const out = { ...DEFAULTS };
  for (const c of ALL) {
    const v = saved?.[c.id]; if (v == null) continue;
    if (c.options) { const hit = c.options.find(([k]) => k === String(v)); if (hit) out[c.id] = typeof c.value === 'number' ? Number(hit[0]) : hit[0]; }
    else if (c.colour) { if (/^#[0-9a-f]{6}$/i.test(v)) out[c.id] = v; }
    else if (c.text) out[c.id] = String(v).slice(0, c.max || 60);
    else if (Number.isFinite(Number(v))) out[c.id] = Math.min(c.max, Math.max(c.min, Number(v)));
  }
  return out;
}
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
