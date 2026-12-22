# Images and texture coordinates

~~~solidra
mat planks image "images/planks.png" tile 40cm rough .7
mat sign image "images/sign.png" fit
mat tinted #ffcc99 image "images/planks.png" tile 20cm
~~~

- `tile` repeats the image. The distance is the real width of one image, so boards keep their size on every part.
- `fit` stretches the image over each side of the part. It is meant for labels, screens and posters.
- A color tints the image. Without one the image keeps its own colors.

Images are 8-bit PNG files of up to 4096 pixels. The path is relative to the source file and must stay in its folder. `--root=folder` allows a larger area. The GLB contains the images.

The compiler projects the image from the six sides of a part. On the front, back, left and right the image stands upright.

## Unwrap a part

~~~solidra
unwrap body margin 8
check watertight body
~~~

`unwrap` cuts the surface into nearly flat charts and packs them into one square. Nothing overlaps, so the part can be painted or baked in another program. `margin` is the space between charts in pixels of a 1024 pixel image. With `--verbose` the result reports the number of charts, the used area and `maxStretch`, the largest area of a face compared with its share of the image.

An unwrapped part shows a `fit` image through its new layout.
