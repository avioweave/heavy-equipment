# Credits

- **three.js** (MIT, © 2010–2024 three.js authors) — vendored for the demo in `docs/vendor/`
  (`three.module.min.js` r170, `OrbitControls.js`, `RoomEnvironment.js`); licence in
  `docs/vendor/three-LICENSE`. Copied from the same vendored build used by
  [avioweave/buildings](https://github.com/avioweave/buildings). The library itself only
  peer-depends on `three`.
- **Materials:** every machine is painted with plain `MeshStandardMaterial` colours set in code
  (`src/material.js`) — no downloaded textures, no CC0 or third-party image assets. v1 scope
  deliberately skips procedural surface textures (rust, decals, diamond plate) that sibling repos
  like [avioweave/buildings](https://github.com/avioweave/buildings) build in `textures.js`; that's
  listed as future work in the README.
- **Geometry:** every machine (excavator, bulldozer, dump truck, wheel loader, backhoe loader, mobile
  crane) is built from primitive three.js geometry (`BoxGeometry`, `CylinderGeometry`, `ConeGeometry`,
  `TorusGeometry`) assembled and articulated in code (`src/build.js`) — no downloaded or AI-generated
  3D model files.
- No brand logos or trademarks are drawn; body colours are generic construction-equipment yellow,
  orange and red, not any specific manufacturer's livery.
