/**
 * Whether this is the build for Google Play (`npm run build:play` replaces this file with
 * distribution.play.ts). Apps from Google Play may only be updated by Google Play, so that build
 * neither asks GitHub for a new version nor links to the APK.
 */
export const IS_PLAY_BUILD = false as boolean;
