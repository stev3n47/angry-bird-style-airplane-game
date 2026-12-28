import { ramp, hex } from './raster.js';
// Shared ramps, dark to bright. Shadows lean violet, highlights lean warm.
export const INK = hex('#1d1433');
export const INK2 = hex('#2e2150');
export const R = {
  wood: ramp('#5b2f2a', '#8f4f33', '#c07a3f', '#e3a657', '#f8d284'),
  plank: ramp('#6d3a2c', '#a4602f', '#d08a3f', '#efb661', '#ffe09a'),
  red: ramp('#5c1238', '#a31d3d', '#dc3a3b', '#f7694a', '#ffa979'),
  cream: ramp('#8a6a78', '#c9a79a', '#f0d9b8', '#fff1d2', '#ffffff'),
  yellow: ramp('#8a3a1c', '#cf6a1e', '#f6a21f', '#ffcf3d', '#fff29a'),
  teal: ramp('#10314f', '#17586b', '#1f8a83', '#46bd9a', '#a4ecc0'),
  blue: ramp('#1b1f5a', '#27419a', '#3373d6', '#57aaf5', '#b5e4ff'),
  navy: ramp('#161436', '#262a5c', '#3c4a88', '#6377b4', '#a9bfe4'),
  olive: ramp('#2a2a2c', '#464d3a', '#6d7a47', '#9aa85c', '#d2d68a'),
  steel: ramp('#332f52', '#5a5a80', '#8b91ad', '#c1cad6', '#f4f8f7'),
  white: ramp('#6b6a9a', '#a7abd0', '#dfe3f2', '#f7f9ff', '#ffffff'),
  violet: ramp('#2a1250', '#4d2086', '#7a3bc0', '#a96be6', '#dfb0ff'),
  green: ramp('#1c2f4a', '#235a4f', '#3b8f4b', '#7cc24b', '#d2ee72'),
  goblin: ramp('#273057', '#2f5f66', '#4c9a5c', '#8fcf58', '#dcf58a'),
  plum: ramp('#3a1552', '#66237a', '#9a3f9c', '#cf6fb8', '#f8b3d2'),
  stone: ramp('#3a3356', '#5e577c', '#8a84a0', '#b8b3c0', '#e6e0da'),
  sand: ramp('#7a4030', '#b06b3c', '#dc9d56', '#f3c77c', '#ffe9b0'),
  glass: ramp('#3f7fae', '#6fb9da', '#a5e2ee', '#d5f8f6', '#ffffff'),
  ice: ramp('#3b62b8', '#5f9ae0', '#93ccf4', '#c9ecfc', '#ffffff'),
  gold: ramp('#8a3f14', '#d07a16', '#ffb81f', '#ffe056', '#fffbd0'),
  tomato: ramp('#5a0f2c', '#a3172f', '#e0312f', '#ff6a45', '#ffb58a'),
  rubber: ramp('#17142a', '#2a2542', '#40395c', '#5f587c', '#8c86a6'),
};
