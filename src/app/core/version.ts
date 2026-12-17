// A named import keeps only this field in the bundle, not the whole package.json.
import { version } from '../../../package.json';

/**
 * The app version from package.json, bundled at build time. Release builds first set package.json
 * to the tag's version (release.yml), so it matches the APK's versionName.
 */
export const APP_VERSION: string = version;
