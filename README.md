# Southpaw

[Play Fight Night](https://raghavchandra123.github.io/southpaw/) in a recent desktop browser. No installation or account required.

Free sparring against Rook, with three difficulties and 60, 90 or 180 second rounds. Aim high, change levels or slip a straight to open a counter. Light taps, exhausted shots and frantic repeats can register as attempts without scoring damage.

## Play

* **[Live tutorial](https://raghavchandra123.github.io/southpaw/#tutorial)** uses either camera. Raise both fists, land a head shot and return to guard, try the same shot against a prepared defense, change levels, then counter a straight. Follow the target ring and live feedback. Pause to skip a step or recalibrate. Practice lasts up to three minutes and has its own recordings and results. It never changes your best score.
* **Device camera** uses the camera on the computer running the game. Allow video, stand back until your head, hands and waist are in frame, then raise both fists near your cheeks.
* **Use Pixel** pairs a phone on the same Wi-Fi. Scan the first QR with your phone camera and open the link in the browser. Click **Scan reply with Mac camera** and hold the phone screen up to the computer. You can also transfer both codes privately using the manual option. On the phone, tap **Start camera**. It defaults to the front camera. Leave that page visible. On the Mac, choose **Fight with Pixel**.
* **Play with keys** works without a camera. Punch with A or D. Hold C for chest or Shift for body. Guard with W, duck with S and pause with Space.

**Braced** means the punch landed for reduced damage. Rook can anticipate repeated targets, timing or same-hand runs. A series of low-intensity punches with little visible shoulder movement can also be braced. Look at the shot details for the reason. Vary your target, reset your guard, or slip and counter. You do not need a big windup. Camera estimates cannot measure physical force.

For a projector, display the game from the computer. Keep your head, elbows and wrists visible and leave room to move. Use good lighting. The camera estimates the time to extend each hand. Compare similar punches. The on-screen latency estimate excludes the projector.

## Cameras and recordings

The game runs entirely in the browser. The camera model and its WebAssembly runtime load from this site. The two QR codes exchange temporary connection details. Keep them private. There is no pairing service. Video and timing travel directly between browsers over WebRTC. Guest Wi-Fi with client isolation, local network restrictions or a VPN can prevent pairing. Use the device camera if a direct connection is unavailable.

Camera rounds save tracking and silent video by default in the game browser's IndexedDB. No audio is captured. If phone tracking falls back to pose data only, the Mac can save tracking but no video. **Recordings** lets you review, download and delete rounds. Browser storage is limited and can be cleared or evicted. Export anything you want to keep. Recording starts at camera setup for a round and includes pauses. Stop the phone camera on the phone when finished.

## Check your browser

[Run the video check](https://raghavchandra123.github.io/southpaw/diagnostics.html) to send a generated pattern between two WebRTC peers on one device, run the pose worker and replay a temporary recording. It never opens the camera or microphone.

## Development

The root is a static site. Serve it over HTTPS or on localhost. Run `npm test` with Node 22 or newer. There are no runtime npm installs. The tests cover the detector, combat, camera timing, QR exchange, streaming and model startup. See [third-party notices](NOTICE.md).
