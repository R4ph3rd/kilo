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
  "Kilo utilise l'appareil photo pour scanner les codes de configuration et les produits reçus.";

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

test('CI iOS build sets NSCameraUsageDescription with PlistBuddy and asserts it', () => {
  const plistLines = CI.split('\n').filter((line) => line.includes('PlistBuddy'));
  const has = (re) => plistLines.some((line) => re.test(line));
  assert.ok(
    has(/Set :NSCameraUsageDescription /),
    'PlistBuddy Set of NSCameraUsageDescription missing',
  );
  assert.ok(
    has(/Add :NSCameraUsageDescription string /),
    'PlistBuddy Add of NSCameraUsageDescription missing',
  );
  assert.ok(
    has(/Print :NSCameraUsageDescription" "\$PLIST"/),
    'PlistBuddy Print of NSCameraUsageDescription missing',
  );
  assert.ok(
    CI.includes(`CAM_TEXT='${CAMERA_TEXT.replace("'", "'\"'\"'")}'`),
    'NSCameraUsageDescription text must match the French string from K-PLT-098',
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
