export const finishing = {
  glow: `
    vec3 soft=blurDisk(width*1.5,-1.0);
    vec3 veil=soft*mix(vec3(1.0),uLight,0.66);
    vec3 screen=base+(1.0-base)*veil;
    float mask=mix(1.0,smoothstep(0.08,0.84,lum),uTuning.y);
    vec3 result=mix(screen,soft,0.32+0.32*uTuning.x+0.28*max(0.0,uTuning.x));
    result+=uTuning.z*(base-soft)*0.7;
    return mix(base,printChroma(result,uTuning.w),detail*mask);
  `,
  retrolux: `
    // The leak follows an edge. Dust and scratches remain registered to the film.
    vec2 q=rot(uv-0.5,a);
    float leak=smoothstep(0.10,0.63,q.x+0.09*noise(q*5.0+phase*3.0));
    vec2 cell=stableCell(p/(width*7.0));
    vec2 seed=floor(cell)+floor(phase*35.0);
    float dust=circle(fract(cell)-0.15-hash2(seed)*0.7,0.025+0.052*hash(seed))*step(0.67,hash(seed+2.0));
    float strip=cell.x*1.65;
    float scratch=(1.0-smoothstep(0.0,0.034,abs(fract(strip)-0.5)))*step(0.90,hash(vec2(floor(strip),floor(phase*16.0))));
    // At small sizes no dust cell may contain a resolved vertical line.
    // Positive adjustments also draw one registered, antialiased scratch.
    float track=0.1+0.8*hash(vec2(floor(phase*35.0),11.0));
    float lineWidth=max(0.8,unit*0.0014);
    float marked=1.0-smoothstep(0.0,lineWidth,abs(uv.x-track)*uSize.x);
    scratch=max(scratch,max(uTuning.z,0.0)*marked);
    leak*=1.0+uTuning.x;
    float wear=dust*(1.0+uTuning.y)+(1.0+uTuning.z)*scratch*noise(vec2(floor(strip),cell.y*0.4));
    vec3 faded=mix(base,vec3(lum),0.20)*0.91+uShadow*(1.0-lum)*0.35;
    faded=printChroma(faded,uTuning.w);
    return mix(base,faded+(1.0-faded)*(uLight*leak+wear*0.82),detail);
  `,
  vintage: `
    float edgeDark=smoothstep(uSizePx/200.0,uSizePx/200.0+0.42,length(uv-0.5));
    vec3 paper=mix(uShadow*0.67,uLight,smoothstep(-0.07,1.10,lum));
    vec3 printColor=mix(printChroma(base,uTuning.x),paper,0.67+0.33*uTuning.y);
    printColor*=1.0-edgeDark*0.44*(1.0+uTuning.z);
    printColor+=uTuning.w*(hash(floor(p))-0.5)*0.19;
    return mix(base,printColor,detail);
  `,
  "black-white": `
    // Normalized filter response leaves neutral greys unchanged at every hue.
    vec3 spectral=spectrum(a/TAU);
    vec3 filterWeights=LUMA*(0.08+spectral*spectral);
    float y=mix(lum,dot(base,filterWeights)/dot(filterWeights,vec3(1.0)),phase);
    y=printLight(printContrast(y,(detail-0.34)*1.32),uTuning.x);
    y=mix(y,1.0,uTuning.y*0.26*(1.0-y));
    y+=uTuning.z*(hash(floor(p))-0.5)*0.31*sin(PI*y);
    return vec3(y)+vec3(0.14,0.025,-0.16)*uTuning.w*4.0*y*(1.0-y);
  `,
  "hdr-scape": `
    // Compress midtone contrast but retain local texture. Taper detail
    // across high-contrast silhouettes to avoid light and dark outlines.
    float diff=lum-gray(blurDisk(width,-1.0));
    float textureGain=diff/(1.0+35.0*diff*diff);
    float y=printContrast(lum,-0.58*detail);
    float low=1.0-smoothstep(0.07,0.62,lum);
    float high=smoothstep(0.38,0.94,lum);
    y=printLight(y,uTuning.x*low+uTuning.y*high);
    y+=detail*(1.0+uTuning.z)*textureGain*4.0*y*(1.0-y);
    return relight(y,(1.0+0.13*detail)*(1.0+uTuning.w));
  `,
  drama: `
    float local=lum-gray(blurDisk(width,-1.0));
    float structure=local/(0.065+abs(local)+8.0*local*local);
    float y=printContrast(lum,0.72*detail);
    y+=detail*0.25*(1.0+uTuning.x)*structure*4.0*y*(1.0-y);
    y=printLight(sat(y),uTuning.y);
    y*=1.0-uTuning.z*edgeFalloff(uv)*0.66;
    return relight(y,(1.0-detail*0.55)*(1.0+uTuning.w));
  `,
  noir: `
    float edgeDark=smoothstep(0.23,0.71,length(uv-0.5));
    float y=dot(base,vec3(0.36,0.57,0.07));
    y=printContrast(y,0.24+detail*0.67);
    y*=1.0-0.46*detail*(1.0-y);
    y=printLight(y,uTuning.x);
    y*=1.0-0.42*(1.0+uTuning.y)*edgeDark;
    y=mix(y,1.0,uTuning.z*0.22*(1.0-y));
    vec2 grainPos=p/width;
    float grit=noise(grainPos)+noise(rot(grainPos,0.73)*1.83+41.0)-1.0;
    return vec3(y+phase*0.25*grit*sin(PI*y))+vec3(0.09,0.0,-0.10)*uTuning.w*sin(PI*y);
  `,
  grunge: `
    vec2 q=rot(p/width,a)+phase*8.0;
    float stain=fbm(q*0.63);
    float grain=noise(q*vec2(6.0,43.0));
    float wear=sat(0.5+2.9*(stain-0.5)+0.42*(grain-0.5));
    vec3 printColor=mix(base,tone(lum),0.49);
    vec3 textureColor=mix(uShadow,uLight,wear);
    float edgeWeight=edgeFalloff(uv);
    float mask=mix(1.0,edgeWeight,uTuning.y);
    vec3 relief=(textureColor-0.5)*0.53+0.12*(grain-0.5);
    printColor=printChroma(printColor,uTuning.z)+relief*(1.0+uTuning.x)*mask;
    printColor*=1.0-edgeWeight*uTuning.w*0.75;
    return mix(base,printColor,detail);
  `,
  vignette: `
    float d=length((uv-0.5)*vec2(1.72,1.58));
    float fade=smoothstep(uSizePx/155.0,uSizePx/155.0+0.07+detail*0.5,d);
    return mix(base,uShadow,fade);
  `,
  "crt-curvature": `
    vec2 q=uv*2.0-1.0;
    vec2 curved=q*(1.0+dot(q,q)*detail*0.21);
    float frame=step(max(abs(curved.x),abs(curved.y)),1.0);
    return src(curved*0.5+0.5)*frame;
  `,
  bloom: `
    float cutoff=detail*0.92;
    vec3 glow=blurDisk(width*2.1,cutoff);
    if(uTuning.x>0.0)glow=mix(glow,blurDisk(width*0.56,cutoff),uTuning.x);
    // Reserve the soft halo for light spilling onto darker neighbours.
    float halo=1.0-uTuning.y*smoothstep(0.0,0.18,lum-gray(glow)+0.14);
    float lift=1.0-uTuning.z*(1.0-smoothstep(0.0,0.4,lum));
    // At zero retain the original bloom. Negative values remove the tint
    // completely. Increase optical density at the other end so even a pale
    // filter is visible, without driving saturated channels below zero.
    vec3 tint=mix(vec3(1.0),uLight,0.58*(1.0+min(uTuning.w,0.0)));
    glow*=mix(tint,uLight*uLight,max(0.0,uTuning.w));
    return base+(1.0-base)*glow*0.65*halo*lift;
  `,
  "character-bloom": `
    vec3 glow=blurDisk(width*1.7,mix(0.92,0.12,detail));
    return base+(1.0-base)*uLight*(1.0-exp(-1.75*gray(glow)));
  `,
  "character-chroma": `
    vec2 d=rot(vec2(width,0),a);
    return max(base*0.74,vec3(gray(displaced(d)),lum*0.73,gray(displaced(-d))));
  `,
  "film-grain": `
    // Grain size represents area. Integrate the pixel footprint into the
    // pitch, so coarser settings grow continuously from fine emulsion.
    float scale=unit/720.0;
    float pitch=sqrt(0.32+0.34*uSizePx*scale*scale);
    vec2 q=rot(p/pitch,0.37)+vec2(19.3,31.7)*phase;
    // Two interleaved scales break up the lattice. Keep a common density
    // component even when the colour grain control is all the way up.
    float fine=noise(rot(q,0.84)*1.79+29.0);
    float mono=noise(q)+fine-1.0;
    vec3 dyes=vec3(noise(q+67.0),noise(q+139.0),noise(q+211.0));
    vec3 variation=vec3(mono)*(1.0-0.38*detail)+(dyes-vec3(gray(dyes)))*detail;
    float density=sqrt(max(0.0,4.0*lum*(1.0-lum)));
    vec3 delta=variation*(0.19*density);
    vec3 room=mix(base,vec3(1.0)-base,step(vec3(0.0),delta));
    return base+delta*room/(room+abs(delta)+vec3(0.0001));
  `,
  "film-dust": `
    vec2 q=stableCell(p/(width*8.0)),id=floor(q),f=fract(q);
    float seed=hash(id+floor(phase*16.0));
    vec2 spot=0.1+hash2(id+floor(phase*16.0))*0.8;
    float speck=circle((f-spot)*vec2(1.0,1.3),0.012+seed*0.07)*step(1.0-detail*0.83,seed);
    vec2 lineId=vec2(floor(uv.x*52.0),floor(phase*12.0));
    float scratch=edge(abs(fract(uv.x*52.0)-0.23),0.018)*step(0.99-detail*0.10,hash(lineId));
    float stroke=scratch*smoothstep(0.12,0.43,uv.y)*smoothstep(0.0,0.25,1.0-uv.y);
    return mix(base,vec3(step(0.46,hash(id+3.0))),sat(speck*0.84+stroke*0.49));
  `,
  "digital-noise": `
    vec2 f=floor(stableCell(p/width))+phase*128.0;
    vec3 n=vec3(hash(f),hash(f+31.0),hash(f+70.0)) - 0.5;
    return base+mix(vec3(n.r),n,detail)*0.46;
  `,
  pixelate: `return pixelSrc(grid(width));`,
  sharpen: `
    // A soft noise floor and a bounded luma residual prevent colour halos.
    float residual=lum-gray(blurDisk(width*1.3,-1.0));
    float signal=smoothstep(0.001,0.012,abs(residual));
    float gain=detail*3.4*signal/(1.0+abs(residual)*14.0);
    return relight(lum+residual*gain*4.0*lum*(1.0-lum),1.0);
  `,
  "reduce-noise": `
    // Two-scale bilateral smoothing protects chromatic boundaries even
    // where both sides have identical luminance.
    vec3 acc=base*2.0;
    float normalizer=2.0;
    float sigma=mix(0.36,0.035,detail);
    for(int i=0;i<16;i++){
      float r=0.24+float(i)/21.0;
      vec3 value=displaced(rot(vec2(width*r,0),float(i)*2.399963));
      vec3 delta=base-value;
      float weight=exp(-1.5*r*r-dot(delta,delta)/(3.0*sigma*sigma));
      acc+=value*weight;
      normalizer+=weight;
    }
    return acc/normalizer;
  `,
  diffuse: `
    vec2 coord=floor(stableCell(p/max(1.0,width*detail)))+phase*54.0;
    return displaced((hash2(coord)-0.5)*width*2.5);
  `,
  threshold: `
    float softness=max(0.001,(uSizePx-1.0)/180.0);
    return tone(smoothstep(detail-softness,detail+softness,lum));
  `,
  fragment: `
    vec2 q=rot(vec2(width,0),a);
    vec3 blend=base;
    for(int i=0;i<4;i++)blend+=displaced(rot(q,float(i)*PI*0.5))*(0.3+detail);
    return blend/(1.0+4.0*(0.3+detail));
  `,
  "color-overlay": `
    vec3 tint=tone(lum);
    vec3 grade=vec3(lum)+tint-gray(tint);
    return mix(tint,grade,detail);
  `,
  "lens-flare": `
    vec2 aim=rot(vec2(0.08+detail*0.46,0),a), f=center-aim;
    float radius=0.03+uSizePx/740.0;
    float peak=exp(-dot(f,f)/(radius*radius));
    float streak=exp(-abs(rot(f,-a).y)*140.0)*exp(-length(f)*2.3)*0.42;
    float ghosts=0.0;
    for(int i=1;i<=5;i++){
      float t=float(i)*0.39;
      vec2 q=center+aim*t;
      float r=dot(q,q)/(radius*radius*(0.11+t*0.22));
      ghosts+=exp(-r)*0.22;
    }
    return base+uLight*(peak+streak)+tone(peak)*ghosts;
  `,
} as const;
