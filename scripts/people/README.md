# The people of the 3D site

`bake.py` writes `web/src/three/people.bin`: five men and five women, all of them invented. Nobody was photographed or scanned.

- **From others, public domain (CC0 1.0):** the body with its face and body shapes, the skeleton, the pictures of skin, eyes, hair and most clothes. They come from [MakeHuman](http://www.makehumancommunity.org) (Data Collection AB, Joel Palmius, Jonas Hauquier) and its community packs (Margaret Toigo, mindfront and others). We read them from the data folder of the npm package `ara3d-data` 1.4.0. Its program is not used.
- **Made here:** the hijabs (`cloth.py` lets a cloth fall over the head and the shoulders), the long loose dresses, the bags, the beards, the walk and the other postures, the three degrees of detail.

The data (101 MB) is not in this repository, and it is only needed to change the people:

```
MAKEHUMAN_ASSETS=/path/to/ara3d-data/assets  python scripts/people/bake.py
cd web && npm run build
```

It needs NumPy, SciPy, Pillow and Node.js, and takes about half a minute. The walk is a table of 48 steps; joint angles follow usual textbook gait curves, set by eye. The length of a step (1.42 m for two) fits the speed of the students as well as it can; a foot can still slide a little.
