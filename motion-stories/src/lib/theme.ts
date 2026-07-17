import {loadFont as loadGeist} from '@remotion/google-fonts/Geist';
import {loadFont as loadGeistMono} from '@remotion/google-fonts/GeistMono';

export const C = {
  bg: '#050505',
  brand: '#ff6a00',
  accent: '#ff8a3d',
  warn: '#ffb566',
  ok: '#34d399',
};

const {fontFamily: geistFamily} = loadGeist();
const {fontFamily: geistMonoFamily} = loadGeistMono();

export const fontSans = geistFamily;
export const fontMono = geistMonoFamily;
