// Data shared by the proposal, the renderer and the local journal.
export const islandLimit=12
export const biomes=Object.freeze(['coast','forest','blossom','autumn','snow','night'])
export const details=Object.freeze(['flowers','fireflies','lights','bunting'])
export const slots=Object.freeze(['left','center','right'])
export const kinds=Object.freeze(['cottage','library','cafe','studio','workshop','lighthouse','garden','stage','observatory'])
export const colors=Object.freeze(['blue','mint','coral','honey','violet','rose'])
export const actions=Object.freeze(['meet','library','diary','exhibits','progress','skills','compose','memory','timeline','talk'])

// Count characters, not UTF-16 units. A separator only belongs between words.
const label=/^[\p{Unified_Ideograph}〇a-zA-Z0-9]+(?:[ ·・—-][\p{Unified_Ideograph}〇a-zA-Z0-9]+)*$/u
export const validName=name=>typeof name==='string'&&name.length<=24&&[...name].length<=12&&label.test(name)
