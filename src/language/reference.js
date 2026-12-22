import version from 'vormo-version'
import {lookSpec} from '../looks.js'
import library from 'vormo-library'

const signatures=Object.entries(library).map(([name,text])=>name+': '+[...text.matchAll(/^def (.*) \{$/gm)].map(match=>match[1]).join(', ')).join('. ')

// The language reference in sections. An agent can read all of it or one topic.
const topics={
 basics:`One statement per line. // starts a comment. X points right, Y up, Z to the front. Declare a name before using it.
model "Name"
param length = 80cm            // can be overridden: vormo check a.vo3 length=95cm
let half = length / 2
mat shell #ff8031 metal .3 rough .4 glow 0
box base (length,4cm,30cm) shell round 1cm floor
cylinder stem (4cm,half) shell on base
check touch stem base
Units: mm, cm, m and deg directly after a number. A bare number is metres where a length is expected and degrees where an angle is expected. Lengths and angles do not mix: w/2 is a length, w/10cm a plain number. Write 200mm, not 200.
Math: + - * / %, pi, sqrt, abs, sin, cos, tan, asin, acos, atan, atan2(y,x), hypot(a,b), min(a,b), max(a,b), floor, ceil, round. Trigonometry uses degrees. Choose with condition ? a : b.
Measurements of an earlier part or group: id.width/height/depth, id.x/y/z (center), id.left/right/bottom/top/back/front.`,
 shapes:`box (X,Y,Z), sphere (radius), ellipsoid (X,Y,Z), cylinder (radius,height) along Y, ring (majorRadius,tubeRadius) in the XY plane, lathe [(radius,y),...] around Y, extrude (depth) [(x,y),...] along Z, tube (radius) [(x,y,z),...] along a smooth path.
Order: shape, ID, dimensions, optional material, then clauses.
In any list of points, an item followed by for is repeated: [(r*cos(i*5),r*sin(i*5)) for i in 72]. A nested list repeats several points: [[(a),(b)] for i in 12,(c)]. i counts from 0.
A lathe, tube or extrusion without a placement keeps the coordinates of its points, and an extrusion is centered on Z = 0. Other shapes then sit at the origin.
Placement, choose one: floor | at (x,y,z) | on, under, left, right, front, behind or center TARGET. These move the whole shape by its measured bounds. Face placements center the other two axes on the target. TARGET is a part or a group.
gap d separates the faces. offset (x,y,z) moves in world axes afterwards. turn (x,y,z) rotates in degrees before the part is measured and placed.
round r rounds a box or extrusion (bevel means the same). cap closes the ends of a tube. detail low|standard|high sets sampling, for one shape or once for the model before any shape. budget triangles N sets a ceiling.`,
 logic:`repeat i in 4 { ... }          // i counts from 0. Close with } on its own line
if width > 1m and legs == 4 { ... } else if width > 60cm { ... } else { ... }
let count = width > 1m ? 6 : 4
Compare with ==, !=, <, <=, >, >= and combine with and, or, not. A let inside an if stays visible after it.
IDs made in a repeat end in _0, _1 and so on. Refer to one as post[2] or post[i-1], and to all as post_* in lists.
repeat, if and let also work inside rig, clip, skin, mesh, blob, sculpt and correct blocks. Joint names get the same suffix.
include "parts/leg.vo3" adds the definitions of another file. Paths are relative to the file that contains the line. include "std/fasteners" loads a built-in library. ${signatures}.`,
 groups:`def leg(h) { ... } defines a block with parameters. use a = leg(70cm) builds it with IDs that start with a_.
group arm { ... } makes a named group in place. Both take placement after the header, and the whole block moves as one rigid unit:
use a = leg(70cm) turn (0,45,0) at (30cm,0,0)
use b = leg(70cm) mirror x at (-30cm,0,0) mat steel
group lamp turn (0,30,0) on table {
at puts the origin of the block at that point. turn and mirror x|y|z act around that origin. The other placements use the measured bounds. mat gives every part one material. A group works as a target, in lists, in attach and in touch, clear, gap, inside and ground checks. Use groups for anything that repeats, turns or mirrors instead of calculating each part.`,
 checks:`check touch A B: surfaces meet and do not cut into each other. check clear A B: they do not cut into each other. check gap A B min 2mm [max 5mm]. check apart [post_*,shelf]: no pair in the list collides. check ground A. check inside A B compares bounding boxes. All but inside measure the real triangles with 0.01 mm tolerance. assert a.top == b.bottom tests any condition.
check watertight A. check thickness A min 2mm measures the wall everywhere. check void A from (x,y,z) to (x,y,z) radius r: the path is open. check solid A at (x,y,z). check intersections A: the surface does not cross itself.
Geometry checks run on the finished model, so later groups and attachments count.
Every compilation reports all independent errors at once. It also reviews the model without being asked. FLOATING: a part that nothing holds, with moveBy. HIDDEN: a part inside another solid. COPIES_OVERLAP: repeated parts that collide. COPLANAR: two colors on one visible plane. NO_MATERIAL: a white part among colored ones. SCALE: sizes that look like millimetres written as metres. Fix warnings, or accept them with allow floating [part] or allow overlap [a,b]. overlaps lists parts that share much volume. That is normal for embedded details.`,
 solids:`subtract out base [cavity,vent_*], union out [a,b], intersect out [a,b]. Operands must be closed and are replaced by the result. The first gives the material.
fillet out part radius 3mm [edges WORDS] [near (x,y,z) radius r] [steps n] rounds sharp edges of a finished solid. chamfer out part size 2mm ... cuts them flat. WORDS narrow the choice together: all, top, bottom, left, right, front, back, vertical, horizontal, convex (outer edges), concave (inner corners). Example: fillet soft body radius 4mm edges top convex. An error states the largest radius that fits.`,
 forms:`profile outline [(x,y),...] is a counterclockwise closed cross-section. section name at z [(x,y),...] is one at a station. Instead of points write rect (w,h) round r or ellipse (w,h), with optional center (x,y). Both have 24 points and loft together. Both statements work inside repeat, def and group. A list accepts section names, copies like s[2], and s_* for all copies in order.
sweep rail outline along [(x,y,z),...] steps 32 up (0,1,0) twist 25 mat steel, capped unless uncapped. The Y axis of the profile follows up. closed joins the ends. straight keeps the corners of the path, mitered like a frame. scale .3, scale (x,y) or scale [1,1.4,.2] changes the size along the path. A named curve can stand for the path. loft solid [a,b,c] smooth steps 10 mat steel joins equal counterclockwise sections ordered in +Z. surface skin [a,b,c] smooth steps 10 across 3 thickness 2mm mat coat uses open sections. thickness 2mm along normal gives the same wall everywhere and allows sections that wrap around, such as a fender. The outside is to the left of the drawing direction, flip swaps it. Plain thickness goes toward -Y and needs increasing X. Loft and surface accept range (startZ,endZ).
curve sill [(x,y,z),...] names a smooth 3D curve, curve sill straight [...] keeps corners. patch door [sill,pillar,belt,hinge] steps (30,24) bulge 3cm thickness 1mm mat paint fills a loop of four curves, counterclockwise from outside. Two curves give a ruled panel.
check seam a end b start within .1mm angle 15deg compares boundaries named start, end, left and right.`,
 organic:`blob body blend 3cm [detail 8mm] mat fur { melts pieces into one closed skin. Rows:
 ball (x,y,z) radius 5cm, or radius (rx,ry,rz)
 limb (from) (to) radius 3cm to 2cm
 carve ball ... or carve limb ... removes material
Each row can end with blend 1cm for a tighter joint and mirror x|y|z for a mirrored twin. Smaller detail costs more triangles. Overlapping pieces swell a little where they blend, so use a small blend for flat or exact forms and prefer a rounded box or loft for cushions and panels. This is the quickest way to make characters, animals, handles and soft shapes.
A blob is an editable cage. region cheek at (x,y,z) radius (rx,ry,rz) mirror x selects vertices. sculpt edited body { takes move cheek by (x,y,z), inflate cheek by d, smooth cheek strength s steps n, and vertex ID at (x,y,z).
Other cages: cage base rings 20 [(y,xRadius,zRadius,zCenter),...] mat clay. mesh part mat clay { with vertex (x,y,z) and face [ids] rows. subdivide fine base steps 2. split edited fine edge (v0,v1). brushes name { stores edits for sculpt out part using name. retopo game sculpted guide base budget 1400 maxmove 20mm.
check faces game atmost 1400. check deviation game sculpted within 4mm. check silhouette game sculpted min .97. vormo topology file.vo3 --part=game prints vertex and face IDs.`,
 textures:`mat wood image "oak.png" tile 40cm repeats an 8-bit PNG or JPG at its real size on every side of a part. Add normal "n.png" roughness "r.jpg" metalness "m.jpg" for relief and surface maps. mat sign image "logo.png" fit stretches it over each side. A color after mat name tints the image. Paths are relative to the source, inside its folder.
mat wall bricks #a4553d #c8beb0 tile 45cm uses a built-in pattern with a real size: checker, stripes, dots, bricks, tiles, planks, marble, leather, hammered, carbon. wrap makes an image or pattern follow a cylinder, tube, lathe or sweep without a seam.
decal logo (8cm,3cm) sign on body facing front|back|left|right|top|bottom|(x,y,z) [at (x,y,z)] [offset (right,up)] [spin 10] [depth 2cm] presses a picture onto a finished part and follows its curve. Transparent PNG areas stay clear.
unwrap part [margin 6] gives a part texture coordinates that never overlap, for painting or baking. With fit the image then follows that layout. unwrap also accepts a list or a group. It also evens out the scale of woven, brushed and wood finishes on curved parts.`,
 motion:`rig arm {
 joint shoulder at (x,y,z) axis (0,0,1) limits (-90,90)
 joint elbow parent shoulder at (x,y,z) axis (0,0,1) limits (0,140) tip (x,y,z)
 slide lift at (x,y,z) axis (0,1,0) limits (0,20cm)
}
Points and axes are in world space at rest. Zero must lie inside the limits. attach part to arm.elbow follows a joint rigidly. attach [a,b_*] to arm.elbow and groups also work.
skin body to arm { auto blend 4cm } binds a flexible part to the nearest bones. tip marks the end of a last bone. Instead of auto, use blend shoulder elbow along y from a to b. vertex ID weights [(joint,w),...] overrides one vertex.
clip wave on arm duration 2 { key elbow at 0 angle 0, then key elbow at 1 angle 60 ease inOut on its own line. Slides use distance. Keys start at 0 for each joint and increase. ease linear|in|out|inOut shapes the segment that ends at the key.
IK: in the rig, ik grip root shoulder mid elbow tip (x,y,z) bend positive [within .1mm] [marker part]. In the clip, target grip at seconds point (x,y,z). For longer or spatial chains: chain grip from shoulder to wrist tip (x,y,z) within 1mm.
Other joints: joint hip parent pelvis at (x,y,z) ball limit 90, keyed with turn (x,y,z). joint base at (x,y,z) free, keyed with offset (x,y,z). dial smile, keyed with value 0..1, drives a correct block. check reach wave grip at 1 within .1mm.
check clearance wave [hand,arm_*] [table] min 2mm [from 0 to 1.5] proves a gap for the whole time, also between keys. check angle wave elbow at .5 equals 30 within .1. check distance for slides. check weights body.
correct bend on body drive elbow from 0 to 100 ease in { reshapes skin as a joint turns, with rows preserve volume [strength 0..1] and move|inflate|smooth region. check volume body in wave at 1 min .98. check area body in wave at 1 min .2. check intersections body in wave at 1.`,
 appearance:lookSpec,
 figures:`person ada height 1.68m [female 0..1] [age 30] [weight 0..1] [muscle 0..1] [head 1, larger for cartoons] [eyes 1] [jaw|nose|lips|cheeks 0..1] [skin|hair|iris|lipstick|shirt|trousers|shoes #color] [beard 0..1, hair from .3] [nails #color] [haircut bald|buzz|short|quiff|bob|long|ponytail|curly|afro] [length 1] [curl 0..1] [skirt 0..1] [skirt_color #color] [sleeves 0..1] [legs 0..1] [barefoot] [detail low|standard|high] [at (x,y,z)] [facing 30] builds a dressed person with face, hands, skeleton and expressions. Parts are ada_head, ada_shirt, ada_hand_left and so on. detail standard has pores, wrinkles by age, lashes, brows, beard hairs, nails and folds for close pictures. Use detail low for crowds, games and quick drafts.
animal rex dog|wolf|fox|cat|horse|cow|deer height 60cm (at the shoulder) [color|under|spots|stripes|mask|sock|mane|eye #color or none].
act greet on ada duration 4 { takes one action per line, and they play together: walk speed 1.3, run speed 3.4, jump at .2 height 40cm, wave right from 1 to 3, reach left at (x,y,z) from 1 to 2, look at (x,y,z), nod at 2, idle, stare, say "Hello" from .5, face smile .8 from 0 to 2 (smile, frown, pucker, wide, press, brow_up, brow_down, blink_left, blink_right). Animals walk, trot, gallop and jump. inplace after a gait keeps it on the spot. The clip travels where the figure faces, +Z unless facing says otherwise.
check feet greet within 3mm proves that standing feet do not slide. Render with --clip=greet --time=1.5 and --focus=ada_head for the face.`,
 soft:`person options haircut, length, curl and skirt are in the topic figures. Skirts and long hair swing in every clip by themselves. check clothes stroll within 1cm measures how deep skirt or hair enters the moving body.
fur coat on part length 2cm [count 20000] [comb (x,y,z)] [lean .55] [curl 0] [vary .35] [width .3mm] [seed 1] [mat] grows hair, fur or grass on any part, in the color of the surface below. On animals it follows the skeleton.
cloth cover (width,depth) at (x,y,z) [turn (90,0,0)] [over [table_top,table_leg] or a group] [floor] [pin back|front|left|right|corners] [wind (6,0,1)] [cells 56] [stiff .3] [friction .5] [thickness 1.5mm] [seconds 3.2] [mat] [clip wave duration 2] lets a flat sheet fall onto closed solids. Start it a few centimetres above them. Without over, floor or pin it has nothing to hold it. clip stores the moving cloth as a clip that repeats.`,
 fluids:`liquid tea in cup volume 200ml|level 5cm|full .8 [mat tea] fills a vessel (a part, list or group) to the exact height. Volumes use ml, cl, l. Reports volumeMl, capacityMl, depthM, belowRimM. Use mat tea water #b5541a depth 4cm.
liquid stream pour 200ml at (x,y,z) radius 6mm [speed (0,-1,0)] [seconds 1.5] over cup clip serve duration 2 simulates liquid. Other sources: box (w,h,d) at (x,y,z), ball r at (x,y,z) speed (0,-2,0), and fill 300ml for liquid already in the vessel. Options floor, points 9000, thick 0..1, mat. Vessels must be closed solids with a thickness.
smoke plume at (x,y,z) radius 6cm [height 80cm] [width 40cm] [fire 0..1] [density 1] [color #b9bcc2] [wind (x,y,z)] [rise 1] [swirl .5] [cells 40] [seconds 4] [over [parts]] [clip burn duration 2]. cloud puff (w,h,d) at (x,y,z) [density 1] [seed 1] [cells 72].
Render these with --photo for real light in the volume. vormo export --to=vdb writes the smoke for Blender and film programs. A GLB gets transparent skins instead.`,
 world:`terrain land (width,depth) cells 200 [base 5m] [mat] { shapes ground around the origin. Rows, from top to bottom: noise height h size s [detail 5] [seed 1], ridges height h size s (sharp mountains), hill (x,z) radius r height h, ridge [(x,z),...] width w height h, flat (x,z) size (w,d) [level y] blend b, river [(x,z),...] width w depth d, path [(x,z),...] width w blend b, erode drops 40000, cover #color [slope 30] [above y] [below y] [along [...] width w] [blend b].
height(land,x,z) and slope(land,x,z) read the ground in any expression. random(i) and random(i,j) give repeatable numbers from 0 to 1.
road main [(x,z),...] width 8m on land [lift 3cm] [level] [dash (3m,5m)] [closed] [straight] mat asphalt. level also suits river water.
place homes of cottage { takes rows copy at (x,y,z) [turn 30] [scale 1.2 or (x,y,z)] [from source], also inside repeat and if. scatter forest of [pine,oak] on land count 4000 [seed 1] [spacing 2m] [scale (.7,1.3)] [slope 30] [above y] [below y] [inside (x,z) (x,z)] [avoid [road,homes] by 2m] [lean 1] [sink 10cm]. Sources are built at the origin and drawn only where copied, up to 400000 times. forest.count is the number placed. Use these for anything that repeats more than about 30 times.
include "std/nature" and "std/city" bring light trees, houses and cars. Declare mat std_leaves #... again to recolor them.
For pictures: ground none, camera from (x,y,z) to (x,y,z) lens 35, sky (azimuth,elevation) haze 3 air 1500m. vormo build --lod adds lighter files.`,
 manufacture:`vormo export file.vo3 --to=step,3mf,stl --out=dir writes files for CAD programs and 3D printers in millimetres with Z up. STEP keeps planes, cylinders, cones, spheres, rings and their fillets as exact surfaces, and free curves as smooth splines. The report counts flatFaces when a shape could not be matched. Only closed parts can be exported.
vormo section file.vo3 --at=y=6mm writes the cut as DXF for laser cutting and as an SVG drawing with dimensions, and reports areas and hole diameters.
check thickness part min 1.2mm, check overhang part atmost 45deg (faces that need supports), check gap shaft hole min .05mm max .15mm (fit), assert abs(part.width-40mm) <= .1mm (tolerance).`,
 commands:`vormo check file.vo3 [name=value] prints measurements, warnings and errors as JSON. vormo render file.vo3 --out=dir writes a PNG, even for a model with errors, and marks the parts involved in magenta. vormo build file.vo3 --out=dir writes GLB, PNG and scene JSON.
For render: --photo follows light rays for a realistic picture (a minute, --quality=draft a few seconds, --samples=200 for less noise), --view=front|side|top|perspective, --camera=215,10 for azimuth and elevation, --focus=part or group to fill the frame with it, --quality=draft|standard|final, --clip=name --time=seconds for a pose. For check: --verbose lists passed checks, --no-audit skips the review.
 vormo inspect file.vo3 --part=id. vormo topology file.vo3 --part=id. vormo spec topic.
Work in short rounds: write the main volumes, check, render, look at the image, fix every error and warning, then add detail. Test a second set of parameters before finishing.`
}
export const topicNames=Object.keys(topics)
const title=name=>'## '+name+'\n'+topics[name]
// An agent reads the first part for every model, and one of the other topics when the task needs it.
const more={solids:'cuts, joins, fillets and chamfers',forms:'sweeps, lofts, curved panels and curves',organic:'characters, soft shapes and sculpting',textures:'images, patterns, labels and unwrapping',motion:'joints, skins, clips, inverse kinematics and clearance proofs',
 figures:'ready people and animals that walk, talk and gesture',
 soft:'fur, grass, tablecloths, flags, dresses and swinging hair',
 fluids:'liquid at an exact level, pouring and splashing, smoke, fire and clouds',
 world:'terrain, roads, forests, cities and any large number of copies',manufacture:'STEP, 3MF, STL, drawings, fits and 3D printing',appearance:'lights, cameras, finishes and realistic pictures'}
const core=topicNames.filter(name=>!Object.hasOwn(more,name)),intro='Vormo '+version+' language reference.'
export const reference=intro+' This is the core. Read more with vormo spec TOPIC (or vormo_spec with a topic), or everything with vormo spec all:\n'+Object.entries(more).map(([name,text])=>'- '+name+': '+text).join('\n')+'\n\n'+core.map(title).join('\n\n')
const everything=intro+' Topics: '+topicNames.join(', ')+'.\n\n'+topicNames.map(title).join('\n\n')
export function specification(topic){
 if(topic===undefined)return reference
 if(topic==='all')return everything
 if(!Object.hasOwn(topics,topic))throw Error('Unknown topic '+topic+'. Choose all, '+topicNames.join(', '))
 return title(topic)
}
