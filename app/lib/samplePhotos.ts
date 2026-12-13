// Single inventory for the picker and double exposure practice. The source
// files stay unchanged in public. New edits always live in separate drafts.
export const blueHour = {
  title: "Blue hour", photo: "/samples/blue-hour.png", name: "Blue hour.png", mime: "image/png",
  info: "Canon EOS 5D Mark II · 420 × 280",
  tip: "Lift the shadows to reveal the shoes. Try a cooler white balance and compare the blue reflections.",
  credit: "Reduced PNG from rawsamples.ch via rawpy. For noncommercial use with credit and share-alike terms.",
  url: "https://github.com/letmaik/rawpy/blob/main/test/RAW_CANON_5DMARK2_PREPROD.CR2",
  rights: ["CC BY-NC-SA 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0/"],
};
export const firebird = {
  title: "Firebird", photo: "/demo.jpg", name: "Firebird.jpg", mime: "image/jpeg",
  info: "Silvergrain · 2,000 × 2,500",
  tip: "Try two film stocks and compare the paintwork. Use a mask to warm the wall without changing the car.",
  credit: "The original Silvergrain practice photograph.",
  url: null, rights: null,
};
export const aurora = {
  title: "Aurora", photo: "/samples/aurora.jpg", name: "Aurora.jpg", mime: "image/jpeg",
  info: "Nikon D3S · 570 × 375",
  tip: "Lift the shadows until the stars appear. Watch the green channel in RGB parade as you increase exposure.",
  credit: "Image courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center. ISS030-E-122639.",
  url: "https://github.com/letmaik/rawpy/blob/main/test/iss030e122639.NEF",
  rights: ["NASA image use", "https://eol.jsc.nasa.gov/FAQ/"],
};
export const samples = [blueHour, firebird, aurora] as const;
