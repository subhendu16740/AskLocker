# Brand

| File | Use it for |
|---|---|
| [`asklocker-profile-photo-1080.png`](asklocker-profile-photo-1080.png) | The profile photo on Instagram, YouTube, LinkedIn, X and WhatsApp Business: 1080 × 1080, the question lock in white on AskLocker's navy (`#2A3D66`). |
| [`asklocker-profile-photo.svg`](asklocker-profile-photo.svg) | The same, as a vector, for any other size. |

<img src="asklocker-profile-photo-1080.png" width="160" alt="AskLocker's question lock, white on navy">

Every platform crops a profile photo to a circle, so the mark sits a little
smaller than on the app icon (88% of it), well inside the circle, and stays
clear at the 32-pixel size a feed shows. It is drawn from the app's own mark,
`assets/expo.icon/Assets/asklocker-mark.svg`; if the mark changes, make it
again: in `marketing/video`, `node tools/profile-photo.mjs` (`--preview`
also writes how it looks in a profile and a feed, on light and dark, to
`out/profile-photo-preview.png`).
