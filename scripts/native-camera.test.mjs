import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** Workflow text without comment lines, so a note cannot satisfy a check. */
const activeLines = (text) =>
  text
    .split('\n')
    .filter((line) => !line.trim().startsWith('#'))
    .join('\n');

const CI = activeLines(read('.github/workflows/ci.yml'));
const CAMERA_TEXT =
  "Kilo utilise l'appareil photo pour scanner les codes-barres et QR codes des fournisseurs et les codes de configuration.";

test('CI Android build adds the camera permission and optional camera feature', () => {
  const androidJob = CI.slice(CI.indexOf('build-android:'), CI.indexOf('build-ios:'));
  assert.ok(androidJob.length > 0, 'build-android job present');
  assert.match(
    androidJob,
    /<uses-permission android:name="android\.permission\.CAMERA" \/>/,
    'uses-permission CAMERA missing from Android step',
  );
  assert.match(
    androidJob,
    /<uses-feature android:name="android\.hardware\.camera" android:required="false" \/>/,
    'uses-feature camera (required=false) missing from Android step',
  );
  assert.match(
    androidJob,
    /AndroidManifest\.xml/,
    'Android step must patch the generated AndroidManifest.xml',
  );
  assert.match(
    androidJob,
    /grep -q 'android\.permission\.CAMERA' "\$MANIFEST"[\s\S]*exit 1/,
    'Android step must fail when the CAMERA permission is not in the manifest',
  );
});

test('CI iOS build sets NSCameraUsageDescription with plutil and asserts it', () => {
  assert.match(
    CI,
    /plutil -replace NSCameraUsageDescription -string "\$CAM_TEXT" "\$PLIST"/,
    'plutil -replace of NSCameraUsageDescription missing (value must be its own quoted argument)',
  );
  assert.ok(
    !/PlistBuddy[^\n]*NSCameraUsageDescription/.test(CI),
    'PlistBuddy must not carry the camera text (apostrophe breaks its command parser)',
  );
  assert.match(
    CI,
    /CAM=\$\(plutil -extract NSCameraUsageDescription raw -o - "\$PLIST"\)/,
    'plutil extract read-back of NSCameraUsageDescription missing',
  );
  assert.ok(
    CI.includes(`CAM_TEXT='${CAMERA_TEXT.replace("'", "'\"'\"'")}'`),
    'NSCameraUsageDescription text must match the French string from K-PLT-152',
  );
  assert.match(
    CI,
    /"\$CAM" != "\$CAM_TEXT" \][\s\S]*exit 1/,
    'job must fail when the camera usage string does not match',
  );
});

test('release.yml builds native apps through the CI workflow, which holds the camera steps', () => {
  const release = activeLines(read('.github/workflows/release.yml'));
  assert.match(
    release,
    /uses:\s*\.\/\.github\/workflows\/ci\.yml/,
    'release.yml must call ci.yml (the native build steps live there)',
  );
});
