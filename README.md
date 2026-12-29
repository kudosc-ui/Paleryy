# Playloop, offline video player
No server, database or account. Videos never leave the phone.

## Host on GitHub Pages
1. Create a repository and upload these files to its root.
2. Settings > Pages > Deploy from a branch > main, / (root) > Save.
3. Open the https://USERNAME.github.io/REPO/ link in Chrome on the phone.

## Make the APK
Paste that link into https://www.pwabuilder.com and package for Android.
Use an up-to-date Chrome. A plain WebView wrapper cannot open folders.

## Use
Tap "Add folder" and choose DCIM, Movies, etc. Android may block the storage root and Download itself; choose a subfolder.
After updating files, change the cache name in sw.js.
