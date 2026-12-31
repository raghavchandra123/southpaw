# Third-party components

- [Google MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.22-rc.20250304) 0.10.22-rc.20250304. The JavaScript vision bundle and both WebAssembly variants are in `vendor`. The ES module uses the .js extension. [Apache License 2.0](Apache-2.0.txt).
- [Google Pose Landmarker Lite](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task), float16 v1, distributed as `vendor/pose.task`. [Model documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker). [Apache License 2.0](Apache-2.0.txt).
- The browser bundle `qr-tools.js` includes [qrcode](https://www.npmjs.com/package/qrcode) 1.5.4 ([MIT](licenses/qrcode.txt)) and [dijkstrajs](https://www.npmjs.com/package/dijkstrajs) 1.0.3 ([MIT](licenses/dijkstrajs.txt)). Bundled and minified for browser use with esbuild.
