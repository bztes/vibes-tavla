# @bztes/vibes-tavla

## 0.10.0

### Minor Changes

- [`3e6131c`](https://github.com/bztes/vibes-tavla/commit/3e6131c1c189c5b9873b8b7a3f7fddcf7dc0deaf) Thanks [@bztes](https://github.com/bztes)! - Immich: the picture frame shuffles the newest photos with some older ones; how many can be set.

- [`3e6131c`](https://github.com/bztes/vibes-tavla/commit/3e6131c1c189c5b9873b8b7a3f7fddcf7dc0deaf) Thanks [@bztes](https://github.com/bztes)! - Immich: all photos can be browsed, and they and single photos can be pinned.

- [`a8c5a53`](https://github.com/bztes/vibes-tavla/commit/a8c5a53109b806424be71197f80d7d072808d22d) Thanks [@bztes](https://github.com/bztes)! - Vibes Materia: connect with an API token instead of an account and password.

### Patch Changes

- [`d3f0833`](https://github.com/bztes/vibes-tavla/commit/d3f08330b76ab08d52c323e3d143af1f2167b139) Thanks [@bztes](https://github.com/bztes)! - The server now stops cleanly when the container is stopped.

- [`9113127`](https://github.com/bztes/vibes-tavla/commit/911312701ff75071cc64b02943bd6208f773a4c6) Thanks [@bztes](https://github.com/bztes)! - Renamed the two-factor credential index to match the other vibes apps.

- [`dfe74ab`](https://github.com/bztes/vibes-tavla/commit/dfe74ab2a3b6d662b4b02c058e833afce371767d) Thanks [@bztes](https://github.com/bztes)! - Run on Node.js 26 and update dependencies.

- [`167ee9e`](https://github.com/bztes/vibes-tavla/commit/167ee9ef2f790cfa94dfe92e9264422ab4e74919) Thanks [@bztes](https://github.com/bztes)! - Radio: slow station logos no longer block the lists, and failed ones are retried.

- [`005e0ba`](https://github.com/bztes/vibes-tavla/commit/005e0ba745a955bdaaa2dfd707ea56d0abe9a9cc) Thanks [@bztes](https://github.com/bztes)! - Changed connection settings now show on all tablets right away, for every integration.

## 0.9.2

### Patch Changes

- [`90c9e2a`](https://github.com/bztes/vibes-tavla/commit/90c9e2a24a1aadfa6f94657c300107d5b84e391a) Thanks [@bztes](https://github.com/bztes)! - Media requests time out when a server never answers, so the radio no longer hangs.

## 0.9.1

### Patch Changes

- [`1339fe3`](https://github.com/bztes/vibes-tavla/commit/1339fe35b1f83083aa5c906a5f21ce1a56907dd3) Thanks [@bztes](https://github.com/bztes)! - Android build: fetch dependencies via a Maven Central mirror and retry rate-limited downloads.

## 0.9.0

### Minor Changes

- [`70114bd`](https://github.com/bztes/vibes-tavla/commit/70114bd7d7f5189052e3e846b613c7b91c969843) Thanks [@bztes](https://github.com/bztes)! - Music and radio share one output, the tablet or a receiver, kept between visits.

- [`6f5ed45`](https://github.com/bztes/vibes-tavla/commit/6f5ed459392125e27d1cf3c7f12b88dd05684258) Thanks [@bztes](https://github.com/bztes)! - Integrations provide outputs for audio, photos and videos; DLNA is one of them.

- [`3fb89d3`](https://github.com/bztes/vibes-tavla/commit/3fb89d3b001c031af183242e29c335f6b68762a0) Thanks [@bztes](https://github.com/bztes)! - Radio: pin countries under Regions; Popular offers the pinned ones and the whole world.

- [`c6cb7a2`](https://github.com/bztes/vibes-tavla/commit/c6cb7a2786bd3402355e7af95b3ae9451166b469) Thanks [@bztes](https://github.com/bztes)! - Radio: internet stations from radio-browser.info, shared favourites, playable on a receiver.

### Patch Changes

- [`f906dc1`](https://github.com/bztes/vibes-tavla/commit/f906dc1a1b3787fcd58db85e5e0c56cc5de0e5eb) Thanks [@bztes](https://github.com/bztes)! - Music and radio no longer play at the same time on a tablet.

## 0.8.0

### Minor Changes

- [`25d71cf`](https://github.com/bztes/vibes-tavla/commit/25d71cf32bf93044e6a99f7079332be7fa883254) Thanks [@bztes](https://github.com/bztes)! - Back closes the ambient screen, which now covers dialogs; apps keep their state behind it.

- [`c4f9e20`](https://github.com/bztes/vibes-tavla/commit/c4f9e203d8d9855dc8e47f74ffaef28d27d92102) Thanks [@bztes](https://github.com/bztes)! - Every app's start page has a back button to the home screen.

- [`396ed31`](https://github.com/bztes/vibes-tavla/commit/396ed31ba89b1c605e9c156b3a116af220120b15) Thanks [@bztes](https://github.com/bztes)! - Receivers tell the tablets what they play through their own events instead of being polled.

- [`25d71cf`](https://github.com/bztes/vibes-tavla/commit/25d71cf32bf93044e6a99f7079332be7fa883254) Thanks [@bztes](https://github.com/bztes)! - New setting: go back to the home screen after a while without a touch.

- [`c95aebc`](https://github.com/bztes/vibes-tavla/commit/c95aebced291a98e52fc129aceac2d0345ba25e1) Thanks [@bztes](https://github.com/bztes)! - The music player has a volume slider, for the tablet or the receiver it plays on.

### Patch Changes

- [`b209c44`](https://github.com/bztes/vibes-tavla/commit/b209c44718372c985468d474fb83af7b4e18d8cd) Thanks [@bztes](https://github.com/bztes)! - The volume slider spans the receiver's whole range, also on receivers that go up to 30 or 60.

- [`bdcac0a`](https://github.com/bztes/vibes-tavla/commit/bdcac0ad05e0a524c918174905254c223c60ba71) Thanks [@bztes](https://github.com/bztes)! - Seeking a receiver no longer jumps to the start; its sliders keep the value let go.

- [`34d06f4`](https://github.com/bztes/vibes-tavla/commit/34d06f4898202aa23b788ecf6487d0ec4cdb2f68) Thanks [@bztes](https://github.com/bztes)! - Slider handles line up with their fill and sit centered in the track.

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
