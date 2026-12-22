# Realistic pictures

~~~powershell
vormo render bottle.vo3 --photo
vormo render bottle.vo3 --photo --quality=final --samples=400
~~~

`--photo` follows light rays through the scene. Shadows, reflections, glass and light under the skin come from the same calculation. It uses all processor cores and needs no graphics card. A picture of 800 by 640 pixels takes about a minute on a laptop, and `--quality=draft` a few seconds. More samples give less noise. A filter removes the rest and keeps the textures sharp.

Without `--photo` a picture takes a second or two and uses simplified light. Use it while you work.

## Materials

~~~vormo
mat glass glass #dff0d8 depth 12mm
mat oil water #d9a514 ior 1.47 depth 9cm
mat paint lacquer #7d1f2b rough .14
mat soap wax #e8d8b0 scatter 4mm
mat hand skin
mat lamp #ffd9a0 glow 6
sphere ball (4cm) glass floor
sphere bulb (1cm) lamp right ball gap 2cm
~~~

| Field | Meaning |
| --- | --- |
| `clear` 0 to 1 | Share of light that passes through |
| `ior` 1 to 2.6 | How strongly light bends: water 1.33, glass 1.5, diamond 2.4 |
| `depth` | Thickness at which a clear material shows its full color |
| `coat` 0 to 1 | Clear varnish over the color |
| `scatter` | How far light spreads under the surface |
| `glow` | Light that the part gives off |

The finishes glass, water, lacquer, ceramic, wax and skin set these values already. Glass and scattering need a closed part. An open surface of glass acts as a thin sheet.

Make a bottle hollow by subtracting its inside. A liquid should overlap the glass by about .1 mm. Otherwise a film of air stays between them and shows as a mirror.

## Camera

~~~vormo
camera (16,11) lens 85 aperture 8 focus cup
cylinder cup (4cm,9cm) floor
~~~

`lens` is the focal length in millimetres of a full-frame camera. 24 is wide, 85 is common for products. A small `aperture` number blurs everything outside the plane of focus. `focus cup` chooses that plane. The camera moves back until the model or the parts in `--focus` fill the picture.

## Light

- The lights of the looks work as large soft boxes. `power`, `size`, `from` and the color keep their meaning.
- `sky (40,32) haze 3` replaces them with the sun at that direction and height, and a clear sky. Haze runs from 2 to 10.
- `environment "studio.hdr" turn 90 power 1` lights the model with a Radiance HDR picture.
- Parts with `glow` light their surroundings.

## In other programs

The GLB contains the clear, coated and bending materials in the standard extensions KHR_materials_transmission, volume, ior and clearcoat. Light under the surface has no common extension and stays in Vormo.

## How it is tested

In surroundings that are equally bright everywhere, a white object must be neither darker nor brighter than its background. The tests compare paint, metal, varnish and glass with that value and allow 1 to 3 percent. Wax uses an approximate method and may differ by 5 percent. They also compare a lamp with its closed form, the color of thick glass with the law of absorption, and a picture made by one thread with one made by four.
