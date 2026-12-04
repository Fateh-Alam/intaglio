# Third-party components and excluded assets

Etch’s own source code is licensed as described in the README. Third-party code, fonts, and assets retain their respective licenses. This inventory is not a substitute for including the applicable upstream license texts and notices with distributions.

- **RAW decoding is excluded:** This edition does not install or ship the LibRaw WASM runtime. Earlier builds are not covered by this statement.
- **Still-image encoders:** `@jsquash/jpeg` 1.6.0, `@jsquash/png` 3.1.1, and `@jsquash/webp` 1.5.0 declare Apache-2.0. Their compiled codecs include upstream code; retain the applicable upstream notices separately. See [jSquash](https://github.com/jamsinclair/jSquash).
- **Video export code:** `mediabunny` 1.66.2 declares MPL-2.0. See [Mediabunny](https://github.com/Vanilagy/mediabunny). Check release output for its inclusion; it is imported by editor code even though the README excludes video from the beta.
- **Bundled fonts:** Geist, Geist Mono, Bebas Neue, Inter, Instrument Serif, and Playfair Display are loaded through `next/font/google`. Their upstream notices are SIL OFL 1.1 and must travel with redistributed font files. Runtime Google Fonts and user-supplied fonts are not relicensed by Etch.
- **Artwork excluded from the code license:** demo and landing media (`public/demo.*`, `public/landing/`), Etch logos, app and site icons, social preview graphics, and associated visual assets are not licensed by this change. This notice does not grant permission to redistribute those files. If no separate redistribution permission is available, remove or replace them before distributing a build.
