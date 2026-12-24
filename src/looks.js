import {patterns} from './maps.js'
// Powers are relative linear intensities. Directions point from the subject toward each source.
const studio={
 key:{color:'#fff0dc',power:3.4,from:[-3,4,3],size:.54},
 fill:{color:'#d7eaff',power:1.02,from:[3,1,2],size:.7},
 rim:{color:'#e1eeff',power:4.6,from:[2,3,-3],size:.32}
}
export const looks={
 studio:{ground:'#858999',ambient:.37,lights:studio},
 daylight:{ground:'#ded8c9',ambient:.58,lights:{
 key:{color:'#ffedcf',power:4.5,from:[-5,5,2],size:.15},
 fill:{color:'#d2e6ff',power:1.15,from:[2,5,2],size:.85},
 rim:{color:'#fff4eb',power:2.2,from:[2,3,-3],size:.49}}},
 dusk:{ground:'#36344b',ambient:.205,lights:{
 key:{color:'#ffbb7f',power:4.7,from:[-4,2,2],size:.36},
 fill:{color:'#adc3ff',power:1.08,from:[3,2,3],size:.75},
 rim:{color:'#a9bcff',power:6.4,from:[3,4,-4],size:.3}}},
 neon:{ground:'#1f2134',ambient:.14,lights:{
 key:{color:'#85faff',power:4.65,from:[-4,2,2],size:.33},
 fill:{color:'#e3d2ff',power:.92,from:[0,2,4],size:.6},
 rim:{color:'#ff479d',power:9.6,from:[4,2,-2],size:.25}}}
}
export const finishes={
 matte:['#b9c4cf',0,.71],walnut:['#be7950',0,.42],oak:['#edbd8a',0,.51],
 brushed:['#cbd1d9',.94,.29],chrome:['#e2e7ee',1,.105],brass:['#f5ba65',.92,.25],
 rubber:['#24232b',.015,.82],woven:['#465568',.015,.76],ceramic:['#f8f1df',.01,.215],
 lacquer:['#ad2926',.14,.16],concrete:['#929497',0,.9],
 glass:['#f4fbf8',0,.03],water:['#d8f0f4',0,.03],plastic:['#d9dde2',0,.38],wax:['#f0dfb8',0,.5],skin:['#d9a183',0,.48],
 // Metals in the colors that polished samples reflect.
 gold:['#ffd98a',1,.14],silver:['#f7f4ee',1,.1],copper:['#eba587',1,.2],bronze:['#c4935a',1,.3],steel:['#c6c9cc',1,.24],aluminium:['#dfe2e4',1,.34],titanium:['#b9aea3',1,.32],iron:['#66686c',.9,.55],gunmetal:['#474a50',.95,.34],
 // Stones and clear things.
 diamond:['#fbfdff',0,0],ruby:['#e0506a',0,.02],emerald:['#5cc99a',0,.02],sapphire:['#5f86e0',0,.02],amber:['#eba43c',0,.06],ice:['#e4f3f8',0,.12],acrylic:['#f7fafb',0,.04],frosted:['#eef3f3',0,.42],honey:['#e9a23a',0,.05],jade:['#7fae8c',0,.2],pearl:['#f4ece2',.05,.2],
 // Coated and soft things.
 porcelain:['#f8f6f1',0,.12],enamel:['#e9ebe8',0,.14],carpaint:['#1f4a86',.55,.36],terracotta:['#b8694a',0,.92],silicone:['#d7d9da',0,.46],satin:['#b9a68e',0,.33],paper:['#f3efe5',0,.94],cardboard:['#b78e62',0,.95],foam:['#2a2b2e',0,.98]
}
// How light behaves below or above the color. Lengths are in metres.
// clear: share of light that passes through. ior: how strongly it bends. depth: distance after which it has the color.
// coat: a clear varnish. scatter: how far light spreads under the surface.
export const physical={
 lacquer:{coat:1},ceramic:{coat:.7},
 glass:{clear:1,ior:1.52,depth:.03},water:{clear:1,ior:1.33,depth:.5},
 diamond:{clear:1,ior:2.42,depth:.4},ruby:{clear:1,ior:1.77,depth:.012},emerald:{clear:1,ior:1.58,depth:.012},sapphire:{clear:1,ior:1.77,depth:.012},amber:{clear:1,ior:1.54,depth:.02},ice:{clear:1,ior:1.31,depth:.5},acrylic:{clear:1,ior:1.49,depth:.2},frosted:{clear:1,ior:1.5,depth:.1},honey:{clear:1,ior:1.5,depth:.02},
 jade:{scatter:.003,coat:.4},pearl:{scatter:.0015,coat:.8},porcelain:{coat:.9,scatter:.0008},enamel:{coat:1},carpaint:{coat:1},silicone:{scatter:.003},
 wax:{scatter:.004},skin:{scatter:.0035,scatterColor:[1,.36,.2]}
}
export function rig(look){
 return {look,shadows:'soft',exposure:0,camera:[30,16],...structuredClone(looks[look])}
}
export const lookSpec=`Appearance (all optional, top level only)
look studio
shadows soft
light key #fff1df power 3.4 from (-3,4,3) size .55
camera (30,16)
exposure 0
ground #858999
mat case walnut
mat metalwork brushed #ccd5db rough .23
Use a look first, then override only what matters. Looks: `+Object.keys(looks).join(', ')+`. Shaders: `+Object.keys(finishes).join(', ')+`. Patterns with a real size: `+Object.keys(patterns).join(', ')+`. A hex color may replace or follow a shader. A pattern takes two colors, for the surface and for its joints or second field, such as mat wall bricks #a4553d #c8beb0 tile 45cm. Optional metal, rough or gloss [0..1], glow [0..10]. bump [0..4] scales the normal map. scratches [0..1] adds procedural surface scuffs. worn [0..1] [#color] rubs edges down to metal or a lighter tone, and dirt [0..1] [#color] collects in corners, both in --photo pictures. anisotropy [0..1] stretches highlights along UV coordinates, grain_angle rotates that direction in degrees. texture 256|512|1024 sets procedural map resolution. These options apply after the material color or finish. Light roles key, fill, rim accept an optional tint, power 0..30, nonzero direction from subject to light and size .01..1.5 (angular spread). Shadows soft/hard/off. ao [0..1] controls screen-space contact shading separately. Ambient 0..3 with ambient n. Exposure -8..8 stops. Camera (azimuth,elevation) in degrees, elevation 0..90, 0 azimuth looks from +Z. setting table|kitchen|garage|street|outdoor|portrait|dark [#color] puts surroundings, light and camera around the model, for pictures only. Realistic pictures with render --photo also use: mat fields clear [0..1], ior [1..2.6], depth 2cm (thickness that shows the full color of glass), coat [0..1], scatter 3mm (light under the surface), camera (30,16) lens 85 aperture 4 focus part, sky (azimuth,elevation) haze 3 for sun and sky, environment "file.hdr" turn 90 power 1. The finishes glass, water, wax and skin are ready to use. Glass must be closed, and a liquid should overlap its glass by .1mm. The stage is fitted to the lowest point. vormo_render returns a PNG and measured subject exposure diagnostics.`

