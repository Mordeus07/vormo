// Edge-avoiding wavelet filter guided by color, surface color and direction, after Dammertz et al. (2010)
// and the variance steering of SVGF. Light is filtered without the surface color, so that textures stay sharp.
export function denoise({color,albedo,normal,spread},width,height,passes=5){
 const n=width*height,floor=.02
 let light=new Float32Array(3*n),next=new Float32Array(3*n),variance=new Float32Array(n),nextVariance=new Float32Array(n)
 const base=k=>Math.max(floor,albedo[k])
 for(let i=0;i<n;i++){
  const a=(base(3*i)+base(3*i+1)+base(3*i+2))/3
  for(let c=0;c<3;c++)light[3*i+c]=color[3*i+c]/base(3*i+c)
  variance[i]=spread[i]/(a*a)
 }
 const luma=(a,i)=>.2126*a[3*i]+.7152*a[3*i+1]+.0722*a[3*i+2],kernel=[3/8,1/4,1/16]
 // A single very bright sample would spread as a blotch. Limit it to its neighbors first.
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
  const i=y*width+x,own=luma(light,i)
  let top=0
  for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++)if(a||b)top=Math.max(top,luma(light,i+b*width+a))
  if(own>top*1.5+1e-4){const s=(top*1.5)/own;for(let c=0;c<3;c++)light[3*i+c]*=s;variance[i]*=s*s}
 }
 for(let pass=0;pass<passes;pass++){
  const step=1<<pass
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=y*width+x,own=luma(light,i)
   // The noise level is itself noisy, so it is averaged over the neighbors.
   let level=0,weight=0
   for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const u=x+a,v=y+b;if(u<0||v<0||u>=width||v>=height)continue;const w=a&&b?1:a||b?2:4;level+=variance[v*width+u]*w;weight+=w}
   const limit=2.6*Math.sqrt(level/weight)+1e-4
   let sum=0,r=0,g=0,b0=0,vs=0
   for(let b=-2;b<=2;b++){
    const v=y+b*step
    if(v<0||v>=height)continue
    for(let a=-2;a<=2;a++){
     const u=x+a*step
     if(u<0||u>=width)continue
     const j=v*width+u,k=kernel[a<0?-a:a]*kernel[b<0?-b:b]
     let w=k
     if(j!==i){
      const d=normal[3*i]*normal[3*j]+normal[3*i+1]*normal[3*j+1]+normal[3*i+2]*normal[3*j+2],e=Math.abs(albedo[3*i]-albedo[3*j])+Math.abs(albedo[3*i+1]-albedo[3*j+1])+Math.abs(albedo[3*i+2]-albedo[3*j+2])
      const flat=normal[3*i]===0&&normal[3*i+1]===0&&normal[3*i+2]===0,other=normal[3*j]===0&&normal[3*j+1]===0&&normal[3*j+2]===0
      if(flat!==other)continue
      w*=(flat?1:Math.max(0,d)**64)*Math.exp(-e*4-Math.abs(luma(light,j)-own)/limit)
     }
     sum+=w;r+=light[3*j]*w;g+=light[3*j+1]*w;b0+=light[3*j+2]*w;vs+=variance[j]*w*w
    }
   }
   // On a thin edge almost no neighbor matches. Then the closest ones by surface color still help.
   if(pass===0&&sum<.3){
    for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
     const u=x+a,v=y+b
     if(!a&&!b||u<0||v<0||u>=width||v>=height)continue
     const j=v*width+u,e=Math.abs(albedo[3*i]-albedo[3*j])+Math.abs(albedo[3*i+1]-albedo[3*j+1])+Math.abs(albedo[3*i+2]-albedo[3*j+2]),w=.12*Math.exp(-e*6)
     sum+=w;r+=light[3*j]*w;g+=light[3*j+1]*w;b0+=light[3*j+2]*w;vs+=variance[j]*w*w
    }
   }
   next[3*i]=r/sum;next[3*i+1]=g/sum;next[3*i+2]=b0/sum;nextVariance[i]=vs/(sum*sum)
  }
  ;[light,next]=[next,light];[variance,nextVariance]=[nextVariance,variance]
 }
 // What the filter took away is noise where it changes sign from pixel to pixel, and picture where neighbors agree.
 // Picture is given back. So the result converges with more samples, and edges, reflections and blur stay as they are.
 const out=new Float32Array(3*n),lost=new Float32Array(3*n);for(let k=0;k<3*n;k++){out[k]=light[k]*base(k);lost[k]=color[k]-out[k]}
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x
  let weight=0,noise=0,near=0,r=0,g=0,b0=0,edge=0
  const low=[0,1,2].map(c=>Math.min(out[3*i+c],color[3*i+c])),high=[0,1,2].map(c=>Math.max(out[3*i+c],color[3*i+c]))
  for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const u=x+a,v=y+b;if(u<0||v<0||u>=width||v>=height)continue;const j=v*width+u,w=a&&b?1:a||b?2:4;for(let c=0;c<3;c++){const q=color[3*j+c];if(q<low[c])low[c]=q;if(q>high[c])high[c]=q}weight+=w;noise+=w*w*spread[j];near+=w*spread[j];r+=w*lost[3*j];g+=w*lost[3*j+1];b0+=w*lost[3*j+2];if(j!==i)edge=Math.max(edge,Math.abs(albedo[3*i]-albedo[3*j])+Math.abs(albedo[3*i+1]-albedo[3*j+1])+Math.abs(albedo[3*i+2]-albedo[3*j+2])+Math.abs(normal[3*i]-normal[3*j])+Math.abs(normal[3*i+1]-normal[3*j+1])+Math.abs(normal[3*i+2]-normal[3*j+2]))}
  r/=weight;g/=weight;b0/=weight
  const size=.2126*Math.abs(r)+.7152*Math.abs(g)+.0722*Math.abs(b0),sure=2.4*Math.sqrt(noise)/weight,keep=size>sure?1-(sure/size)**2:0
  const own=[lost[3*i],lost[3*i+1],lost[3*i+2]],far=.2126*Math.abs(own[0])+.7152*Math.abs(own[1])+.0722*Math.abs(own[2]),grain=Math.sqrt(near/weight)/(.2126*color[3*i]+.7152*color[3*i+1]+.0722*color[3*i+2]+.02),reach=(3.2-2.5*Math.min(1,Math.max(0,edge-.12)/.3)*Math.max(0,Math.min(1,(.4-grain)/.25)))*Math.sqrt(Math.max(spread[i],near/weight)),back=[r*keep,g*keep,b0*keep]
  // A single pixel far beyond its noise is picture as well. On the edge of a part the filter is trusted least,
  // unless the light there is so grainy that a single pixel says little.
  // On an even surface a lone bright pixel is a spark of the light, not a part of the picture.
  const calm=1-Math.min(1,edge/.1),bright=own[0]*.2126+own[1]*.7152+own[2]*.0722>0,single=far>reach?(1-reach/far)*(bright?1-calm:1):0
  // Beside a thin bright part the neighbors may give back too much. No pixel leaves the range of what was seen around it.
  for(let c=0;c<3;c++)light[3*i+c]=Math.max(low[c],Math.min(high[c],out[3*i+c]+(Math.abs(own[c]*single)>Math.abs(back[c])?own[c]*single:back[c])))
 }
 return light
}
