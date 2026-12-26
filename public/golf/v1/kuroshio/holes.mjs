// Fictional Izu coastline. The prevailing wind rotates as the route turns.
// Wind components are [east, south] in the game's 4 mph units.
export const kuroshioHoles=[
  ['first-light', 'First Light', 4, 396, [-.75,-.5]],
  ['black-pine', 'Black Pine', 4, 427, [.8,.6]],
  ['torii', 'Sea Gate', 3, 174, [-1.25,.25]],
  ['smugglers', 'Smuggler’s Bay', 5, 536, [.6,-1.1]],
  ['comb', 'Dragon’s Teeth', 4, 364, [1,.75]],
  ['cascade', 'Seven Falls', 4, 442, [-.75,-1]],
  ['mirror', 'Mirror Isle', 3, 158, [1.05,.18]],
  ['causeway', 'The Causeway', 5, 562, [-1.2,.65]],
  ['lookout', 'Clifftop', 4, 409, [.5,-1.25]],
  ['dunes', 'Dune Sea', 4, 388, [1.25,-.5]],
  ['rift', 'The Rift', 5, 548, [-.8,-1.35]],
  ['furnace', 'The Furnace', 3, 193, [-1.1,.55]],
  ['ash', 'Ash Garden', 4, 314, [1.05,-1.35]],
  ['fork', 'Twin Tides', 4, 460, [-1,.6]],
  ['steps', 'Rice Terraces', 4, 418, [.65,1.1]],
  ['needle', 'Needle’s Eye', 4, 451, [-1.4,.42]],
  ['stack', 'The Last Stack', 3, 204, [1.45,.7]],
  ['beacon', 'Beacon Point', 5, 527, [-.65,-1.15]],
].map(([id,name,par,yards,wind],index)=>({
  id,number:index+1,name,par,yards,wind,terrain:'kuroshio/terrain/hole-'+(index+1),
}));
