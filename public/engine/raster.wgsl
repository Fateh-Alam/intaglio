// Logical grid shared by Metal and WebGPU. Texture rows are top-first.
// p[0..4] describe the method, then palette, diffusion taps or periodic thresholds.
@group(0) @binding(0) var source:texture_2d<f32>;
@group(0) @binding(1) var outputGrid:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(2) var<storage,read> p:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> errors:array<vec4f>;

fn rgb(at:vec2i)->vec4f {return floor(textureLoad(source,at,0)*255.0+0.5);}
fn lum(v:vec3f)->f32{return dot(v,vec3f(0.2126,0.7152,0.0722));}
fn noise(x:i32,y:i32)->f32{
 let hash=u32(x)*374761393u+u32(y)*668265263u;
 return f32((hash^(hash>>13u))*1274126177u)/4294967296.0;
}
fn threshold(at:vec2i)->f32{
 let x=f32(at.x);let y=f32(at.y);
 let uv=vec2i(floor(vec2f(x*p[2].x-y*p[2].y+p[2].z,x*p[2].y+y*p[2].x)+0.5));
 let n=i32(p[2].w);
 if(n==0){return noise(uv.x,uv.y);}
 if(n<0){return fract(length(vec2f(uv))/6.0);}
 let a=(uv%n+n)%n;
 return p[4+i32(p[0].y)+a.y*n+a.x].x;
}

fn dither(at:vec2i,size:vec2i,dir:i32){
 let src=rgb(at); if(src.a==0){textureStore(outputGrid,at,src);return;}
 let mono=p[0].z>0.0;
 let count=i32(p[0].y);
 let taps=i32(p[1].x);
 let idx=1+at.y*size.x+at.x;
 var v=select(src.rgb,vec3f(lum(src.rgb)),mono);
 if(taps==0){v+=(0.5-threshold(vec2i(at.x,size.y-1-at.y)))*p[1].y;}
 if(p[0].w>0.0){v=255.0-v;}
 if(taps>0){v+=errors[idx].xyz;}
 var nearest=floor(clamp(v,vec3f(0),vec3f(255))/51.0+0.5)*51.0;
 var best=1e20;
 for(var k=0;k<count;k++){
   let entry=p[4+k]; let diff=v-entry.rgb; let light=lum(v)-entry.w;
   let distance2=select(dot(diff*diff,vec3f(0.24,0.62,0.14)),light*light,mono);
   if(distance2<best){best=distance2;nearest=entry.rgb;}
 }
 textureStore(outputGrid,at,vec4f(nearest,src.a)/255.0);
 for(var k=0;k<taps;k++){
   let tap=p[4+count+k];
   let dst=at+vec2i(i32(tap.x)*dir,i32(tap.y));
   if(all(dst>=vec2i(0))&&all(dst<size)){
     let i=1+dst.y*size.x+dst.x;
     errors[i]+=vec4f((v-nearest)*tap.z,0);
   }
 }
}

// One lane ranks each pixel in its threshold-delimited run. Equal keys retain
// input order, and alpha stays with the destination. Grid sides are <= 1024.
var<workgroup> keys:array<f32,1024>;
fn order(line:i32, lane:i32, size:vec2i){
 let vertical=p[3].x>0.0;
 let step=select(vec2i(1,0),vec2i(0,1),vertical);
 let base=line*step.yx;
 let lengthPx=dot(vec2f(size),vec2f(step));
 let end=i32(lengthPx);
 for(var x=lane;x<end;x+=64){
   let v=rgb(base+step*x);let k=lum(v.rgb);
   keys[x]=select(-1.0,k,v.a>0.0&&k>=p[3].w);
 }
 workgroupBarrier();
 for(var x=lane;x<end;x+=64){
   let val=keys[x];let pos=base+step*x;
   let v=rgb(pos);
   if(val<0.0){textureStore(outputGrid,pos,v/255.0);continue;}
   var start=x;
   while(start>0 && keys[start-1]>=0.0){start--;}
   let limit=i32(p[3].z);
   start+=(x-start)/limit*limit;
   var rank=0;
   for(var j=start;j<min(start+limit,end);j++){
     let other=keys[j]; if(other<0.0){break;}
     if(select((other < val),(other > val),p[3].y>0.0)||(other==val&&j<x)){rank++;}
   }
   let dest=base+step*(start+rank);
   textureStore(outputGrid,dest,vec4f(v.rgb/255.0,textureLoad(source,dest,0).a));
 }
}

@compute @workgroup_size(64)
fn raster(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32){
 let size=vec2i(textureDimensions(source));
 if(p[0].x>0.0){order(i32(group.x),i32(lane),size);return;}
 if(p[1].x>0.0){
   // A serpentine diffusion kernel has a true dependency across every
   // scanline. Preserve the path, yielding between bounded dispatches.
   if(lane!=0u){return;}
   let first=i32(errors[0].w);let end=min(first+4096,size.x*size.y);
   for(var i=first;i<end;i++){
     let y=i/size.x;let x=i%size.x;let forward=(y&1)==0;
     dither(vec2i(select(size.x-1-x,x,forward),y),size,select(-1,1,forward));
   }
   errors[0].w=f32(end);
 }else{
   let x=i32(group.x*64u+lane);
   if(x<size.x){dither(vec2i(x,i32(group.y)),size,1);}
 }
}
