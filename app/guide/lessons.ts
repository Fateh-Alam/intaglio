import { projects } from "./projects";
import { LESSONS } from "../editor/studio/lessons";
import { DITHER_METHODS, DITHER_PALETTES } from "../editor/effects/settings";
import { TITLE_CARDS, TITLE_LOOKS, CAPTION_LOOKS } from "../editor/text/titleModel";

export interface Lesson {
  id: string;
  section: string;
  title: string;
  where: string;
  intro: string;
  steps: string[];
  check: string;
  terms?: [string, string][];
  mac?: boolean;
}

const chapter = (section: string) => (
  id: string, title: string, where: string, intro: string, steps: string[], check: string,
  terms?: Lesson["terms"],
): Lesson => ({ section, id, title, where, intro, steps, check, terms });

const begin = chapter("Start here");
const inspect = chapter("See what changed");
const edit = chapter("Light & color");
const lens = chapter("Framing & optics");
const local = chapter("Masks");
const style = chapter("Looks & effects");
const grade = chapter("Advanced color");
const words = chapter("Text & layout");
const help = chapter("Help");
const project = chapter("Projects");
const after = chapter("After Hours");
const files = chapter("Save & share");

export const lessons: Lesson[] = [
  begin("first-edit", "Your first edit", "Sample Photograph → Edit → Basic",
    "Find the rim of Firebird’s front wheel in the shadows. Bring it into the light, try a film stock and save a copy. Your original stays untouched.", [
      "On the sample, look at the dark wheel of the car and the pale wall around the window. Aim to reveal the wheel rim while keeping texture in the wall. On your own photo, pick one shadow and one bright area.",
      "On the right, open Edit → Basic. Drag Exposure a little to the right. Try +0.30. Lift Shadows to +60 and watch the rim appear. Ease back if the tire starts looking grey.",
      "Open Looks on the left. If the panel is hidden, press L. Under Film stocks, try Portrait 400. Back in Edit → Look, lower Film Amount to about 60%. Look at how the color of the wall changes.",
      "Press Y. Drag the divider across the wheel. Press Y again to return. To keep the brighter picture without the film, choose None under Film stocks. Undo also takes you back one change at a time.",
      "Choose File → Save as Project for an editable .silvergrain file. Then open Export, choose JPG (JPEG) at 1× and about 90% quality, and save the picture. Open that JPEG to check it."
    ], "Can you see more of the subject without losing detail in bright areas? Keep the project to edit again and send the JPEG."),
  begin("open", "Open a photo or RAW file", "Start screen → Open Photograph",
    "A JPEG already has the camera’s interpretation of light and color. A RAW file holds camera data that Silvergrain has to turn into a viewable picture. The two can look different even when they show the same moment.", [
      "On Mac, watch First Light or choose Skip film to go to the interface choice. The web editor opens directly. Choose Sample Photograph to experiment without picking a file.",
      "Choose Open Photograph or drop a JPEG, PNG, WebP or supported RAW file onto the start screen. With another photo open, save that project first, then use File → Open photo.",
      "Wait for Developing RAW to finish before judging detail. Cancel stops that conversion. A large file may need more memory than a JPEG.",
      "Open Info on the left to check the name and pixel dimensions. For a saved edit, use Open a project instead. A .slvr contains instructions for a photo you already opened."
    ], "If a camera file fails, keep the original and try a full-size JPEG or PNG copy. Renaming an extension cannot convert a file.", [
      ["RAW development", "In Edit, keep As-shot white balance for the camera’s interpretation. Switch it off to choose Temperature in kelvin and adjust Tint. If a cloud loses detail, compare Highlights → Recover with Camera default. Choose Develop RAW to read the file again. Fully clipped channels may have no detail left."],
      ["RAW support", "DNG, CR2, CR3, NEF, ARW, RAF, ORF and RW2 are recognized. Support varies by camera and recording mode."],
      ["First Light", "Choose Replay First Light on the Mac start screen. Pause for details, then choose a style at the end. Both styles include every editing tool."],
      ["On a phone", "Read the guide here. Use a larger screen and a mouse or trackpad for precise masks, type and grading."],
    ]),
  begin("workspace", "Find a tool and adjust it", "Editor → Search commands",
    "The center is your photo. The left panel holds things to try or revisit. If it is closed, click the sidebar icon beside File or press L. The right panel holds the controls that change your picture.", [
      "On the left, switch between Looks, Effects, History, Versions and Info. Press L to hide or show this panel. If both sides disappear, press Shift+F.",
      "On the right, choose Edit for the whole image, Masks for part of it, Text for words or Grade for processing order and color measurements. Press E to return to the whole photo.",
      "Open Basic. Click a slider’s number to type a precise value and press Enter. Hold Option or Alt as you drag for smaller changes. Double-click the slider to reset it.",
      "Option-click or Alt-click a section heading to work with just that section open. A section reset affects the controls in that group. Use Undo if you wanted to keep one.",
      "Click Search commands or press Command+K on Mac or Ctrl+K in a browser on Windows. Type a goal such as ‘crop’. Use the arrow keys and Enter to run it. Escape dismisses the list."
    ], "If a shortcut types a letter, finish editing the text field and click outside it first. Press / in the editor for shortcut help."),
  { ...begin("tour", "Watch First Light and choose an interface", "Mac start screen → Replay First Light",
    "Follow the Firebird from a dark wheel to a signed print. You can watch it all in one go. The website opens straight into the editor.", [
      "Choose Play film. A ball of clay scatters into 2,000 grains of Firebird. Watch the wheel as the print gives way to the live photo, then follow it through the color and masking tools.",
      "Press Space to pause and read the tool notes. Open Chapters to find a particular effect, film stock or preset. Close the list to return to the film.",
      "Watch how the recipe carries the grade while the project holds the original, masks and history. Use Skip film at any time to go to the interface choice.",
      "Try the same exposure in Glitch and Deadass. Glitch adds sculpted controls and feedback. Deadass keeps the layout quiet. Both use the same editing tools and rendering engine. On Mac, press ⌘, and choose either interface in Settings.",
      "Choose Edit this photo to continue with the Firebird and your adjustments, or Open a photo to pick your own. Use the Interface menu to switch later."
    ], "If you replay the film while editing a picture, the sample stays separate from that picture."), mac: true },
  begin("performance", "When the preview is slow or soft", "Search commands → Set Performance Mode",
    "The preview is a working view. Silvergrain can draw fewer pixels to help the controls keep up while you edit. Export has its own size settings.", [
      "Open a photo and search commands for ‘performance’. Choose Draft on a struggling device. Try moving Exposure again while watching the subject.",
      "Choose Balanced for everyday use or Quality for a finer preview when your device can handle it. Return to Fit after changing modes and compare a small edge at 100%.",
      "If the preview still stutters, stop any playing effect and hide demanding layers one at a time. Save a project before reloading the tab. For a blank preview check that the browser can use WebGL.",
      "Export a small copy to check the final result. A soft preview at Fit can come from reducing a large image to screen size. Increasing Export scale cannot repair a missed focus."
    ], "A Draft performance mode changes preview workload. A saved draft is a recovery copy of an edit. These two uses of the word are independent."),
  { ...begin("mac", "Work with Finder and Mac menus", "Mac app → File, Edit, Photo, View and Help",
    "The Mac app adds native menus and file pickers. A saved project travels between the Mac app and web editor. Recent items and automatic recovery stay with the app that created them.", [
      "Choose Open photo or Open a project. To reuse a .slvr recipe, start with its destination photo open. Choose File → Open Recent to revisit a file. Clear Menu clears the list and leaves the files on disk.",
      "In Edit, choose Create Virtual Copy before experimenting. Command+Shift+C copies edit settings and Command+Shift+V pastes them. In a text field, ordinary Command+C and Command+V work on the selected words.",
      "Photo opens Crop & Straighten. View takes you to panels, comparison, clipping, the histogram or full screen. Help contains Search Commands, Keyboard Shortcuts, Replay First Light and Creative Studio Tutorials.",
      "Press Command and comma to open Settings. Appearance switches between Glitch and Deadass and lets you choose a Dock icon. Under Workspace, try a grey surround, move the histogram or lower preview quality. These choices leave your exported pixels alone.",
      "In Controls, tune Glitch sounds, trackpad taps and neutral colours. With sound on, listen for different notes when you open a photo, apply a look, save a project or export. Deadass stays quiet. Reduce Motion simplifies First Light and skips the iris. The Guide tab lets you enlarge the text, resume lessons and replay First Light with or without its soundtrack.",
      "In Export, choose a format and size for new photos. Set quality for JPEG or WebP, or choose a PNG colour profile. Use last settings carries your previous choices to the next import. A saved project keeps its own export settings.",
      "Save your project before installing an update. Updates shows the current version and lets you choose automatic or manual checks. You can cancel while the file downloads. After verification begins, wait for Silvergrain to finish installing and restart."
    ], "Preview builds keep their own preferences and do not replace your existing file associations. If a recent item was moved or renamed, locate it in Finder and open it again."), mac: true },
  begin("projects", "Save, reopen and recover work", "File → Save as Project",
    "A project is the copy to keep. It bundles the photograph with its edit instructions and associated assets. A recovery copy is a convenience on this device. Clearing site data can erase it.", [
      "Choose Save as Project after an important change. Keep the .silvergrain file somewhere you back up. It can be large because it includes the source. Treat a shared project as sharing the original photograph.",
      "On the start screen, choose Open a project and select the .silvergrain file. Check the crop, masks and text. Older .etch and .intaglio projects can also open. Save a new copy before replacing an old one.",
      "After an interruption, return to the same app or browser profile and site. Choose Continue editing beside the right photo, then save a project. Discard removes that recovery copy.",
      "Check the save message. If local saving fails, leave the tab open, save a project to disk and verify it before freeing space. Do not clear browser storage to fix a missing edit."
    ], "Test your backup by opening the project. A JPEG will reopen as one finished picture, without separate sliders and masks."),
  begin("offline", "Work privately and offline", "Browser or Mac app",
    "The editing work happens on your device. A visit to the website still downloads the app. Your edits do not automatically travel between devices. The Recipe Shelf needs a connection. Publishing a recipe shares the global look and box design with others.", [
      "While online, load the editor, wait for the app to finish loading and open the sample. If your browser offers Install or Add to Dock, you can use it for a separate app window.",
      "Save a .silvergrain project to a local folder. Before a trip, go offline and reopen the editor and your file. Check that you can export a small copy before relying on the setup.",
      "If the page is unavailable, reconnect and load the editor fully again. Private browsing, storage cleanup or an incomplete first load can remove files needed offline.",
      "On Mac, use the native File menu and Save sheets. Open a project in Finder or use Open With for a photograph. Move projects between devices as files. Keep a backup before installing an update."
    ], "If you used the older Etch website, use its recovery editor in the same browser profile to save a project, then open that file in Silvergrain."),
  inspect("compare", "Compare, zoom and check detail", "Toolbar below the photo",
    "Fit answers ‘does the picture work as a whole?’ At 100%, one image pixel occupies one display pixel. This close view, sometimes called a loupe, reveals grain and rough edges that disappear at Fit.", [
      "Choose Fit from the zoom menu. Try Background → Black, Dark grey or Medium grey. This changes the area around the photo. Check that the photo still feels balanced against grey.",
      "Click the photo in Edit or press Z to switch to 100%. Use the plus and minus controls or choose a zoom level. Hold Space and drag to pan. Click or drag inside the small Navigator to move to another detail.",
      "Press the backslash key to show Before, then again for the edit. Press Y for a split and drag the divider or focus it and use the left and right arrows. Look at the same edge on both sides.",
      "Press Y again. Use Command or Ctrl with 0 for Fit, or with + and − to step through magnifications. Shift+F hides and restores the panels."
    ], "When the left side looks like an earlier edit, check Versions for an active snapshot comparison. Stop that comparison before judging the original."),
  inspect("histogram", "Read the histogram and clipping", "Edit → Histogram",
    "The graph counts pixels by brightness. Left means dark, right means bright. A tall peak means many pixels at that brightness. A night photograph can quite naturally gather on the left.", [
      "Press H if the graph is hidden. Look for a bright surface with detail, like a white shirt. Raise Exposure slowly and watch the graph move right.",
      "Press J for clipping warnings. The left histogram triangle turns blue for shadows and the right one red for highlights. Clipping means several tones have reached the same extreme so you can no longer tell them apart. Notice where the warning falls in the actual picture.",
      "Reduce Whites for the brightest tips or Highlights for a broader bright region. If a dark coat becomes a black patch, raise Blacks or Shadows. Press J again to judge without warnings.",
      "Shift+H floats the graph. Drag it clear of your subject. The Histogram menu lets you dock, float, hide or reset its position. H brings it back."
    ], "A small glint on metal can be pure white. Prioritize texture in the subject over forcing a gap at both ends of the graph. Detail missing from the source may be gone for good."),
  inspect("history", "Undo and save alternate versions", "History → Versions",
    "History is a trail of steps. A version saves settings you can return to. A snapshot freezes a picture of the result for comparison.", [
      "In History, hover over an earlier step to preview it, then move away. Click to return to it. Undo and Redo move one step. Making a new edit after going back can replace later steps.",
      "In Versions, choose Save current edit as version. Double-click its name and call it ‘Natural’. This virtual copy uses the same photo. Make a stronger edit and save another version.",
      "Hover to preview a version and click to restore it. Save changes you care about before switching. Use the trash control to remove an unwanted version.",
      "Choose Take snapshot. Change the colors and select Compare with current on the snapshot. Move the divider, then choose Stop comparing with snapshot. Delete snapshots you no longer need."
    ], "Clear history removes your route back through those steps. Save a separate project before clearing history or making major changes to text, metadata or layout."),
  inspect("reference", "Keep a reference beside you", "Search commands → Open Reference Viewer",
    "Use a reference when you want to match the feeling of another picture by eye. A useful reference has lighting and subject matter close to your own.", [
      "Open Search commands and run Open Reference Viewer. Upload a reference photo. Use the zoom controls to compare a small feature such as skin in shadow.",
      "First compare the lightest and darkest areas, then the warmth of a neutral object. Close the viewer and adjust one of these in Basic.",
      "Reopen the viewer and check the same detail. Replace the reference with Upload if the first picture was taken under very different light."
    ], "The viewer is for looking. For an automatic color starting point from another picture, use Edit → Look → Match photo."),
  edit("exposure", "Brighten a dark subject", "Edit → Basic → Tone",
    "Exposure changes the overall light level. A stop is a doubling or halving of light. Raising exposure by one stop can brighten a face but also push a window to pure white.", [
      "At Fit, set Exposure for the most important part of the frame. Try +0.50 on a dark photograph. Compare with the original.",
      "If the window washes out, reduce Highlights. Raise Shadows to reveal folds in a dark shirt. Both controls work across a range of tones.",
      "Set Whites and Blacks last. They reach the brightest and darkest ends. Use J to see whether important surfaces have lost all variation.",
      "Raise Contrast to separate tones on either side of middle grey. Lower it for a gentler transition. Try Protect highlights after adjusting tone to soften the brightest end."
    ], "If a face brightens but turns grainy, the camera recorded little information in that shadow. Ease back on Shadows. If only the face needs light, try a radial mask."),
  edit("balance", "Fix yellow or green light", "Edit → Basic → White balance",
    "White balance changes which light the picture treats as neutral. A white shirt under a warm bulb can look orange because the camera recorded more warm light than you expected.", [
      "Find a grey or white surface with some texture. A solid white patch with no detail is a poor guide because its color may already be clipped.",
      "Move Temperature toward blue to cool yellow light, or toward yellow to warm a blue shadow. Stop when the reference surface looks plausible.",
      "Use Tint for the other direction. Move toward magenta for a green cast, or toward green if faces look pink. Recheck Temperature after changing Tint.",
      "Compare skin and background with Y. If a window and a bulb give opposite colors, correct the subject first, then use a mask for the remaining area."
    ], "A sunset should still feel warm. The goal is a believable light source, even when that leaves a little color on a white wall."),
  edit("presence", "Restore color and fine detail", "Edit → Basic → Presence, then Detail",
    "A flat photo might need stronger colors, clearer texture or a sharper edge. Try each change separately so you can tell which one helped.", [
      "Raise Vibrance for muted colors. It gives quieter colors more attention. Saturation changes the strength of colors more broadly. Try lowering it all the way for a quick black-and-white study.",
      "Use Clarity for contrast in midtone textures such as stone. Pull left for a softer look. Watch skin and the edges of buildings for exaggerated outlines.",
      "For a hazy hill, try a little Dehaze. It can deepen the darks and intensify color, so revisit Exposure. Negative values give a mistier appearance.",
      "In Detail, try Noise reduction on a shadow. Press P for Focus peaking. The highlighted edges show strong local contrast, which can include grain. Press P again before judging color.",
      "On a compatible Mac display, try Extended range preview in Detail. Bright reflections may look more intense. Choose the output range separately in Export → PNG → PNG colour and range.",
      "Press Z and open Detail. Raise Sharpening until edges look clean. Stop before a bright outline appears beside a dark edge. Return to Fit."
    ], "Sharpening emphasizes existing edges. If it mostly makes noise more obvious, reduce it. For smoothing, try Reduce Noise in the left Effects panel."),
  edit("curves", "Shape contrast with a tone curve", "Edit → Tone Curve",
    "Read the curve from left to right. The horizontal position is the original brightness. Height is the brightness it becomes. The untouched diagonal maps every tone to itself.", [
      "Choose RGB, which changes all three color channels together. Add a point near the middle and drag it up. Middle tones brighten while the ends stay anchored.",
      "Reset the section. Add a point a quarter of the way across and pull it slightly down. Raise another near three quarters. This shallow S makes shadows darker and lights brighter.",
      "Lift the bottom left endpoint for a faded black. Watch a dark area with texture. If the curve flattens too much, nearby tones start looking alike.",
      "Try the blue channel. Lift a shadow point to tint dark areas blue. Lower it to favor yellow. Keep the bright end steady with a second point. Double-click an interior point to remove it or an endpoint to reset it."
    ], "If a color cast surprises you, check the active dot and reset the affected curve. A steep section adds contrast in that range.", [
      ["Red", "Up adds red. Down favors cyan, a blue-green."], ["Green", "Up adds green. Down favors magenta, a purplish pink."], ["Blue", "Up adds blue. Down favors yellow."],
    ]),
  edit("mixer", "Change just one family of colors", "Edit → Color Mixer",
    "Imagine the blue sky is too bright but the red boats look right. The mixer groups similar colors wherever they appear. A mask can narrow that choice to one place.", [
      "Choose Color and select Blue. The eight bands are Red, Orange, Yellow, Green, Aqua, Blue, Purple and Magenta. A turquoise sky may need Aqua too.",
      "Lower Luminance, the brightness of that color. Reduce Saturation if the deep blue now feels too intense. Move Hue to shift the blue toward a neighboring color.",
      "Switch to Hue, Saturation or Luminance across all bands to compare neighbors. Ease adjacent sliders together when a sky develops abrupt color bands.",
      "After changing the mixer, try Protect skin tones. It guards colors typical of skin. Check similar orange objects too, since the protection relies on color."
    ], "If a shirt changes along with the sky, undo the global change. Create a Linear gradient over the sky and use Color Mixer inside that mask."),
  edit("wheels", "Tint shadows and highlights", "Edit → Color Grading",
    "Grading wheels select pixels by how light they are. They let you give shadows and bright areas different colors even if they were both grey.", [
      "In Shadows, drag the dot a little toward blue. Direction selects the color. Distance from the middle sets its strength. Move toward the center to quiet it.",
      "Give Highlights a touch of orange. Keep Midtones near neutral for a face or add a small tint to unify the picture.",
      "Use Lum beneath a wheel to brighten or darken just that tonal region. Once a wheel has an adjustment, move Balance right to favor the highlight treatment, or left for shadows.",
      "Compare with the original and check a white object. Reduce the strongest tint first if the image feels painted."
    ], "Use the mixer for ‘only the reds’ and the wheels for ‘only the shadows’. For a cast across the whole frame, begin with white balance."),
  lens("crop", "Level a horizon and crop", "Crop & Straighten · R",
    "A crop chooses what stays in the photograph. An aspect ratio describes width relative to height. A 4:5 frame is taller than it is wide, whatever its pixel count.", [
      "Press R. Select Free for any shape or Original for the starting proportions. Try 1:1 for a square, 4:5 or 2:3 for portraits, 5:4 or 3:2 for landscape, 16:9 for wide screens or 9:16 for a vertical story.",
      "Choose Draw horizon and trace the tilted horizon or a straight upright edge. Silvergrain rotates the photo. Refine it with Angle. Stop drawing returns to ordinary crop handles.",
      "Drag inside the frame to reposition it. Pull an edge or corner to resize. Leave room above heads and along the direction someone is facing. Straightening can trim corners.",
      "Use Reset to start fresh, Cancel or Escape to leave the old crop, or Apply crop, Enter or R to commit. Reopen with R to refine it."
    ], "Crop guides on the bottom toolbar only show boundaries. Switch between Square, Portrait, Story, Carousel ×2 or ×3, Title safe and Action safe to check placement. Choose None to hide the lines."),
  lens("composition", "Place the subject with guides", "Search commands → Composition Guide",
    "A guide is a line drawn over your working view. You can test several arrangements without printing lines on the photo.", [
      "Search commands for ‘composition’. Choose Thirds for two lines each way. See whether an eye or a horizon falls near one of the lines. Choose Center to check symmetry on a doorway.",
      "Try Golden for a grid whose middle band is narrower. Select Safe to estimate the space needed around a title or an edge that might be trimmed.",
      "Open Crop & Straighten and adjust the frame. The composition overlay steps aside while cropping. Apply the crop, then check the subject against the guide.",
      "Choose Composition Guide → Off to hide it. If lines remain, check Crop guides on the toolbar and Show safe areas in Text. They are separate overlays."
    ], "With the sample, try leaving space in front of the car. A guide can suggest a composition, but the direction the subject faces matters too."),
  lens("geometry", "Straighten a building", "Edit → Geometry",
    "Bent lines and leaning lines are different problems. Distortion bends an edge that should be straight. Perspective makes parallel edges appear to meet in the distance.", [
      "Find a door or window near the edge. Adjust Distortion until the frame stops bowing inward or outward. If the curve grows, go the other way.",
      "Use Vertical for buildings that taper toward the roof. Use Horizontal for a wall shot from one side. These perspective corrections are also called keystone corrections.",
      "Increase Scale just enough to fill exposed edges, then check your crop. Scale enlarges the picture inside the frame. The zoom menu only changes your working view.",
      "Try Anamorphic squeeze to stretch the picture horizontally. Compare a familiar round object and reset this control if it turns oval unintentionally."
    ], "Perfectly parallel walls can make a tall building look top-heavy. Keep a little natural perspective if that looks more convincing."),
  lens("glow", "Make lights glow", "Edit → Effects → Glow",
    "Bloom is a soft haze around a bright source. Halation adds a warm fringe like light reflecting inside photographic film. A street lamp against a dark wall makes the difference easy to see.", [
      "Raise Bloom alone. Open More and increase Bloom threshold until only the lamps qualify. A lower threshold lets less-bright surfaces glow too.",
      "Raise Bloom spread to extend the haze farther. Then bring Bloom down until nearby edges become distinct again.",
      "Reset Bloom and repeat with Halation. Compare Fine rim, Cinema and Ember under Halation profiles. Each sets the amount, threshold and spread together. Adjust Halation threshold and Halation spread while watching the colored edge of the lamp.",
      "For a wide-screen look, add a little Anamorphic streaks under Lens character. These horizontal blue lines work best when there are a few isolated lights."
    ], "If the entire frame looks foggy, raise the threshold. If nothing happens, raise the main strength first and lower the threshold. Spread only changes the reach of existing glow."),
  lens("texture", "Give a photo a film finish", "Edit → Film Response and Effects",
    "Film changes the way light turns into dark and bright tones. Shape that transition before adding the visible grain, edges and border.", [
      "Under Film Response, raise Toe to soften the transition into deep black and Shoulder to ease the brightest tones toward white. Use Density above 1 for darker midtones or below 1 to lighten them.",
      "Try Color crossover for cooler shadows and warmer highlights. Tonal desaturation quiets color at the light and dark extremes. Check white fabric and dark hair.",
      "Open Edit → Effects and judge Grain at 100%. Return to Fit and add a small Vignette to darken distracting corners. Compare the center and corners together.",
      "Under Lens character, try Color fringing to separate colors near the edges. It deliberately adds a lens flaw. Switch on Film border to frame the image like a scan. Lower Border opacity to reveal more edge detail."
    ], "A strong border can cover edge details. Inspect the final crop and text. For movable layers like dust, choose Effects on the left."),
  lens("beam", "Put a beam of light through a window", "Edit → Effects → Light beam",
    "Directional light can draw attention to one part of a photograph. Use an existing light source to decide where a believable beam should begin.", [
      "Raise Strength until the beam is easy to spot. Open Position & color and use Position X for left and right, Position Y for up and down.",
      "Place it beside the window or lamp and choose a color close to the light already in the photo. Try a warm tint for afternoon sun.",
      "Adjust Falloff to change how quickly the light fades. Add Shine for brighter reflections and Rim glow for an illuminated edge.",
      "Turn Strength down and compare. Follow the direction of the original shadows to check that the added light makes sense."
    ], "When you see a bright patch before you notice the subject, reduce Shine and Strength or move the source toward the edge."),
  local("brush", "Lighten only a face with a brush", "Masks → Brush · M",
    "A mask chooses where an edit can show. Think of painting an area for a light to reach. Painting changes the selection. Exposure decides how much brighter that area becomes.", [
      "Press M. Choose Brush, or New mask → Brush if a mask exists. Turn Show overlay on with O. Red shows the selected area and will stay out of your export.",
      "Choose Paint. Set Size with [ and ] and Feather with Shift plus those keys. Feather softens the edge. Paint over the face, using smaller strokes near hair. A pressure-sensitive pen can vary the stroke.",
      "Hold Option or Alt as you brush to erase spill, or select Erase. Size and Feather apply to new strokes. Erase and repaint an old hard edge to soften it.",
      "Press O to hide the overlay. In Adjustments below the mask, raise Exposure a little. Reduce Amount to soften all adjustments on this mask together. Toggle the eye to check the real change.",
      "Double-click the mask name and call it ‘Face’. Press E to edit the entire frame again. Use the trash control only if you want to remove the mask."
    ], "If you see red but the face stays dark after hiding it, check the mask eye, Amount and the adjustment below the selection. A new mask starts with neutral adjustments."),
  local("gradients", "Darken a sky or soften a spotlight", "Masks → Linear or Radial gradient",
    "A gradient fades gradually from full strength to none. A straight fade works well on skies. A soft oval works well around a person.", [
      "Choose Linear gradient and turn on the overlay. Drag the first line into the sky and the last toward the horizon. The first has full effect. The last has none. Move them apart for a gentler transition.",
      "Use Invert if the ground is red instead of the sky. Hide the overlay and lower Highlights to restore texture in bright clouds.",
      "Choose New mask → Radial gradient. Move the center over your subject. Drag the edge dots or set Width, Height and Rotation to fit. Increase Feather for a gradual edge.",
      "Invert the oval to select the surroundings. Lower Exposure just a little. Check the subject’s outline with the mask eye."
    ], "A bright halo usually means the fade is too abrupt or misses part of the subject. Widen the transition before reducing the adjustment."),
  local("ranges", "Select a color or brightness", "Masks → Luminance range or Color range",
    "A range mask finds similar pixels, including disconnected areas. Luminance means brightness. Hue means the family of a color, such as blue or orange.", [
      "Choose Luminance range, then Pick from photo. Click a bright cloud. You can also click the black-to-white strip or set Brightness from black at 0 to white at 100. Escape leaves picking mode.",
      "Show the overlay. Range widens the group of neighboring tones. Smoothness softens the cutoff. Narrow it if pale buildings light up too. Lower Highlights and hide the overlay.",
      "For a red coat, create a Color range mask. Pick from photo on the fabric or use the hue strip. Increase Range until both the sunlit and shaded red are covered.",
      "Adjust Saturation within the mask. If red signs change too, subtract them with a brush or intersect the mask with a shape around the wearer."
    ], "A grey object has little reliable hue. Try a brightness selection or brush when the color picker includes unexpected areas."),
  local("subject", "Keep an effect inside a subject", "Masks → Object mask",
    "A few marks teach the selection which colors to keep and where to stop. Try the dark car against the wall in the sample.", [
      "Choose Foreground and drag inside the car. Change to Background and mark the road. Avoid crossing the outline. The red area previews your selection.",
      "Increase Edge snapping if the red spills onto the wall. For fine hair, mark the colors on both sides and try Refine hair. Use Undo stroke if you cross the edge.",
      "Choose Apply mask. Paint or erase remaining gaps. In the local Tone Curve, try Light only. In a creative effect, choose this mask under Apply to and hide the red overlay with O in Masks.",
      "If you have a matching depth map, choose Depth mask. On Mac, try Read depth from photo on a compatible portrait. Click your distance, then Intersect with the existing selection to keep only their overlap."
    ], "Toggle the effect. If part of the background changes, refine the mask. A shadow with the same color as the car can need extra strokes."),
  local("combine", "Combine selections without spill", "Masks → Add, Subtract, Intersect",
    "One mask can have several parts sharing the same adjustment. Use a separate new mask when the second area needs a different adjustment.", [
      "Make a Radial gradient around a bright window. With the overlay visible, choose Add → Brush and paint in a corner the oval missed. Add keeps either selection.",
      "Choose Intersect → Luminance range. Pick the bright glass. Only areas both inside the shape and bright enough now remain.",
      "Choose Subtract → Brush and paint over the window frame. Subtract takes a piece out. Select any part to refine it, or remove just that part with its trash control.",
      "Hide the overlay and lower Exposure. Try a local Tone Curve, Color Mixer, Color Grading or Film Response. Use the mask’s Amount for overall strength."
    ], "Check the parts in order. If an intersection leaves no red area, broaden the range or move the shape. One mask can contain up to 32 parts, including up to four brush parts. Look, Clarity, Detail, Geometry and global Effects live under Edit."),
  style("films", "Choose a film stock", "Looks → Film stocks",
    "A stock is Silvergrain’s interpretation of a film’s color and contrast. Try several on the same photo so you can see which changes come from the film.", [
      "Open Looks and search by name, mood or subject. Hover over a stock to preview and move away to compare. Click to apply.",
      "Star a film or recipe to keep it in Film Vault on this device. The stars remember your choices across photos. Open File → Contact Sheet to compare five of them with your current edit.",
      "Compare Portrait 400 on skin, Velvet 50 on foliage and Press 400 for black and white. With a night scene try Tungsten 800T and look at the shadows.",
      "In Edit → Look, lower the Film Amount to mix the stock with your own edit. Choose None in Film stocks to take the stock off without resetting the other sliders.",
      "Save your favorite treatment in Versions. Compare at Fit for color, then at 100% for texture. Expand Grain & halation under the applied stock to change Film grain and Film halo. These affect the whole edit, even if you later remove the stock."
    ], "If the stock barely changes the photo, check Amount. A stock can inherit a low strength from the previous choice."),
  style("recipes", "Reuse a look on another picture", "Looks → Recipes or File → Save look",
    "A recipe can change several groups of sliders at once. Keep it as a .slvr when you want the same treatment on a different photograph.", [
      "Save a version. Open Looks → Recipes, search by mood or tag, preview a result and click to apply. Check the actual slider values, especially Exposure and film settings.",
      "For your own recipe, choose File → Save look as .slvr. Give it a descriptive name and optional description. Under Included Settings, choose the groups worth carrying over.",
      "For a reusable portrait treatment, include Color & Temperature, Tone Curves and Film Emulation. Leave out Transform and Masking if the next face will be in a different place. Choose Save Recipe.",
      "Open a second picture and choose File → Apply .slvr look. Select a .slvr recipe or a supported older .etchlook or .int recipe, then refine exposure for the light in this frame. Legacy .int recipes are recognized too.",
      "For a quick transfer use File → Copy edit settings, then Paste edit settings in the same session. This copies values. Keep a project for original files and attached assets."
    ], "On the website’s Recipes page, search by mood, select a tag or mark favorites. Preview takes you to the editor. Import .slvr accepts multiple files. Download the looks you want to keep, then apply them from File with the photograph open."),
  style("effects", "Stack and tune creative effects", "Left panel → Effects → Individual effects",
    "An effect is one treatment. A stack feeds the result of one treatment into the next. The left Effects library is separate from the grain and lens controls in Edit → Effects.", [
      "Search by name or choose a category. Hover over a thumbnail to preview or use its eye to hold a preview. Click the effect to add it. A preview alone won’t appear in a saved picture.",
      "Choose Photography and add Motion Blur. Expand its layer and hover over the four previews. Select Rush for a zoom or Swirl for rotation. Under Fine tune, use Keep centre sharp or choose an existing mask. Base resets the style while keeping opacity, the mask and any caption.",
      "For a surprise, clear the Effects search and roll the die in Playground. Roll again for a different stack. The curved arrow takes you back one roll. Shift-click the die for a Darkroom print. Escape returns to your edit. Apply look keeps the result and Replace effects swaps out an existing stack. Undo reverses the whole change.",
      "Try Pixelate followed by Edge Glow. Expand each row in Applied effects. Make the pixels large enough to see and adjust Glow width. Opacity blends that layer with the picture beneath.",
      "Move Edge Glow up with the arrow. Now details can glow before the blocks form. Compare both orders. Use the eye to bypass one layer and double-click a slider to reset that value.",
      "Remove a layer with its trash control. Clear applied effects removes the stack. Save a version before clearing several layers or replacing them with a look."
    ], "If a change is invisible, check the layer eye and Opacity. Temporarily hide later layers. A fully opaque finish can conceal the layer you are adjusting."),
  style("studio-looks", "Take apart a Studio look", "Effects → Studio looks",
    "Studio looks are ready-made stacks. They are available in the Effects browser on the web as well as on Mac. Find Double Exposure under Effects on either platform. The Studio workspace also includes Motion Prints and custom film stocks.", [
      "Save a version and search Studio looks by category or name. Leave Add to current stack off if you want the look to replace existing effects. Turn it on to keep them underneath.",
      "Choose Darkroom and try Carbon Print. Hide the frame and compare the layers one by one. These eight stacks leave your light and color adjustments in place.",
      "Preview a look and click to apply. Expand Applied effects. Switch off the last layer and work backward until you find what adds the color, border or texture you like.",
      "Reduce that layer’s Opacity, move it or delete it. If the look uses Studio Frame or Stamp Ink, replace the sample Caption. Save the result as a recipe with Creative Effect Stack included."
    ], "If you meant to add a look and your previous effects disappeared, undo, turn Add to current stack on and apply it again."),
  style("dither", "Make a two-color print", "Effects → Dither",
    "Dithering imitates a missing shade with a pattern of available colors. Step away from black and white dots and the spaces between them begin to look grey.", [
      "Add Dither. Set Palette to 1-bit monochrome. Try Bayer 4×4 for a repeating screen. Adjust Pixel size and Dither strength while looking at a gradual shadow.",
      "Switch to Floyd–Steinberg. This method spreads the difference between each pixel and its chosen color into neighboring pixels. That is why smooth tones turn into irregular dots.",
      "Try a preset palette or choose Custom. Set a dark and a light color. Use Add color or remove swatches to keep between 2 and 16 colors. Invert tone mapping exchanges the tonal order.",
      "For text instead of dots, try Characters. In Character ramp type sparse marks first and dense marks last, such as a space, a dot, a plus and a hash. Shrink Character size for more recognizable faces."
    ], "Diffusion methods hide Angle and Phase. For animation, choose a patterned method with Phase. Check the exported file at its intended size because scaling can blur tiny patterns.", [
      ["Diffusion methods", Object.values(DITHER_METHODS).slice(0, 8).join(", ") + ". Compare these on gentle shading for differences in grain and texture."],
      ["Screens and noise", Object.values(DITHER_METHODS).slice(8).join(", ") + ". Larger Bayer grids have more steps in a repeating pattern. Noise breaks up visible repetition."],
      ["Palettes", Object.values(DITHER_PALETTES).map(p => p.name).join(", ") + ". Try Image colors to retain colors from the source."],
    ]),
  grade("match", "Match colors or import a LUT", "Edit → Look",
    "A look-up table, or LUT, is a set of color substitutions. A particular blue might become a softer turquoise wherever it occurs. A LUT cannot move objects or change the lighting direction.", [
      "Start with a well-exposed photo. Choose Match photo and pick a reference with similar lighting and subject matter. It gives you a color starting point. Compare a face and a neutral area.",
      "To try a color table you already have, choose Import LUT and select a compatible 3D .cube file. Save a project first if you want to preserve the previous table.",
      "Lower the LUT Amount in Look. This is separate from Film Amount. Try halfway and compare. If the grade looks washed out or extreme, check that the table expects the kind of image you supplied.",
      "Use Remove LUT to take only the table off. Resetting the whole Look section removes the film as well."
    ], "Matching two photos with very different contents can give a strong cast. A forest full of greens is a poor reference for a portrait in a red room. Try a closer match or lower Amount."),
  grade("author", "Build and export a color table", "Grade → Color looks",
    "Author a new table for a simple reusable color change. Bake a grade when you want to combine several existing color adjustments into a single file for another program.", [
      "Open Create LUT here or go to Edit → Look → Create LUT. Name the table. Try a Quick preset and Reset, then use Lift for the shadows, Gamma for midtones and Gain for highlights.",
      "Refine Saturation and Temperature. Inspect the Preview. Choose Export .cube for the table alone or Apply to Image to load it into the current photo. The creator uses a 17-point grid along each color axis.",
      "To save the combined treatment, return to Color looks and open Export options. Choose 33³ for a standard grid or 65³ for more samples and a larger file. The grid sets the number of samples along the red, green and blue axes.",
      "Choose Export look as .cube. Test it on an ungraded sRGB copy, using the same standard color space for input and output. Loading it over the same adjustments will apply the treatment twice."
    ], "Baking includes Develop, curves, mixer, wheels, LUT and film in graph order with opacity and bypass. It cannot carry the crop, masks, grain, glow, optical effects, sharpening, creative effects, titles or watermark. Keep a .silvergrain project too."),
  grade("graph", "Change the order of edits", "Grade → Edit order",
    "A node is one processing step. The next step sees the result of the previous one. Brightening a picture before a glow can make more pixels bright enough to glow. Brightening afterward may leave a smaller halo.", [
      "Save a project first. Make a visible adjustment in Edit. In Grade → Edit order, open that step. Color mixer controls individual colors. Masked adjustments brings your local edits back into the picture.",
      "Toggle Apply to compare the picture with and without a step. Step strength mixes the result with the input. A slider shown for a selected step can change the same setting you see in Edit.",
      "Try Node mask to restrict a step to a selection. By default steps run in series. Parallel adds the change computed from a shared input. Layer blends another version of that input over the previous result. Reduce Step strength to soften it.",
      "Choose a movable step and use Earlier or Later to move one position at a time. Check the picture after each move. Reverse the move to compare. An inactive adjustment can move without a visible result.",
      "Choose View nodes to see connections. Dragging a box arranges the diagram. Use the move buttons for processing order. Select a mask reference to trace its connection, then return to Masks to edit it."
    ], "Source, Geometry, Display and Output have fixed roles. Disabled controls mark limits on the operation. If a graph warning appears, reopen a known-good project before exporting."),
  edit("photo-tools", "Retouch or combine photographs", "Edit → Photo tools",
    "Each tool starts with the original photo. Switch between tools freely. Local recovery and Save as Project keep your strokes, guides, depth map and extra frames. Reset tool clears only the current tool. Choose Save copy and open that file to grade the result.", [
      "Choose Healing & cloning. Click clean texture to sample it, then paint across the distraction in a short stroke. Healing adjusts the copied color to the surrounding area. Cloning keeps the sampled color.",
      "Use Frequency separation to change fine texture while preserving broader color. Choose Before to check skin detail, then Show result to continue. For a scan, choose Film negative and click the clear border to remove the film base color.",
      "For Perspective, click the four corners of a rectangular subject clockwise from its top left. The guides stretch that rectangle to fill the frame. For Depth lens blur, load an aligned grayscale map or use an existing depth mask, then pick your focus distance on the photo.",
      "For a tripod sequence, use Focus stack across focus distances or Exposure merge across equally spaced exposures. Use equal dimensions. Auto-align frames can correct small shifts and changes in scale. In Exposure merge, try Reduce ghosts if a person moves between shots. Check for doubled edges before saving."
    ], "Save copy uses 16-bit sRGB for a developed RAW or a supported 16-bit sRGB PNG. Other inputs use 8-bit sRGB. In Exposure merge, Save HDR produces a 16-bit PQ PNG. Check that file in an HDR viewer. The preview compresses highlights."),
  grade("scopes", "Read the color scopes", "Grade → Scopes",
    "A scope draws a measurement of the displayed photo. Start with a photo with a bright window on one side and a dark wall on the other.", [
      "Choose Luma waveform. Left and right correspond to the image horizontally. Higher dots are brighter, wherever they appear vertically in the photo. Find the bright window.",
      "Change Exposure in Edit and return. A cluster pressed against the top suggests lost highlight detail. Check with J. The histogram counts brightness across the whole picture, while the waveform also shows where it occurs across the frame.",
      "Choose RGB waveform. Red, green and blue traces close together on a known grey area suggest a neutral tone. A much higher red trace may indicate warmth. Colorful objects naturally separate the traces.",
      "Try RGB parade to compare the channels side by side. Check every pixel measures the whole edited crop. On Mac, enable HDR · BT.2020 PQ to see levels in nits. Above 203 nits marks highlights above reference white. At the PQ limit the signal has no more headroom.",
      "Choose Vectorscope. Near the center is grey. Distance shows color intensity, and direction represents hue. Lower Saturation and watch the pattern draw inward. The gold line is a skin hue reference."
    ], "The live preview is sampled. A tiny highlight can escape the graph until you check every pixel. Check the photo as well, and keep natural variation in skin and lighting."),
  words("titles", "Make a title card or caption", "Text → Designs · T",
    "A title card arranges words in the frame. A layer is one independently editable piece of text. Try making a location card for a photograph from a trip.", [
      "Finish the crop. Press T and choose a title card. Opening title gives the scene a name, Subtitled frame carries dialogue, Location card places the scene, End credits lists contributors and Poster combines a larger composition. Try Field note for a travel title, Imprint for a caption on a dark label or Cover line for an open sky.",
      "Open Layers or click the words on the image. Replace the text and choose Looks. For credits, type roles in lowercase and names in capitals. Use two spaces between credits.",
      "Use Add text for another line with independent placement. In Layers, items at the top sit in front. Use the arrows to change their order and the eye to hide one.",
      "Select words or a sticker on the photo or in Layers. Press Delete or Backspace to remove it, or click Delete under the list. Undo brings it back. While typing, these keys edit letters. Unlock locked items first. Drag the text to move it. It snaps at the center. Use arrows to nudge, Shift for larger steps and Enter to edit.",
      "For a caption aim for at most two lines of 42 characters each. Check the length warning. Shorten the sentence or adjust Wrap width before shrinking the lettering."
    ], "Read the finished photo at phone size. If you have to zoom to read the location, shorten it or move it over a quieter area.", [
      ["Title cards", TITLE_CARDS.map(card => card.name).join(", ")],
      ...[...TITLE_LOOKS, ...CAPTION_LOOKS].map(look => [look.name, look.mood] as [string, string]),
    ]),
  words("type", "Fine-tune type and spacing", "Text → Layers → Type",
    "Set size and placement for readability first. Fine adjustments override the selected look. Reset to look gives you its starting style again.", [
      "Choose a typeface. Bebas Neue fits long titles into a narrow area. Try Newsreader for an italic headline or Geist Mono for equal letter widths. Add font embeds a .woff2, .ttf or .otf file in the project.",
      "Try Italic and the case buttons for as typed, capitals or title case. Set Size relative to the shorter edge of the photo. Weight sets thickness where the font supports it. Choose left, center or right alignment.",
      "Increase Tracking to spread letters. Increase Leading for more space between lines. Fit each line respects your manual breaks and shrinks long lines. Turn it off to wrap at the chosen width. Place snaps the words to nine positions, with sliders for exact adjustments.",
      "Under Ink, tap a color from the photo. Try Shadow for depth, Glow for a soft edge, Outline for contrast or Caption box for a busy background. Opacity fades the entire layer."
    ], "Use one strong contrast aid first. If the font looks different after reopening, check the uploaded font and save a project with its assets before moving devices."),
  words("sticker-sheet", "Cut your own sticker", "Text → Stickers",
    "Firebird and the winking Noice! seal from First Light are editable. Try stamping your own two-line name over the garage wall.", [
      "Choose Firebird and replace the two lines. Its hand-cut capitals and numbers work best with short words. Drag the round corner handles to resize and rotate. Hold Alt to move freely without snapping.",
      "To try every sticker with your own words, select your text layer, open Stickers and turn on Use my words. Pick a treatment to apply it in place.",
      "Drag the small lettering proof sideways to spread the letters. Drag up for an arch or down for a dip. Shape lets you dial in Bend and Slant or cut the lettering into a ticket, flower or seal.",
      "In Ink, compare Die cut, Glitch, Echo, Relief and Fade. Change the face, edge and second ink separately. On a seal or ticket, edit the small line too. Clear the main text to keep just the shape.",
      "Use the layer name above the field to expand the stack. Bring a layer forward, send it backward, lock it or duplicate it. Copy style and Paste style carry the treatment to another layer.",
      "Save to sheet keeps an editable copy on this device. Sticker PNG saves just that layer on transparency. For an uploaded font, use PNG or save the full project."
    ], "Add a second sticker from your sheet. Changing it should leave the first one alone. Undo a drag to check the original placement."),
  words("film-posters", "Set a film poster", "Text → Director’s mode",
    "A film poster gives different jobs to the biggest type, the shortest line and the smallest print. Start with the cast and title, then work down to the credits.", [
      "Choose Redline for a tilted action title, Last orbit for widely spaced lettering or Sunday for a light italic. Each preview uses your photograph.",
      "Select the cast, title, tagline, billing and release layers in turn. Replace the example copy. Click the words on the photo or double-click to type directly. Shift and Enter inserts a new line.",
      "In Billing, type a role in lowercase and its name in capitals. Leave two spaces before the next role. Each line scales to fit. Change the role ink separately under Ink.",
      "Lock a layer before auditioning another poster to hold its position and treatment. Check the full frame with the editing handles hidden by clicking away."
    ], "Inspect the billing at the intended print size and check every example name before exporting."),
  words("subtitles", "Time a subtitle track", "Text → Subtitles",
    "A still uses one selected line of dialogue. A motion print can show several lines at different times, even without a moving effect.", [
      "Write the subtitle and try a style on the photograph. The meter checks the longest line and the number of lines. Aim for two lines or fewer with up to 42 characters each.",
      "Choose Start timing, set In and Out in seconds and use Add cue for the next line. Or import an SRT file to replace the track. Cues must be in order and cannot overlap.",
      "Preview track plays the sequence on the photo. Gaps leave the frame clear. Select a cue to use it in a still. Style & position opens the shared caption layer.",
      "Save SRT keeps the entire track. Export video prints the words into the MP4 for the chosen 3, 5, 8 or 12 seconds. Check Include titles and watermark first."
    ], "Watch the change between two lines. If the second line appears too soon, move its In point later. A separate SRT keeps those timings editable."),
  words("watermark", "Frame, protect and credit an image", "Text → Frame · Info",
    "A watermark is visible in the exported picture. Info stores notes about the photograph. A name in Info alone won’t place a credit on the image.", [
      "Try Cinema bars at 1.85, 2.00 or 2.39 for a wider visible frame, or None to remove them. Darken behind titles adds a gentle shadow near the bottom for readability.",
      "Show safe areas to check the inner 90% title frame and the 93% action frame. Keep essential words within the inner guide. These guides are editing aids. Cinema bars appear in the output.",
      "Enable Add watermark and replace PROOF with the desired text. Pick a position or Repeat diagonally. Adjust Mark color, Watermark size and Watermark opacity. Inspect a small export against both dark and bright areas.",
      "On the left in Info, check dimensions, assign a Color label, then fill in Title, Caption, Creator, Copyright and comma-separated Keywords. Save the project to keep those notes."
    ], "Before sharing, open the exported picture. Check the visible credit and any required file metadata separately. A watermark can be cropped out, so keep your original and project."),
  ...Object.entries(LESSONS).map(([id, item]): Lesson => ({
    section: "Creative Studio", id: "studio-" + id, title: item.title, mac: false,
    where: id === "exposure" ? "Effects → Double Exposure" : "Studio → " + ({ motion: "Motion", exposure: "Exposure", stock: "Film" }[id] ?? item.title),
    intro: item.project,
    steps: item.sections.flatMap(part => part.steps),
    check: id === "motion" ? "Use Remove motion when you want the still frame back. If nothing moves, check the Ripple eye, opacity and painted coverage." :
      id === "exposure" ? "Check Blend area if a mask was removed. Choose Whole photo or a valid mask. Remove second photo returns to the base image." :
      "Remove custom response to compare with the underlying edit. Save a second stock name to keep both versions.",
  })),
  after("time-brush", "Time Brush and the Darkroom", "File → After Hours → Time Brush",
    "Keep the colors of the car from an earlier edit and the sky from the latest one. The Time Machine strip lets you look back before you decide where to paint.", [
      "Open a photo. Finish or cancel any crop and let RAW development finish. If a second photo is missing, reconnect it. Choose File → After Hours.",
      "Press and drag along Time Machine to see past edits. Release on the color you want. Use the arrows or the longer history slider to go further back. A fresh photo offers three practice looks.",
      "Choose Brush and paint across the car. The old colors line up with today’s crop. The current lettering stays on top. Use Erase to uncover the current edit, or press and hold the compare button to hide all the paint.",
      "Press F to enter the Darkroom. Move the pointer to wake the controls. Switch between Brush and Erase with B and E, resize with [ and ], and press F or Escape to leave.",
      "Choose Save PNG for a finished picture, or Recipe Press to use the painted print as artwork. Apply Time Brush puts the paint on a transparent layer in Double Exposure. Undo removes that layer."
    ], "Restore moves the whole edit back to a real history step. To borrow only the color of the car, release on the frame and paint instead.", [
      ["Missing Apply button", "An existing second exposure or an active creative effect prevents adding the paint layer. You can still save a PNG or send the print to Recipe Press."],
      ["What survives", "Save as Project after applying to keep the new layer. Individual brush strokes are temporary. Save PNG includes the current lettering and caps the long edge at 4,096 pixels, or 2,048 with touch controls."],
    ]),
  after("blind-date", "Blind Date with four films", "File → After Hours → Blind Date",
    "Pick a favorite film without seeing the names. Try judging each pair by the same detail, such as the shadow under Firebird’s wheel.", [
      "Open a photo, choose File → After Hours and select Blind Date. Wait for four film prints to develop.",
      "Click a print or press A or B. Choose once for each pair, then choose between the two winners. Use Undo pick during the contest to revisit a choice.",
      "Read the winning stock’s name. Choose Deal four more to try another group. Closing before you apply leaves the editor alone.",
      "Choose Apply film and close to use the winner. Put it on the box also applies the winner and opens Recipe Press. Undo in the editor reverses the film change."
    ], "If the comparison is unavailable, open Grade. Enable Film, raise its strength above zero and clear any stock or amount override on that step."),
  after("recipe-press", "Recipe Press and collectible boxes", "File → After Hours → Recipe Press",
    "Give your look a box you can turn in your hands. A PNG keeps the cover. A .slvr file lets you use the look on another photograph.", [
      "Finish a look and open Recipe Press. To use a Time Brush print on the box, choose Recipe Press inside the brush controls.",
      "Type an Edition title of up to 24 characters. Pick a Paper & ink pair, then compare Iris, Cutout and Bloom. Drag the box to rotate it, or tap to see the next side.",
      "Choose Save artwork for a PNG of the cover. Check the photo and lettering before sharing that file. Choose Pocket Zine to carry the title and ink into a book.",
      "Choose Save recipe for a local .slvr. Open another photograph and use File → Apply .slvr look. For precise control over which settings travel, use File → Save look as .slvr."
    ], "The recipe carries the underlying edit. Time Brush artwork travels on the cover and in the zine. Save a project to keep an applied paint layer with your photograph.", [
      ["Local file or public edition", "A local recipe can carry details such as text and reusable fonts. Publish opens a separate review with a Firebird cover. Nothing goes on the Recipe Shelf until you confirm."],
    ]),
  after("pocket-zine", "Pocket Zine from one sheet", "File → After Hours → Pocket Zine",
    "One photograph becomes an eight-page book. Look for changes in framing and color as you turn the pages. All eight pages fit on one side of an A4 sheet.", [
      "Name your edition in Recipe Press, choose an ink and open Pocket Zine. Use the arrows in Book to check the cover, spreads and back.",
      "Switch to Print layout. Some pages face upside down so they read upright after folding. Save PDF for a one-page document or Save fold-out for a PNG.",
      "Print the PDF single-sided on A4 landscape. In a browser you can also choose Print A4 sheet. Keep all the edges in view and use one copy for a test fold.",
      "Bring the long edges together and crease. Open the sheet. Fold across into quarters and open it again. Cut only the dashed middle line, keeping both ends of the sheet joined.",
      "Fold along the long crease again with the pictures outside. Push the short ends together until the slit opens into a diamond. Bring the pages together and wrap the cover around them."
    ], "Check the page order with the front cover facing you. A page upside down at this stage usually means one fold went the wrong way."),
  after("publish-edition", "Publish a recipe for others to remix", "File → After Hours → Recipe Press → Publish",
    "An edition is a public recipe with a collectible box. Anyone who finds it on the Recipe Shelf can use, download and remix it. You can review everything before deciding.", [
      "Choose Publish in Recipe Press. Turn the public preview. Everyone sees the look on Firebird, so your own photograph stays on your device.",
      "Check the title, artist name and design. These are public. Leave the artist name blank to use Anonymous. Open What’s in the recipe? to check the shared settings.",
      "If you have permission to share the look and allow reuse and remixing, tick the permission box. Choose Publish to Silvergrain. To keep it private, go back and use Save recipe instead.",
      "After publication, save the Private removal key somewhere safe. Keep it separate from the public link. Choose Copy link to share the edition.",
      "To take it down, open the edition and choose Unpublish. On another device, choose Remove with key and enter your saved key. Select Confirm removal."
    ], "Removal takes this box off the shelf. People keep their existing downloads and remixes. Anyone with the key can remove your edition.", [
      ["Shared settings", "The whole-photo look includes color, curves, film, optics and up to 24 enabled effects that apply to the entire picture. A remix links to the earlier edition."],
      ["Kept on this device", "The original, metadata, crop, masks, lettering, custom glyphs, LUT files, grading graph and extra exposures stay out of the public edition. The preview can differ from your local artwork."],
      ["Going offline", "Publishing and browsing the shelf need a connection. Local edits and recipe files still work. Keep a backup of each key before clearing app or browser data."],
    ]),
  after("recipe-shelf", "Recipe Shelf and remixes", "File → After Hours → Recipe Shelf",
    "Try someone’s look on your own photo, change it and give your edition a new box. A remix keeps a link back to the edition that inspired it.", [
      "Open a shared link or browse Recipe Shelf. Turn a box and compare the Firebird cover, film and exposure. See the original edition follows a remix back to its source.",
      "On the website, choose Use on my photo and open a picture, or Remix on Firebird for the sample. The editor shows the edition so you can decide whether to apply it.",
      "In the editor, choose Use this look. It replaces whole-photo settings and global effects while keeping your crop, masks and lettering. Try adjusting Exposure for your own light. Undo reverses a change.",
      "For a new edition, choose Remix in Recipe Press. This applies the look and brings its box into Recipe Press. Give it a new title and design. Review the remix credit in Publish before sharing.",
      "To work offline or move the look to another device, choose Save .slvr. Transfer that file, open your photo and choose File → Apply .slvr look. Use Copy link when you want someone to visit the edition itself."
    ], "Use the shelf’s remix action to carry the original credit into a new box. A downloaded .slvr lets you apply the look separately. Choose Report on an edition that needs review."),
  files("proof", "Choose between five variations", "File → Proof sheet",
    "A proof sheet shows the same photograph with five variations of one control. It is useful when you keep moving a slider back and forth.", [
      "To compare different films and recipes instead, open File → Contact Sheet. Frame 00 keeps your current edit. Use the menus below the other frames to swap looks. Stocks appear at full strength. Select a frame and press and hold the compare button to see your current edit in its place. Release to see the treatment again. Choose Apply look, or press Escape to keep your edit.",
      "Choose a picture that is nearly finished and open Proof sheet. Under Select Variation choose Exposure (Brightness), Development (Contrast), Temperature, Grain Size or Halation.",
      "Wait for all five previews. Current is your starting edit. The other numbers are changes from it. For grain and halation the choices add to the existing setting.",
      "Look at just one detail across all five, such as a bright cheek. Click the variation you prefer to apply its value. Close the sheet without choosing to keep your starting point."
    ], "Check grain again at 100%. The Grain Size proof changes the grain control. Use the separate Film Grain effect for its own size setting. The sheet is for choosing an edit on one photo."),
  files("export", "Save a finished photo", "Export → Export Image",
    "Export makes a finished image with the visible edit. Save your project separately if you plan to move a title or revise the crop later.", [
      "Check your crop, border, title spelling and watermark. Open Export. Choose a preset for a starting format, quality and scale. An IG Square or Story preset still needs a square or vertical crop.",
      "Choose JPEG for easy sharing, WebP for a compact web file or PNG to preserve pixel values without lossy compression. For JPEG or WebP, start around 90% Quality. Lower it to reduce file size and check fine edges.",
      "Choose Scale factor. At 1× a 3000 × 2000 crop stays that size. At 0.5× it becomes 1500 × 1000. At 2× or 4× the dimensions grow, but no new camera detail appears.",
      "Review Export safety warnings about size, compression, clipping, proof marks and credit. Save the image, then open it in a viewer and check dimensions, color and corners.",
      "For a quick small file, choose Save a 2048 px copy. On a touch device, wait for File ready to save and choose Download or the available sharing option. If a large render fails, try 1× or 0.5× and close other demanding tabs. Keep the project so you can retry."
    ], "Doubling both dimensions makes four times as many pixels. Archive Lossless uses a large scale. For a lossless copy at the cropped source size, choose PNG and set 1×."),
  files("presets", "Pick a size for social media or proofing", "Export → Export presets",
    "A delivery preset chooses a file format, a quality setting and a scale. A look recipe changes the appearance of the photograph. A crop sets the frame shape.", [
      "For a portrait feed, use R to crop to 4:5. For a square choose 1:1, or 9:16 for a vertical story. Apply the crop before choosing the matching IG export preset.",
      "Compare Portfolio HQ for a high-quality JPEG with Web Hero for a smaller WebP. Use Search commands and type a preset name to open Export with that choice loaded.",
      "For a review copy, add a watermark yourself in Text. Choose Client Proof and check the output. This preset reduces size and quality. Verify that the mark is visible.",
      "Check final dimensions after changing presets. For a 4000-pixel-wide crop at 0.5×, the result is 2000 pixels wide. At 2× it is 8000 pixels wide."
    ], "If a site asks for a particular aspect ratio and maximum size, check both. Save a 2048 px copy limits the long edge and leaves smaller pictures at their current size.", [
      ["Portfolio HQ", "JPEG · 95% · 1×. A detailed copy for viewing at the cropped photo’s pixel dimensions."],
      ["Web Hero", "WebP · 85% · 0.5×. A smaller picture for a website."],
      ["IG Feed (Portrait), IG Square, IG Story", "JPEG · 90% · 1×. Pick the right shape in Crop first."],
      ["Client Proof", "JPEG · 60% · 0.5×. Inspect text edges after compression."],
      ["Social WebP", "WebP · 90% · 2×. Check the resulting file size before uploading."],
      ["Archive Lossless", "PNG · 4×. Uses lossless compression. A project is still needed to keep editable layers."],
    ]),
  files("carousel", "Share a before-and-after carousel", "Export → Export Carousel (3-slide ZIP)",
    "A carousel is a set of pictures to view one after another. Here the three pictures show your editing process. The carousel guides on the canvas are only placement aids.", [
      "Choose a finished crop. Check the divider with Y. Move important text clear of the edges and choose format, quality and scale in Export.",
      "Choose Export Carousel. Save the ZIP and unpack it. Find the before image, the finished edit and the side-by-side comparison sheet.",
      "Check the sheet and its settings caption before posting. The before image keeps the framing and geometry but omits the finishing grade and overlays, including the watermark."
    ], "The comparison sheet is wider than an individual slide. If it fails to render, reduce the scale. Check whether you want to share the unwatermarked before image."),
  files("batch", "Export several photos together", "File → Batch export",
    "Batch export applies one set of settings to several source files. Use it for photographs made under similar light. It can repeat a misplaced crop or caption just as easily as a good color adjustment.", [
      "Edit one representative photo. Remove subject-specific masks, titles or crops you do not want repeated. In Export, set the format, quality and scale, then close that dialog.",
      "Open Batch export and choose Add files. Start with two JPEG, PNG, WebP or supported RAW photographs, ideally one bright and one dark. RAW conversion can take longer.",
      "Choose Export ZIP, or Export to folder in the Mac app for individual files. Watch each file progress from the queue to completion. Cancel if the settings are wrong.",
      "Inspect both outputs before adding the whole set. Check file names, watermark, grade and framing. Read individual failure messages and use Retry failed. A ZIP includes batch-manifest.json, a record of the job."
    ], "If you changed processing order in Grade, compare one batch result with an individual export before relying on it. Keep your source photos and project separately."),
  files("video", "Animate an effect and save an MP4", "Effects → Applied effects → File → Export video",
    "Phase is a position within a repeating motion. A still export records a moment. A video cycles through the positions so the picture appears to move.", [
      "Add Ripple under Individual effects. Expand it and try Wavelength for the space between waves and Displacement for the amount of movement. Drag Phase to inspect a moment.",
      "Choose Play effect, then Freeze frame to keep a position. Check which animated layers are enabled. A hidden layer or one at zero opacity cannot give you visible motion.",
      "Open Export video or use the movie control in Applied effects. Try 5 seconds, 720p and 24 fps. Length offers 3, 5, 8 or 12 seconds. More seconds slow a loop. Frame rate sets how many pictures play each second.",
      "Check the output dimensions. Size options are 720p, 1080p and 4K, based on the short edge and crop. Try 30 or 60 fps for smoother motion. Choose whether to include titles and watermark.",
      "Wait for the H.264 support check. Choose Export MP4 and keep the app open. You can cancel. Play the saved file through the join twice and look for a jump."
    ], "If video is unavailable, use an enabled layer with Phase or a timed subtitle track. For Dither select a non-diffusion method. If the device cannot encode that size, lower resolution and frame rate. This makes a loop from a still photograph."),
  ...projects,
  project("postcard", "A black-and-white postcard", "Sample Photograph → Looks → Masks → Text → Export",
    "Make the wheel of the sample car stand out against the wall, then add a place and date. The same sequence works for a bicycle, a storefront or a travel photograph.", [
      "Open the sample, press L if needed and select Looks → Film stocks → Press 400. Press Y to check what happens to the green bodywork when color disappears. Close the split with Y.",
      "Try a 4:5 crop. Keep the wheel in the frame and some plain wall above the car for the title. Use Draw horizon along the window ledge if you want to level it.",
      "Choose Masks → Radial gradient. Move the oval over the wheel and resize it until it covers the tire. Raise Feather and lift Shadows only enough to see the rim. Use O to inspect the edge and hide the overlay again.",
      "Choose Text → Designs → Location card. Replace the text with your own place and date or give this sample a fictional title. Try ‘Sunday drive’. Place the words against the wall, away from the window.",
      "Check legibility at Fit and inspect the tire at 100%. Save a project. Export a 2048 px copy and check it at the size you expect someone to view it."
    ], "If your eye goes straight to the title, reduce its size. If the tire looks cut out, soften the mask or lower Amount. Change one thing at a time."),
  help("troubleshoot", "Find a missing change", "Check the view, the active tool and the saved file",
    "If a slider seems broken or a saved picture looks different, first find out whether you are seeing a temporary preview, a local adjustment or the final edit.", [
      "Move the pointer off History and Looks. Release any held Effects preview with its eye. Turn off Before, split or a snapshot comparison. A guide or red mask overlay is only visible in the workspace.",
      "Press E to edit the whole photograph. For a local adjustment, select the correct mask, turn its eye on and press O to inspect coverage. Check Amount, any intersected part and the effect of an inverted selection.",
      "For a dimmed control, activate its parent. Raise Bloom or Halation for spread and threshold. Move a mixer slider for skin protection. Make a wheel adjustment for Balance. Check Grade → Edit order for steps that are off.",
      "For a missing title, check the layer eye, text, opacity and crop. For MP4, enable Include titles and watermark. An exported .cube cannot contain any lettering.",
      "If a file will not save, check free space, use a smaller scale and check the download or selected folder. Keep your tab open until you have a project or verified recovery copy."
    ], "Before resetting several tools, save a version or project. Reproduce the issue with one change on a copy. This makes it much easier to see which setting matters."),
  help("shortcuts", "Keyboard shortcuts", "Editor → /",
    "Use Command on Mac and Ctrl for the equivalent browser shortcut on Windows. Single letters work when you’re outside a text field.", [
      "Press / for shortcut help. Use Command+K or Ctrl+K to search by task. Try ‘reference’, ‘crop’ or ‘batch’. Use File for a command you cannot find.",
      "Practice E for Edit, M for Masks and T for Text. In Masks, O toggles the overlay. Press E again before comparing your work.",
      "Try Z at a sharp edge, press Y to split, then return to Fit. Use Undo and Redo to compare the last adjustment."
    ], "Some keyboard commands can be taken by your browser or system. Use the matching on-screen control if that happens.", [
      ["Open and save", "Command/Ctrl + O opens a photo. Add Shift for a project. Command/Ctrl + S saves a project. Command/Ctrl + E opens Export."],
      ["Undo and redo", "Command/Ctrl + Z to undo. Add Shift to redo. Ctrl + Y also redoes."],
      ["View", "Backslash for Before, Y for split, J for clipping, H for histogram, Shift+H to float or dock, L for the left panel and Shift+F for both panels."],
      ["Zoom", "Z toggles Fit and 100%. Command/Ctrl with + or − steps through zoom levels and 0 fits. Space and drag to pan when enlarged."],
      ["Crop", "R begins or applies a crop. Enter applies and Escape cancels."],
      ["Brush and type", "[ and ] change size. Add Shift for feather. Hold Option/Alt to erase. With text selected, use arrows to nudge, Shift for larger steps and Enter to edit."],
    ]),
];
