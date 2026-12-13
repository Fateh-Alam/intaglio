export const FILM_EMULATION_SHADER_CHUNK = `
  // Branch-free print curve. The linear component retains separation
  // between adjacent dark tones, even on the highest contrast stocks.
  vec3 printCurve(vec3 rgb, float amount) {
    vec3 t = clamp(rgb, vec3(0.0), vec3(1.0));
    // Ease contrast into the toe. A fixed S curve multiplies together
    // near-black losses as soon as two print stages are stacked.
    vec3 density = t * t;
    vec3 weight = amount * density / (density + vec3(0.016));
    return mix(t, density * (vec3(3.0) - 2.0 * t), weight);
  }

  vec3 applyFilmChunk_0(vec3 color, int filmType) {
    vec3 filmColor = color;
    float luma = sqrt(getLuma(filmColor * filmColor));

    if (filmType == 1) { // Kodak Portra 400
        // Introduce the warm base in linear light. Near black, adding a
        // tint in print space would magnify tiny differences in ICC rounding.
        filmColor *= vec3(1.05, 1.0, 0.95);
        vec3 base = vec3(0.0022, 0.0019, 0.0016) * (1.0 - luma);
        // Ease the power curve out at the toe, retaining a finite slope
        // even when one channel of a saturated colour reaches zero.
        vec3 density = filmColor * filmColor;
        vec3 toe = density / (density + vec3(0.009));
        vec3 body = mix(filmColor * 0.78, pow(filmColor, vec3(0.95)), toe * 0.8);
        body += 0.22 * filmColor * toe * 0.2;
        vec3 warmth = vec3(0.012, 0.008, 0.0) * (1.0 - luma);
        vec3 tint = warmth * vec3(smoothstep(0.02, 0.20, filmColor.r), smoothstep(0.02, 0.20, filmColor.g), 0.0);
        filmColor = sqrt((body + tint) * (body + tint) + base);
        return filmColor;
    }
    if (filmType == 2) { // Fujifilm Velvia 50
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y = hsl.y * 1.3 / (1.0 + (1.3 - 1.0) * hsl.y);
        filmColor = hsl2rgb(hsl);
        filmColor = printCurve(filmColor, 0.44);
        filmColor.r += 0.02 * luma;
        filmColor.b += 0.02 * luma;
        return filmColor;
    }
    if (filmType == 3) { // Kodak Tri-X 400
        filmColor = vec3(luma);
        filmColor = printCurve(filmColor, 0.55);
        return filmColor;
    }
    if (filmType == 4) { // CineStill 800T
        filmColor.b += 0.06 * (1.0 - luma);
        filmColor.g += 0.03 * (1.0 - luma);
        filmColor.r += 0.08 * smoothstep(0.5, 1.0, luma);
        filmColor = pow(filmColor, vec3(1.1));
        return filmColor;
    }
    if (filmType == 5) { // Ilford HP5 Plus
        filmColor = vec3(luma);
        filmColor = mix(filmColor, vec3(0.5), 0.085);
        return filmColor;
    }
    if (filmType == 6) { // Fujifilm Pro 400H
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y *= 0.85;
        filmColor = hsl2rgb(hsl);
        filmColor.g += 0.04 * (1.0 - luma);
        filmColor.b += 0.03 * (1.0 - luma);
        filmColor.r += 0.03 * luma;
        filmColor.b += 0.02 * luma;
        filmColor = pow(filmColor, vec3(0.9));
        return filmColor;
    }
    if (filmType == 7) { // Kodak Ektar 100
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y = hsl.y * 1.2 / (1.0 + (1.2 - 1.0) * hsl.y);
        filmColor = hsl2rgb(hsl);
        filmColor.r *= 1.1;
        filmColor = printCurve(filmColor, 0.36);
        return filmColor;
    }
    if (filmType == 8) { // Wes Anderson (Pastel)
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y *= 0.9;
        filmColor = hsl2rgb(hsl);
        filmColor.r += 0.055;
        filmColor.g += 0.036;
        filmColor.b -= 0.022;
        filmColor = mix(filmColor, vec3(0.5), 0.1);
        return filmColor;
    }
    return color;
  }

  vec3 applyFilmChunk_1(vec3 color, int filmType) {
    vec3 filmColor = color;
    float luma = sqrt(getLuma(filmColor * filmColor));

    if (filmType == 9) { // Teal & Orange
        filmColor.b += 0.08 * (1.0 - luma);
        filmColor.g += 0.04 * (1.0 - luma);
        filmColor.r += 0.1 * luma;
        filmColor.g += 0.05 * luma;
        filmColor.b -= 0.05 * luma;
        filmColor = printCurve(filmColor, 0.42);
        return filmColor;
    }
    if (filmType == 10) { // Cyberpunk Neon
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y = hsl.y * 1.4 / (1.0 + (1.4 - 1.0) * hsl.y);
        filmColor = hsl2rgb(hsl);
        filmColor.r += 0.1 * luma;
        filmColor.b += 0.1 * luma;
        filmColor.g += 0.1 * (1.0 - luma);
        filmColor.b += 0.1 * (1.0 - luma);
        filmColor = printCurve(filmColor, 0.52);
        return filmColor;
    }
    if (filmType == 11) { // The Matrix
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y *= 0.7;
        filmColor = hsl2rgb(hsl);
        filmColor.g += 0.1 * (1.0 - luma);
        filmColor.r *= 0.8;
        filmColor.b *= 0.8;
        filmColor = pow(filmColor, vec3(1.1));
        return filmColor;
    }
    if (filmType == 12) { // Bleach Bypass
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y *= 0.3;
        filmColor = hsl2rgb(hsl);
        filmColor = printCurve(filmColor, 0.64);
        return filmColor;
    }
    if (filmType == 13) { // Vintage 70s Fade
        filmColor.r += 0.05;
        filmColor.g += 0.05;
        filmColor.b -= 0.05;
        filmColor = mix(filmColor, vec3(1.0), 0.05);
        filmColor = mix(filmColor, vec3(0.1, 0.1, 0.05), (1.0 - luma) * 0.2);
        return filmColor;
    }
    if (filmType == 14) { // Polaroid Dream
        filmColor.r += 0.04;
        filmColor.b += 0.04;
        filmColor = mix(filmColor, vec3(0.5), 0.2);
        filmColor = mix(filmColor, vec3(0.15, 0.1, 0.15), (1.0 - luma) * 0.3);
        return filmColor;
    }
    if (filmType == 15) { // Cinematic Noir
        filmColor = vec3(luma);
        filmColor = printCurve(filmColor, 0.72);
        return filmColor;
    }
    return color;
  }

  vec3 applyFilmChunk_2(vec3 color, int filmType) {
    vec3 filmColor = color;
    float luma = sqrt(getLuma(filmColor * filmColor));

    if (filmType == 16) { // Agfa APX 100
        filmColor = vec3(luma);
        filmColor = printCurve(filmColor, 0.37);
        filmColor = pow(filmColor, vec3(0.96));
        return filmColor;
    }
    if (filmType == 17) { // Kodachrome 64
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y = hsl.y * 1.25 / (1.0 + (1.25 - 1.0) * hsl.y);
        filmColor = hsl2rgb(hsl);
        filmColor.r *= 1.12;
        filmColor.b *= 1.08;
        filmColor = printCurve(filmColor, 0.39);
        filmColor.r += 0.04 * luma;
        filmColor.g += 0.02 * luma;
        return filmColor;
    }
    if (filmType == 18) { // Fuji Superia 400
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y *= 0.9;
        filmColor = hsl2rgb(hsl);
        filmColor.g += 0.05 * (1.0 - luma);
        filmColor = mix(filmColor, vec3(0.08, 0.09, 0.07), (1.0 - luma) * 0.15);
        return filmColor;
    }
    if (filmType == 19) { // Ilford Pan F Plus 50
        filmColor = vec3(luma);
        filmColor = printCurve(filmColor, 0.28);
        filmColor = pow(filmColor, vec3(0.95));
        return filmColor;
    }
    if (filmType == 20) { // Kodak Gold 200
        filmColor.r += 0.06 * luma;
        filmColor.g += 0.04 * luma;
        filmColor = mix(filmColor, vec3(0.12, 0.10, 0.06), (1.0 - luma) * 0.15);
        filmColor = pow(filmColor, vec3(0.92));
        return filmColor;
    }
    if (filmType == 21) { // Lomography CN 800
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y = hsl.y * 1.5 / (1.0 + (1.5 - 1.0) * hsl.y);
        filmColor = hsl2rgb(hsl);
        filmColor.b += 0.08 * (1.0 - luma);
        filmColor.r += 0.06 * luma;
        filmColor.g -= 0.03 * luma;
        filmColor = printCurve(filmColor, 0.56);
        return filmColor;
    }
    if (filmType == 22) { // Fomapan 400
        filmColor = vec3(luma);
        filmColor = printCurve(filmColor, 0.51);
        filmColor = pow(filmColor, vec3(1.15));
        return filmColor;
    }
    if (filmType == 23) { // CineStill 50D
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y = hsl.y * 1.15 / (1.0 + (1.15 - 1.0) * hsl.y);
        filmColor = hsl2rgb(hsl);
        filmColor.r += 0.02 * luma;
        filmColor.g += 0.01 * luma;
        filmColor = printCurve(filmColor, 0.29);
        return filmColor;
    }
    if (filmType == 24) { // Kodak Vision3 500T
        filmColor.b += 0.08 * (1.0 - luma);
        filmColor.g += 0.04 * (1.0 - luma);
        filmColor.r += 0.06 * smoothstep(0.6, 1.0, luma);
        filmColor = pow(filmColor, vec3(1.08));
        return filmColor;
    }
    if (filmType == 25) { // Fuji Provia 100F
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y = hsl.y * 1.1 / (1.0 + (1.1 - 1.0) * hsl.y);
        filmColor = hsl2rgb(hsl);
        filmColor = printCurve(filmColor, 0.32);
        return filmColor;
    }
    return color;
  }

  vec3 applyFilmChunk_3(vec3 color, int filmType) {
    vec3 filmColor = color;
    float luma = sqrt(getLuma(filmColor * filmColor));

    if (filmType == 26) { // Amber Plate
        filmColor = vec3(luma);
        vec3 amber = vec3(luma * 1.1, luma * 0.85, luma * 0.55);
        filmColor = mix(filmColor, amber, 0.85);
        filmColor = printCurve(filmColor, 0.52);
        filmColor += vec3(0.04, 0.02, 0.0) * smoothstep(0.7, 1.0, luma);
        return filmColor;
    }
    if (filmType == 27) { // Prussian Ink
        filmColor = vec3(luma);
        vec3 shadow = vec3(0.08, 0.12, 0.28);
        vec3 highlight = vec3(0.95, 0.93, 0.88);
        filmColor = mix(shadow, highlight, printCurve(filmColor, 0.48));
        filmColor = pow(filmColor, vec3(0.9, 0.95, 1.1));
        return filmColor;
    }
    if (filmType == 28) { // Celadon
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y *= 0.85;
        filmColor = hsl2rgb(hsl);
        float mid = smoothstep(0.2, 0.5, luma) * (1.0 - smoothstep(0.5, 0.8, luma));
        filmColor.g += 0.06 * mid;
        filmColor.b -= 0.02 * mid;
        filmColor.r += 0.04 * smoothstep(0.6, 1.0, luma);
        filmColor.g += 0.03 * smoothstep(0.6, 1.0, luma);
        return filmColor;
    }
    if (filmType == 29) { // Carta
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y *= 0.6;
        filmColor = hsl2rgb(hsl);
        filmColor = 0.86 * filmColor + vec3(0.06);
        filmColor = mix(filmColor, vec3(0.45, 0.38, 0.28), 0.2);
        filmColor.r += 0.03 * luma;
        filmColor.g += 0.02 * luma;
        return filmColor;
    }
    if (filmType == 30) { // Verdigris
        filmColor.g += 0.06 * (1.0 - luma);
        filmColor.b += 0.05 * (1.0 - luma);
        filmColor.r += 0.05 * smoothstep(0.5, 1.0, luma);
        filmColor.g += 0.04 * smoothstep(0.5, 1.0, luma);
        vec3 hsl = rgb2hsl(filmColor);
        hsl.y *= 0.9;
        filmColor = hsl2rgb(hsl);
        filmColor = pow(filmColor, vec3(0.95));
        return filmColor;
    }
    if (filmType == 31) { // Obsidian
        filmColor = vec3(luma);
        filmColor = printCurve(filmColor, 0.66);
        filmColor = printCurve(filmColor, 0.38);
        filmColor = pow(filmColor, vec3(1.08));
        return filmColor;
    }
    return color;
  }

  // Colour offsets and contrast describe a print, not scene-linear light.
  // Work in a square-root encoding and carry headroom separately. Blend
  // once in linear light so Amount = 0 is an exact bypass for HDR too.
  vec3 applyFilmEmulation(vec3 color, int filmType, float strength) {
    if (filmType == 0 || strength <= 0.0) return color;
    float peak = max(1.0, max(color.r, max(color.g, color.b)));
    vec3 printInput = sqrt(max(color, vec3(0.0)) / peak);
    vec3 stock = printInput;
    if (filmType <= 8) {
      stock = applyFilmChunk_0(printInput, filmType);
    } else if (filmType <= 15) {
      stock = applyFilmChunk_1(printInput, filmType);
    } else if (filmType <= 25) {
      stock = applyFilmChunk_2(printInput, filmType);
    } else if (filmType <= 31) {
      stock = applyFilmChunk_3(printInput, filmType);
    }
    vec3 excess = max(stock - vec3(0.90), vec3(0.0));
    vec3 printRGB = clamp(stock, vec3(0.0), vec3(0.90)) + excess / (vec3(1.0) + 10.0 * excess);
    return mix(color, printRGB * printRGB * peak, strength);
  }
`;
