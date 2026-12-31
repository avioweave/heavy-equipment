# AvioWeave Heavy Equipment

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


Construction and paving machinery for browser flight sims: the earthmovers, pavers,
cranes, mixers and compactors that build and maintain the roads, lots and sites a
county sim's world runs on. Part of the [AvioWeave](https://github.com/avioweave)
family.

## Lewis's wishlist

Lewis's original request, quoted verbatim:

> Another repo i'd like to see is heavy equipment and construction - so excavators,
> bulldozer, dump truck, backhoe, cement mixer, forklift, hydraulic crane, tractor,
> scissor lift, trenchers, scrapers, motor grader, soil compactor, road reclaimers,
> hydraulic breaker, asphault paver, remixing transfer vehicle, cold planer, slipform
> pavers, chip spreaders, rack ddistributors, shoulder spreaders, line striping
> machines, asphault plants, concrete mixers, pile drivers, rough terrain forklifts,
> wheel loaders, skid steer loaders, truck cranes, etc.

Note: "rack ddistributors" above is Lewis's own typo for **rack distributors** (a
paving-train component that spreads aggregate/chips ahead of a paver or chip
spreader) — corrected in the catalog below, kept verbatim in the quote above.

## What's built (v1)

A live three.js demo — **[avioweave.github.io/heavy-equipment](https://avioweave.github.io/heavy-equipment/)**
— with six genuinely distinct, fully procedural machine types, each with its own articulated geometry
(not a shared box with a different paint job):

| Type | Locomotion | Distinct silhouette / articulation |
| --- | --- | --- |
| **Excavator** | tracks | rotating house on a turntable, hinged boom → stick → toothed bucket |
| **Bulldozer** | tracks | push arms + tiltable front blade, rear ripper shank |
| **Dump truck** | wheels (rear duals) | cab-forward cab, rear-hinged tipping bed |
| **Wheel loader** | wheels, articulated steer | Z-bar lift arm + curling bucket, front/rear frame articulation |
| **Backhoe loader** | wheels | front loader bucket **and** an independent rear-mounted swinging backhoe boom/stick/bucket, plus stabilizer legs |
| **Mobile (hydraulic truck) crane** | wheels, multi-axle | telescoping boom on a turntable, deployable outriggers, hook block on a cable |

Full catalog of the 30 types Lewis listed is below — the six above are what actually has procedural
three.js geometry today. See [Status](#status) for the rest.

## Catalog

Grouped by function rather than as a flat list. **✅ = has real procedural geometry in v1** (see above);
everything else here is scope for future repo work, not yet built.

### Earthmoving

- Excavators ✅
- Bulldozers ✅
- Dump trucks ✅
- Backhoes (backhoe loaders) ✅
- Wheel loaders ✅
- Skid steer loaders
- Trenchers
- Scrapers
- Motor graders
- Tractors

### Paving train

The sequence of machines that mill, haul, place and finish a road surface.

- Cold planers (asphalt milling machines)
- Remixing transfer vehicles (material transfer vehicles used ahead of pavers)
- Asphalt pavers
- Slipform pavers (concrete)
- Chip spreaders
- Rack distributors (aggregate distributors — Lewis's "rack ddistributors")
- Shoulder spreaders
- Line striping machines
- Asphalt plants (batch plant structures, not just vehicles)

### Lifting

- Forklifts (standard and rough-terrain)
- Hydraulic cranes
- Truck cranes ✅ (shipped in v1 as the "mobile (hydraulic truck) crane")
- Scissor lifts
- Pile drivers

### Concrete

- Cement mixers (ready-mix truck mixers)
- Concrete mixers (stationary/portable mixers)

### Compaction

- Soil compactors
- Road reclaimers
- Hydraulic breakers

## Status

Six machine types (excavator, bulldozer, dump truck, wheel loader, backhoe loader, mobile crane) have
real procedural three.js geometry, a browser demo, and a test suite — see
[What's built (v1)](#whats-built-v1). The rest of the catalog above (skid steer loaders, trenchers,
scrapers, motor graders, tractors, the whole paving train, forklifts, scissor lifts, pile drivers,
cement/concrete mixers, compactors, road reclaimers, hydraulic breakers) is future work: real geometry,
not boxes, following the same pattern (per-type builder in `src/build.js`, shared track/wheel/cab/arm
helpers, a catalog entry, demo wiring, tests).

## License

MIT — see [LICENSE](LICENSE).
