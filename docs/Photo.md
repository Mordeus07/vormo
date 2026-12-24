# Realistic pictures

~~~powershell
vormo render bottle.vo3 --photo
vormo render bottle.vo3 --photo --quality=draft
vormo render bottle.vo3 --photo --quality=final
~~~

`--photo` follows light rays through the scene. Shadows, reflections, glass and light under the skin come from the same calculation. It uses all processor cores and needs no graphics card.

| | Pixels | Rays per pixel, at most | Time on a laptop with four cores |
| --- | --- | --- | --- |
| `--quality=draft` | 480 x 384 | 24 | 5 to 20 seconds |
| `standard`, the default | 800 x 640 | 96 | half a minute to 3 minutes, up to 5 for a room or `setting garage` |
| `--quality=final` | 1600 x 1280 | 256 | 5 to 15 minutes |

After 16 rays for each pixel, the rest go where the picture is still noisy. A wall gets few, glass and reflections many. `--samples=n` changes the limit. The report shows `averageSamples`. While a longer picture is made, the program writes how far it is and how long it still takes.

A filter removes the remaining noise. It takes away only what differs at random from pixel to pixel, so textures, edges, reflections and a blurred background stay, and more samples always bring the picture closer to the true one.

Without `--photo` a picture takes a second or two and uses simplified light. Use it while you work.

## Setting

~~~vormo
setting table
cylinder cup (4cm,9cm) floor
~~~

A single object in empty space looks like a test. `setting` puts it into a place, with light and a camera that suit it:

| | For |
| --- | --- |
| `table`, `kitchen` | Small things, food, dishes, watches |
| `room` | Furniture, people |
| `garage` | Vehicles, robots, machines |
| `showroom` | Products, cars, furniture on seamless white |
| `workshop` | Tools, machine parts |
| `street`, `outdoor` | Vehicles, garden furniture, people |
| `forest`, `snow`, `desert` | Tents, animals, vehicles, people |
| `sea` | Boats and buoys. The water stands at height 0 |
| `moon` | Spacecraft, astronauts |
| `orbit` | Satellites, stations and spacecraft high above the Earth, with its horizon, clouds and seas |
| `portrait` | People and busts before a quiet room out of focus. A color gives a plain wall |
| `dark` | Products with bright edges on black |

A color changes the main surface, as in `setting table #4a3020`. The surroundings are sized after the model and belong to the picture only: the GLB, the checks and the measurements never see them. Your own `camera`, `light`, `sky` or `ambient` has priority.

## Age and wear

~~~vormo
mat paint lacquer #1f5f8a rough .3 worn .5 dirt .4
mat grip leather #5b3421 worn .4 #a8794c dirt .3 #2a2018
box tin (9cm,12cm,5cm) paint round 8mm floor
box strap (3cm,1cm,16cm) grip round 3mm at (12cm,5mm,0)
~~~

No real surface is perfectly even, so `--photo` varies the shine and the tone of every material a little by itself. `worn 0..1` rubs the paint off at edges and rounded corners. Metal shows below varnished paint, and a lighter tone below everything else, unless a color follows. `dirt 0..1` collects in corners and near the ground, also with a color of its own if you like. Around .2 is used, .5 old and .8 a ruin. The GLB keeps the clean material.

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

| Finishes | Names |
| --- | --- |
| Metals | brushed, chrome, steel, aluminium, titanium, iron, gunmetal, gold, silver, copper, bronze, brass |
| Clear | glass, acrylic, frosted, water, ice, honey, amber, diamond, ruby, emerald, sapphire |
| Coated | lacquer, carpaint, enamel, ceramic, porcelain, pearl |
| Soft light | wax, skin, silicone, jade |
| Dull | matte, plastic, rubber, foam, terracotta, paper, cardboard, concrete, satin |
| With grain or thread | walnut, oak, woven |

`mat ring gold` is enough. A color after the name replaces its own: `mat body carpaint #7a1016`. A pattern with `metal 1` is a metal too, such as `mat pan hammered #eba587 metal 1 rough .25` for beaten copper.

The clear, coated and soft finishes set these values already. Glass and scattering need a closed part. An open surface of glass acts as a thin sheet.

Make a bottle hollow by subtracting its inside. A liquid should overlap the glass by about .1 mm. Otherwise a film of air stays between them and shows as a mirror.

## Camera

~~~vormo
camera (16,11) lens 85 aperture 8 focus cup
cylinder cup (4cm,9cm) floor
~~~

`lens` is the focal length in millimetres of a full-frame camera. 24 is wide, 85 is common for products. A small `aperture` number blurs everything outside the plane of focus. `focus cup` chooses that plane. The camera moves back until the model or the parts in `--focus` fill the picture.

## Light

- The lights of the looks work as large soft boxes. `power`, `size`, `from` and the color keep their meaning.
- `sky (40,32) haze 3` replaces them with the sun at that direction and height, and a clear sky. Haze runs from 2 to 10. `clouds .4` adds clouds, from 0 to 1.
- `environment "studio.hdr" turn 90 power 1` lights the model with a Radiance HDR picture.
- Parts with `glow` light their surroundings.

## In a browser

~~~text
vormo build model.vo3 --page --out=models
~~~

`--page` also writes `model.html`: one file that shows the model in any browser, without a network. It can be turned and zoomed by hand, with the light, the surroundings of the `setting` and the clips of the model, and it saves a picture or the GLB. Send it to people who have no 3D program.

## In other programs

The GLB contains the clear, coated and bending materials in the standard extensions KHR_materials_transmission, volume, ior and clearcoat. Light under the surface has no common extension and stays in Vormo.

## How it is tested

In surroundings that are equally bright everywhere, a white object must be neither darker nor brighter than its background. The tests compare paint, metal, varnish and glass with that value and allow 1 to 3 percent. Wax uses an approximate method and may differ by 5 percent. They also compare a lamp with its closed form, the color of thick glass with the law of absorption, and a picture made by one thread with one made by four.
