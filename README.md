<p align="center">
  <img src="assets/interactive-dna-hero.svg" alt="Interactive DNA: Hold the Double Helix in Your Hands" width="100%">
</p>

# Interactive DNA

Interactive 3D DNA visualization built with vanilla HTML, CSS, and JavaScript.

## What it does

The project renders a procedural DNA double helix with interactive nucleobases and hydrogen bond connections.

Users can rotate the model, pan it, zoom in and out, and select individual bases or connections to view biological information.

The visual design remains intentionally lightweight and focused on the original neon molecular style.

## Scientific model

The visualization represents standard complementary DNA base pairing.

Adenine pairs with thymine through two hydrogen bonds.

Guanine pairs with cytosine through three hydrogen bonds.

Adenine and guanine are purines.

Thymine and cytosine are pyrimidines.

The model is an educational visualization rather than a molecular scale structural simulation. The glowing points represent nucleobases and the connecting lines represent hydrogen bond relationships.

## Interaction

Drag with the primary pointer to rotate the helix.

Use a right mouse drag to pan.

Use the mouse wheel to zoom toward the pointer, or a touch pinch to zoom.

Press + or - to zoom in steps, clamped to the zoom limits.

Select a glowing point or connection to open its information panel. The panel names the rung the base or bond belongs to.

Rotation pauses while the information panel is open and resumes when it closes, so the helix stays still while you read.

Keyboard users can focus a point or connection and press Enter or Space to open its information. Each point and connection label names its rung, so repeated bases stay distinct for screen reader users.

Press Escape to close the information panel. While the panel is open, the zoom, arrow key, and reset shortcuts stay inert so the helix does not move behind it. Zoom shortcuts combined with Ctrl, Meta, or Alt are left to the browser.

Press R or the Reset view button to reset the camera.

Use the arrow keys to rotate the helix in steps.

Press the Pause button to pause or resume the rotation.

## Camera hand gestures

Select Enable camera to control the helix with two hands. Hand tracking runs locally in the browser, and the camera feed is never uploaded. Camera mode loads the MediaPipe Hands library from a CDN, so it needs a network connection the first time it starts. Mouse, touch, and keyboard controls work without it.

Hold two cupped open hands up to grab the helix. Move them together to carry it, and spread them apart or bring them closer to scale it.

While holding, twist one fist to rotate the helix. A single fist on its own also twists it.

Hold two fists for a moment, or press L or the Lock position button, to lock the helix in place. Repeat the same gesture to unlock it.

Select Disable camera to stop the camera and return to the regular controls.

## Optimization work

Option B focuses on improving the existing implementation without replacing its visual identity or introducing a rendering framework.

The animation loop now uses elapsed frame time so rotation speed is consistent across different display refresh rates.

Connector length is rendered with transform scaling instead of changing width every frame.

The projection math reuses the calculated sine and cosine values for each frame.

Depth ordering is only written when the calculated z index changes.

Interactive elements use event delegation instead of creating a separate click closure for every element.

Pointer events provide one input model for mouse, touch, and pen interaction.

Pointer capture keeps active gestures stable when the pointer leaves an element.

The animation honors the user's reduced motion preference.

The animation loop resets its frame timing when the document becomes hidden.

## Architecture

The project deliberately keeps the custom 3D projection engine instead of moving to Three.js or another framework.

The helix is generated from procedural coordinates.

Camera rotation is handled with X and Y rotation math.

Perspective is calculated from depth.

The projected coordinates are mapped to DOM transforms.

The DOM is used as the rendering surface, which keeps the project dependency free and easy to inspect.

This architecture is appropriate for the current scale. A future high density molecular model would be a separate decision and could justify Canvas or WebGL.

## Performance notes

The current model contains 35 rungs, 70 nucleobase elements, and 35 connector elements.

The main runtime cost is the per frame projection and DOM transform updates.

The implementation avoids per frame layout changes for connector width and keeps animation work concentrated in transform and opacity updates.

The project should still be profiled on target devices before increasing model density.

## Run locally

Open index.html in a modern browser.

No build step or dependency installation is required.

## Tests

Tests live in the tests folder and use only the Node.js built in test runner, so there are still no dependencies to install.

Run all three suites with Node.js 18 or later:

    node --test tests/gesture-engine.test.mjs tests/gesture-wiring.test.mjs tests/interaction.test.mjs

The interaction tests cover wheel zoom repainting immediately, which matters when reduced motion stops the animation loop, pinch handling, keyboard zoom and arrow key rotation, modified zoom shortcuts staying with the browser, shortcuts staying inert while the information panel is open, the Reset view and Pause buttons, rung numbers in the information panel and in the base and bond labels, browser pinch zoom staying enabled, rotation pausing while the panel is open, and the helix structure of 35 rungs with two bases and one bond each. The gesture tests cover hand classification, the two hand hold, carry and scale, fist twist, double fist locking, hand loss grace, locked output staying safe from consumer mutation, a zero distance hold locking at scale 1, and the wiring from gesture output to the helix.

## Project status

This version is a focused optimization pass.

The next stage, if needed, would be a separate feature phase rather than adding complexity to the current prototype.
