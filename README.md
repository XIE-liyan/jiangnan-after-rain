# Jiangnan After Rain · 雨后江南

Explore a rain-soaked Jiangnan canal town in your browser. Drift below the stone bridges in a covered **wupeng** boat, or stay on the river walk and light the lamps as mist rolls in.

A Kiroween 2026 project for **Costume Contest**. The scene uses lamp light, fog and rain to change how landmarks read after dark. The bridge lamp is an interactive landmark in the River Walk.

## Two ways to explore

| Experience | Entry point | Try this |
| --- | --- | --- |
| Canal Town | [Daytime realistic scene](play.html?look=real&time=day) | Walk toward the moored boat and press E to board. Row with W/S and steer with A/D. Press E near a bank to disembark. Try Night and Rain from the upper-right controls. |
| River Walk | [`river-walk.html`](river-walk.html) | Choose Night and Mist, open the Bridge viewpoint and toggle the bridge lamp. Move to Waterline and click Ripple. Ride the boat to follow the canal route. |

For Canal Town, use **WASD** to move, **Shift** to run and **Space** to jump. Drag to turn the camera and scroll to zoom. **F** switches to a swallow and **G** switches to a koi when you are over or beside the water. Use a desktop browser with a keyboard, mouse or trackpad, and WebGL 2. No account is required.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Vite prints a local URL. The root opens the Canal Town in the realistic daytime look. River Walk is available from the style controls or at `/river-walk.html`. Build with `npm run build` and serve the generated `dist/` directory with a static web server, or preview with `npm run preview`. On GitHub, choose **Settings → Pages → Build and deployment → GitHub Actions** and run the deployment workflow. The workflow sets the project base path from GitHub Pages.

## How it was made

The browser runtime is built with Three.js and Vite. The town and boat models were authored in Blender. The canal grid exported alongside the town constrains where the boat and koi can go. The `public/` directory contains the web assets needed to run the app. `blender/` contains selected authoring scripts for reference. Running the web app does not require Blender or the editable Blender scene.

[Kiro build notes](.kiro/kiro-build-notes.md) describe what Kiro IDE helped implement and how the two browser experiences were checked. The public build uses the original blocky Blender boatman with its original motion set, including retargeted Mixamo clips and the project’s hand-keyed rowing clip. [Asset sources and license notices](THIRD_PARTY_NOTICES.md) document third-party components.
