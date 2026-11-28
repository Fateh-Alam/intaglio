# Etch for Mac user guide

## The first launch

Etch opens into black water in a macOS full-screen Space. Drag left across the water or scroll with two fingers to begin. After the opening, scroll through chapters with two fingers. You can also drag from the sides, drag the row of marks near the bottom, or use the left and right arrow keys. Drag within an illuminated frame to interact with it.

Each chapter responds to a different gesture within the light. Space lets you interact from the keyboard. Use Up or Down to adjust the scene and 1, 2, or 3 to switch experiments in Create. Open the notes beside the frame marks for the complete feature list. Pull the marks up or press Enter to open the current workspace. Escape leaves the walkthrough. Replay it under **Help → Etch Walkthrough**.

## Library and RAW

1. Open **Library**, choose **Import folder**, and select the folder that contains your shoot. Etch catalogs those folders locally and uses embedded previews where available. Reimport the folder when files move or its contents change.
2. Use the arrow keys to move through a shoot. Press **P** to pick or **X** to reject and advance. Press **U** to clear a flag and **0–5** to set a rating. Press **Space** for a large preview and **G** to go back to the grid.
3. Change the folder or rating filter to narrow the view. Use Command-click for individual selections or Shift-click for a range. Press **E** to open the focused original. Opening a supported RAW develops the original for editing.
4. Use **Batch export** to write the selected photos to a folder. The current editor’s adjustments and export settings apply to that batch. Check the filter and selection count before committing a large export.

## Develop, compare and crop

1. Begin with temperature and tint until neutral surfaces read as intended. Adjust Exposure to place the overall image, then use Highlights, Shadows, Whites, and Blacks to shape the extremes separately.
2. Watch the histogram while raising highlights or lowering blacks. Use clipping indicators to distinguish a bright surface from an area whose detail is being clipped.
3. Use **Before**, **Before / after split**, or the History and Versions panels to compare the edit. Switch to **100%** to judge grain, sharpening, and mask edges. Fit is better for overall balance.
4. Open **Crop & Straighten**. Choose a ratio for the delivery, set the crop, and correct the horizon. Check the edges at full size before adding a tight mask or moving title.
5. Open the Detail, Geometry, or Effects sections only as needed. A small optical correction checked against a straight edge is easier to judge than several large changes at once.

## Masks

1. Open **Masks**, choose **New mask**, and select Brush, Radial, Linear, Luminance, or Color Range. An adjustment plate holds the selected area's settings.
2. With coverage visible, use Brush to paint by hand or a radial or linear mask to shape a spatial transition. Luminance selects tones and Color Range selects colors. Refine the sampling range before raising adjustment strength.
3. Add more coverage, subtract a region that must stay clear, or intersect two conditions. For example, combine a broad window mask with a luminance mask to adjust only its brighter glass.
4. For a brush, tune Size and Feather. Hold **Option** to erase. Inspect feathered boundaries at 100 percent, then hide the overlay to judge the actual edit.

## Grade, Looks and LUTs

1. Preview a Film Look or start with curves, the color mixer, and grading wheels. Choose a neutral starting point before a more specialized look.
2. Open **Grade** to inspect the processing graph. Reorder adjustable nodes and compare changes with a saved version before committing a complicated grade. Use **Scopes** for waveform, vectorscope, and histogram views.
3. Import a .cube LUT when you have a reference transform. Use LUT Studio to create, inspect, or export a compatible color grade. Spatial tools such as masks, texture, and geometry cannot be expressed in a 3D color LUT.
4. Save a reusable look as an .etchlook if you want to revisit the color recipe on another photo. Save an .etch project when you need the whole edited photograph and its document assets.

## Creative Effects and Motion Prints

1. Open **Effects** to browse categories and hover to preview. Select an effect to add it to the stack. Adjust its controls, play phase-enabled effects, and reorder or hide layers in the Applied effects list.
2. Open **Studio → Motion → Paint motion** to add Ripple with its own mask. Paint the moving part of the frame, leaving a small margin at a hard edge that must stay still.
3. Use **Strength** for displacement and **Ripple size** for the shape of the wave. Drag **Phase** to inspect an exact moment. **Preview loop** runs the five-second preview without changing the saved phase.
4. Choose **Export MP4**. For a first check, try 720p, 24 fps, and three seconds. Play the result across the seam. Adjust the brush boundary if a fixed edge appears to move.

## Double Exposure

1. In **Studio → Exposure**, open a second JPEG, PNG, or WebP, or use the bundled practice overlay. Keep Opacity around 50 percent while adjusting scale, horizontal and vertical position, and rotation.
2. Choose Normal for direct blending, Screen for light overlap, or Multiply for darker overlap. Set the strength of the blend after choosing the mode.
3. **Paint exposure mask** gives direct control over which parts receive the second image. Refine edges with brush feathering. Alternatively, choose **Luminance** and adjust the threshold and feather to blend into brighter parts of the base frame.
4. Save an .etch project to preserve the layer, mask, and prepared second image. Etch stores the prepared source once inside the project at up to 4,096 pixels on the longest edge. Export a still for a finished composite.

## Build your own Film Stock

1. Choose **Studio → Film → Create a stock**. Give the stock a name and start from a frame with shadows, texture, and bright edges.
2. At 100 percent zoom, set **Grain amount**. Shape its response with **Shadow grain** and **Highlight grain**. Midtones receive the full amount.
3. Set **Halation threshold** to decide which highlights can bleed into nearby pixels, **Strength** to control its intensity, and **Spread** to control its reach. Use the color picker to change the reflected tint.
4. Set **Exposure color shift** to separate highlight and shadow color responses. Positive values warm brighter tones and cool darker ones. Adjust **Film gamma** and inspect the highlight threshold again.
5. Choose **Save stock**. In a later photo, choose its name from **Saved stocks**. Applying a stock is one undoable edit. Use a different name for a milder variant.

## Titles, proof and delivery

1. Use **Text** to apply and edit a title or caption. Drag the title handle to position it inside the safe guides. Add a watermark when the delivery calls for one.
2. Open **Export** to choose still format, size, quality, and metadata. Use a proof sheet to review a group as a printed layout, or batch export for separate files.
3. Use **Export Video** for an animated Effects stack. Confirm the loop length, frame size, frame rate, and whether it should carry the titles and watermark.
4. Save the editable project separately from the delivery files. Reopen the .etch project to verify image, grade, masks and titles before handing it off.

The Creative Studio controls and bundled walkthrough are in the Mac preview. Motion Prints, Double Exposure, and a custom Film Stock use the shared preview and export renderer. Regular editing still uses the native Metal viewport where supported.
