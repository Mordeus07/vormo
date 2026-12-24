// Vormo's own letters: every sign is a few strokes, so that one drawing serves every weight. Capitals are 1 high.
// M, L and C as in SVG paths, D for a dot. Small letters count 0 to 1 up to their own height, 2 at the top of a b, -1 at the foot of a p.
const O='M.5 1C.17 1 0 .78 0 .5C0 .22 .17 0 .5 0C.83 0 1 .22 1 .5C1 .78 .83 1 .5 1',S='M.95 .82C.85 .95 .7 1 .5 1C.2 1 .03 .88 .03 .74C.03 .58 .2 .54 .5 .5C.82 .46 1 .4 1 .25C1 .1 .8 0 .5 0C.28 0 .1 .06 0 .2',bowl='M1 .5C1 .8 .8 1 .5 1C.18 1 0 .78 0 .5C0 .22 .18 0 .5 0C.8 0 1 .2 1 .5',mirror='M0 .5C0 .8 .2 1 .5 1C.82 1 1 .78 1 .5C1 .22 .82 0 .5 0C.2 0 0 .2 0 .5',arch='M0 .55C.05 .85 .25 1 .52 1C.85 1 1 .85 1 .58L1 0'
const capitals={A:[.74,'M0 0L.5 1L1 0M.27 .32L.73 .32'],B:[.62,'M0 0L0 1L.55 1C.93 1 .93 .53 .55 .53L0 .53M.55 .53C1 .53 1 0 .55 0L0 0'],C:[.7,'M1 .8C.9 .95 .75 1 .55 1C.2 1 0 .8 0 .5C0 .2 .2 0 .55 0C.75 0 .9 .05 1 .2'],D:[.7,'M0 0L0 1L.4 1C.85 1 1 .75 1 .5C1 .25 .85 0 .4 0L0 0'],E:[.56,'M1 1L0 1L0 0L1 0M0 .52L.86 .52'],F:[.54,'M1 1L0 1L0 0M0 .5L.84 .5'],
 G:[.76,'M.97 .82C.88 .94 .75 1 .55 1C.2 1 0 .8 0 .5C0 .2 .2 0 .55 0C.78 0 .92 .08 1 .18L1 .47L.6 .47'],H:[.7,'M0 0L0 1M1 0L1 1M0 .52L1 .52'],I:[0,'M0 0L0 1'],J:[.5,'M1 1L1 .3C1 .1 .8 0 .5 0C.2 0 0 .12 0 .3'],K:[.66,'M0 0L0 1M1 1L0 .38M.34 .6L1 0'],L:[.54,'M0 1L0 0L1 0'],M:[.88,'M0 0L0 1L.5 .25M.5 .25L1 1L1 0'],N:[.72,'M0 0L0 1L1 0M1 0L1 1'],O:[.8,O],
 P:[.6,'M0 0L0 1L.55 1C1 1 1 .45 .55 .45L0 .45'],Q:[.8,O+'M.62 .26L1 -.02'],R:[.64,'M0 0L0 1L.55 1C1 1 1 .45 .55 .45L0 .45M.52 .45L1 0'],S:[.62,S],T:[.64,'M0 1L1 1M.5 1L.5 0'],U:[.7,'M0 1L0 .35C0 .1 .2 0 .5 0C.8 0 1 .1 1 .35L1 1'],V:[.72,'M0 1L.5 0L1 1'],W:[1.06,'M0 1L.25 0L.5 .85M.5 .85L.75 0L1 1'],X:[.7,'M0 0L1 1M0 1L1 0'],Y:[.7,'M0 1L.5 .45L1 1M.5 .45L.5 0'],Z:[.62,'M0 1L1 1L0 0M0 0L1 0'],
 0:[.58,O],1:[.32,'M0 .8L1 1L1 0'],2:[.56,'M.02 .74C.04 .9 .2 1 .5 1C.8 1 .97 .88 .97 .71C.97 .5 .6 .36 0 0L1 0'],3:[.56,'M.03 .83C.12 .94 .28 1 .48 1C.78 1 .94 .9 .94 .75C.94 .6 .78 .52 .5 .52M.5 .52C.8 .52 1 .42 1 .26C1 .1 .8 0 .48 0C.25 0 .08 .06 0 .19'],4:[.62,'M.76 0L.76 1L0 .26M0 .26L1 .26'],5:[.56,'M.92 1L.14 1L.08 .54C.2 .62 .34 .65 .5 .65C.82 .65 1 .53 1 .33C1 .12 .8 0 .47 0C.25 0 .1 .05 0 .16'],
 6:[.58,'M.86 .93C.76 .98 .65 1 .55 1C.15 1 0 .7 0 .38C0 .13 .2 0 .5 0C.8 0 1 .12 1 .32C1 .52 .8 .62 .52 .62C.25 .62 .05 .52 0 .36'],7:[.54,'M0 1L1 1L.35 0'],8:[.58,'M.5 1C.2 1 .07 .9 .07 .76C.07 .6 .25 .53 .5 .53C.75 .53 .93 .6 .93 .76C.93 .9 .8 1 .5 1M.5 .53C.15 .53 0 .42 0 .26C0 .1 .2 0 .5 0C.8 0 1 .1 1 .26C1 .42 .85 .53 .5 .53'],9:[.58,'M.14 .07C.24 .02 .35 0 .45 0C.85 0 1 .3 1 .62C1 .87 .8 1 .5 1C.2 1 0 .88 0 .68C0 .48 .2 .38 .48 .38C.75 .38 .95 .48 1 .64'],
 '-':[.36,'M0 .44L1 .44'],'+':[.5,'M0 .44L1 .44M.5 .15L.5 .73'],'=':[.5,'M0 .58L1 .58M0 .3L1 .3'],'/':[.4,'M0 0L1 1'],'.':[0,'D0 0'],':':[0,'D0 0D0 .62'],',':[.06,'M1 .03L0 -.16'],"'":[0,'M0 1L0 .76'],'"':[.2,'M0 1L0 .76M1 1L1 .76'],'!':[0,'M0 1L0 .32D0 0'],'?':[.5,'M0 .78C.06 .93 .25 1 .48 1C.8 1 1 .88 1 .72C1 .5 .5 .5 .5 .28D.5 0'],'(':[.2,'M1 1.05C.2 .8 .2 .2 1 -.05'],')':[.2,'M0 1.05C.8 .8 .8 .2 0 -.05'],'%':[.8,'M.1 0L.9 1M.2 1C-.02 1 -.02 .6 .2 .6C.42 .6 .42 1 .2 1M.8 .4C.58 .4 .58 0 .8 0C1.02 0 1.02 .4 .8 .4'],
 '&':[.7,'M1 0L.2 .72C.05 .88 .2 1 .4 1C.6 1 .72 .85 .58 .7C.45 .58 0 .5 0 .24C0 .08 .15 0 .36 0C.66 0 .9 .2 .95 .45'],'#':[.66,'M.25 0L.4 1M.65 0L.8 1M.05 .68L1 .68M0 .32L.95 .32'],'*':[.36,'M.5 1L.5 .6M0 .9L1 .7M0 .7L1 .9'],'_':[.6,'M0 0L1 0'],'°':[.22,'M.5 1C.05 1 .05 .72 .5 .72C.95 .72 .95 1 .5 1'],'>':[.5,'M0 .72L1 .44L0 .16'],'<':[.5,'M1 .72L0 .44L1 .16']}
const small={a:[.54,bowl+'M1 1L1 0'],b:[.56,'M0 2L0 0'+mirror],c:[.5,'M1 .78C.9 .93 .75 1 .55 1C.2 1 0 .8 0 .5C0 .2 .2 0 .55 0C.75 0 .9 .07 1 .22'],d:[.56,bowl+'M1 2L1 0'],e:[.54,'M0 .52L1 .52C1 .82 .82 1 .5 1C.18 1 0 .8 0 .5C0 .2 .2 0 .52 0C.72 0 .88 .06 .97 .2'],f:[.34,'M1 2C.55 2 .42 1.85 .42 1.55L.42 0M0 1L.95 1'],g:[.56,bowl+'M1 1L1 -.45C1 -.85 .8 -1 .48 -1C.28 -1 .12 -.94 .02 -.8'],h:[.52,'M0 2L0 0'+arch],i:[0,'M0 1L0 0D0 1.85'],j:[.16,'M1 1L1 -.5C1 -.85 .8 -1 0 -1D1 1.85'],k:[.5,'M0 2L0 0M.95 1L0 .35M.35 .58L1 0'],l:[0,'M0 2L0 0'],
 m:[.86,'M0 1L0 0M0 .6C.03 .85 .14 1 .28 1C.43 1 .5 .88 .5 .65L.5 0M.5 .6C.53 .85 .64 1 .78 1C.93 1 1 .88 1 .65L1 0'],n:[.52,'M0 1L0 0'+arch],o:[.56,O],p:[.56,'M0 1L0 -1'+mirror],q:[.56,bowl+'M1 1L1 -1'],r:[.32,'M0 1L0 0M0 .5C.05 .82 .35 1 1 .97'],s:[.46,S],t:[.34,'M.42 1.65L.42 .35C.42 .1 .55 0 1 0M0 1L.95 1'],u:[.52,'M0 1L0 .42C0 .15 .15 0 .48 0C.78 0 .95 .15 1 .45M1 1L1 0'],v:[.52,'M0 1L.5 0L1 1'],w:[.8,'M0 1L.25 0L.5 .9M.5 .9L.75 0L1 1'],x:[.5,'M0 0L1 1M0 1L1 0'],y:[.52,'M0 1L.5 0M1 1L.22 -1'],z:[.46,'M0 1L1 1L0 0M0 0L1 0']}
const same={'’':"'",'‘':"'",'ʻ':"'",'ʼ':"'",'`':"'",'“':'"','”':'"','–':'-','—':'-','×':'x'},smallHigh=.7
export const canWrite=letter=>letter===' '||Boolean(capitals[same[letter]||letter]||small[same[letter]||letter])
// Closed outlines of a line of text, with holes. The baseline is y = 0 and capitals are `size` high.
export function textOutlines(kernel,text,{size=1,weight=.16,spacing=.16}={}){
 const made=[],keep=q=>{made.push(q);return q},half=weight/2,signs=[];let x=0
 try{
  for(const raw of text){
   const letter=same[raw]||raw;if(letter===' '){x+=.34+spacing;continue}
   const lower=!capitals[letter],[wide,path]=capitals[letter]||small[letter],W=Math.max(weight,wide*(lower?1:1)+(wide?weight*.45:0)),left=x
   const X=u=>left+half+u*(W-weight),Y=lower?v=>v>1?smallHigh-half+(v-1)*(1-smallHigh):v<0?half+v*.27:half+v*(smallHigh-weight):v=>half+v*(1-weight),top=lower?1.02:Math.max(1,path.includes('1.05')?1.12:1),low=lower?half-.27-half:path.includes('-.')?-.24:0
   const shapes=[],round=(a,b)=>{shapes.push(keep(keep(kernel.CrossSection.circle(half,20)).translate([a,b])))}
   const line=(p,q,before,after)=>{const d=[q[0]-p[0],q[1]-p[1]],l=Math.hypot(...d);if(l<1e-9)return;const u=[d[0]/l*half,d[1]/l*half],a=[p[0]-u[0]*before,p[1]-u[1]*before],b=[q[0]+u[0]*after,q[1]+u[1]*after];shapes.push(keep(new kernel.CrossSection([[[a[0]+u[1],a[1]-u[0]],[b[0]+u[1],b[1]-u[0]],[b[0]-u[1],b[1]+u[0]],[a[0]-u[1],a[1]+u[0]]]])))}
   let at=null,before=null,open=null;const parts=path.match(/[MLCD][^MLCD]*/g)
   parts.forEach((part,i)=>{
    const kind=part[0],n=part.slice(1).match(/-?\d*\.?\d+/g).map(Number),next=parts[i+1]?.[0]
    if(kind==='M'){at=[X(n[0]),Y(n[1])];open=true;before=null}
    else if(kind==='D'){const s=weight*1.12/2,cx=X(n[0]),cy=Y(n[1]);shapes.push(keep(new kernel.CrossSection([[[cx-s,cy-s],[cx+s,cy-s],[cx+s,cy+s],[cx-s,cy+s]]])))}
    else if(kind==='L'){
     const to=[X(n[0]),Y(n[1])],l=Math.hypot(to[0]-at[0],to[1]-at[1])||1,d=[(to[0]-at[0])/l,(to[1]-at[1])/l],free=!next||next==='M'||next==='D'
     if(before){
      // A pointed corner between two straight strokes.
      const turn=before[0]*d[1]-before[1]*d[0],k=turn>0?1:-1,a=[at[0]+before[1]*half*k,at[1]-before[0]*half*k],b=[at[0]+d[1]*half*k,at[1]-d[0]*half*k],cos=before[0]*d[0]+before[1]*d[1],long=Math.min(6,Math.sqrt(Math.max(0,(1-cos)/(1+cos+1e-9))))*half,tip=[[a[0]+before[0]*long,a[1]+before[1]*long],[b[0]-d[0]*long,b[1]-d[1]*long]],ring=[at,a,...tip,b];if(Math.abs(turn)>1e-6)shapes.push(keep(new kernel.CrossSection([k>0?ring:ring.reverse()],'NonZero')))
     }else if(!open)round(...at)
     line(at,to,open?1.6:0,free?1.6:0);if(next==='C')round(...to);at=to;before=d;open=false
    }
    else{const p=[at,[X(n[0]),Y(n[1])],[X(n[2]),Y(n[3])],[X(n[4]),Y(n[5])]];let last=at;for(let k=1;k<=14;k++){const t=k/14,s=1-t,q=[0,1].map(c=>s*s*s*p[0][c]+3*s*s*t*p[1][c]+3*s*t*t*p[2][c]+t*t*t*p[3][c]);line(last,q,0,0);if(k<14||next==='C'||next==='L')round(...q);last=q}at=last;before=null;open=false}
   })
   // Strokes run a little too far and end where the sign ends, so that the feet stand flat on the baseline.
   // Closing by a hair joins strokes that only touch along a line.
   const whole=keep(keep(keep(kernel.CrossSection.union(shapes)).offset(.0015,'Miter',3)).offset(-.0015,'Miter',3)),frame=keep(new kernel.CrossSection([[[left,low],[left+W,low],[left+W,top],[left,top]]]));signs.push(keep(whole.intersect(frame)));x+=W+spacing
  }
  if(!signs.length)return {outlines:[],width:0}
  const all=keep(keep(kernel.CrossSection.union(signs)).simplify(.002)),width=x-spacing
  return {outlines:all.toPolygons().map(list=>Array.from(list,([a,b])=>[(a-width/2)*size,b*size])),width:width*size}
 }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
