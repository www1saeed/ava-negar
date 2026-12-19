# Browser and platform checks

Run the browser suite against the production Pages build from the repository root.

```sh
npm ci
npx playwright install chromium firefox webkit
npm run build:pages
npm run test:browser
```

On Linux runners without browser system dependencies, add `--with-deps` to the install command. CI runs the same suite. To run one browser, pass `-- --project chromium`, `-- --project firefox`, or `-- --project webkit` to the test command.

The suite checks keyboard navigation at 390 px and 1280 px in Chromium, Firefox, and WebKit. It opens Settings with the keyboard, checks focus after Tab, dismisses with Escape, and checks that focus returns. It also checks model selection across a reload and the contents of a downloaded corrections JSON file after importing a test entry.

The Chromium PWA test checks installability, verifies that the application and engine assets have been cached, closes the browser, stops the HTTP server, and starts the cached app in a new browser process with the same profile. It verifies a usable editor and the missing-model state. The browser suite uses no speech model or audio recording.

## Platform checks on physical devices

For an installed-app smoke test, open the deployed `/app/` on a supported device, install it from the browser, and start it once online. Download or import a speech model. Close the app, turn off network access, and launch the installed app from its icon. Confirm it opens in standalone mode and transcribes a short Persian WAV. For iOS or iPadOS, use Safari's **Share** and **Add to Home Screen**. Playwright WebKit covers the web engine. Home-screen installation and OS integration require a device.

For the Android network check, use a physical device with the release APK and an installed model. With the optional update check disabled, capture device traffic while idle, while recording and transcribing a short Persian phrase, and after the result appears. Record the device, Android and app versions, the capture method and interface, and the time windows for the three phases. Keep the capture separate from microphone audio and record any background traffic separately from requests attributable to the app.

## Existing coverage and gaps

- The model-settings tests exercise persisted selection and engine selection through the model-manager port. The production browser test exercises persisted selection without loading model weights. Switching between two installed recognizers during a real-device session remains a platform check.
- Correction JSON export and import are covered by unit tests. The browser suite also verifies the downloaded filename and payload. The Android share sheet still needs device testing.
- OPFS tests cover interrupted downloads and cleanup, including cancellation after the final byte. Model-settings tests cover retry after cancellation. The native adapter tests cover cancellation requests and error propagation. Native file interruption and recovery on real hardware remain platform checks.
