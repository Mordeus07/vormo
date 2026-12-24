# Images, patterns and texture coordinates

~~~vormo
mat planks image "images/planks.png" tile 40cm rough .7
mat sign image "images/sign.png" fit
mat tinted #ffcc99 image "images/planks.png" tile 20cm
~~~

- `tile` repeats the image. The distance is the real width of one image, so boards keep their size on every part.
- `fit` stretches the image over each side of the part. It is meant for labels, screens and posters.
- A color tints the image. Without one the image keeps its own colors.

Images are 8-bit PNG or JPG files of up to 4096 pixels. The path is relative to the source file and must stay in its folder. `--root=folder` allows a larger area. The GLB contains the images.

The compiler projects the image from the six sides of a part. On the front, back, left and right the image stands upright.

## Relief, roughness and metalness images

~~~text
mat wall image "wall_color.jpg" normal "wall_normal.png" roughness "wall_rough.jpg" metalness "wall_metal.png" tile 1m
~~~

The images follow the glTF convention: green points up in a normal image. Without `rough` or `metal` the images give the values directly. With them the images are multiplied. `bump` changes the strength of the relief.

## Patterns

~~~vormo
mat wall bricks #a4553d #c8beb0 tile 45cm
mat floor planks tile 60cm
mat counter tiles #e9ece8 #a9aba6 tile 20cm
~~~

checker, stripes, dots, bricks, tiles, planks, boards, wood, marble, terrazzo, plaster, masonry, cobbles, shingles, herringbone, hexagons, cracks, rock, solar (cells of a panel), lava (glows in its gaps with glow 4), hide (plates of a reptile), salmon, cork, leather, denim, linen, canvas, nylon, corduroy, tweed, felt, knit, carpet, wicker, hammered, knurl, treadplate, carbon, rust, patina, scales, feathers, bark, leaves, grass, gravel, asphalt and sand are drawn by the compiler. `wood` is one piece of timber with rings and pores, `boards` are long boards side by side, and `planks` a floor. `patina` is the green on old copper. The first color is the surface, the second the joints or the other field. `tile` is the real width of one repeat. A pattern keeps its size on every part. The older finishes, such as oak and concrete, accept `tile` too.

`wrap` lets an image or pattern follow the shape: around a cylinder, along a tube or a sweep. Around a closed shape it repeats a whole number of times, so there is no seam. Results of cuts and blobs have no such direction and keep the projection from six sides.

## Labels and prints

~~~text
mat label image "label.png" fit
decal front_label (58mm,36mm) label on bottle facing front offset (0,-4cm)
~~~

`decal` presses a picture onto a finished part from outside and follows its curve. Transparent areas of a PNG stay clear. `facing` takes a side or a direction, `at (x,y,z)` moves the center, `offset (right,up)` shifts it on the surface, `spin` turns it and `depth` limits how far it reaches around a curve. A decal moves with the part when that is attached to a joint.

## Unwrap a part

~~~vormo
unwrap body margin 8
check watertight body
~~~

`unwrap` cuts the surface into nearly flat charts and packs them into one square. Nothing overlaps, so the part can be painted or baked in another program. `margin` is the space between charts in pixels of a 1024 pixel image. With `--verbose` the result reports the number of charts, the used area and `maxStretch`, the largest area of a face compared with its share of the image.

An unwrapped part shows a `fit` image through its new layout.
