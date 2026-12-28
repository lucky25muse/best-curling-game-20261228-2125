// Every dimension, tuning number, colour and label in one place. The game is drawn in a fixed
// 1280x720 logical frame that the canvas scales to the window, so nothing below depends on the
// screen size. The sheet is simulated in metres: x across the 5 m rink, y up the sheet from the
// far hog line (10.0 m) to the house (tee line 16.0 m) and the back line (17.83 m).

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHEET = {
  halfWidth: 2.5,
  viewTopY: 19.4, // world y at the top edge of the sheet view (the back board)
  viewBottomY: 9.4, // world y at the bottom edge of the sheet view
  releaseY: 9.62, // where the stone is let go, just short of the far hog line
  hogY: 10.0, // far hog line: a delivered stone must cross it or be removed
  teeY: 16.0, // house centre (tee line)
  backLineY: 17.83, // back line, tangent to the 12-foot ring; past it a stone is out of play
  houseRadius: 1.83, // 12-foot ring
  eightFootRadius: 1.22,
  fourFootRadius: 0.61,
  buttonRadius: 0.16,
  stoneRadius: 0.19, // slight arcade oversize so stones read clearly from above
};

export const LAYOUT = {
  sheet: { x0: 150, x1: 490, y0: 70, y1: 700, cx: 320 },
  scorebug: { x0: 150, x1: 490, y0: 18, y1: 62 },
  panel: { x0: 520, x1: 1262, y0: 20, y1: 700 },
};

export const PHYSICS = {
  friction: 0.42, // m/s^2 on unswept ice
  frictionSwept: 0.3, // m/s^2 while the sweepers are working the stone
  curlAccel: 0.055, // m/s^2 sideways toward the curl side
  curlAccelSwept: 0.022, // sweeping straightens the line
  restitution: 0.92, // stone-on-stone
  boardRestitution: 0.35, // side boards
  stopSpeed: 0.035, // below this a stone is at rest
  minSpeed: 0.9, // release speed at weight 0
  maxSpeed: 5.4, // release speed at weight 100
};

export const WEIGHT = {
  guardMax: 29, // below this the stone is expected to stop short of the house
  drawMax: 42, // between guardMax and drawMax: draw weight; above: take-out weight
  step: 1.5,
  default: 32,
};

export const AIM = {
  rangeDeg: 13,
  stepDeg: 0.3,
};

export const SWEEP = {
  trailStep: 0.11, // seconds between recorded brush marks
  trailFade: 42, // seconds for a brush mark's alpha to fall to it resting level
  maxTrail: 420,
};

export const MATCH = {
  ends: 4,
  stonesPerTeam: 8,
  aiAimPause: 0.95, // seconds the house team shows its shot before releasing
  betweenShots: 1.35, // seconds the sheet rests between shots
};

export const TEAMS = {
  red: {
    id: 'red',
    name: 'Frostbay Foxes',
    short: 'Foxes',
    handle: '#d8382c',
    handleDark: '#8f1c14',
    jersey: '#c23026',
    trim: '#ffd7a1',
  },
  gold: {
    id: 'gold',
    name: 'Aurora Owls',
    short: 'Owls',
    handle: '#f2b21c',
    handleDark: '#9c6c08',
    jersey: '#e0a015',
    trim: '#fff3c4',
  },
};

export const HUMAN_TEAM = 'red';

export const PALETTE = {
  arena: '#0a1725',
  arenaGlow: '#12304a',
  wood: '#6b4a2f',
  woodLight: '#9a6f47',
  woodDark: '#3c2817',
  ice: '#dcebf5',
  iceShade: '#c3dcec',
  iceEdge: '#a9c8dc',
  lineRed: '#c2362c',
  lineBlue: '#2f5f96',
  ringBlue: '#2e6fb4',
  ringWhite: '#f5f9fc',
  ringRed: '#c8372d',
  granite: '#5d666e',
  panel: '#0f2030',
  panelEdge: '#274a63',
  text: '#eef4f9',
  muted: '#8fa6b8',
  gold: '#f2b21c',
  green: '#4fd08a',
  warning: '#ff8f4d',
  shadow: 'rgba(4, 16, 28, 0.45)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
