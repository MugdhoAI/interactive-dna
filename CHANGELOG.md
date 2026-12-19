# Changelog

## Unreleased

- Rotation now stays paused while the information panel is open, even if Resume is selected or the tab becomes visible again.
- Arrow keys rotate the view in steps.
- Wheel zoom now handles line based scrolling, as in Firefox.
- Lifting a third pointer no longer makes a pinch jump.
- Reset view clears the gesture anchor, so a held gesture re-anchors instead of snapping back.
- The Pause button exposes its state with aria-pressed.
- Invalid gesture engine options fall back to the defaults, and the shared idle output is frozen.
- README documents the camera hand gestures and the full test command.
