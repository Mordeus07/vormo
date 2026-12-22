# Rebuild N3 0.11

The source archive uses locked dependencies for the compiler and bundles Three.js and the Manifold WebAssembly geometry library. Node.js 24 is the tested runtime. Run these commands from the extracted source archive.

```powershell
npm ci --prefix work
npm ci --prefix work/n311
node work/n311/build.cjs
$dist = 'outputs/N3-0.11'
Copy-Item -Path work/n311/*.n3,work/n311/test*.cjs,work/n311/*.md -Destination $dist
$source = Get-Content -Raw work/n311/bust.n3
($source -split '(?m)^// Retopology stage')[0].TrimEnd() | Set-Content -Encoding utf8NoBOM "$dist/portrait.n3"
node "$dist/n3.cjs" build "$dist/popup.n3" --clip=deploy --time=2.1
node "$dist/n3.cjs" build "$dist/popup.n3" payload=84mm --clip=deploy --time=2.1 --out="$dist/tall"
node "$dist/n3.cjs" build "$dist/reach.n3" --clip=trackEased --time=1.4
node "$dist/n3.cjs" build "$dist/drawer.n3" --clip=pull --time=1.5
node "$dist/n3.cjs" build "$dist/drawer.n3" travel=168mm --clip=pull --time=1.5 --out="$dist/wide"
node "$dist/n3.cjs" build "$dist/hinge.n3" --clip=openClose --time=1.3 --quality=final
node "$dist/n3.cjs" build "$dist/limb.n3" --clip=flex --time=1.1 --quality=final
node work/n311/build.cjs --playback
node "$dist/test-motion.cjs"
node "$dist/verify-motion.cjs" | Set-Content -Encoding utf8NoBOM "$dist/motion-results.json"
node "$dist/test-clearance.cjs"
node "$dist/verify-clearance.cjs" | Set-Content -Encoding utf8NoBOM "$dist/clearance-results.json"
foreach($suite in 'test','test-booleans','test-forms','test-sculpt','test-controls','test-appearance'){
    node "$dist/$suite.cjs"
    if($LASTEXITCODE){throw "Failed $suite"}
}
```

Open `outputs/N3-0.11/Playback.html` to view the embedded GLBs. The optional browser check takes the path to an installed Chromium-based browser.

```powershell
node work/n311/playback-smoke.cjs 'C:/Program Files/Google/Chrome/Application/chrome.exe'
```

The parser is in `language.js`. The rig, skin binding and interpolation implementation is in `rig.js`. GLB export starts in `core.js` and `studio.js` renders a sampled pose. The clearance search is in `clearance.js`. See [Animation.md](Animation.md) and [Clearance.md](Clearance.md) for authoring syntax.

