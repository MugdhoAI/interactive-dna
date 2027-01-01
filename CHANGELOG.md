# Changelog

## Unreleased

- The viewport no longer disables browser pinch zoom on touch devices.
- Base and bond labels name their rung, so repeated bases stay distinct for screen reader users.
- Zoom shortcuts combined with Ctrl, Meta, or Alt are left to the browser.
- Helix shortcuts stay inert while the information panel is open, and Escape still closes it.
- Mutating a locked gesture midpoint no longer corrupts the frozen measurement.
- Locking a hold formed at zero hand distance keeps a finite scale factor of 1.
- Rotation now stays paused while the information panel is open, even if Resume is selected or the tab becomes visible again.
- Arrow keys rotate the view in steps.
- Wheel zoom now handles line based scrolling, as in Firefox.
- Lifting a third pointer no longer makes a pinch jump.
- Reset view clears the gesture anchor, so a held gesture re-anchors instead of snapping back.
- The Pause button exposes its state with aria-pressed.
- Invalid gesture engine options fall back to the defaults, and the shared idle output is frozen.
- README documents the camera hand gestures and the full test command.
