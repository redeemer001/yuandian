import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const overlayDir = path.join(root, 'android-overlay')
const appMainDir = path.join(root, 'android', 'app', 'src', 'main')
const javaPkgDir = path.join(appMainDir, 'java', 'app', 'yuandian', 'personal')
const resDir = path.join(appMainDir, 'res')

function copyRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name)
    const dstPath = path.join(dst, entry.name)
    if (entry.isDirectory()) {
      copyRecursive(srcPath, dstPath)
    } else {
      fs.mkdirSync(path.dirname(dstPath), { recursive: true })
      fs.copyFileSync(srcPath, dstPath)
    }
  }
}

fs.mkdirSync(javaPkgDir, { recursive: true })
fs.copyFileSync(path.join(overlayDir, 'MainActivity.java'), path.join(javaPkgDir, 'MainActivity.java'))
fs.copyFileSync(path.join(overlayDir, 'SchoolBrowserPlugin.java'), path.join(javaPkgDir, 'SchoolBrowserPlugin.java'))
copyRecursive(path.join(overlayDir, 'res'), resDir)

// Patch AndroidManifest.xml cleanly (idempotent)
const manifestPath = path.join(appMainDir, 'AndroidManifest.xml')
let manifest = fs.readFileSync(manifestPath, 'utf8')

if (!manifest.includes('android:usesCleartextTraffic=')) {
  manifest = manifest.replace('<application', '<application android:usesCleartextTraffic="true" android:requestLegacyExternalStorage="true"')
}

if (!manifest.includes('WRITE_EXTERNAL_STORAGE')) {
  manifest = manifest.replace(
    '</manifest>',
    '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />\n/</manifest>'
  )
}
if (!manifest.includes('<queries>')) {
  const queriesBlock = `    <queries>
        <package android:name="com.chaoxing.mobile" />
        <package android:name="com.lantu.MobileCampus.haust" />
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:mimeType="video/*" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:mimeType="audio/*" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:mimeType="image/*" />
        </intent>
    </queries>
`
  manifest = manifest.replace('</manifest>', queriesBlock + '</manifest>')
}

fs.writeFileSync(manifestPath, manifest, 'utf8')

// Ensure build.gradle sets sensible versionName/versionCode
const appGradlePath = path.join(root, 'android', 'app', 'build.gradle')
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8')
  gradle = gradle.replace(/versionCode\s+\d+/, 'versionCode 1')
  gradle = gradle.replace(/versionName\s+"[^"]+"/, 'versionName "1.0.0"')
  fs.writeFileSync(appGradlePath, gradle, 'utf8')
}

console.log('[apply-android-overlay] Applied 原点 Java plugins, resources, icons, and manifest patches.')
