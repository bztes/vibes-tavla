# @bztes/vibes-tavla

## 0.7.1

### Patch Changes

- [`937046f`](https://github.com/bztes/vibes-tavla/commit/937046ff535b913cc4a2021e726aeecbab6696b6) Thanks [@bztes](https://github.com/bztes)! - Music on a DLNA receiver now shows its position, and pause, seek and previous work.

## 0.7.0

### Minor Changes

- [`0689493`](https://github.com/bztes/vibes-tavla/commit/0689493cf74f032f74f326adc2ce31a5083e3f40) Thanks [@bztes](https://github.com/bztes)! - New DLNA receivers integration: play music, photos and videos on TVs, radios or speakers.

### Patch Changes

- [`0689493`](https://github.com/bztes/vibes-tavla/commit/0689493cf74f032f74f326adc2ce31a5083e3f40) Thanks [@bztes](https://github.com/bztes)! - Photos: a closed video no longer keeps downloading in the background.

## 0.6.0

### Minor Changes

- [`2e8a66e`](https://github.com/bztes/vibes-tavla/commit/2e8a66e0a045df7dcc0e0bef14c8ddd471158f64) Thanks [@bztes](https://github.com/bztes)! - Calendar settings take each address in its own field, with buttons to add and remove one.

- [`fa6784d`](https://github.com/bztes/vibes-tavla/commit/fa6784dc3aa34b9c08fc0cf3f89234a4bd2e8169) Thanks [@bztes](https://github.com/bztes)! - Calendar event reminders show as notifications on the tablets when they are due.

- [`2181cb7`](https://github.com/bztes/vibes-tavla/commit/2181cb7456eece7638e738c5bea838fbe448e37c) Thanks [@bztes](https://github.com/bztes)! - Integrations register each part with its own service in `src/lib/services`, e.g. `tileService`.

- [`40c5f7f`](https://github.com/bztes/vibes-tavla/commit/40c5f7fff0d74ce56f00512537b155ebc3281a0c) Thanks [@bztes](https://github.com/bztes)! - Open dashboards reload to a new version as soon as the server has one.

- [`2181cb7`](https://github.com/bztes/vibes-tavla/commit/2181cb7456eece7638e738c5bea838fbe448e37c) Thanks [@bztes](https://github.com/bztes)! - The server holds reminders and new-photo notifications: closing one closes it on every tablet.

### Patch Changes

- [`e340831`](https://github.com/bztes/vibes-tavla/commit/e3408310ea250df573e85a1ffbf5afee7e1c7880) Thanks [@bztes](https://github.com/bztes)! - The Android app forgets the old server's page history when a new server is set.

- [`cabe6eb`](https://github.com/bztes/vibes-tavla/commit/cabe6eb46ea12f3896706b1a9218090ebbbf64d8) Thanks [@bztes](https://github.com/bztes)! - Calendar addresses are stored as a list; a migration converts existing calendars.

- [`724e10a`](https://github.com/bztes/vibes-tavla/commit/724e10afc27cb2d5e542e9ee64550033522858e9) Thanks [@bztes](https://github.com/bztes)! - The Android app's real screen off works again; the page no longer keeps the screen on.

- [`2181cb7`](https://github.com/bztes/vibes-tavla/commit/2181cb7456eece7638e738c5bea838fbe448e37c) Thanks [@bztes](https://github.com/bztes)! - Timers and alarms changed on one tablet show on the others at once, without fast polling.

## 0.5.1

### Patch Changes

- [`ee5d3c6`](https://github.com/bztes/vibes-tavla/commit/ee5d3c6eae8eda9ea5edbef9a98ef366430b9da4) Thanks [@bztes](https://github.com/bztes)! - The ambient screen shows each photo for 30 seconds.

- [`f76d413`](https://github.com/bztes/vibes-tavla/commit/f76d413fc9731a5926e088bbfc167a65cb45a9ce) Thanks [@bztes](https://github.com/bztes)! - The ambient screen loads the pinned albums' photos anew each time it opens.

## 0.5.0

### Minor Changes

- [`9888002`](https://github.com/bztes/vibes-tavla/commit/98880029d4b558595f62286dfec4abb25fabbb10) Thanks [@bztes](https://github.com/bztes)! - New Calendar integration for ICS feeds and CalDAV: month view, agenda, home tile and ambient glance.

- [`05f17db`](https://github.com/bztes/vibes-tavla/commit/05f17dbdb52813b58554b1f6ad89938d92ca32cd) Thanks [@bztes](https://github.com/bztes)! - Each integration lives in one folder with its own settings form; plugins in `src/lib/plugins/` load too.

- [`317a8ed`](https://github.com/bztes/vibes-tavla/commit/317a8ed444b0d99b03c61711e32ee3b555995cc7) Thanks [@bztes](https://github.com/bztes)! - New Timers & alarms integration: shared timers and alarms that ring on every tablet.

- [`fad176f`](https://github.com/bztes/vibes-tavla/commit/fad176ff6eb76872cb6182f0bacb38d42069280f) Thanks [@bztes](https://github.com/bztes)! - Each user has their own settings PIN; admins can set or reset it.

- [`fad176f`](https://github.com/bztes/vibes-tavla/commit/fad176ff6eb76872cb6182f0bacb38d42069280f) Thanks [@bztes](https://github.com/bztes)! - Connections have an owner and are switched on per user and device; new ones start hidden.

### Patch Changes

- [`d354cb2`](https://github.com/bztes/vibes-tavla/commit/d354cb2151ec82dd78284d662186ae5ac0230a12) Thanks [@bztes](https://github.com/bztes)! - Calendar tile shows the next event's title first, in a smaller font.

- [`05f17db`](https://github.com/bztes/vibes-tavla/commit/05f17dbdb52813b58554b1f6ad89938d92ca32cd) Thanks [@bztes](https://github.com/bztes)! - Settings → Integrations is now called Connections.

## 0.4.0

### Minor Changes

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Ambient photo screen after idle time; same-size app tiles on home replace the dock.

- [`d8e79f9`](https://github.com/bztes/vibes-tavla/commit/d8e79f9d530d133616a081875902f6c9f8e8ae2e) Thanks [@bztes](https://github.com/bztes)! - Ambient screen shows new pinned-album photos; a tap opens just the new photos.

- [`d6b7ca7`](https://github.com/bztes/vibes-tavla/commit/d6b7ca7325c5453146971f5ab423414d50f6cd58) Thanks [@bztes](https://github.com/bztes)! - Android kiosk app that shows Tavla full screen; download it from Settings or `/tavla.apk`.

- [`b0de161`](https://github.com/bztes/vibes-tavla/commit/b0de16195ce229ded1eb3322ae7281c909268a15) Thanks [@bztes](https://github.com/bztes)! - Slideshows start from an open photo with the play button, replacing the album's Slideshow button.

- [`71ee517`](https://github.com/bztes/vibes-tavla/commit/71ee51709ee8ac2587d9f8d05eba9f00756e3bc4) Thanks [@bztes](https://github.com/bztes)! - Each device keeps its own PIN unlock, idle timers, theme and color scheme per user; a Devices page manages them.

- [`aaee566`](https://github.com/bztes/vibes-tavla/commit/aaee56635e788d88fbba96117aa29df4ca5c80ef) Thanks [@bztes](https://github.com/bztes)! - Turn the screen off after a set idle time; a touch or notification wakes it.

### Patch Changes

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - The Immich slideshow no longer shows the time and date.

- [`d8e79f9`](https://github.com/bztes/vibes-tavla/commit/d8e79f9d530d133616a081875902f6c9f8e8ae2e) Thanks [@bztes](https://github.com/bztes)! - Photos count as new for 7 days instead of 3.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Apps out of sight and tiles behind the ambient screen stop polling and pause their slideshows.

- [`50d8396`](https://github.com/bztes/vibes-tavla/commit/50d839647cfd6041f4a9932e0145eb1d801f1807) Thanks [@bztes](https://github.com/bztes)! - The dock on the home screen now floats and hides like on every other page.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Show opens the album of new Immich photos full screen, at the new ones.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Full screen photos show the album name instead of the file name.

- [`b0de161`](https://github.com/bztes/vibes-tavla/commit/b0de16195ce229ded1eb3322ae7281c909268a15) Thanks [@bztes](https://github.com/bztes)! - The photo viewer fills empty space with a blurred copy of the photo instead of black.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Rename the music app's Home tab to Discover.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Show the music tabs only on the first page; keep the app's name next to back in music and photos.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Remove the music app's Shuffle all button.

- [`d8e79f9`](https://github.com/bztes/vibes-tavla/commit/d8e79f9d530d133616a081875902f6c9f8e8ae2e) Thanks [@bztes](https://github.com/bztes)! - Photos app shows the new pinned-album photos at the top.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Keep long song titles from scrolling the music queue sideways.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Share one tile, switch and search field style across all views.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Back goes home and apps reopen as they were; full-screen photos, slideshow and dialogs close on back.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Photo slideshows wait until the next photo has loaded before fading to it.

- [`358daa8`](https://github.com/bztes/vibes-tavla/commit/358daa80de09dd1cef92d6109b32754d384d9a7f) Thanks [@bztes](https://github.com/bztes)! - Tap anywhere on a notification to run its action.

- [`b76be85`](https://github.com/bztes/vibes-tavla/commit/b76be852b55b81e1ad3ea77481b21d59a7242923) Thanks [@bztes](https://github.com/bztes)! - Notifications can show a picture; Immich ones show the newest photo.

- [`782da79`](https://github.com/bztes/vibes-tavla/commit/782da79ed51e61ec51f6aca7419cde6eaea569c1) Thanks [@bztes](https://github.com/bztes)! - Touch and polish pass: bigger tap areas, labelled dock icons, bundled Inter font.

- [`891b1ce`](https://github.com/bztes/vibes-tavla/commit/891b1cede2cce245f06c7ad96589c6de96b13f0f) Thanks [@bztes](https://github.com/bztes)! - Weather forecast days now show an hourly weather strip.

## 0.3.0

### Minor Changes

- [`5336ea8`](https://github.com/bztes/vibes-tavla/commit/5336ea837569cd68c2d7da27e5a780d3d598a73d) Thanks [@bztes](https://github.com/bztes)! - Rename to Tavla, new icon

## 0.2.0

### Minor Changes

- [`5c5b35d`](https://github.com/bztes/vibes-tavla/commit/5c5b35df077c03be985de8784e79829a3e996351) Thanks [@bztes](https://github.com/bztes)! - Installable PWA with offline screen

### Patch Changes

- [`2888eab`](https://github.com/bztes/vibes-tavla/commit/2888eabff8aba3e09d654d86dab02082f17aef1e) Thanks [@bztes](https://github.com/bztes)! - New app icon

## 0.1.0

### Minor Changes

- [`2b9ad3f`](https://github.com/bztes/vibes-tavla/commit/2b9ad3f946e37294eb97e78bd6fadb9be929a4e1) Thanks [@bztes](https://github.com/bztes)! - First release: dashboard with weather, Immich, Subsonic and ESP Matter hub integrations, Docker image
