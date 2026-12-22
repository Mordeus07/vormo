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
 const out=new Float32Array(3*n)
 for(let k=0;k<3*n;k++)out[k]=light[k]*base(k)
 return out
}
