# Making a model of your house with Claude

The viewer reads simple OBJ files. Claude can write these directly. Give it the measurements you know and paste the prompt below.

## What to gather

- Footprint of the house (width and depth in metres) and which way the front faces.
- Wall height (gutter height) and roof ridge height, and the roof type (flat, gable, hip, lean-to).
- Garden size, fence or hedge heights, sheds, and large trees (rough crown size).
- Neighbouring houses and their heights, if they could cast shadows on your garden.
- A drawing or floor plan helps: you can attach it.

## Prompt template

> Write a Wavefront OBJ file for my house and garden, for a sun-and-shadow viewer.
>
> Rules:
> - Units are metres. +Y is up and the ground is at y = 0. −Z is north and +X is east.
> - Use only `o`, `v` and `f` lines. Every object must be a closed solid made of planar faces, with faces wound counter-clockwise when seen from outside.
> - Give each part its own `o` name (house_walls, house_roof, fence_south, shed, tree_crown, neighbour_east, …).
> - Do not model the ground; the viewer adds it.
> - Trees: a thin box trunk and a box or simple polyhedron crown.
>
> My situation:
> - House: [width] m wide (east–west), [depth] m deep (north–south), walls [h] m, [roof type] roof with ridge at [h] m, ridge running [east–west / north–south]. The front door faces [direction].
> - Garden: on the [side] of the house, [w] × [d] m, fence [h] m high on [sides].
> - Other: [shed, trees, neighbours with sizes and positions].
>
> Put the south-west corner of my house at x = 0, z = 0. Reply with the OBJ content only.

Save the reply as `models/my-house.obj`, add it to `models/sites.json` and run `npm run build`. If the house points the wrong way, set `rotation` in `sites.json` or ask Claude to rotate it.

## Tips

- Plans often aren't aligned exactly north. Measure the angle on a map and enter it as `rotation` in `models/sites.json` (degrees clockwise).
- If parts look black or see-through, ask Claude to "fix the face winding so all normals point outwards".
